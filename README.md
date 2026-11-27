# Official Glide Rankings

Live: https://polarna0.github.io/Glide-Rankings/ (GitHub Pages, branch `main`, root)

A static website mirror of the community Glide rankings spreadsheet: overall standings, a leaderboard for every official and community map, rank-time thresholds, platform splits, DLC totals, alternate categories, PB-to-WR gaps and a custom board builder.

## Run locally

```bash
python -m http.server 8000
# open http://localhost:8000
```

No build step is required — the site is plain HTML, CSS and JavaScript.

## Publishing

`tools/deploy.sh "message"` rebuilds the data, commits and pushes to `main`; Pages redeploys automatically.

## Rebuilding the data

`assets/js/data.js` is generated from the official Google Sheet:

```bash
pip install openpyxl
python tools/build_data.py
```

The script downloads the spreadsheet to `tools/.cache/sheet.xlsx` (cached, git-ignored) and regenerates `assets/js/data.js`. Video links are pulled from the hyperlinks attached to cells in the sheet, so a camera icon appears wherever a run has proof.

World-record dates live in `tools/record_dates.json`, keyed by map name (`"Celts": "2026-02-19"`). Add entries there and rebuild; unknown dates show as "set date not recorded".

## Structure

```
index.html                 app shell, header, search modal
assets/css/app.css         theme, layout, rank-tier colours
assets/js/data.js          generated data (do not edit by hand)
assets/js/app.js           router, views and UI logic
assets/fonts/              self-hosted Chakra Petch, Inter, JetBrains Mono
tools/build_data.py        spreadsheet -> JSON build script
```

## Deploying

Upload `index.html` and the `assets/` folder to any static host (GitHub Pages, Netlify, Cloudflare Pages, S3). All routes use hash URLs (`#/map/cavern`), so no server rewrites are needed.

## Credits

Created by Silvy · Managed by HiyuChiyu · Remodeled and automated by Commander.
