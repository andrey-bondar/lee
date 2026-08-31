import { Injectable, Logger } from '@nestjs/common';
import { stringify } from 'yaml';
import { CursorChronicleObsidianSyncConfigService } from '../config/cursor-chronicle-obsidian-sync-config.service';
import { NoteWriterService } from './note-writer.service';
import { projectNoteRel, sanitizeProjectName } from './path.util';

@Injectable()
export class ProjectNotesService {
  private readonly logger = new Logger(ProjectNotesService.name);

  constructor(
    private readonly config: CursorChronicleObsidianSyncConfigService,
    private readonly notes: NoteWriterService,
  ) {}

  /**
   * Create Project note once. Never overwrite an existing file.
   */
  ensureExists(
    projectName: string,
    folderPath: string | undefined,
    dryRun: boolean,
  ): string {
    const rel = projectNoteRel(this.config.projectsDirRel, projectName);
    const abs = this.notes.exportAbsolute(rel);
    if (this.notes.readFile(abs) !== null) {
      return rel;
    }

    const title = projectName?.trim() || 'Unknown';
    const frontmatter: Record<string, unknown> = {
      title,
      cursor_project: title,
      tags: this.config.projectTags,
      source: 'cursor',
    };
    if (folderPath) {
      frontmatter.folder_path = folderPath;
    }

    const doc =
      `---\n${stringify(frontmatter, { lineWidth: 0 }).trimEnd()}\n---\n\n` +
      `## Context\n`;

    this.logger.log(
      dryRun
        ? `[dry-run] create project note ${rel}`
        : `Creating project note ${rel}`,
    );
    this.notes.writeFile(abs, doc, dryRun);
    return rel;
  }

  projectDisplayName(projectName: string): string {
    return sanitizeProjectName(projectName);
  }
}
