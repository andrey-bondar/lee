#!/usr/bin/env python3
"""JSON bridge between lee (NestJS) and cursor-chronicle."""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime
from typing import Any, Dict, List, Optional, Set, Tuple
from zoneinfo import ZoneInfo

from cursor_chronicle.export_formatters import format_dialog_md
from cursor_chronicle.messages import extract_attached_files
from cursor_chronicle.messages import _extract_thinking_content
from cursor_chronicle.utils import connect_readonly, get_cursor_paths
from cursor_chronicle.viewer import CursorChatViewer


def _parse_date(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    return datetime.strptime(value, "%Y-%m-%d")


def _ms_to_iso(ms: int) -> Optional[str]:
    if not ms:
        return None
    return datetime.fromtimestamp(ms / 1000).isoformat(timespec="seconds")


def _local_day(iso_or_ms: Any, tz: ZoneInfo) -> Optional[str]:
    if iso_or_ms is None:
        return None
    try:
        if isinstance(iso_or_ms, (int, float)):
            dt = datetime.fromtimestamp(iso_or_ms / 1000, tz=tz)
        else:
            text = str(iso_or_ms).replace("Z", "+00:00")
            dt = datetime.fromisoformat(text).astimezone(tz)
        return dt.strftime("%Y-%m-%d")
    except (ValueError, TypeError, OSError):
        return None


def _log(msg: str) -> None:
    print(msg, file=sys.stderr, flush=True)


def cmd_list(args: argparse.Namespace) -> int:
    viewer = CursorChatViewer()
    dialogs = viewer.get_all_dialogs(
        start_date=_parse_date(args.since),
        end_date=_parse_date(args.before),
        project_filter=args.project,
        sort_by="date",
        sort_desc=False,
        use_updated=False,
    )
    payload = [
        {
            "composer_id": d.get("composer_id"),
            "name": d.get("name") or "Untitled",
            "project_name": d.get("project_name") or "Unknown",
            "folder_path": d.get("folder_path") or "",
            "created_at": d.get("created_at") or 0,
            "last_updated": d.get("last_updated") or 0,
            "created_iso": _ms_to_iso(d.get("created_at") or 0),
            "updated_iso": _ms_to_iso(d.get("last_updated") or 0),
        }
        for d in dialogs
        if d.get("composer_id") and d.get("composer_id") != "unknown"
    ]
    json.dump(payload, sys.stdout, ensure_ascii=False)
    sys.stdout.write("\n")
    return 0


def _bubble_to_message(rowid: int, key: str, bubble_data: Dict[str, Any]) -> Dict[str, Any]:
    text = bubble_data.get("text", "").strip()
    bubble_type = bubble_data.get("type")
    tool_data = bubble_data.get("toolFormerData")
    thinking_data = bubble_data.get("thinking")

    message: Dict[str, Any] = {
        "text": text,
        "type": bubble_type,
        "bubble_id": bubble_data.get("bubbleId", ""),
        "key": key,
        "rowid": rowid,
        "tool_data": tool_data,
        "attached_files": extract_attached_files(bubble_data),
        "is_thought": False,
        "thinking_duration": 0,
        "thinking_content": "",
        "token_count": bubble_data.get("tokenCount", {}),
        "usage_uuid": bubble_data.get("usageUuid"),
        "server_bubble_id": bubble_data.get("serverBubbleId"),
        "is_agentic": bubble_data.get("isAgentic", False),
        "capabilities_ran": bubble_data.get("capabilitiesRan", {}),
        "unified_mode": bubble_data.get("unifiedMode"),
        "use_web": bubble_data.get("useWeb", False),
        "is_refunded": bubble_data.get("isRefunded", False),
        "created_at": bubble_data.get("createdAt"),
    }

    if bubble_type == 2 and not text:
        is_thought_bubble = (
            bubble_data.get("isThought")
            or bubble_data.get("thinking")
            or bubble_data.get("thinkingDurationMs")
            or thinking_data
        )
        if is_thought_bubble:
            message["is_thought"] = True
            message["thinking_duration"] = bubble_data.get("thinkingDurationMs", 0)
            message["thinking_content"] = _extract_thinking_content(thinking_data)

    return message


def _load_messages_and_days(
    composer_id: str, created_at: int, last_updated: int, tz: ZoneInfo
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """Single DB pass: messages for formatting + activity days from bubble createdAt."""
    _, _, db_path = get_cursor_paths()
    if not db_path.exists():
        raise FileNotFoundError(f"Global database not found: {db_path}")

    days: Set[str] = set()
    messages: List[Dict[str, Any]] = []

    with connect_readonly(db_path) as conn:
        cursor = conn.cursor()
        cursor.execute(
            """SELECT value FROM cursorDiskKV
            WHERE key = ? AND LENGTH(value) > 100""",
            (f"composerData:{composer_id}",),
        )
        composer_result = cursor.fetchone()
        ordered_bubble_ids: List[str] = []
        if composer_result:
            try:
                composer_data = json.loads(composer_result[0])
                if "fullConversationHeadersOnly" in composer_data:
                    ordered_bubble_ids = [
                        bubble["bubbleId"]
                        for bubble in composer_data["fullConversationHeadersOnly"]
                    ]
            except json.JSONDecodeError:
                pass

        if not ordered_bubble_ids:
            cursor.execute(
                """SELECT rowid, key, value FROM cursorDiskKV
                WHERE key LIKE ? AND LENGTH(value) > 100
                ORDER BY rowid""",
                (f"bubbleId:{composer_id}:%",),
            )
            results = cursor.fetchall()
        else:
            results = []
            for bubble_id in ordered_bubble_ids:
                cursor.execute(
                    """SELECT rowid, key, value FROM cursorDiskKV
                    WHERE key = ? AND LENGTH(value) > 100""",
                    (f"bubbleId:{composer_id}:{bubble_id}",),
                )
                result = cursor.fetchone()
                if result:
                    results.append(result)

    for rowid, key, value in results:
        try:
            bubble_data = json.loads(value)
        except json.JSONDecodeError:
            continue
        day = _local_day(bubble_data.get("createdAt"), tz)
        if day:
            days.add(day)
        messages.append(_bubble_to_message(rowid, key, bubble_data))

    if not days:
        for ms in (created_at, last_updated):
            day = _local_day(ms, tz)
            if day:
                days.add(day)

    return messages, sorted(days)


def _export_one(
    composer_id: str,
    dialog: Optional[Dict[str, Any]],
    verbosity: int,
    tz: ZoneInfo,
) -> Dict[str, Any]:
    if dialog is None:
        return {"composer_id": composer_id, "error": "dialog_meta_missing"}

    name = dialog.get("name") or "Untitled"
    project_name = dialog.get("project_name") or "Unknown"
    created_at = int(dialog.get("created_at") or 0)
    last_updated = int(dialog.get("last_updated") or 0)

    try:
        messages, activity_days = _load_messages_and_days(
            composer_id, created_at, last_updated, tz
        )
    except Exception as exc:  # noqa: BLE001
        return {"composer_id": composer_id, "error": str(exc)}

    if not messages:
        return {
            "composer_id": composer_id,
            "skipped": True,
            "reason": "empty",
            "name": name,
            "project_name": project_name,
            "created_at": created_at,
            "last_updated": last_updated,
        }

    markdown = format_dialog_md(
        messages=messages,
        dialog_name=name,
        project_name=project_name,
        created_at=created_at,
        last_updated=last_updated,
        verbosity=verbosity,
    )

    return {
        "composer_id": composer_id,
        "name": name,
        "project_name": project_name,
        "created_at": created_at,
        "last_updated": last_updated,
        "created_iso": _ms_to_iso(created_at),
        "updated_iso": _ms_to_iso(last_updated),
        "message_count": len(messages),
        "activity_days": activity_days,
        "markdown": markdown,
    }


def cmd_export(args: argparse.Namespace) -> int:
    tz = ZoneInfo(args.timezone)

    by_id: Dict[str, Dict[str, Any]] = {}
    if args.meta_file:
        with open(args.meta_file, encoding="utf-8") as f:
            by_id = json.load(f)
    else:
        # Slow fallback — prefer --meta-file from Nest
        _log("WARN: no --meta-file; re-listing all dialogs (slow)")
        viewer = CursorChatViewer()
        by_id = {
            d["composer_id"]: d
            for d in viewer.get_all_dialogs(
                start_date=_parse_date(args.since),
                end_date=_parse_date(args.before),
                project_filter=args.project,
            )
            if d.get("composer_id")
        }

    ids: List[str] = []
    if args.ids:
        ids = [x.strip() for x in args.ids.split(",") if x.strip()]
    elif args.ids_file:
        with open(args.ids_file, encoding="utf-8") as f:
            ids = [line.strip() for line in f if line.strip()]
    else:
        print("Provide --ids or --ids-file", file=sys.stderr)
        return 2

    total = len(ids)
    for idx, composer_id in enumerate(ids, 1):
        started = time.monotonic()
        meta = by_id.get(composer_id)
        title = (meta or {}).get("name") or composer_id[:8]
        _log(f"PROGRESS {idx}/{total} start {title}")
        result = _export_one(composer_id, meta, args.verbosity, tz)
        elapsed = time.monotonic() - started
        status = (
            "error"
            if result.get("error")
            else "skipped"
            if result.get("skipped")
            else "ok"
        )
        _log(f"PROGRESS {idx}/{total} {status} {elapsed:.1f}s {title}")
        sys.stdout.write(json.dumps(result, ensure_ascii=False) + "\n")
        sys.stdout.flush()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="cursor-chronicle JSON bridge for lee")
    sub = parser.add_subparsers(dest="command", required=True)

    list_p = sub.add_parser("list", help="List dialogs as JSON")
    list_p.add_argument("--project")
    list_p.add_argument("--since")
    list_p.add_argument("--before")
    list_p.set_defaults(func=cmd_list)

    export_p = sub.add_parser("export", help="Export dialogs as NDJSON")
    export_p.add_argument("--ids", help="Comma-separated composer IDs")
    export_p.add_argument("--ids-file", help="File with one composer ID per line")
    export_p.add_argument(
        "--meta-file",
        help="JSON map composer_id -> dialog metadata (avoids re-listing)",
    )
    export_p.add_argument("--project")
    export_p.add_argument("--since")
    export_p.add_argument("--before")
    export_p.add_argument("--verbosity", type=int, default=2)
    export_p.add_argument("--timezone", default="Europe/Kyiv")
    export_p.set_defaults(func=cmd_export)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
