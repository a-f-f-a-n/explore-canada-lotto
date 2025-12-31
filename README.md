# OLG Prize Finder

A calm, readable explorer for OLG's public INSTANT unclaimed-prize report.

See [CHANGELOG.md](CHANGELOG.md) for the reconstructed development history,
including superseded designs, verification evidence, and discussed-only features.

## Code maintenance

`npm run format` formats handwritten web code, scripts, and tests;
`npm run format:check` verifies formatting without editing. Generated data and
assets are excluded. Run `npm test` after refactoring. See [CODE_STYLE.md](CODE_STYLE.md)
for the naming, template, comment, and verification conventions.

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

Open `http://127.0.0.1:4173/lotto-max.html` after starting the existing server. Statistics use main draws only; the checker independently selects main, Maxmillions and Max Plus pools. It uses lazy per-pool exact Maps and inverted-index candidates verified by set intersection; see `ALGORITHMS.md`.

Draw exports are static and do not update automatically. Rebuild after updating the workbook:

```powershell
$env:LOTTO_PYTHON = 'path/to/python.exe' # Python with openpyxl; omit if python is on PATH
node scripts/build-lotto-data.mjs 'path/to/lottery_results_lotto_max_updated.xlsx'
node --test tests/*.test.mjs
```

The default input is the sibling `../lotto-update-20261006/lottery_results_lotto_max_updated.xlsx`. Extraction is read-only; records/counts/footer totals and workbook hash are checked. The build publishes three pool shards and seven precomputed summaries under immutable snapshot filenames, then replaces `dist/data/lotto-manifest.json` last. Failure preserves old manifest data and restores compatibility JSON/JS bytes. Older snapshot files remain intentionally retained. Deploy referenced immutable files before switching the manifest; no deployment is performed here. Revalidate the manifest, while immutable payloads can be cached long-term. Source notes remain in the manifest and full exports. Update source-retrieval date in the builder when introducing a new verified workbook; it is not the build timestamp.

Startup downloads manifest/main/current only. Additional preset summaries load on selection; Maxmillions/Max Plus records only on selected checker submissions. Failed optional summaries fall back to main-data calculation with a notice. Failed primary data or selected checker pools offer retry. Lower sections render near the viewport; closed exact-value tables and hidden frequency SVGs are not built. Run `node scripts/benchmark-lotto.mjs` for current raw/Gzip/Brotli payload sizes, separately from calculation timings. The preview remains uncompressed; enable compression when choosing hosting.

# Interactive main-draw charts

Algorithm optimizations: bounded statistics caching, prefix frequency/eligibility counts, top-15 bounded selection, lazy inverted-index partial matching, cached hit/miss windows and binary-search jackpot/date navigation. See `ALGORITHMS.md`. Run `node scripts/benchmark-lotto.mjs` for calculation-only baseline comparisons; no network, initial indexing or rendering costs are included.

The number checker is the first page section. Clear numbers empties its seven inputs/results without changing draw-pool selections or the match threshold. History rows include jackpots, with fixed seven-number/bonus columns on larger screens and stacked rows on narrow screens. The retrieval-date card is removed; source metadata remains in the archive/provenance.

Jackpot history uses a taller fixed $90M scale, labeled every $10M from $10M to $90M, with an unlabeled zero baseline for smaller historical amounts. Extra-draw count overlays are removed from its chart, table and tooltips; Maxmillions/Max Plus remain checker options. Drag-to-zoom/reset and date zoom remain; tooltips show main winning numbers. Hit/miss supports session pins and number/frequency/current-miss sorting. The bell curve switches counts/percentages and supports a separate seven-number show/hide/remove sum highlight. All three charts follow the statistics period, independently of the checker. Accessible tables accompany both line charts.

Jackpot values come from the local workbook and are included when rebuilding the static draw export. The workbook itself is unchanged. These controls run locally in the browser; refreshing source data still requires the existing data rebuild workflow.

## Lotto Max page guide

### Opening the Lotto Max page

Use the main navigation to switch between Instant Prizes and Lotto Max Stats. On the Lotto Max page, section links lead to Check my numbers, Main-draw statistics, and Draw history. These are separate tools: the historical checker does not inherit the statistics date range.

### Archive coverage

The latest-included-draw and main-draw-count cards describe the saved archive, not live results. Source notes and coverage dates are available under About this archive. The shipped snapshot ends on October 2, 2026; new results require a verified data rebuild.

### Check my numbers

The checker answers whether a seven-number selection has appeared in the available historical draws. It is not an official ticket validator, a prediction, or a calculation of your next-draw winning probability. Its search covers the full archive independently of the statistics period.

### Entering seven numbers

Enter seven different whole numbers from 1 to 52. Blank inputs, duplicates, fractions, and out-of-range values are rejected. Number order does not matter. Older draws still obey their historical number ranges; newer eligible numbers are not added to older results.

### Choosing draw pools

Main draws, Maxmillions, and Max Plus have independent checkboxes. Select all enables every pool; Clear all selects none and prevents a search until at least one pool is chosen. Selecting a checkbox alone does not download that pool: required extra records load on a checker submission.

### Exact and partial matches

Choose an exact 7-of-7 combination, or at least 6, 5, 4, or 3 matching numbers. Only the seven winning numbers in each selected record count. Main-draw bonus numbers are displayed separately and never increase the match count.

### Reading checker results

Results show the draw date, pool, winning numbers, and match count. Check marks identify your matching numbers. Results rank by match count descending, then date descending, then pool and draw position for deterministic ties. Pagination keeps large result lists manageable; repeated combinations on separate draws remain separate results.

### Clearing a selection

Clear numbers empties the seven inputs and removes results without changing the selected pools or match threshold. Input or search-control changes invalidate previous results and outstanding searches so an older response cannot replace a newer selection.

### Selecting a statistics period

Statistics use main draws only, excluding bonuses, Maxmillions, and Max Plus. Choose current rules, either historical rule period, all main draws, the latest 20/50/100 draws, or a custom inclusive date range. A custom range must have valid dates with its start on or before its end.

### Number frequency

Frequency is appearances divided by the selected draws in which that number was eligible. Eligibility follows the 1–49, 1–50, and 1–52 rule periods, so later-added numbers are not unfairly compared against older draws they could not enter. Sort by number, most frequent, or least frequent; switch between table and chart views.

### Number appearance details

Select a number in the frequency table to inspect its appearance dates. Draws ago counts selected main draws after its last appearance. Gaps between appearances exclude both endpoint draws; calendar-day gaps are a separate measure calculated from UTC dates. These are descriptions of history, not evidence that a number is due.

### Numbers drawn together

Pairs, triplets, and quadruplets count groups occurring within the seven main numbers. Consecutive groups contain adjacent values, such as 12 and 13, rather than adjacent positions in an unsorted ticket. Each category ranks up to 15 groups; wider layouts place categories in columns instead of one long list.

### Main-draw patterns

Odd/even, number-sum, and previous-draw-overlap charts describe the selected main draws. Overlap compares with the previous draw inside that selection, so its first draw is excluded. The sum chart groups values into bins of ten; expandable exact-value tables preserve the underlying unbinned counts.

### Main-draw history

History follows the selected statistics period and shows date, jackpot, seven main numbers, and separately labelled bonus. Search by date text or a single main number; number searches do not match the bonus. Pagination handles longer ranges, and fixed ball/bonus columns keep desktop rows aligned.

### Jackpot history

The main-jackpot chart uses a fixed zero-to-$90M scale, with labels every $10M from $10M through $90M; zero is left unlabeled so smaller historical jackpots remain visible. Drag horizontally or use date controls to zoom, then Reset zoom to restore the selected period. Hover, focus, or tap a point for its main winning numbers. Extra-pool counts are not visible overlays; an expandable data table provides another way to read the values.

### Hit or miss

Rows represent numbers and columns represent the latest 20, 50, or 100 selected draws. A check mark means the main number appeared; other eligible cells show consecutive misses. N/A marks draws where the number was ineligible. Streaks use the full selected period, not only the visible columns, and begin at that period's boundary.

### Pinning and sorting numbers

Use the star beside a hit-or-miss number to pin its row above unpinned rows. Sort by number, most appearances, or longest current miss streak; number order breaks remaining ties. Clear pins removes all pinned rows. Pins last for the page session and do not change the underlying statistics.

### Bell curve

The sum chart compares observed seven-number sums with an exact theoretical combination-sum distribution calculated by dynamic programming, not an arbitrary fitted normal curve. Mixed historical rule periods are weighted by their selected draw counts. Toggle draw counts or percentages; both percentage series use the selected main-draw count as denominator.

### Highlighting your sum

The bell chart has its own seven-number inputs, separate from the checker. Highlight my sum marks their total on the chart. Show my sum hides or restores the marker; Remove highlight removes it without clearing the entered numbers. A common sum does not give an individual combination better odds, and this control does not search historical matches.

### Loading and display preferences

Both pages share a saved light/dark preference, initially following the device theme. Main data and the current summary load first; other summaries and selected extra pools load when needed. Lower charts and closed tables render lazily. Failed optional summaries fall back to validated main-draw calculation with a notice; a failed selected checker pool rejects the whole search rather than showing incomplete matches. For implementation details, see ALGORITHMS.md.
