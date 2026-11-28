#!/usr/bin/env python3
"""Build assets/js/data.js from the official Glide rankings spreadsheet."""
import hashlib
import json
import re
import sys
import urllib.request
from pathlib import Path

import openpyxl

SHEET_ID = "1F4foCy9LjcNZoK3yJt4uw80lIQl2aX1FjJ54O2_OBa4"
ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "tools" / ".cache" / "sheet.xlsx"
DATES_FILE = ROOT / "tools" / "record_dates.json"
OVERRIDES_FILE = ROOT / "tools" / "time_overrides.json"
PLATFORM_FILE = ROOT / "tools" / "platform_times.json"
OUT = ROOT / "assets" / "js" / "data.js"

TIERS = [
    ("Champion", "#D004D0"),
    ("Elite", "#561AEE"),
    ("Legend", "#4A86E8"),
    ("Master", "#00FFC6"),
    ("Expert", "#8DFF00"),
    ("Pro", "#FFFF00"),
    ("Skilled", "#F2B609"),
    ("Intermediate", "#E64F32"),
    ("Beginner", "#BF0000"),
]
TIER_NAMES = [t for t, _ in TIERS]
MAP_NAMES = ["Cavern", "Kraken", "Yeti", "Dragon", "Temple", "Shrunk",
             "Mobs", "Body", "Canyon", "Excalibur", "Icarus", "Celts"]
FREE_MAPS = ["Cavern", "Temple", "Canyon"]
PLATFORMS = [
    ("xbox", "Xbox", "xbox-ps", "Xbox"),
    ("ps4", "PlayStation", "xbox-ps", "PS4"),
    ("wiiu", "Wii U", "wiiu", "Wii U"),
    ("cemu", "Wii U (Cemu)", "wiiu", None),
]
PACKS = {
    "free": ["Cavern", "Temple", "Canyon"],
    "dlc1": ["Kraken", "Yeti", "Dragon"],
    "dlc2": ["Shrunk", "Mobs", "Body"],
    "dlc3": ["Excalibur", "Icarus", "Celts"],
}
PLACEHOLDERS = {"available", "unknown", "n/a", "-", ""}


def norm(value):
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value)).strip()


def slug(name):
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s or "map"


def to_ms(value):
    """Parse timedelta / 'm:ss.mmm' / 'h:mm:ss.mmm' / numeric seconds into ms."""
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return int(round(float(value) * 1000))
    text = norm(value)
    if not text:
        return None
    parts = text.split(":")
    try:
        if len(parts) == 3:
            h, m, s = parts
            return int(round((int(h) * 3600 + int(m) * 60 + float(s)) * 1000))
        if len(parts) == 2:
            m, s = parts
            return int(round((int(m) * 60 + float(s)) * 1000))
        return int(round(float(text) * 1000))
    except ValueError:
        return None


def split_entry(value):
    """'0:53.151 -   Player' -> (ms, 'Player'); placeholders -> (None, None)."""
    text = norm(value)
    if not text:
        return None, None
    m = re.match(r"^(\d{1,2}:\d{2}(?:\.\d{1,3})?)\s*[-\u2013]\s*(.+)$", text)
    if m:
        return to_ms(m.group(1)), norm(m.group(2))
    m = re.match(r"^(\d{1,2}:\d{2}(?:\.\d{1,3})?)\s+(.+)$", text)
    if m:
        player = norm(m.group(2))
        if player.lower() in PLACEHOLDERS:
            return None, None
        return to_ms(m.group(1)), player
    return None, None


def split_extra(value):
    """Extra-category cell: time or percent plus player name."""
    text = norm(value)
    if not text or text.lower() in PLACEHOLDERS:
        return None
    m = re.match(r"^(\d{1,2}:\d{2}(?:\.\d{1,3})?)\s*(.+)$", text)
    if m:
        player = norm(m.group(2))
        if player.lower() in PLACEHOLDERS:
            return None
        return {"kind": "time", "value": to_ms(m.group(1)), "player": player}
    m = re.match(r"^(\d{1,3})\s*%\s*(.+)$", text)
    if m:
        player = norm(m.group(2))
        if player.lower() in PLACEHOLDERS:
            return None
        return {"kind": "percent", "value": int(m.group(1)), "player": player}
    return None


def load_workbook():
    if not CACHE.exists():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/export?format=xlsx"
        print(f"downloading {url}", file=sys.stderr)
        urllib.request.urlretrieve(url, CACHE)
    return openpyxl.load_workbook(CACHE, data_only=True)


def cell(ws, row, col):
    return ws.cell(row, col).value


def link(ws, row, col):
    """External hyperlink for a cell, ignoring internal sheet references."""
    hl = ws.cell(row, col).hyperlink
    target = hl.target if hl else None
    if not target:
        return None
    target = str(target)
    return target if target.startswith("http") else None


def find_tier_block(ws, name_col=2, start_row=1):
    """Return {tier: {'times': [...], 'avg': ms, 'total': ms}} from a tier table."""
    header_row = None
    for r in range(start_row, ws.max_row + 1):
        if norm(cell(ws, r, name_col)).lower() == "time requirement":
            header_row = r
            break
    tiers = {}
    if header_row is None:
        return tiers
    for r in range(header_row + 1, header_row + 16):
        name = norm(cell(ws, r, name_col))
        if name not in TIER_NAMES:
            continue
        tiers[name] = {
            "times": [to_ms(cell(ws, r, c)) for c in range(3, 15)],
            "avg": to_ms(cell(ws, r, 16)),
            "total": to_ms(cell(ws, r, 18)),
        }
    return tiers


def parse_player_table(ws, first_row, name_col=2):
    """Parse a standard 12-map leaderboard block."""
    rows = []
    for r in range(first_row, ws.max_row + 1):
        if norm(cell(ws, r, name_col)).lower() == "time requirement":
            break
        rank = cell(ws, r, 1)
        player = norm(cell(ws, r, name_col))
        if not isinstance(rank, (int, float)) or not player:
            continue
        if player in TIER_NAMES:
            continue
        rows.append({
            "rank": int(rank),
            "player": player,
            "times": [to_ms(cell(ws, r, c)) for c in range(3, 15)],
            "avg": to_ms(cell(ws, r, 16)),
            "wrs": norm(cell(ws, r, 18)) or None,
            "total": to_ms(cell(ws, r, 20)),
            "platform": norm(cell(ws, r, 22)) or None,
            "tier": norm(cell(ws, r, 23)) or None,
            "channel": link(ws, r, name_col),
        })
    return rows


def load_dates():
    """World-record dates keyed by map name (YYYY-MM-DD), maintained by hand."""
    if not DATES_FILE.exists():
        return {}
    raw = json.loads(DATES_FILE.read_text(encoding="utf-8"))
    return {k: v for k, v in raw.items() if not k.startswith("_")}


def keyof(name):
    return re.sub(r"\s+", " ", str(name)).strip().casefold()


def load_overrides():
    """Hand-maintained time corrections: {player: {map: 'm:ss.mmm'}}."""
    if not OVERRIDES_FILE.exists():
        return {}
    raw = json.loads(OVERRIDES_FILE.read_text(encoding="utf-8"))
    out = {}
    for player, times in raw.items():
        if player.startswith("_"):
            continue
        parsed = {m: to_ms(t) for m, t in times.items()}
        parsed = {m: v for m, v in parsed.items() if v is not None}
        if parsed:
            out[keyof(player)] = (player, parsed)
    return out


def load_platform_times():
    """Hand-entered per-platform records and player times (empty by default)."""
    if not PLATFORM_FILE.exists():
        return {}, {}
    raw = json.loads(PLATFORM_FILE.read_text(encoding="utf-8"))
    records = {}
    for pid, maps in (raw.get("records") or {}).items():
        parsed = {m: to_ms(t) for m, t in maps.items()}
        records[pid] = {m: v for m, v in parsed.items() if v is not None}
    boards = {}
    for pid, players in (raw.get("boards") or {}).items():
        boards[pid] = {}
        for player, maps in players.items():
            parsed = {m: to_ms(t) for m, t in maps.items()}
            parsed = {m: v for m, v in parsed.items() if v is not None}
            if parsed:
                boards[pid][player] = parsed
    return records, boards


def rank_board(rows):
    rows.sort(key=lambda e: e["time"])
    for i, e in enumerate(rows, 1):
        e["rank"] = i


def build():
    wb = load_workbook()
    dates = load_dates()

    # ---------------------------------------------------------------- main sheet
    ws = wb["Main times sheet"]
    main_maps = [norm(cell(ws, 6, c)) for c in range(3, 15)]
    assert main_maps == MAP_NAMES, main_maps

    records = []
    for r in (7, 8, 9, 10):
        label = norm(cell(ws, r, 2))
        records.append({
            "label": label,
            "times": [to_ms(cell(ws, r, c)) for c in range(3, 15)],
            "avg": to_ms(cell(ws, r, 16)),
            "holder": norm(cell(ws, r, 18)) or None,
            "total": to_ms(cell(ws, r, 20)),
            "tier": norm(cell(ws, r, 23)) or None,
            "videos": [link(ws, r, c) for c in range(3, 15)],
        })

    overall = parse_player_table(ws, 14)
    tiers_main = find_tier_block(ws, 2, 80)
    notes = [norm(cell(ws, r, 20)) for r in range(88, 105) if norm(cell(ws, r, 20))]

    # ------------------------------------------------------- individual map boards
    ws = wb["Individual map board"]
    boards = {name: [] for name in MAP_NAMES}
    for r in range(5, ws.max_row + 1):
        rank = cell(ws, r, 1)
        if not isinstance(rank, (int, float)):
            break
        for i, name in enumerate(MAP_NAMES):
            ms, player = split_entry(cell(ws, r, 2 + i))
            if ms is not None and player:
                boards[name].append({"rank": int(rank), "player": player, "time": ms})

    map_tiers = {name: {} for name in MAP_NAMES}
    for r in range(5, 14):
        for i, name in enumerate(MAP_NAMES):
            ms, tier = split_entry(cell(ws, r, 16 + i))
            if ms is not None and tier:
                key = next((t for t in TIER_NAMES if t.lower() == tier.lower()), None)
                if key:
                    map_tiers[name][key] = ms

    # ----------------------------------------------------------- custom map boards
    ws = wb["Custom Map Leaderboards"]
    custom = []
    for r in range(1, ws.max_row + 1):
        name = norm(cell(ws, r, 2))
        if not name or name.lower().startswith(("map name", "future")):
            continue
        ms, player = split_entry(cell(ws, r, 3))
        if ms is None or not player:
            continue
        entries = []
        for place, c in enumerate(range(3, 13), start=1):
            ms, player = split_entry(cell(ws, r, c))
            if ms is None or not player:
                continue
            entries.append({"rank": place, "player": player, "time": ms,
                            "video": link(ws, r, c)})
        entries.sort(key=lambda e: e["time"])
        for i, e in enumerate(entries, start=1):
            e["rank"] = i
        custom.append({
            "id": slug(name),
            "name": name,
            "entries": entries,
            "tiers": {},
            "trailer": link(ws, r, 2),
            "setDate": dates.get(name),
        })

    custom_by_name = {c["name"]: c for c in custom}
    custom_by_name["Elytra F.C"] = next(c for c in custom if c["name"].startswith("Elytra"))
    for r in range(1, ws.max_row + 1):
        label = norm(cell(ws, r, 4))
        if label not in custom_by_name:
            continue
        target = custom_by_name[label]
        for i, tier in enumerate(TIER_NAMES[2:], start=5):  # Legend .. Beginner
            ms = to_ms(cell(ws, r, i))
            if ms is not None:
                target["tiers"][tier] = ms

    # ------------------------------------------------------------ extra categories
    ws = wb["Extra Categories"]
    extra = []
    section = None
    for r in range(1, ws.max_row + 1):
        title = norm(cell(ws, r, 1))
        if not title:
            continue
        lower = title.lower()
        place = re.match(r"^(\d)(?:st|nd|rd)$", lower)
        if place:
            if section is not None:
                entries = {}
                for i, name in enumerate(MAP_NAMES):
                    parsed = split_extra(cell(ws, r, 2 + i))
                    if parsed:
                        parsed["map"] = name
                        parsed["video"] = link(ws, r, 2 + i)
                        entries[name] = parsed
                section["rows"].append({"place": int(place.group(1)), "entries": entries})
            continue
        if lower == "maps":
            continue
        desc = ""
        if " - " in title:
            title, desc = title.split(" - ", 1)
        section = {"id": slug(title), "title": title.strip(),
                   "desc": desc.strip(), "rows": []}
        extra.append(section)

    # ------------------------------------------------------------- platform boards
    def parse_platform(tab, special_labels):
        sh = wb[tab]
        recs = []
        for r in range(4, 12):
            label = norm(cell(sh, r, 2))
            if label in special_labels:
                recs.append({
                    "label": label,
                    "times": [to_ms(cell(sh, r, c)) for c in range(3, 15)],
                    "avg": to_ms(cell(sh, r, 16)),
                    "total": to_ms(cell(sh, r, 18)),
                    "tier": norm(cell(sh, r, 20)) or None,
                    "videos": [link(sh, r, c) for c in range(3, 15)],
                })
        rows = parse_player_table(sh, 4)
        tiers = find_tier_block(sh, 2, 45)
        return {"records": recs, "rows": rows, "tiers": tiers}

    platforms = {
        "xbox-ps": {"id": "xbox-ps", "name": "Xbox + PlayStation",
                    **parse_platform("Xbox + PS Records", {"All consoles", "Xbox", "PS4"})},
        "wiiu": {"id": "wiiu", "name": "Wii U + Cemu",
                 **parse_platform("Wii U + Cemu Records", {"All consoles", "Wii U"})},
    }

    # ----------------------------------------------------------------- free maps
    ws = wb["Free map player times"]
    free_rows = []
    for r in range(4, ws.max_row + 1):
        rank = cell(ws, r, 1)
        player = norm(cell(ws, r, 2))
        if not isinstance(rank, (int, float)) or not player:
            continue
        if player.lower() in ("empty", "time requirement") or player in TIER_NAMES:
            continue
        free_rows.append({
            "rank": int(rank),
            "player": player,
            "times": [to_ms(cell(ws, r, c)) for c in range(3, 6)],
            "total": to_ms(cell(ws, r, 7)),
            "estimated": to_ms(cell(ws, r, 9)),
            "channel": link(ws, r, 2),
        })
    free_tiers = {}
    for r in range(1, ws.max_row + 1):
        name = norm(cell(ws, r, 2))
        if name in TIER_NAMES:
            free_tiers[name] = {
                "times": [to_ms(cell(ws, r, c)) for c in range(3, 6)],
                "total": to_ms(cell(ws, r, 7)),
                "estimated": to_ms(cell(ws, r, 9)),
            }

    # -------------------------------------------------------------- DLC split tab
    ws = wb["DLC combined times"]
    dlc_rows = []
    for r in range(4, ws.max_row + 1):
        player = norm(cell(ws, r, 2))
        if not player:
            continue
        total = to_ms(cell(ws, r, 16))
        if total is None:
            continue
        dlc_rows.append({
            "player": player,
            "free": to_ms(cell(ws, r, 3)),
            "dlc1": to_ms(cell(ws, r, 6)),
            "dlc2": to_ms(cell(ws, r, 9)),
            "dlc3": to_ms(cell(ws, r, 12)),
            "total": total,
        })

    # ------------------------------------------------------------------- PB gaps
    ws = wb["Difference from PBs to WR"]
    gaps = []
    for r in range(4, ws.max_row + 1):
        rank = cell(ws, r, 1)
        player = norm(cell(ws, r, 2))
        if not isinstance(rank, (int, float)) or not player:
            continue
        gaps.append({
            "rank": int(rank),
            "player": player,
            "diffs": [to_ms(cell(ws, r, c)) for c in range(3, 15)],
            "avg": to_ms(cell(ws, r, 16)),
            "total": to_ms(cell(ws, r, 18)),
        })

    # --------------------------------------- free-map players join the map boards
    for row in free_rows:
        for i, name in enumerate(FREE_MAPS):
            ms = row["times"][i]
            if ms is None:
                continue
            board = boards[name]
            if any(keyof(e["player"]) == keyof(row["player"]) for e in board):
                continue
            board.append({"rank": 0, "player": row["player"], "time": ms})
    for name in MAP_NAMES:
        rank_board(boards[name])

    # ------------------------------------------------------- hand time overrides
    overrides = load_overrides()
    for name, board in boards.items():
        for k, (display, times) in overrides.items():
            if name not in times:
                continue
            hit = next((e for e in board if keyof(e["player"]) == k), None)
            if hit:
                hit["time"] = times[name]
            else:
                board.append({"rank": 0, "player": display, "time": times[name]})
        rank_board(board)

    for k, (display, _) in overrides.items():
        per_map = {}
        for name in MAP_NAMES:
            hit = next((e for e in boards[name] if keyof(e["player"]) == k), None)
            per_map[name] = hit

        vals = [per_map[n]["time"] if per_map[n] else None for n in MAP_NAMES]

        # free-map tab row: these players only have three maps, so they never reach
        # the 12-map branches below
        for row in free_rows:
            if keyof(row["player"]) != k:
                continue
            old_total = row["total"]
            for i, name in enumerate(FREE_MAPS):
                if name in overrides[k][1]:
                    row["times"][i] = overrides[k][1][name]
            row["total"] = sum(t for t in row["times"] if t is not None)
            if old_total and row["total"] and row.get("estimated"):
                row["estimated"] = int(round(row["estimated"] * row["total"] / old_total))

        if all(v is not None for v in vals):
            wrs = sum(1 for n in MAP_NAMES if per_map[n]["rank"] == 1)

            row = next((r for r in overall if keyof(r["player"]) == k), None)
            if row:
                row["times"] = vals
                row["total"] = sum(vals)
                row["avg"] = int(round(row["total"] / len(vals)))
                if not str(row.get("wrs") or "").endswith("+"):
                    row["wrs"] = str(wrs) if wrs else "-"
                for tier in TIER_NAMES:
                    limits = tiers_main.get(tier)
                    if limits and row["total"] <= (limits["total"] or 0) and row["avg"] <= (limits["avg"] or 0):
                        row["tier"] = tier
                        break

            gap_row = next((g for g in gaps if keyof(g["player"]) == k), None)
            if gap_row:
                wr_times = [boards[n][0]["time"] for n in MAP_NAMES]
                gap_row["diffs"] = [t - w for t, w in zip(vals, wr_times)]
                gap_row["total"] = sum(gap_row["diffs"])
                gap_row["avg"] = int(round(gap_row["total"] / len(vals)))

            dlc_row = next((r for r in dlc_rows if keyof(r["player"]) == k), None)
            if dlc_row:
                for pack, names in PACKS.items():
                    pack_times = [per_map[n]["time"] if per_map[n] else None for n in names]
                    dlc_row[pack] = sum(pack_times) if all(t is not None for t in pack_times) else None
                packs = [dlc_row[p] for p in PACKS]
                dlc_row["total"] = sum(packs) if all(p is not None for p in packs) else None

    # overall follows total time; the gaps tab keeps its authored order (its ranks are
    # not sorted by diff total, and its first row is the World Record placeholder)
    overall.sort(key=lambda r: (r.get("total") is None, r.get("total") or 0))
    for i, r in enumerate(overall, 1):
        r["rank"] = i
    free_rows.sort(key=lambda r: r["total"] or 0)
    for i, r in enumerate(free_rows, 1):
        r["rank"] = i

    # ------------------------------------------------------- per-platform boards
    record_overrides, platform_boards_in = load_platform_times()
    for pid, _, tab, label in PLATFORMS:
        if not label or pid not in record_overrides:
            continue
        for rec in platforms[tab]["records"]:
            if rec["label"] != label:
                continue
            for i, name in enumerate(MAP_NAMES):
                if name in record_overrides[pid]:
                    rec["times"][i] = record_overrides[pid][name]
            filled = [t for t in rec["times"] if t is not None]
            rec["total"] = sum(filled) if filled else None
            rec["avg"] = int(round(rec["total"] / len(filled))) if filled else None

    platform_meta = []
    for pid, label, tab, rec_label in PLATFORMS:
        rows = []
        for player, maps in platform_boards_in.get(pid, {}).items():
            times = [maps.get(n) for n in MAP_NAMES]
            filled = [t for t in times if t is not None]
            if not filled:
                continue
            rows.append({"player": player, "times": times,
                         "maps": len(filled), "total": sum(filled)})
        rows.sort(key=lambda r: r["total"])
        for i, r in enumerate(rows, 1):
            r["rank"] = i
        plat_records = next((rec for rec in platforms[tab]["records"]
                             if rec_label and rec["label"] == rec_label), None)
        platform_meta.append({
            "id": pid, "label": label, "rows": rows,
            "records": plat_records,
            "group": platforms[tab]["name"], "group_id": tab,
        })

    # ------------------------------------------------------------------- assemble
    data = {
        "meta": {
            "title": "Official Glide Rankings",
            "subtitle": "Video-proven world records for Minecraft Glide",
            "credits": [
                {"role": "Web port by", "name": "Polar"},
                {"role": "Created by", "name": "Silvy"},
                {"role": "Managed by", "name": "HiyuChiyu"},
                {"role": "Remodeled & automated by", "name": "Commander"},
            ],
            "source": f"https://docs.google.com/spreadsheets/d/{SHEET_ID}",
            "recordDateCount": sum(1 for n in MAP_NAMES if dates.get(n)),
            "recordDateTotal": len(MAP_NAMES),
            "tiers": [{"name": t, "color": c} for t, c in TIERS],
            "notes": notes,
        },
        "maps": [
            {
                "id": slug(name),
                "name": name,
                "pack": next((p for p, ms in PACKS.items() if name in ms), None),
                "wr": {
                    "time": boards[name][0]["time"] if boards[name] else None,
                    "player": boards[name][0]["player"] if boards[name] else None,
                },
                "setDate": dates.get(name),
                "tiers": map_tiers[name],
            }
            for name in MAP_NAMES
        ],
        "records": records,
        "overall": overall,
        "overallTiers": tiers_main,
        "boards": {slug(name): boards[name] for name in MAP_NAMES},
        "custom": custom,
        "extra": extra,
        "platforms": platforms,
        "platformMeta": platform_meta,
        "files": {
            "time_overrides": OVERRIDES_FILE.read_text(encoding="utf-8") if OVERRIDES_FILE.exists() else "{}",
            "platform_times": PLATFORM_FILE.read_text(encoding="utf-8") if PLATFORM_FILE.exists() else "{}",
            "record_dates": DATES_FILE.read_text(encoding="utf-8") if DATES_FILE.exists() else "{}",
        },
        "freeMaps": {
            "maps": FREE_MAPS,
            "rows": free_rows,
            "tiers": free_tiers,
            "note": "Players who only play the three free maps (Cavern, Temple, Canyon). "
                    "The estimated column projects a 12-map total at the same rank level.",
        },
        "dlc": {"packs": PACKS, "rows": dlc_rows},
        "gaps": gaps,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        "// Generated by tools/build_data.py - do not edit by hand.\n"
        "window.GLIDE_DATA = " + json.dumps(data, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )

    stamp = hashlib.sha1(OUT.read_bytes()).hexdigest()[:10]
    index = ROOT / "index.html"
    html = index.read_text(encoding="utf-8")
    html, n = re.subn(r"data\.js\?v=[0-9a-f]+", f"data.js?v={stamp}", html)
    index.write_text(html, encoding="utf-8")

    print(f"wrote {OUT} ({OUT.stat().st_size / 1024:.1f} KB)  data.js?v={stamp} ({n} refs)")
    print(f"players: {len(overall)}  maps: {len(MAP_NAMES)}  "
          f"custom: {len(custom)}  extra: {len(extra)}  "
          f"platform rows: {[len(p['rows']) for p in platforms.values()]}  "
          f"free: {len(free_rows)}  dlc: {len(dlc_rows)}  gaps: {len(gaps)}")


if __name__ == "__main__":
    build()
