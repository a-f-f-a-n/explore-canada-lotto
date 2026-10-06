# OLG Prize Finder

A calm, readable explorer for OLG's public INSTANT unclaimed-prize report.

## Preview locally

```powershell
npm run build:data
npm run serve
```

Then open `http://127.0.0.1:4173`.

Keep the preview process running while using the site: lazy-loaded images need the server when you scroll. A stopped server can leave an already-loaded page visible with missing images. For public availability, deploy the `dist` directory to a persistent static host; local preview is not hosting.

## Artwork checks

Run `npm run validate:images` then `npm run build:data` to fully decode cached artwork and normalize filenames/content types. Original filenames are retained for older cached pages. `npm test` runs the image validation and retry regressions. Refreshes validate existing and new artwork before replacing the prize snapshot; invalid or missing catalogue images abort the refresh, retaining the previous prize dataset. Only new images are downloaded.

## Nightly refresh hook

The site is prepared for a nightly hosted job. Install dependencies once, then schedule:

```powershell
npm install
npm run refresh
```

The refresh makes two page visits—one to the prize report and one to the game catalogue—then rebuilds the local data file. Ticket artwork is cached, so only newly discovered images are downloaded. It does not loop through retailer pages or repeatedly request OLG.

The exact scheduler should be wired when a hosting provider is chosen. No Git repository, GitHub project, or deployment has been created.
# Lotto Max statistics and checker

Deployment checklist: enable Brotli or Gzip for HTML, CSS, JavaScript and JSON on the host/CDN; configure cache headers with revalidation/versioning for draw data. The development server is intentionally not compressed. Previously measured Lotto-page transfer: about 1.18 MB raw, 147 KB Gzip / 106 KB Brotli before the theme/chart additions. Remeasure when deploying. Do not cache a changing draw archive indefinitely under the same URL.

Both pages share the saved `lottery-theme` browser preference and initially follow the device theme. Theme choice stays local. Appearance gaps exclude both endpoint draws and use the selected main-draw period; calendar-day gaps use UTC dates. Chart sums are grouped into bins of ten, with exact values available below the chart.

Open `http://127.0.0.1:4173/lotto-max.html` after starting the existing server. Statistics use main draws only; the historical checker independently selects main, Maxmillions and Max Plus pools. The checker uses exact canonical-key Map lookup and partial set-intersection scanning; see `ALGORITHMS.md`.

Draw exports are static and do not update automatically. Rebuild after updating the workbook:

```powershell
$env:LOTTO_PYTHON = 'path/to/python.exe' # Python with openpyxl; omit if python is on PATH
node scripts/build-lotto-data.mjs 'path/to/lottery_results_lotto_max_updated.xlsx'
node --test tests/*.test.mjs
```

The default input is the sibling `../lotto-update-20261006/lottery_results_lotto_max_updated.xlsx`. Extraction is read-only; each record, worksheet extra-draw count and footer total is validated before export replacement. Failed validation leaves the previous JSON/JS exports intact. File replacement failures restore the previous bytes. Source notes are retained in `dist/data/lotto-draws.json` and its browser script. A source-retrieval date must be updated in the builder when a new verified workbook is introduced; it is not the build timestamp.

# Interactive main-draw charts

Algorithm optimizations: bounded statistics caching, prefix frequency/eligibility counts, top-15 bounded selection, lazy inverted-index partial matching, cached hit/miss windows and binary-search jackpot/date navigation. See `ALGORITHMS.md`. Run `node scripts/benchmark-lotto.mjs` for calculation-only baseline comparisons; no network, initial indexing or rendering costs are included.

The Lotto Max statistics page now includes jackpot history with separate Maxmillions/Max Plus count overlays, drag-to-zoom/reset and date zoom controls; main winning numbers appear on hover, focus or tap. Hit/miss supports session pins and number/frequency/current-miss sorting. The exact sum bell curve switches between counts and percentages and supports a separate seven-number entry with a show/hide/remove sum highlight. All three charts follow the statistics date period; they do not alter the full-archive number checker. Accessible data tables accompany both line charts.

Jackpot values come from the local workbook and are included when rebuilding the static draw export. The workbook itself is unchanged. These controls run locally in the browser; refreshing source data still requires the existing data rebuild workflow.
