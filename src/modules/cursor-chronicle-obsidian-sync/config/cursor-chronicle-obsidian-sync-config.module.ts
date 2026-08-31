import { Module } from '@nestjs/common';
import { CursorChronicleObsidianSyncConfigService } from './cursor-chronicle-obsidian-sync-config.service';

@Module({
  providers: [CursorChronicleObsidianSyncConfigService],
  exports: [CursorChronicleObsidianSyncConfigService],
})
export class CursorChronicleObsidianSyncConfigModule {}
