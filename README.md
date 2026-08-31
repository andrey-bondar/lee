# lee

Lee is an AI-assistant enrichment service. NestJS CLI modules add capabilities that enrich Lee (knowledge, context, and related tooling).

## Modules

| Module | Purpose | CLI |
|--------|---------|-----|
| [`cursor-chronicle-obsidian-sync`](#cursor-chronicle-obsidian-sync) | Export Cursor chats into Obsidian via [cursor-chronicle](https://pypi.org/) | `sync:cursor` |

## Prerequisites

- Node 20+ (nvm recommended)

Per-module prerequisites are listed under each module section.

## Config

[`config.yaml`](config.yaml) is nested by module. Override the file path with `LEE_CONFIG=/path/to/config.yaml`.

```yaml
modules:
  cursor_chronicle_obsidian_sync:
    # … see module section
```

## Usage

```bash
npm install
npm run sync:cursor -- --help
```

## Adding a Lee module

1. Create `src/modules/<name>/` with a Nest feature module.
2. Add optional `modules.<name>` config (types + accessors).
3. Register the module in [`AppModule`](src/app.module.ts) and add a Commander command in [`cli.ts`](src/cli.ts).

## Build

```bash
npm run build
npm run sync:cursor:prod -- --dry-run
```

---

## cursor-chronicle-obsidian-sync

Incrementally exports Cursor chats into folder-per-chat notes under `Wiki/Cursor`, with Project notes for custom context. Project and Calendar discovery use [Obsidian Backlinks](https://obsidian.md/help/plugins/backlinks).

### Prerequisites

- [`cursor-chronicle`](https://pypi.org/) installed via pipx (Python path in config)

### Config (`modules.cursor_chronicle_obsidian_sync`)

| Key | Purpose |
|-----|---------|
| `vault_path` | Obsidian vault root |
| `export_dir` | `Wiki/Cursor` |
| `projects_dir` | `Projects` (under export_dir) |
| `chats_dir` | `Chats` (under export_dir) |
| `calendar_dir` | Calendar folder (link targets only; not written) |
| `manifest_file` | `.export-manifest.json` under export root |
| `verbosity` | chronicle verbosity (`2` = standard) |
| `timezone` | Activity-day timezone |
| `tags` / `project_tags` | Note frontmatter tags |
| `cursor_chronicle_python` | Absolute path to chronicle’s Python |

Env override for the Python bin: `CURSOR_CHRONICLE_PYTHON`.

### Usage

```bash
npm run sync:cursor -- --help
npm run sync:cursor -- --dry-run
npm run sync:cursor
npm run sync:cursor -- --cursor-project lee --since 2026-08-01
```

Use `--cursor-project` (not `--project`) so TypeScript tooling does not swallow the flag.

Progress logs appear per dialog. Manifest checkpoints every 25 dialogs (safe Ctrl+C resume).

### Vault layout

```
Wiki/Cursor/
  Index.md
  .export-manifest.json
  Projects/
    lee.md                 # create-once; ## Context is yours
  Chats/
    2026-08/
      2026-08-26_22-02_Title/
        {Title}.md         # hub note — filename = chat title (Backlinks-friendly)
        transcript.md      # machine export (always overwritten)
```

### Hub note vs transcript.md

- **Hub note (`{Title}.md`)** — your metadata, `## Description`, `## Notes`. Filename = chat title so Obsidian Backlinks are readable. Sync only refreshes sync-owned frontmatter and `## Links`.
- **`transcript.md`** — full Cursor export; fully replaced each sync.
- Embed: `![[transcript]]` under `## Transcript`.

### Backlinks (no managed lists)

| From hub note | Browse via |
|---------------|------------|
| `project: "[[Wiki/Cursor/Projects/lee]]"` | Project note → Backlinks (shows chat titles) |
| `[[2026-08-26]]` in `calendar_days` / Links | `Calendar/2026-08-26` → Backlinks |

This module does **not** write into Calendar daily notes.

### Projects

Created on first chat export for that project. Never overwritten afterward — put custom context under `## Context`.

### Incremental sync

Manifest keyed by `composer_id`. Re-exports when `last_updated` is newer (or `--force-all`). Title changes replace the chat folder path.
