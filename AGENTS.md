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

## Pages added on top of the sheet
- `#/players` is a searchable index of every ranked player; `#/player/:key` is the individual profile (per-map times, tiers, gaps, community results, platform/pack splits).
- `embed.html?map=<id>` is a standalone world-record badge for third-party use. Map pages expose the snippet plus a copy button (`embedSnippet()` in `app.js`, canonical base in `SITE_BASE`).
- Social preview card: `assets/img/og.png`, regenerated with `python tools/make_og.py` (Pillow; reads counts from `data.js`). Open Graph tags live in `index.html` and point at the canonical GitHub Pages URL, not relative paths — Discord needs absolute.
- Overall-board filters (platform, tier) and sort/show-all persist to `localStorage` under `glide.overall`; `overallFiltered()` is the single source of truth for both the table and the row counter.
- Four players (y-kun 711, GL_Switch Glide, Neon, MDC/Weeb/Ru) exist **only** on the free-map tab (`D.freeMaps.rows`) — never on a per-map board or the overall sheet. `FREE_ONLY` / `p.freeOnly` in `app.js` maps their Cavern/Temple/Canyon times so the board builder, player profiles and the players index include them. Nothing was injected into `D.boards`, so map leaderboards and overall ranks are unchanged; their profile rows are marked `free` and their totals are labelled "Free map …".

## Corrections that live outside the sheet
- `tools/time_overrides.json` holds hand-maintained time corrections (`{player: {map: "m:ss.mmm"}}`), applied in `build_data.py` after the boards are parsed. Everything derived for those players is then recomputed: map ranks, overall total/average/rank/tier (tier from the `overallTiers` thresholds), `wrs`, PB-gap diffs and DLC pack splits. Rebuilding is idempotent, so leaving a value in the file after the sheet catches up is harmless.
- Free-map-tab players are merged into the Cavern/Temple/Canyon boards at build time, so they rank there and appear on map pages. They stay out of `D.overall` (no 12-map total), which is why the app still marks them "free map board only".
- The `gaps` tab is deliberately **not** re-sorted: its ranks are authored, its first row is a `World Record` placeholder (rank 0), and its ranks don't follow diff totals.

## Announcement style
- Update posts open with `**Glide Rankings update vNN**` and use `•` bullets. No trailing "no world records changed" disclaimer and no bare site link at the end — only mention world records when one actually changed.

## Editing times without an agent
- `#/admin` (PIN `1357`, stored in `sessionStorage`) opens a JSON editor for `tools/time_overrides.json` and `tools/platform_times.json`. Publishing commits both files through the GitHub Contents API using a fine-grained token (`Contents: read and write`) that the admin pastes once; it lives in `localStorage["glide.gh"]` and is never committed. The PIN is a UI gate only — the token is the real authority, and the panel says so.
- `.github/workflows/rebuild-data.yml` reruns `tools/build_data.py` when those JSON files change, then commits `assets/js/data.js` and `index.html`. That is the link that turns an admin edit into a live change.
- `build_data.py` re-stamps the `data.js?v=` query in `index.html` with a sha1 of the generated file, so data changes always bust the cache (app.js/app.css still use manual `?v=` bumps).

## Console (per-platform) boards
- `tools/platform_times.json` holds `records` (per-platform WR rows) and `boards` (per-platform player times). `build_data.py` emits `D.platformMeta` — one entry per platform (xbox, ps4, wiiu, cemu) with that platform's record row and a ranked board of only platform-specific times.
- The spreadsheet has **no** per-platform player times, only one combined PB per player, so these boards are empty until an admin fills them in. The page deliberately shows an empty state rather than relabelling overall PBs as console times; the combined table survives below as "Overall PBs".

## Guest corrections
- `#/submit` builds a pre-filled GitHub issue (`labels=time-update`) or copies the text for Discord. Nothing is written server-side; a copy is kept in `localStorage["glide.suggestions"]` so the guest can resend it.
