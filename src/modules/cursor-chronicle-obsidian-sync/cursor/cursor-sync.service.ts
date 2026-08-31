import { Injectable, Logger } from '@nestjs/common';
import { CursorChronicleObsidianSyncConfigService } from '../config/cursor-chronicle-obsidian-sync-config.service';
import { CursorChronicleAdapter } from './cursor-chronicle.adapter';
import { CursorDialog, CursorExportResult } from './cursor.types';
import { ChatFolderService } from '../obsidian/chat-folder.service';
import { IndexService } from '../obsidian/index.service';
import { NoteWriterService } from '../obsidian/note-writer.service';
import { ProjectNotesService } from '../obsidian/project-notes.service';
import { ManifestService } from '../sync/manifest.service';
import { ExportManifest, ManifestDialogEntry } from '../sync/manifest.types';
import {
  buildChatDirRel,
  chatMdRel,
  projectWikilink,
  toWikilinkDay,
  transcriptMdRel,
} from '../obsidian/path.util';

export type SyncCursorOptions = {
  dryRun?: boolean;
  forceAll?: boolean;
  project?: string;
  since?: string;
  before?: string;
  batchSize?: number;
};

@Injectable()
export class CursorSyncService {
  private readonly logger = new Logger(CursorSyncService.name);

  constructor(
    private readonly config: CursorChronicleObsidianSyncConfigService,
    private readonly chronicle: CursorChronicleAdapter,
    private readonly manifestService: ManifestService,
    private readonly notes: NoteWriterService,
    private readonly projects: ProjectNotesService,
    private readonly chatFolders: ChatFolderService,
    private readonly index: IndexService,
  ) {}

  async sync(options: SyncCursorOptions = {}): Promise<void> {
    const dryRun = Boolean(options.dryRun);
    const forceAll = Boolean(options.forceAll);

    this.logger.log('Listing Cursor dialogs…');
    const dialogs = await this.chronicle.listDialogs({
      project: options.project,
      since: options.since,
      before: options.before,
    });
    this.logger.log(`Found ${dialogs.length} dialogs`);

    const manifest = this.manifestService.load();
    const toExport = dialogs.filter((d) =>
      this.shouldExport(d, manifest, forceAll),
    );

    this.logger.log(
      `${toExport.length} dialog(s) to export` +
        (dryRun ? ' [dry-run]' : '') +
        (forceAll ? ' [force]' : ''),
    );

    if (toExport.length === 0 && !forceAll) {
      this.refreshIndex(manifest, dryRun);
      this.manifestService.save(
        { ...manifest, last_sync: new Date().toISOString() },
        dryRun,
      );
      this.logger.log('Done. exported=0 skipped=0 errors=0');
      return;
    }

    let exported = 0;
    let skipped = 0;
    let errors = 0;
    const batchSize = options.batchSize ?? 10;
    const checkpointEvery = 25;

    for (let i = 0; i < toExport.length; i += batchSize) {
      const batch = toExport.slice(i, i + batchSize);
      const batchEnd = Math.min(i + batchSize, toExport.length);
      this.logger.log(
        `Exporting batch ${i + 1}–${batchEnd} of ${toExport.length}`,
      );

      const byId = new Map(batch.map((d) => [d.composer_id, d]));
      await this.chronicle.exportDialogsStreaming(
        batch,
        { verbosity: this.config.verbosity },
        async (result) => {
          const dialog = byId.get(result.composer_id);
          if (!dialog) {
            return;
          }
          try {
            const status = this.applyExport(dialog, result, manifest, dryRun);
            if (status === 'exported') {
              exported += 1;
            } else if (status === 'skipped') {
              skipped += 1;
            } else {
              errors += 1;
            }
          } catch (err) {
            errors += 1;
            this.logger.error(
              `Failed ${result.composer_id}: ${(err as Error).message}`,
            );
          }

          const done = exported + skipped + errors;
          if (!dryRun && done > 0 && done % checkpointEvery === 0) {
            manifest.last_sync = new Date().toISOString();
            this.manifestService.save(manifest, false);
            this.logger.log(
              `Checkpoint saved (exported=${exported} skipped=${skipped} errors=${errors})`,
            );
          }
        },
      );
    }

    const lastSync = new Date().toISOString();
    manifest.last_sync = lastSync;
    this.refreshIndex(manifest, dryRun);
    this.manifestService.save(manifest, dryRun);

    this.logger.log(
      `Done. exported=${exported} skipped=${skipped} errors=${errors}`,
    );
  }

  private shouldExport(
    dialog: CursorDialog,
    manifest: ExportManifest,
    forceAll: boolean,
  ): boolean {
    if (forceAll) {
      return true;
    }
    const prev = manifest.dialogs[dialog.composer_id];
    if (!prev) {
      return true;
    }
    return dialog.last_updated > prev.last_updated;
  }

  private applyExport(
    dialog: CursorDialog,
    result: CursorExportResult,
    manifest: ExportManifest,
    dryRun: boolean,
  ): 'exported' | 'skipped' | 'error' {
    if (result.error) {
      this.logger.warn(`${dialog.composer_id}: ${result.error}`);
      return 'error';
    }

    const createdAt = result.created_at ?? dialog.created_at;
    const lastUpdated = result.last_updated ?? dialog.last_updated;
    const title = result.name ?? dialog.name;
    const projectName = result.project_name ?? dialog.project_name;

    // Remember empty/skipped dialogs so incremental sync does not re-fetch them
    if (result.skipped || !result.markdown) {
      manifest.dialogs[dialog.composer_id] = {
        last_updated: lastUpdated,
        relative_path: '',
        chat_dir: '',
        title,
        project: projectName,
        project_name: projectName,
        calendar_days: [],
        created_at: createdAt,
      };
      return 'skipped';
    }

    this.projects.ensureExists(projectName, dialog.folder_path, dryRun);

    const chatDirRel = buildChatDirRel(
      this.config.chatsDirRel,
      createdAt,
      title,
    );
    const chatMdPath = chatMdRel(chatDirRel, title);
    const transcriptPath = transcriptMdRel(chatDirRel);
    const projLink = projectWikilink(
      this.config.exportDirRel,
      this.config.projectsDirRel,
      projectName,
    );

    const prev = manifest.dialogs[dialog.composer_id];
    const prevDays = prev?.calendar_days ?? [];
    const activityDays = this.mergeDays(
      prevDays,
      result.activity_days ?? [],
      createdAt,
      lastUpdated,
    );

    const primaryDay =
      this.dayFromMs(createdAt) ||
      activityDays[0] ||
      new Date().toISOString().slice(0, 10);
    const calendarDaysWiki = activityDays.map(toWikilinkDay);

    if (prev?.chat_dir && prev.chat_dir !== chatDirRel) {
      const abs = this.notes.exportAbsolute(prev.chat_dir);
      this.notes.deletePath(abs, dryRun);
      this.notes.removeEmptyParents(abs, this.config.exportRoot, dryRun);
    }

    this.chatFolders.writeTranscript(
      transcriptPath,
      result.markdown,
      projLink,
      dryRun,
    );

    this.chatFolders.upsertChatMd(
      chatMdPath,
      {
        title,
        cursor_id: dialog.composer_id,
        project: projLink,
        created: result.created_iso || this.isoFromMs(createdAt),
        updated: result.updated_iso || this.isoFromMs(lastUpdated),
        calendar: toWikilinkDay(primaryDay),
        calendar_days: calendarDaysWiki,
        tags: this.config.tags,
        source: 'cursor',
      },
      dryRun,
    );

    const entry: ManifestDialogEntry = {
      last_updated: lastUpdated,
      relative_path: chatMdPath,
      chat_dir: chatDirRel,
      title,
      project: projectName,
      project_name: projectName,
      calendar_days: activityDays,
      created_at: createdAt,
    };
    manifest.dialogs[dialog.composer_id] = entry;
    return 'exported';
  }

  private mergeDays(
    previous: string[],
    fromMessages: string[],
    createdAt: number,
    lastUpdated: number,
  ): string[] {
    const set = new Set<string>([...previous, ...fromMessages]);
    const c = this.dayFromMs(createdAt);
    const u = this.dayFromMs(lastUpdated);
    if (c) {
      set.add(c);
    }
    if (u) {
      set.add(u);
    }
    return [...set].sort();
  }

  private dayFromMs(ms: number): string | null {
    if (!ms) {
      return null;
    }
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private isoFromMs(ms: number): string {
    if (!ms) {
      return new Date().toISOString();
    }
    return new Date(ms).toISOString();
  }

  private refreshIndex(manifest: ExportManifest, dryRun: boolean): void {
    const entries = Object.entries(manifest.dialogs).map(([cursorId, e]) => ({
      cursorId,
      title: e.title,
      project: e.project_name || e.project,
      relativePath: e.relative_path,
      updatedAt: e.last_updated,
      createdAt: e.created_at,
    }));
    this.index.writeIndex(
      entries,
      manifest.last_sync || new Date().toISOString(),
      dryRun,
    );
  }
}
