import { Injectable, Logger } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import { CursorChronicleObsidianSyncConfigService } from '../config/cursor-chronicle-obsidian-sync-config.service';
import { emptyManifest, ExportManifest } from './manifest.types';

@Injectable()
export class ManifestService {
  private readonly logger = new Logger(ManifestService.name);

  constructor(private readonly config: CursorChronicleObsidianSyncConfigService) {}

  load(): ExportManifest {
    const path = this.config.manifestPath;
    if (!existsSync(path)) {
      return emptyManifest();
    }
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as ExportManifest;
    } catch (err) {
      this.logger.warn(`Failed to parse manifest, starting fresh: ${err}`);
      return emptyManifest();
    }
  }

  save(manifest: ExportManifest, dryRun: boolean): void {
    const path = this.config.manifestPath;
    if (dryRun) {
      this.logger.log(`[dry-run] save manifest (${Object.keys(manifest.dialogs).length} dialogs)`);
      return;
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }
}
