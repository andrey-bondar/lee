import { Injectable } from '@nestjs/common';
import { join } from 'path';
import { CursorChronicleObsidianSyncConfigService } from '../config/cursor-chronicle-obsidian-sync-config.service';
import { NoteWriterService } from './note-writer.service';
import { chatWikilinkPath, projectWikilink } from './path.util';

export type IndexEntry = {
  cursorId: string;
  title: string;
  project: string;
  /** Relative path to hub note under export_dir */
  relativePath: string;
  updatedAt: number;
  createdAt: number;
};

@Injectable()
export class IndexService {
  constructor(
    private readonly config: CursorChronicleObsidianSyncConfigService,
    private readonly notes: NoteWriterService,
  ) {}

  writeIndex(
    entries: IndexEntry[],
    lastSyncIso: string,
    dryRun: boolean,
  ): void {
    const byProject = new Map<string, number>();
    for (const e of entries) {
      byProject.set(e.project, (byProject.get(e.project) || 0) + 1);
    }
    const topProjects = [...byProject.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20);

    const recent = [...entries]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 20);

    const lines: string[] = [
      '# Cursor chats',
      '',
      `- Total: ${entries.length}`,
      `- Last sync: ${lastSyncIso}`,
      '',
      '## Recently updated',
      '',
    ];

    if (recent.length === 0) {
      lines.push('_No chats exported yet._', '');
    } else {
      for (const e of recent) {
        const link = chatWikilinkPath(this.config.exportDirRel, e.relativePath);
        lines.push(
          `- [[${link}|${e.title}]] — ${projectWikilink(this.config.exportDirRel, this.config.projectsDirRel, e.project)}`,
        );
      }
      lines.push('');
    }

    lines.push('## By project', '');
    for (const [project, count] of topProjects) {
      const projLink = projectWikilink(
        this.config.exportDirRel,
        this.config.projectsDirRel,
        project,
      );
      lines.push(`- ${projLink}: ${count}`);
    }
    lines.push('');

    const path = join(this.config.exportRoot, 'Index.md');
    this.notes.writeFile(path, lines.join('\n'), dryRun);
  }
}
