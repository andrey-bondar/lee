import { Injectable, Logger } from '@nestjs/common';
import { parse as parseYaml, stringify } from 'yaml';
import { CursorChronicleObsidianSyncConfigService } from '../config/cursor-chronicle-obsidian-sync-config.service';
import { NoteWriterService } from './note-writer.service';

export type ChatHubSyncFields = {
  title: string;
  cursor_id: string;
  project: string; // wikilink [[Wiki/Cursor/Projects/lee]]
  description?: string;
  created: string;
  updated: string;
  calendar: string;
  calendar_days: string[];
  tags: string[];
  source: string;
};

const SYNC_KEYS = new Set([
  'title',
  'cursor_id',
  'project',
  'created',
  'updated',
  'calendar',
  'calendar_days',
  'tags',
  'source',
]);

@Injectable()
export class ChatFolderService {
  private readonly logger = new Logger(ChatFolderService.name);

  constructor(
    private readonly config: CursorChronicleObsidianSyncConfigService,
    private readonly notes: NoteWriterService,
  ) {}

  writeTranscript(
    transcriptRel: string,
    markdown: string,
    projectWikilink: string,
    dryRun: boolean,
  ): void {
    let body = markdown.replace(/^\uFEFF/, '');
    // Rewrite chronicle Project line to wikilink for consistency
    body = body.replace(
      /^\*\*Project:\*\*\s+.+$/m,
      `**Project:** ${projectWikilink}`,
    );
    this.notes.writeFile(
      this.notes.exportAbsolute(transcriptRel),
      body.endsWith('\n') ? body : `${body}\n`,
      dryRun,
    );
  }

  /**
   * Seed hub note if missing; otherwise merge sync frontmatter + ## Links only.
   */
  upsertChatMd(
    chatMdRel: string,
    fields: ChatHubSyncFields,
    dryRun: boolean,
  ): void {
    const abs = this.notes.exportAbsolute(chatMdRel);
    const existing = this.notes.readFile(abs);
    if (existing === null) {
      this.notes.writeFile(abs, this.buildSeed(fields), dryRun);
      return;
    }
    this.notes.writeFile(abs, this.mergeExisting(existing, fields), dryRun);
  }

  private buildSeed(fields: ChatHubSyncFields): string {
    const fm: Record<string, unknown> = {
      title: fields.title,
      cursor_id: fields.cursor_id,
      project: fields.project,
      description: fields.description ?? '',
      created: fields.created,
      updated: fields.updated,
      calendar: fields.calendar,
      calendar_days: fields.calendar_days,
      tags: fields.tags,
      source: fields.source,
    };
    const links = this.formatLinksSection(fields);
    return (
      `---\n${stringify(fm, { lineWidth: 0 }).trimEnd()}\n---\n\n` +
      `## Description\n\n` +
      `## Notes\n\n` +
      `${links}\n` +
      `## Transcript\n\n` +
      `![[transcript]]\n`
    );
  }

  private mergeExisting(content: string, fields: ChatHubSyncFields): string {
    const { data, body } = this.splitFrontmatter(content);
    const merged: Record<string, unknown> = { ...data };
    for (const key of SYNC_KEYS) {
      const value = (fields as Record<string, unknown>)[key];
      if (value !== undefined) {
        merged[key] = value;
      }
    }
    // Preserve description if user set it and we didn't pass a new one
    if (
      fields.description === undefined &&
      data.description !== undefined
    ) {
      merged.description = data.description;
    }

    let nextBody = this.replaceManagedSection(
      body,
      '## Links',
      this.formatLinksSection(fields).replace(/^## Links\n\n?/, '').trimEnd() +
        '\n',
    );
    nextBody = this.ensureTranscriptEmbed(nextBody);

    return (
      `---\n${stringify(merged, { lineWidth: 0 }).trimEnd()}\n---\n` +
      (nextBody.startsWith('\n') ? nextBody : `\n${nextBody}`)
    );
  }

  private formatLinksSection(fields: ChatHubSyncFields): string {
    const lines = [`- Project: ${fields.project}`];
    for (const day of fields.calendar_days) {
      lines.push(`- ${day}`);
    }
    return `## Links\n\n${lines.join('\n')}\n`;
  }

  private ensureTranscriptEmbed(body: string): string {
    if (/!\[\[transcript\]\]/.test(body)) {
      if (!/^## Transcript\s*$/m.test(body) && !/^## Transcript\n/m.test(body)) {
        // embed exists somewhere — ok
        return body;
      }
      return body;
    }
    const trimmed = body.trimEnd();
    if (/^## Transcript\s*$/m.test(trimmed) || /^## Transcript\n/m.test(trimmed)) {
      return `${trimmed}\n\n![[transcript]]\n`;
    }
    return `${trimmed}\n\n## Transcript\n\n![[transcript]]\n`;
  }

  private replaceManagedSection(
    body: string,
    heading: string,
    sectionInner: string,
  ): string {
    const lines = body.split('\n');
    const start = lines.findIndex((l) => l.trim() === heading);
    if (start < 0) {
      // Insert Links before Transcript if possible
      const transcriptIdx = lines.findIndex((l) => l.trim() === '## Transcript');
      const block = `${heading}\n\n${sectionInner}`.trimEnd();
      if (transcriptIdx >= 0) {
        const before = lines.slice(0, transcriptIdx).join('\n').trimEnd();
        const after = lines.slice(transcriptIdx).join('\n');
        return `${before}\n\n${block}\n\n${after}`;
      }
      return `${body.trimEnd()}\n\n${block}\n`;
    }
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i += 1) {
      if (/^##\s+/.test(lines[i]) && lines[i].trim() !== heading) {
        end = i;
        break;
      }
    }
    const before = lines.slice(0, start).join('\n').trimEnd();
    const after = lines.slice(end).join('\n');
    const block = `${heading}\n\n${sectionInner}`.trimEnd();
    return `${before}${before ? '\n\n' : ''}${block}\n${after ? `\n${after}` : ''}`;
  }

  private splitFrontmatter(content: string): {
    data: Record<string, unknown>;
    body: string;
  } {
    if (!content.startsWith('---')) {
      return { data: {}, body: content };
    }
    const end = content.indexOf('\n---', 3);
    if (end < 0) {
      return { data: {}, body: content };
    }
    const yamlBlock = content.slice(4, end);
    const body = content.slice(end + 4); // after \n---
    try {
      const data = (parseYaml(yamlBlock) as Record<string, unknown>) || {};
      return { data, body };
    } catch {
      this.logger.warn('Failed to parse hub note frontmatter; reseeding body merge only');
      return { data: {}, body: content };
    }
  }
}
