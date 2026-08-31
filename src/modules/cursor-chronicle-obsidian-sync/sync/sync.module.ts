import { Module } from '@nestjs/common';
import { CursorChronicleObsidianSyncConfigModule } from '../config/cursor-chronicle-obsidian-sync-config.module';
import { ManifestService } from './manifest.service';

@Module({
  imports: [CursorChronicleObsidianSyncConfigModule],
  providers: [ManifestService],
  exports: [ManifestService],
})
export class SyncModule {}
