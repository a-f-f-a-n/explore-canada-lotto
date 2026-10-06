# Lotto Max Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce startup downloads and rendering without changing lottery statistics or historical checker results.

**Architecture:** Extend the existing workbook build to publish one versioned snapshot containing pool shards and seven precomputed statistics files. A validated, promise-cached browser loader supplies preset statistics and selected checker pools on demand. Deferred section/table controllers render only current state when needed.

**Tech Stack:** Existing JavaScript ES modules, Node built-ins, Python/openpyxl workbook reader, browser fetch and IntersectionObserver, HTML/CSS; existing node:test suite. No new dependency.

**Spec:** `docs/superpowers/specs/2026-10-06-lotto-loading-design.md` (approved October 6, 2026).

**Execution status:** All six tasks implemented together October 6, 2026; details and verification are in `2026-10-06-lotto-loading-progress.md`. Original checklists below are retained as the approved brief. Browser network-resource entries were unavailable in the automation sandbox; real-loader transport integration plus actual DOM inspection were used instead. One reviewer minor remains documented.

## Global Constraints

- Keep the site static and calculations client-side where needed.
- Do not introduce a backend, database, Web Worker, new framework, hosting service or external data retrieval.
- Do not modify the source workbook, commit, push or deploy.
- Update `ALGORITHMS.md` with implemented behavior, not just proposals.
- The instant-prize page is unchanged in this pass.
- Retain the existing full JSON download and compatibility exports.
- Do not delete earlier versioned exports during this feature work.
- Keep one snapshot for the entire page session.
- Run all existing tests; preserve exact/partial matches, tie order, bonus exclusion and rule-era eligibility.

## Review Focus

1. Empty extra pools or missing preset-era draws: valid empty shards/summaries must not break startup or imply missing data. Task 1 tests.
2. A build fails after writing some immutable files: the previous manifest and compatibility exports remain usable. Task 1 failure-injection tests.
3. Users change periods/search inputs during delayed success or failure: stale results/errors must never overwrite newer state. Tasks 3 and 5 tests.
4. A disclosure remains open while a period/zoom/overlay/highlight changes: rows refresh immediately; closed tables stay unbuilt. Task 4 tests and Task 5 browser checks.
5. Initial viewport is already at a lower-page anchor, or IntersectionObserver is unavailable: visible content initializes correctly with current state. Tasks 4 and 5 tests.

## Files and responsibilities

- `dist/lotto-contract.mjs` (new): shared manifest/pool/summary validation; no fetch or Node dependencies.
- `scripts/lotto-export.mjs` (new): build deterministic export bundle from validated data; publish staged files safely.
- `scripts/build-lotto-data.mjs` (modify): preserve workbook extraction/hash checks; call export builder/publisher.
- `dist/lotto-loader.mjs` (new): same-snapshot validated fetches; successful/in-flight request cache with retry.
- `dist/lotto-runtime.mjs` (new): preset/fallback period service, per-pool checker indexes, request-generation guard.
- `dist/lotto-lazy.mjs` (new): section and disclosure lifecycle; independent of lottery calculations.
- `dist/lotto-stats.mjs` (modify): lazily construct frequency prefixes and accept preset results without enumeration.
- `dist/lotto-checker.mjs` (modify): export existing result comparator for global per-pool merge.
- `dist/lotto-advanced-stats.mjs` / `dist/lotto-advanced-page.mjs` (modify): use main-only overlay metadata; defer chart bodies and tables.
- `dist/lotto-page.mjs` / `dist/lotto-max.html` / `dist/lotto-max.css` (modify): async startup, current-period/search states, retries, placeholders and lazy wiring.
- New test files: `tests/lotto-export.test.mjs`, `tests/lotto-loader.test.mjs`, `tests/lotto-runtime.test.mjs`, `tests/lotto-lazy.test.mjs`; test fixtures/helpers under `tests/helpers/` only.
- `ALGORITHMS.md`, `README.md` and `scripts/benchmark-lotto.mjs` (modify): implemented behavior, build/publication instructions and payload accounting.

## Shared contracts

Paths in manifest descriptors are restricted to `data/lotto-<64-lowercase-hex-snapshot>-<known-key>.json`; no external URLs, query strings, traversal or arbitrary paths.

`Manifest = {format:2,summaryVersion:1,snapshot,retrievedAt,firstDraw,lastDraw,sources,pools,summaries}`. `pools` has `main`, `maxmillions`, `maxplus`; `summaries` has `current`, `era49`, `era50`, `all`, `last20`, `last50`, `last100`. Each descriptor is `{path,count,firstDate,lastDate}` with null endpoints iff count is zero. Main count must be positive.

`PoolPayload = {format:2,snapshot,pool,records,overlays?}`. `overlays` is main-only: one `{date,maxmillions,maxplus}` per main draw, nonnegative integer counts, with Max Plus null before April 14, 2026 and nonnegative integer thereafter.

`SummaryPayload = {format:2,summaryVersion:1,snapshot,period,count,firstDate,lastDate,stats}`. `stats` is the existing `calculateStatistics` output, not a new statistical definition. Validate object/array shapes, 52 unique frequency rows, valid counts/percentages/eligibility, group bounds/order, dates within selected coverage and histogram totals. Derive expected selected count/endpoints from validated main records when accepting a summary. Do not recompute combinations merely to validate a trusted build-generated summary.

All shard records are validated with existing rules, but empty extra shards are accepted and pool-specific coverage is not compared with global lastDraw. Successful loader payloads are recursively frozen. Snapshot IDs include source metadata, records and `format:2,summaryVersion:1`; bump the summary version when its contract/calculation meaning changes.

---

### Task 1: Versioned export and build-time statistics

**Files:** new contract/export modules and export tests; modify builder.

**Interfaces:** `validateManifest(value) -> Manifest`; `validatePool(value,manifest,pool) -> PoolPayload`; `validateSummary(value,manifest,period,mainRecords) -> SummaryPayload`. `buildExportBundle(dataset) -> {manifest,files:Map<relativePath,string>}`; files contains versioned payloads only. `publishExportBundle(distRoot,bundle,compatibilityFiles,io?) -> void` publishes the manifest at `data/lotto-manifest.json` last; compatibilityFiles is a Map of `data/lotto-draws.json` and `data/lotto-draws.js` to their complete contents. Optional `io` supplies filesystem operations for controlled failure tests; production defaults to Node fs.

- [ ] Write failing export tests: deterministic bundles for identical input; snapshot changes when records/metadata change; partition union deep-equals original records; main contains overlay counts but no extra winning numbers; every preset summary equals statistics over its selected draws. Fixtures include zero extras, empty era49/current ranges, launch boundaries, missing jackpots and duplicate/invalid record data.
- [ ] Assert old snapshot/schema, wrong pool/count/endpoints, bad local paths and malformed summary arrays reject. Use literal fixture expectations; also reconcile all seven presets against the existing full archive.
- [ ] Run `node --test tests/lotto-export.test.mjs`; confirm failures come from missing functionality.
- [ ] Implement bundle generation using existing validation, `selectMainDraws` and `calculateStatistics`; SHA-256 deterministic content ID; one main plus two extra shards and seven summaries. Keep full JSON/JS compatibility files.
- [ ] Write failing publisher tests in a temporary directory: a forced write/rename failure leaves previous manifest bytes and its referenced files readable, compatibility bytes restored, and original workbook hash unaffected. Test a previously existing versioned filename is not overwritten with different content.
- [ ] Implement staging, immutable-file publication and manifest-last replacement. Validate all derived payloads before writes; retain previous snapshots, remove only controlled staging leftovers. Restore compatibility exports on failure. Move extraction entry-point publication through this module without relaxing hash checks.
- [ ] Run export tests and the complete suite; verify PASS. Rebuild with `LOTTO_PYTHON` pointing to the bundled Python runtime; verify counts remain 1,275 / 6,119 / 1,490 and workbook unchanged. No Git actions.

### Task 2: Validated demand loader

**Files:** new loader module/tests.

**Interfaces:** `createLottoLoader(fetcher=fetch) -> {manifest():Promise<Manifest>,pool(name):Promise<PoolPayload>,summary(period):Promise<SummaryPayload>}`. Manifest is cached once after success. Summary validation acquires the main shard through the same cached loader. Rejected fetches/validation are evicted from the promise cache.

- [ ] Write failing tests using controlled Response objects: concurrent/successive main loads make one request and return the same frozen payload; main load never requests extras; empty extra payload succeeds; failed HTTP/JSON/validation can retry; wrong snapshot/schema/count/path rejects; all resources use the session manifest even if a later server manifest exists.
- [ ] Assert summary requests load only main plus that summary; no extras. Request logs are a transport boundary assertion, not a production instrumentation feature.
- [ ] Run `node --test tests/lotto-loader.test.mjs`; verify RED for the intended missing behavior.
- [ ] Implement same-origin relative fetches and successful/in-flight promise memoization. Reject non-OK HTTP responses and malformed JSON; clear rejected entries. Do not silently fall back to the full archive script.
- [ ] Run loader tests and full suite; verify PASS. No Git actions.

### Task 3: Preset service, per-pool checker and race guard

**Files:** new runtime module/tests; modify statistics/checker modules.

**Interfaces:** `createPeriodService(loader) -> {get(filter):Promise<{draws,stats,notice}>}`; presets return validated precomputed stats, custom/fallback uses the existing engine. `createPoolChecker(loader) -> {check(numbers,pools,minimum):Promise<Match[]>}`; per-pool exact and partial indexes persist by immutable shard identity. `compareMatches(a,b) -> number` is the current comparator. `createRequestGeneration() -> {start():number,invalidate():void,isCurrent(token):boolean}` is used independently by period and checker UI.

- [ ] Write failing tests: every preset equals baseline; invalid/missing summary falls back using main only and supplies a notice; repeated equivalent ranges reuse results; custom dates work without any summary fetch. Prefix index construction must be deferred until custom/fallback calculation, not startup or successful preset use.
- [ ] Assert main-only checker requests only main; all-pool searches equal full-archive baseline for thresholds 3–7 and preserve highlights/ties; invalid numbers/no pools request nothing; selected-pool failure rejects the entire search; subsequent retry succeeds without refetching successful pools.
- [ ] Test generation guard: a delayed old success and delayed old error both become noncurrent after later requests or input invalidation; the latest token alone is current. Test multiple rapid submissions, not only one pair.
- [ ] Run `node --test tests/lotto-runtime.test.mjs`; verify RED.
- [ ] Implement services and generation guard. Allow statistics engine to consume precomputed results while keeping its existing public calculations/tests compatible; use a lazy internal prefix index. Export/reuse one comparator for per-pool merge. Cache a shard’s exact index only when exact search is first used, partial index only for partial search.
- [ ] Run runtime tests and full suite; verify PASS. No Git actions.

### Task 4: Lazy section and disclosure lifecycle

**Files:** new lazy module/tests; modify advanced stats/page modules.

**Interfaces:** `deferSection(target,render,{Observer=globalThis.IntersectionObserver,rootMargin='250px'}={}) -> {update(value),ensure(),dispose()}`. It stores latest value, initializes once when near-visible or forced, then updates on changes. No Observer means eager compatibility fallback. `deferDisclosure(details,target,render) -> {update(value),dispose()}` stores current dependency state and renders rows only when open; closed stale rows are cleared.

- [ ] Write failing lifecycle tests: offscreen update leaves target empty; changing state twice before first intersection displays only the latest value; forced initialization/fallback displays current value; initialization disconnects observer; disposal removes owned listeners. Controlled observer doubles exercise the boundary and resulting rendered target content.
- [ ] Disclosure tests: closed update produces no rows, open displays latest values, open update refreshes immediately, close/update clears stale rows, reopen renders fresh state and does not duplicate handlers.
- [ ] Run `node --test tests/lotto-lazy.test.mjs`; verify RED.
- [ ] Implement focused controllers with no lottery logic. Controls call `ensure()` before actions. Retain current section headings/placeholders and current-period state.
- [ ] Refactor advanced renderer: lightweight markup initializes immediately; jackpot, hit/miss and bell bodies each defer independently. Calculate series/bell/hit data only for the section that needs it, not together on initial update. Add an overlay-count argument to advanced statistics/renderer that uses main-shard metadata; existing two-argument tests retain compatibility.
- [ ] Replace immediate jackpot/bell table construction with disclosure controllers. Make updates depend on actual current period, zoom/overlay selection and highlight state. Keep visible/open content updated and preserve pin/query inputs.
- [ ] Run lazy tests, advanced tests and full suite; verify PASS. No Git actions.

### Task 5: Page wiring, retries and user-visible behavior

**Files:** modify page module/HTML/CSS; integration tests in runtime/lazy tests plus browser QA.

**Interfaces:** consumes Tasks 2–4. Startup awaits manifest/main/current summary through period service. Period/checker operations capture separate generation tokens and apply only if current. Existing IDs and controls remain usable.

- [ ] Add integration tests using real export bundles and controlled delayed fetches: default startup request set is manifest/main/current only; changing preset before prior completion publishes latest period; changing checker inputs/pools/threshold during success/error invalidates results; a selected failed pool never produces partial successful results.
- [ ] Run affected tests and verify RED where new integration behavior is absent.
- [ ] Remove `data/lotto-draws.js` from interactive HTML. Replace `window.LOTTO_DATA` initialization with loader startup; fill provenance/counts from manifest. Expose accessible startup retry and checker retry. Attach handlers once; successful retry must not duplicate controls or listeners.
- [ ] While period data is pending, clear/hide stale statistics/history and show loading status; rapid controls remain usable. Apply latest period only. Optional-summary fallback displays its notice without labeling the range invalid.
- [ ] Checker validates before loading, clears old results while pending, retains current form input, merges only selected pools and guards stale errors as well as successes. None-selected disables checking. Reuse loaded shards/indexes on retries and repeated checks.
- [ ] Split frequency table/chart rendering: table by default; SVG only on chart selection. Defer combinations and patterns sections, and their exact-value tables. Update placeholders before visibility with newest period; empty/invalid periods do not reveal stale charts.
- [ ] Browser QA via existing in-app browser: cold top-page load has no extra shards, lower charts or closed table rows; lower-page anchor initializes correctly; scroll initializes each section; open details, change dates/zoom/overlays/highlight and inspect updated rows. Verify exact/partial pool checks, none/all, retry states, date bounds, pin/sort, hover/drag/reset and highlight hide/remove. Test desktop/narrow layouts and both themes. Inspect actual resource entries/DOM through read-only evaluation, not source-string assertions.
- [ ] Run all tests, syntax checks and independent code review; fix actionable findings and reverify. No Git actions.

### Task 6: Measurement, documentation and handoff

**Files:** modify benchmark script, ALGORITHMS.md and README; generated exports from Task 1.

- [ ] Extend benchmark output with full archive versus manifest/main/current raw/gzip/Brotli bytes. Keep existing calculation parity assertions and report indexing/network/rendering limitations separately. Initial transfer must be smaller than the full archive; no fabricated page-load timing.
- [ ] Record cold top-page resource list and deferred versus initialized DOM counts. Rebuild all exports through the workbook command and recheck workbook hash, pool union and all preset parity.
- [ ] Update `ALGORITHMS.md` to describe precomputation, per-pool indexing, promise deduplication, current-request tokens, observer/disclosure rendering and fallback behavior. Remove superseded claims about always loading/building full indexes upfront. Update README with the same rebuild command and immutable-files-before-manifest publication order; no deployment instructions imply deployment happened.
- [ ] Run `node --test --test-reporter=spec tests/*.test.mjs`, `node scripts/benchmark-lotto.mjs`, syntax checks for changed `.mjs` files, and read all outputs. Confirm full PASS and exact results before making completion claims.
- [ ] Save a browser screenshot of completed controls, reset temporary viewport overrides and leave the user’s tab available. Report measured payload savings, test count, fallback limitations and the documentation link. Do not commit, upload or deploy.

## Execution handoff

Recommend native execution (implement in this chat, one final independent review): these six tasks share a tightly coupled data contract, and existing parity tests protect correctness. Subagent-driven execution is available if the user prefers per-task independent implementation/review despite the extra overhead. No execution begins until plan review and method selection.
