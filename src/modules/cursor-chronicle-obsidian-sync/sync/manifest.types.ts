export type ManifestDialogEntry = {
  last_updated: number;
  /** Relative path to hub note (.md) under Wiki/Cursor */
  relative_path: string;
  /** Chat folder relative path (parent of hub note) */
  chat_dir?: string;
  title: string;
  project: string;
  project_name?: string;
  calendar_days: string[];
  created_at: number;
};

export type ExportManifest = {
  version: 1;
  last_sync: string | null;
  dialogs: Record<string, ManifestDialogEntry>;
};

export const emptyManifest = (): ExportManifest => ({
  version: 1,
  last_sync: null,
  dialogs: {},
});
