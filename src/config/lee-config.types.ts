export type CursorChronicleObsidianSyncConfig = {
  vault_path: string;
  export_dir: string;
  projects_dir: string;
  chats_dir: string;
  calendar_dir: string;
  manifest_file: string;
  verbosity: number;
  timezone: string;
  tags: string[];
  project_tags: string[];
  cursor_chronicle_python: string;
};

export type LeeConfig = {
  modules: {
    cursor_chronicle_obsidian_sync: CursorChronicleObsidianSyncConfig;
  };
};
