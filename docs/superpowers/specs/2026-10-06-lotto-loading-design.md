# Lotto Max precomputation, split data and lazy rendering

Status: implemented and verified October 6, 2026. See the execution ledger for evidence and one deferred minor UI finding.

## Intent and constraints

Make the existing Lotto Max page load and respond more smoothly, especially on older phones. Preserve statistics, historical matches, draw-pool selection, rule-era eligibility, sorting, pinning, charts, date filtering and accessibility. The user approved the proposed direction on October 6, 2026. “Recompute” is interpreted as the previously discussed build-time precomputation.

Keep the site static and calculations client-side where needed. Do not introduce a backend, database, Web Worker, new framework, hosting service or external data retrieval. Do not modify the source workbook, commit, push or deploy. Update `ALGORITHMS.md` with implemented behavior, not just proposals. The instant-prize page is unchanged in this pass.

## Current behavior

`scripts/build-lotto-data.mjs` reads and validates the workbook, then writes full JSON and browser-script exports. `lotto-max.html` loads all 8,884 records upfront. The page builds an exact checker index even when nobody searches. The statistics engine computes a selected period on its first use. Advanced charts and their closed tables are built immediately; hidden frequency charts are also built upfront.

The previous optimization pass already provides prefix frequency counts, binary range selection, a 12-range statistics cache, bounded top-15 ranking, inverted-index partial matching and per-period advanced-chart caches. Reuse these rather than invent competing algorithms.

## Chosen approach

Extend the existing build and loading flow with versioned static exports, demand-driven resource loading and deferred rendering. This adds a small manifest and extra requests, but removes extra winning numbers and unused chart/table work from startup. Keeping one large export would avoid requests but retain the startup cost. Server-side queries are outside scope and unnecessary for this dataset.

## Static export contract

Publish `dist/data/lotto-manifest.json`, containing:

- Format version, algorithm/summary version and a deterministic snapshot ID derived from validated source data and the export contract version.
- Retrieval date, first/last main draw dates, source notes and all three pool counts.
- Same-origin relative paths to versioned main, Maxmillions and Max Plus JSON files.
- Paths to seven versioned summary files: `current`, `era49`, `era50`, `all`, `last20`, `last50`, `last100`.

Every payload declares its snapshot and schema version. Pool payloads declare their pool and contain only that pool’s records. Main data also carries validated per-date Maxmillions/Max Plus counts for jackpot overlays; it must not carry their winning numbers. Max Plus overlay values remain unavailable before its launch rather than implying zero eligible draws.

Each summary contains its period key, selected main-draw count and endpoints, and the current `calculateStatistics` result: frequencies, common/consecutive groups and pattern histograms. It does not duplicate draw records or large hit/miss matrices. Bell and hit/miss calculation is already inexpensive and remains deferred to chart use.

Retain the existing full JSON download and compatibility exports. The interactive page stops loading the full browser-script export. Existing tests and development benchmarks can still read the full archive.

### Safe build publication

Extract once, validate the complete dataset and verify that workbook bytes are unchanged. Partition records, calculate all seven summaries with the existing algorithms, and validate their coverage/counts. Stage derived payloads before publication. Write/version immutable shards and summaries first, then atomically replace the manifest last. An error must leave the previous manifest and its referenced files usable; keep the current rollback protection for compatibility exports.

Do not delete earlier versioned exports during this feature work. A later cleanup/retention policy can remove them safely. Deployment must likewise upload referenced files before switching the manifest; this feature does not perform deployment.

## Browser data loading

Add a focused loader module that reads one manifest per page session. Validate paths as local data-file paths, supported schema versions, snapshot IDs, pool membership, counts and record validity. A pool’s own last date need not equal the overall last draw; validate its coverage against its own manifest descriptor.

Cache successful payloads and in-flight promises per path. Concurrent requests share one fetch. Remove failed requests from the promise cache so an explicit retry works. Keep one snapshot for the entire page session; do not silently merge a newer manifest’s files with already loaded records.

Startup fetches only the manifest, main shard and default `current` summary. Main data supplies draw history, custom dates and the main checker. Other preset summaries load only when selected. Summary fetches do not require extra draw-pool files.

If a preset summary is unavailable or fails validation, calculate that period from validated main data and show a concise fallback notice. Never use a mismatched summary. Main/manifest failures show an accessible error with retry rather than an empty archive.

Build the prefix-frequency index lazily when a custom range first needs browser calculation; preset summaries must actually bypass combination enumeration. Reuse the existing bounded cache and immutable selected arrays. Derived data uses the same ranking and eligible denominators as the current runtime algorithms.

## Checker integration

Validate the seven input numbers and require at least one selected pool before fetching anything. On submission, fetch only selected pools not already loaded. Merely scrolling to the checker or checking a pool checkbox must not download its records.

Cache exact/inverted indexes per immutable pool shard. Run the existing checker against each selected pool and combine results using the existing global match-count/date/pool/draw-position ordering. Do not repeatedly rebuild a combined full-archive array/index when selections change. Keep bonus exclusion and all historical occurrences.

While a search is pending, show a loading status. Each submission has a generation token. Input/pool/threshold changes or a later submission invalidate older results; downloaded files may stay cached, but an obsolete request must not replace current results. A failed selected pool is an incomplete search: show an error and retry action, never a misleading partial “no matches” result. None-selected behavior stays unchanged.

## Lazy rendering

### Charts and lower-page content

Separate lightweight section/control markup from chart calculation/rendering. Use `IntersectionObserver` with a modest pre-entry margin to initialize visible or soon-visible chart sections. Keep stable headings/placeholders so layouts and navigation remain usable. If IntersectionObserver is unavailable, render eagerly as a compatibility fallback.

Defer patterns, numbers-together content and the three advanced chart bodies until their sections approach the viewport. The main summary and default frequency table remain available immediately. Frequency chart SVG is created only when the user switches to chart view. Existing live controls within a deferred section force its initialization before handling the action.

Track the current selected-period generation. A period change stores fresh state immediately; deferred sections must render the newest period, not the period active when their observer was created. Visible initialized sections update normally. Hidden/unvisited sections stay deferred. Empty or invalid periods must not reveal stale charts.

### Closed data tables

Build pattern exact-value, jackpot and bell-curve table rows only when their details disclosure opens. Invalidate deferred table contents on period, zoom, overlay or highlight changes as relevant. If a table is already open, refresh it immediately. Close/reopen may reuse the same current rows. Scrolling containers and keyboard-open disclosures continue working.

Disconnect observers after their job is complete and avoid duplicate listeners or repeated initialization. Chart hover, focus/tap, drag/reset, pin sorting and removable highlights retain existing behavior.

## Error and race behavior

- Invalid manifest/main data: startup error with retry; no pretending the archive is empty.
- Failed optional summary: validated main-data calculation fallback; no extra-pool downloads.
- Failed selected pool: clearly incomplete checker state; preserve the ability to retry.
- Wrong snapshot/schema/count: reject before rendering or indexing.
- Rapid period/search changes: newest request wins; stale success or failure cannot overwrite current UI.
- Retry: shares any still-running request but retries a previously failed request.

## Verification and acceptance

Use test-driven development for exports, validation, loader state, preset reuse, request invalidation and deferred-render lifecycle. Keep production code free of test-only instrumentation.

1. Full workbook extraction leaves its hash unchanged; partitions union to the same full archive with identical pool counts and records.
2. Every generated summary deep-equals the current statistics algorithm over its declared selected main draws; custom ranges preserve prior results.
3. Initial page loading fetches no Maxmillions/Max Plus winning-number shards and does not build a full checker index.
4. Selecting a preset downloads only its summary once; a failed optional summary falls back correctly.
5. A main-only checker search fetches no extras. All-pool exact/partial results match the full-archive baseline for every threshold, with deterministic ordering.
6. Repeated/concurrent loads share requests; wrong snapshots/counts are rejected; failures can retry.
7. Offscreen chart bodies and closed table rows are absent until needed. Changing dates before first visibility renders current data. Opening a table and changing its dependencies refreshes it.
8. Browser QA checks initial top view, scrolling, disclosures, rapid selection, search pool combinations, drag/reset, pin/sort and highlight controls on desktop and narrow layouts, in light/dark themes.
9. Run the complete existing test suite, new tests and code review. Measure generated raw/compressed startup payload sizes and compare deferred DOM counts. Report download/rendering improvements separately from calculation-only benchmarks; do not promise mobile timing without measuring it.

## Documentation and exclusions

Update `ALGORITHMS.md` with build-time precomputation, pool partitioning, per-pool indexing, promise deduplication, generation-token invalidation, observer-driven rendering, table invalidation and memory/network tradeoffs. Update README with the build command and versioned-file publication order. Identify any feature whose fallback still computes in the browser.

Compression/CDN configuration, Web Workers, real-user telemetry, new keyboard-navigation behavior, automatic scheduling, new lottery data and instant-page changes are excluded. No hosting purchase, publishing or Git changes are authorized.
