export type CursorDialog = {
  composer_id: string;
  name: string;
  project_name: string;
  folder_path: string;
  created_at: number;
  last_updated: number;
  created_iso?: string | null;
  updated_iso?: string | null;
};

export type CursorExportResult = {
  composer_id: string;
  name?: string;
  project_name?: string;
  created_at?: number;
  last_updated?: number;
  created_iso?: string | null;
  updated_iso?: string | null;
  message_count?: number;
  activity_days?: string[];
  markdown?: string;
  skipped?: boolean;
  reason?: string;
  error?: string;
};
