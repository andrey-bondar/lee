/** Filename / path helpers for Cursor → Obsidian export. */

export function sanitizeFilename(name: string, maxLength = 80): string {
  if (!name?.trim()) {
    return 'Untitled';
  }
  let sanitized = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.\s]+|[_.\s]+$/g, '');
  if (!sanitized) {
    return 'Untitled';
  }
  if (sanitized.length > maxLength) {
    sanitized = sanitized.slice(0, maxLength).replace(/_+$/, '');
  }
  return sanitized;
}

/** Note filename stem for Obsidian UI (keeps spaces; strips path-illegal chars). */
export function sanitizeNoteTitle(name: string, maxLength = 120): string {
  if (!name?.trim()) {
    return 'Untitled';
  }
  let sanitized = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!sanitized) {
    return 'Untitled';
  }
  if (sanitized.length > maxLength) {
    sanitized = sanitized.slice(0, maxLength).trim();
  }
  return sanitized;
}

export function sanitizeProjectName(name: string): string {
  if (!name?.trim()) {
    return 'Unknown_Project';
  }
  let sanitized = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.\s]+|[_.\s]+$/g, '');
  return sanitized || 'Unknown_Project';
}

export function localYearMonth(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatLocalStamp(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${day}_${h}-${mi}`;
}

/** Folder slug: YYYY-MM-DD_HH-MM_Title (no .md) */
export function buildChatSlug(createdAtMs: number, dialogName: string): string {
  const datePrefix = createdAtMs
    ? formatLocalStamp(createdAtMs)
    : '0000-00-00_00-00';
  return `${datePrefix}_${sanitizeFilename(dialogName)}`;
}

/**
 * Relative to export_dir (Wiki/Cursor):
 * Chats/2026-08/2026-08-26_22-02_Title
 */
export function buildChatDirRel(
  chatsDir: string,
  createdAtMs: number,
  dialogName: string,
): string {
  const ym = createdAtMs ? localYearMonth(createdAtMs) : '0000-00';
  const slug = buildChatSlug(createdAtMs, dialogName);
  return `${chatsDir}/${ym}/${slug}`.replace(/\\/g, '/');
}

/** Hub note: Chats/.../slug/{Title}.md — filename = chat title for Backlinks UI */
export function chatMdRel(chatDirRel: string, dialogName: string): string {
  return `${chatDirRel}/${sanitizeNoteTitle(dialogName)}.md`.replace(/\\/g, '/');
}

export function transcriptMdRel(chatDirRel: string): string {
  return `${chatDirRel}/transcript.md`.replace(/\\/g, '/');
}

/** Relative to export_dir: Projects/lee.md */
export function projectNoteRel(projectsDir: string, projectName: string): string {
  return `${projectsDir}/${sanitizeProjectName(projectName)}.md`.replace(
    /\\/g,
    '/',
  );
}

/** Vault wikilink path: Wiki/Cursor/Projects/lee */
export function projectWikilink(
  exportDir: string,
  projectsDir: string,
  projectName: string,
): string {
  const rel = projectNoteRel(projectsDir, projectName).replace(/\.md$/, '');
  return `[[${exportDir}/${rel}]]`;
}

/** Vault wikilink path to hub note (no .md) */
export function chatWikilinkPath(
  exportDir: string,
  chatMdRelPath: string,
): string {
  return `${exportDir}/${chatMdRelPath.replace(/\.md$/, '')}`.replace(/\\/g, '/');
}

export function toWikilinkDay(day: string): string {
  return `[[${day}]]`;
}

export function dayFromWikilink(link: string): string {
  return link.replace(/^\[\[|\]\]$/g, '');
}
