import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module';
import { CursorChronicleObsidianSyncModule } from './modules/cursor-chronicle-obsidian-sync/cursor-chronicle-obsidian-sync.module';

@Module({
  imports: [ConfigModule, CursorChronicleObsidianSyncModule],
})
export class AppModule {}
