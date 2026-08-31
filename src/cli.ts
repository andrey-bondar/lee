import { NestFactory } from '@nestjs/core';
import { Command } from 'commander';
import { AppModule } from './app.module';
import { CursorSyncService } from './modules/cursor-chronicle-obsidian-sync/cursor/cursor-sync.service';

async function bootstrap() {
  const program = new Command();
  program
    .name('lee')
    .description('Lee AI-assistant enrichment CLI')
    .version('0.1.0');

  program
    .command('sync:cursor')
    .description(
      'cursor-chronicle-obsidian-sync: export Cursor chats into the Obsidian vault',
    )
    .option('--dry-run', 'List/export without writing files', false)
    .option('--force-all', 'Re-export all matching dialogs', false)
    .option(
      '--cursor-project <name>',
      'Filter by Cursor project name (partial match)',
    )
    .option('--since <YYYY-MM-DD>', 'Only dialogs created on/after this date')
    .option('--before <YYYY-MM-DD>', 'Only dialogs created on/before this date')
    .option(
      '--batch-size <n>',
      'Dialogs per chronicle export batch',
      (v) => parseInt(v, 10),
      50,
    )
    .action(async (opts) => {
      const app = await NestFactory.createApplicationContext(AppModule, {
        logger: ['log', 'error', 'warn'],
      });
      try {
        const sync = app.get(CursorSyncService);
        await sync.sync({
          dryRun: Boolean(opts.dryRun),
          forceAll: Boolean(opts.forceAll),
          project: opts.cursorProject,
          since: opts.since,
          before: opts.before,
          batchSize: opts.batchSize,
        });
      } finally {
        await app.close();
      }
    });

  await program.parseAsync(process.argv);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
