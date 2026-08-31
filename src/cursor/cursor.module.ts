import { Module } from '@nestjs/common';
import { ObsidianModule } from '../obsidian/obsidian.module';
import { SyncModule } from '../sync/sync.module';
import { CursorChronicleAdapter } from './cursor-chronicle.adapter';
import { CursorSyncService } from './cursor-sync.service';

@Module({
  imports: [ObsidianModule, SyncModule],
  providers: [CursorChronicleAdapter, CursorSyncService],
  exports: [CursorSyncService, CursorChronicleAdapter],
})
export class CursorModule {}
