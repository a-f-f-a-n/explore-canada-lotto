# Reconstructed project history

Recorded October 7, 2026 from 62 retrieved chat turns, current source, saved
datasets, tests, and implementation/review ledgers. This is a retrospective
change log, not original Git history. Earlier source versions and exact patch
order are not all recoverable. Stages follow conversation order; dates are used
only when supported by the saved artifacts or source metadata.

Evidence labels:

- **Current + chat:** present in current files and reported in the chat.
- **Historical:** supported by prior completion messages or research artifacts;
  not a new external-source audit or reproduction of the earlier version.
- **Discussed only:** proposed or investigated, not implemented here.

## 1. Initial Instant Prize Finder — Current + chat

- Built a restrained, readable, responsive static site for OLG's public report.
- Original snapshot: 42 games and 332 prize rows, with cached ticket artwork.
- Added game-name/number search, ticket-price and available-prize ranges, and
  sorting by unclaimed count, remaining percentage, highest prize, price, or name.
- Added complete expandable prize tables, official links, and responsible-
  gambling context. Remaining-prize percentages are not winning odds.
- Added a low-impact refresh hook: report/catalogue visits, cached artwork,
  downloads for newly discovered images. No nightly schedule was activated.
- Later added per-prize-level `unclaimed / total` percentages and open/collapse-all
  controls applying to the currently filtered games.

Evidence: `dist/index.html`, `dist/app.js`, `dist/styles.css`,
`scripts/build-data.mjs`, `scripts/refresh-data.mjs`, `dist/data/snapshot.json`.

## 3. Image reliability repairs — Current + chat

- Identified a stopped local server as a cause of missing lazy-loaded images.
- Corrected WebP content/extension mismatches; retained legacy cached filenames.
- Added “Image unavailable” fallback/retry and full image decoding validation.
- Missing/corrupt catalogue artwork blocks a refreshed prize snapshot.
- Added regression tests and documented that local preview is not hosting.

Evidence: `scripts/image-assets.mjs`, `scripts/validate-images.mjs`,
`dist/image-fallback.js`, `tests/images.test.mjs`, `tests/image-fallback.test.mjs`.

## 4. October 6 snapshots and workspace cleanup — Current + chat

- Current archive: 1,275 main draws, 6,119 Maxmillions, 1,490 Max Plus; 8,884 records.
  Main coverage: September 25, 2009–October 2, 2026.
- Retained 65 September 29 Max Plus combinations from WCLC versus 61 in a secondary
  archive; the disagreement remains in provenance.
- Refreshed instants to 46 games, 346 prize tiers, and 528,788 unclaimed listed
  prizes; the prior update reported checking all 46 displayed game images.
- Historical cleanup moved 32 unnecessary workspace items (about 73 MB) to a
  separate recovery folder, preserving site, workbooks, scripts and source data.

Evidence: current exports, source workbook in sibling `../lotto-update-20261006`,
source notes, and earlier completion messages. These snapshots are not a live feed.

## 5. Main-draw statistics and historical checker — Current + chat

- Added `lotto-max.html` with navigation to/from instant prizes.
- Added read-only workbook extraction and normalized static exports. Validation
  checks dates, rule-specific ranges, unique numbers/record keys, bonuses, counts,
  and worksheet totals.
- Main-only statistics exclude bonuses/extras; filters support current/previous/
  original rules, all history, latest 20/50/100, and inclusive custom dates.
- Eligibility respects the 1–49, 1–50, and 1–52 rule periods.
- Added frequency/last-seen/gap statistics, pairs/triplets/quadruplets, consecutive
  groups, odd/even/sum/previous-draw-overlap patterns, and appearance details.
- Added searchable, paginated main-draw history.
- Checker accepts seven unique numbers; selectable Main/Maxmillions/Max Plus
  pools support all/none and exact/6+/5+/4+/3+ matches. Bonuses never count.
- Added deterministic sorting, pagination, highlighting, input validation, stale
  result clearing, and historical-not-ticket-validation warnings.
- Exact matching uses canonical-key Maps. Partial matching began with set scans;
  the optimized implementation below retains intersection verification.

Evidence: `scripts/lotto-workbook.mjs`, `scripts/build-lotto-data.mjs`,
`dist/lotto-checker.mjs`, `dist/lotto-stats.mjs`, `dist/lotto-page.mjs`, related tests.

## 6. Theme, layout, and initial charts — Current + chat

- Added a shared saved light/dark preference, initially following device theme.
- Tightened statistics columns; combination groups use multiple columns on wider
  screens, with readable narrow layouts.
- Added intervening-main-draw and elapsed-day gaps between appearance dates.
- Added frequency/pattern charts and accessible tables with theme-aware colours.
- Changed empty wording to “None observed for this date range.”
- Refined dark mode to charcoal/warm-white, flatter sections and subtle borders.
  Chat research used Primer, TradingView and Our World in Data as references.

Evidence: `dist/theme.*`, `dist/lotto-max.css`, `dist/lotto-charts.mjs`, page modules.

## 7. Advanced chart interactions — Current + chat

- Added main jackpot history, date/drag zoom, reset, and main-number details on
  hover/focus/tap. Extra-count overlays were initially present, then removed.
- Added eligibility-aware hit/miss chronology, session pins, and sorting by number,
  frequency or current misses.
- Added observed versus exact theoretical seven-number sums using dynamic
  programming, weighted across rule periods—not a fitted normal distribution.
- Added count/percentage switching and independent seven-number personal-sum
  highlight with show/hide/remove controls.
- Charts follow the statistics period; checker searches are independent.

Evidence: `dist/lotto-advanced-stats.mjs`, `dist/lotto-advanced-page.mjs`, advanced tests.

## 8. Calculation optimizations — Current + chat

- Added bounded range memoization and WeakMap-backed chart/window caches.
- Added binary search for date boundaries and nearest jackpot points; skip tooltip
  writes for unchanged point selections.
- Added prefix frequency/eligibility/last-seen indexes and bounded top-15 insertion
  selection instead of fully sorting every ranking.
- Added lazy inverted-index partial candidates with final set-intersection
  verification. Exact/partial indexes are built independently.
- Added reference implementations, parity tests and calculation benchmarks.
  Historical timings are local samples, not mobile or page-load guarantees.

Evidence: `dist/lotto-performance.mjs`, checker/stats modules,
`scripts/benchmark-lotto.mjs`, `tests/helpers/lotto-reference.mjs`, `ALGORITHMS.md`.

## 9. Precomputation, split loading, lazy rendering — Current + chat

- Added three immutable pool shards, seven build-time preset summaries, snapshot
  checksums/contracts, full compatibility exports and manifest-last publication.
- Startup loads manifest/main/current summary. Presets load on selection; extra
  winning-number pools load on selected checker submissions only.
- Added shared promise caching, failure eviction/retry, summary fallback, payload
  validation/freezing, and latest-request-wins guards.
- Added near-viewport initialization and deferred frequency charts/closed tables;
  deferred content uses the latest period/zoom/highlight state.
- Recorded data-only startup: 251,644 raw bytes versus 1,163,104 for the full archive;
  separately compressed startup equivalents 31,452 Gzip / 22,639 Brotli. Excludes
  page code/images/headers; hosting compression is not enabled by these measurements.

Evidence: `scripts/lotto-export.mjs`, `dist/lotto-contract.mjs`, loader/runtime/lazy
modules and the saved loading plan/progress ledger under `docs/superpowers`.

## 10. Final display adjustments — Current + chat

- Placed the checker first; Clear numbers preserves pools and match threshold.
- Taller fixed jackpot chart: $10M–$90M labels in $10M steps, with an unlabeled zero
  baseline for smaller historical jackpots.
- Removed visible extra-count overlays and retrieval-date summary card, retaining
  source metadata and checker pool counts.
- Added history jackpot amounts and fixed seven-ball/bonus columns for alignment.

Evidence: `dist/lotto-view.mjs`, `dist/lotto-max.html`, page/chart modules, display tests.

## 11. Readability and algorithm annotations — Current + chat

- Added pinned development-only Prettier, format/check scripts, `.editorconfig`
  and `CODE_STYLE.md`. Formatted handwritten JS/HTML/CSS/tests; clarified Python.
- Replaced ambiguous abbreviations and separated markup, controls, loading and
  validation responsibilities without a framework/language migration.
- Kept `combinationCounts` after renaming `dp`; comments explicitly name DP and
  its table state. Added comments naming hash maps, inverted-index counting, set
  intersection, binary search, recursive combinations and memoization.
- `ALGORITHMS.md` tracks renamed identifiers and underlying techniques.
- Generated lottery data/workbook bytes were unchanged during the cleanup.

## Discussed only / retained limitations

- No native app, accounts, database, server-side checker, Web Worker, bitmask/subset
  matcher, favourites/alerts/comparison, or automated Lotto Max importer.
- No complete retailer JSON: focused investigation found no trustworthy complete
  official bulk feed.
- No live nightly schedule, deployment, production compression/CDN configuration,
  or real-user performance guarantee.
- Earlier review flagged merged game editions (BINGO), recurring-prize valuation
  (CASH FOR LIFE), stronger report-completeness validation, and mobile freshness.
  Those recommendations must not be counted as completed fixes without an audit.
- Loading ledger defers wording when history search is typed during a period load:
  zero-results wording may briefly replace the loading message.
- Only ten flagged older Maxmillions rows received the targeted historical audit.

## October 7 verification and version-control status

- Fresh full regression run: 56 tests passed; formatting checks passed.
- Direct inspection confirmed 46 instant games/346 tiers and the 8,884-record
  archive split (1,275 / 6,119 / 1,490), main coverage and September 29's 65 Max Plus
  entries. All ten corrected Maxmillions dates have the counts recorded above.
- Generated-data aggregate SHA-256 remains
  `9003a0bfb761d21598408c9183fff5a8d4912108756cc2bab1cb698f4ac1f679`,
  matching the pre-cleanup measurement (sorted filenames followed by file bytes).
- Verification of current features is separate from recovering exact earlier diffs.
- This file records the earlier reconstruction-only pass. Repository publication is a later task.
