import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module';
import { CursorModule } from './cursor/cursor.module';
import { ObsidianModule } from './obsidian/obsidian.module';
import { SyncModule } from './sync/sync.module';

@Module({
  imports: [ConfigModule, ObsidianModule, CursorModule, SyncModule],
})
export class AppModule {}
