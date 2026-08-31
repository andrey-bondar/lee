import { Injectable, Logger } from '@nestjs/common';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'fs';
import { dirname, join } from 'path';
import { CursorChronicleObsidianSyncConfigService } from '../config/cursor-chronicle-obsidian-sync-config.service';

@Injectable()
export class NoteWriterService {
  private readonly logger = new Logger(NoteWriterService.name);

  constructor(private readonly config: CursorChronicleObsidianSyncConfigService) {}

  writeFile(absolutePath: string, content: string, dryRun: boolean): void {
    if (dryRun) {
      this.logger.log(`[dry-run] write ${absolutePath}`);
      return;
    }
    mkdirSync(dirname(absolutePath), { recursive: true });
    const tmp = `${absolutePath}.tmp`;
    writeFileSync(tmp, content, 'utf8');
    renameSync(tmp, absolutePath);
  }

  deleteFile(absolutePath: string, dryRun: boolean): void {
    if (!existsSync(absolutePath)) {
      return;
    }
    if (dryRun) {
      this.logger.log(`[dry-run] delete ${absolutePath}`);
      return;
    }
    unlinkSync(absolutePath);
  }

  /** Delete a chat folder (or file). */
  deletePath(absolutePath: string, dryRun: boolean): void {
    if (!existsSync(absolutePath)) {
      return;
    }
    if (dryRun) {
      this.logger.log(`[dry-run] delete ${absolutePath}`);
      return;
    }
    rmSync(absolutePath, { recursive: true, force: true });
  }

  /** Remove empty parent directories up to (but not including) stopDir. */
  removeEmptyParents(
    startPath: string,
    stopDir: string,
    dryRun: boolean,
  ): void {
    if (dryRun) {
      return;
    }
    let current = dirname(startPath);
    const stop = stopDir.replace(/\/$/, '');
    while (current && current !== stop && current.startsWith(stop)) {
      if (!existsSync(current)) {
        current = dirname(current);
        continue;
      }
      try {
        const entries = readdirSync(current);
        if (entries.length > 0) {
          break;
        }
        rmdirSync(current);
      } catch {
        break;
      }
      current = dirname(current);
    }
  }

  readFile(absolutePath: string): string | null {
    if (!existsSync(absolutePath)) {
      return null;
    }
    return readFileSync(absolutePath, 'utf8');
  }

  exportAbsolute(relativePath: string): string {
    return join(this.config.exportRoot, relativePath);
  }

  calendarAbsolute(day: string): string {
    return join(this.config.calendarRoot, `${day}.md`);
  }
}
