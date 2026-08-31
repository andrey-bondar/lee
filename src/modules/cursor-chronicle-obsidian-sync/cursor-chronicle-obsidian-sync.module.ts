import { Module } from '@nestjs/common';
import { CursorChronicleObsidianSyncConfigModule } from './config/cursor-chronicle-obsidian-sync-config.module';
import { CursorModule } from './cursor/cursor.module';

@Module({
  imports: [CursorChronicleObsidianSyncConfigModule, CursorModule],
  exports: [CursorModule, CursorChronicleObsidianSyncConfigModule],
})
export class CursorChronicleObsidianSyncModule {}
