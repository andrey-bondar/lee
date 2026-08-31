import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'child_process';
import { createInterface } from 'readline';
import { writeFileSync, unlinkSync, mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { CursorChronicleObsidianSyncConfigService } from '../config/cursor-chronicle-obsidian-sync-config.service';
import { CursorDialog, CursorExportResult } from './cursor.types';

export type ListDialogOptions = {
  project?: string;
  since?: string;
  before?: string;
};

@Injectable()
export class CursorChronicleAdapter {
  private readonly logger = new Logger(CursorChronicleAdapter.name);

  constructor(private readonly config: CursorChronicleObsidianSyncConfigService) {}

  async listDialogs(options: ListDialogOptions = {}): Promise<CursorDialog[]> {
    const args = ['list'];
    if (options.project) {
      args.push('--project', options.project);
    }
    if (options.since) {
      args.push('--since', options.since);
    }
    if (options.before) {
      args.push('--before', options.before);
    }
    const stdout = await this.runBridge(args);
    return JSON.parse(stdout) as CursorDialog[];
  }

  /**
   * Stream exports one dialog at a time; call onResult as each NDJSON line arrives.
   */
  async exportDialogsStreaming(
    dialogs: CursorDialog[],
    options: { verbosity?: number } = {},
    onResult: (result: CursorExportResult) => void | Promise<void>,
  ): Promise<void> {
    if (dialogs.length === 0) {
      return;
    }

    const dir = mkdtempSync(join(tmpdir(), 'lee-cursor-'));
    const idsFile = join(dir, 'ids.txt');
    const metaFile = join(dir, 'meta.json');

    const meta: Record<string, CursorDialog> = {};
    for (const d of dialogs) {
      meta[d.composer_id] = d;
    }
    writeFileSync(idsFile, dialogs.map((d) => d.composer_id).join('\n'), 'utf8');
    writeFileSync(metaFile, JSON.stringify(meta), 'utf8');

    try {
      const args = [
        'export',
        '--ids-file',
        idsFile,
        '--meta-file',
        metaFile,
        '--verbosity',
        String(options.verbosity ?? this.config.verbosity),
        '--timezone',
        this.config.timezone,
      ];
      await this.runBridgeNdjsonStreaming(args, async (line) => {
        const result = JSON.parse(line) as CursorExportResult;
        await onResult(result);
      });
    } finally {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  }

  private runBridge(args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.config.pythonBin, [this.config.bridgeScript, ...args], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code !== 0) {
          reject(
            new Error(
              `cursor bridge failed (exit ${code}): ${stderr || stdout}`,
            ),
          );
          return;
        }
        resolve(stdout);
      });
    });
  }

  private runBridgeNdjsonStreaming(
    args: string[],
    onLine: (line: string) => void | Promise<void>,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.config.pythonBin, [this.config.bridgeScript, ...args], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stderr = '';
      let chain: Promise<void> = Promise.resolve();
      let failed = false;

      const rl = createInterface({ input: child.stdout });
      rl.on('line', (line) => {
        if (!line.trim()) {
          return;
        }
        chain = chain.then(() => onLine(line)).catch((err) => {
          failed = true;
          child.kill('SIGTERM');
          reject(err);
        });
      });

      child.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        stderr += text;
        for (const part of text.split('\n')) {
          const trimmed = part.trim();
          if (trimmed.startsWith('PROGRESS ')) {
            this.logger.log(trimmed.slice('PROGRESS '.length));
          } else if (trimmed.startsWith('WARN:')) {
            this.logger.warn(trimmed);
          }
        }
      });

      child.on('error', reject);
      child.on('close', (code) => {
        chain
          .then(() => {
            if (failed) {
              return;
            }
            if (code !== 0) {
              reject(
                new Error(`cursor bridge failed (exit ${code}): ${stderr}`),
              );
              return;
            }
            resolve();
          })
          .catch(reject);
      });
    });
  }
}
