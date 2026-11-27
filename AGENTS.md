# Repository notes

## What this is
Static site for the Official Glide Rankings (Minecraft Glide / legacy console). No framework, no bundler. Hash routing in `assets/js/app.js`.

## Commands
- Serve: `python -m http.server 8000`
- Rebuild data: `python tools/build_data.py` (needs `openpyxl`; downloads the Google Sheet to `tools/.cache/sheet.xlsx` when missing)
- Syntax check: `node --check assets/js/app.js`

## Architecture
- `assets/js/data.js` is generated. Never hand-edit it; change `tools/build_data.py` and rebuild.
- `assets/js/app.js` is one IIFE: utilities -> player index -> shared fragments -> views -> search -> router. Views are plain functions that write into `#app`.
- Player identity is the lowercased trimmed name (`keyOf`); display names prefer the overall sheet.
- Rank tiers and colours live in the sheet and flow through `D.meta.tiers`. Cell colour = positional Champion/Elite, otherwise the first tier threshold the time beats.
- World-record dates are hand-maintained in `tools/record_dates.json` (YYYY-MM-DD, keyed by map name) and merged in at build time as `setDate`.
- Video links come from cell hyperlinks in the spreadsheet (`tools/build_data.py` -> `link()`); render them with `videoIcon()`.
- The rank and player cells are merged into one sticky column (`.pc`) to avoid sticky-column overlap. Keep that pattern for new tables.

## Data quirks
- Custom maps start at Legend (no Champion/Elite).
- Fortress custom placements are re-sorted by time at build time.
- The `Elytra F.C` label in the custom tier table is aliased to "Elytra Flight Challenge".
- Free-map rows named `empty` and legacy/experimental tabs are intentionally skipped.
