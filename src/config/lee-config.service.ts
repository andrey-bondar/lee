import { Injectable } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';
import {
  CursorChronicleObsidianSyncConfig,
  LeeConfig,
} from './lee-config.types';

@Injectable()
export class LeeConfigService {
  private readonly config: LeeConfig;

  constructor() {
    const path = process.env.LEE_CONFIG ?? join(process.cwd(), 'config.yaml');
    this.config = parseYaml(readFileSync(path, 'utf8')) as LeeConfig;
  }

  get raw(): LeeConfig {
    return this.config;
  }

  getCursorChronicleObsidianSync(): CursorChronicleObsidianSyncConfig {
    const section = this.config.modules?.cursor_chronicle_obsidian_sync;
    if (!section) {
      throw new Error(
        'Missing config modules.cursor_chronicle_obsidian_sync in config.yaml',
      );
    }
    return section;
  }
}
