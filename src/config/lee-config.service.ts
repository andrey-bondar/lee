import { Injectable } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';
import { LeeConfig } from './lee-config.types';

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

  get vaultPath(): string {
    return this.config.vault_path;
  }

  get exportRoot(): string {
    return join(this.config.vault_path, this.config.export_dir);
  }

  get exportDirRel(): string {
    return this.config.export_dir.replace(/\\/g, '/');
  }

  get projectsDirRel(): string {
    return this.config.projects_dir ?? 'Projects';
  }

  get chatsDirRel(): string {
    return this.config.chats_dir ?? 'Chats';
  }

  get projectsRoot(): string {
    return join(this.exportRoot, this.projectsDirRel);
  }

  get chatsRoot(): string {
    return join(this.exportRoot, this.chatsDirRel);
  }

  get calendarRoot(): string {
    return join(this.config.vault_path, this.config.calendar_dir);
  }

  get manifestPath(): string {
    return join(this.exportRoot, this.config.manifest_file);
  }

  get verbosity(): number {
    return this.config.verbosity ?? 2;
  }

  get timezone(): string {
    return this.config.timezone ?? 'Europe/Kyiv';
  }

  get tags(): string[] {
    return this.config.tags ?? ['cursor', 'cursor-chat'];
  }

  get projectTags(): string[] {
    return this.config.project_tags ?? ['cursor', 'cursor-project'];
  }

  get pythonBin(): string {
    return (
      process.env.CURSOR_CHRONICLE_PYTHON ||
      this.config.cursor_chronicle_python
    );
  }

  get bridgeScript(): string {
    return join(process.cwd(), 'scripts', 'cursor_chronicle_bridge.py');
  }
}
