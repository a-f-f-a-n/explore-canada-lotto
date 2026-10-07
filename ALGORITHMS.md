# Algorithm decisions

## Algorithm names after the readability cleanup

Descriptive variable/helper names do not replace the underlying algorithm names.
Inline comments identify the following techniques; the cleanup changed names and
structure, not their calculations or matching behavior.

| Code / renamed identifier | Algorithm and meaning |
|---|---|
| `sumDistribution`: `dp` → `combinationCounts`, `maxSum` → `maximumSum` | Exact combination-sum dynamic programming (DP). `combinationCounts[count][sum]` stores the number of distinct combinations of `count` processed numbers totaling `sum`. The base case `[0][0] = 1` represents the one empty combination. The transition adds `[count - 1][sum - number]`; descending updates prevent reusing a number. |
| `findPartialCandidates`: `counts` → `matchCounts`, `touched` → `touchedIndexes` | Inverted-index posting-list candidate counting. Each counter records how many query numbers occur in a draw; touched positions avoid scanning every counter afterward. Candidates are then verified by set intersection. |
| `findMatches`: `index` → `exactIndex` | Canonical-key hash-map lookup for exact seven-number matches; sort/join makes the key independent of input order. |
| `selectSorted` → `selectSortedMainDraws` | Lower/upper-bound binary searches select inclusive date ranges from chronologically sorted main draws. |
| `combinations` → `visitCombinations` | Recursive combination enumeration with increasing indices, rather than enumerating permutations. |
| Pool-checker cache: `indexes` → `indexesByRecords`; extracted `searchShard` | Lazy memoization of exact and partial indexes by immutable record-array identity using a WeakMap. Each selected pool is searched independently, then results are merged and sorted. |

Other cleanup names, such as `fetchJson`, `formatDate`, `renderPaginated`, and
`validateCoverage`, describe loading, presentation, or validation responsibilities;
they are not new algorithms. Existing prefix sums, bounded top-K selection,
LRU/promise caches, request-generation guards, and lazy rendering remain documented
in the sections below.

## Historical number checker

Status: implemented. Source: `dist/lotto-checker.mjs`; regression tests: `tests/lotto-checker.test.mjs`.

### Partial matches: inverted index with set-intersection verification

Build posting lists mapping each number to the archive positions of draws containing it. For a query, visit only the seven numbers’ lists and increment a byte counter for each draw. Track touched positions, keep those meeting the threshold in selected pools, then verify candidates by set intersection and return their matched numbers for highlighting. Bonus numbers are excluded. Counting unique draw positions retains repeated combinations on different dates or in different pools. Results keep the existing match-count/date/pool/draw-position tie-break order.

Build cost: O(7N) time and posting entries. Query: O(N + P + 7C + R log R), where P is posting entries visited, C qualifying candidates, R returned matches, and the O(N) term accounts for zero-initializing the byte counter. Working space is O(N) plus results. This reduces per-record matching work but is not a sublinear worst-case claim. The index is built lazily on the first partial query and reused by archive-array identity via a WeakMap. A supplied index from another archive is rejected.

### Exact matches: canonical-key hash map

Sort seven numbers and join them with commas to create a canonical key. Build a JavaScript Map from each key to all historical records containing that combination. Retain multiple dates and draw pools. Search one key, then filter its occurrences by the selected pools.

Cost: O(N) index entries with fixed-size seven-number keys; average O(1) key lookup plus processing the matching occurrences. Build lazily per pool on its first exact search.

### Implementation tracking

`dist/lotto-runtime.mjs` builds exact and partial indexes independently when each search type first needs an immutable pool shard. Queries run per selected pool and merge using the same global comparator. Checkbox changes alone fetch nothing. Search-control changes invalidate rendered results and in-flight generations. Tests cover unordered input, all thresholds, pool selection including none, repeated combinations, and bonus exclusion.

Bitmasks and subset hash indexes are not selected. The inverted index is now implemented. Existing exact matching remains the canonical-key Map lookup.

## Main-draw statistics

Implemented in `dist/lotto-stats.mjs`, tested in `tests/lotto-stats.test.mjs`. Main draws only, with bonus balls excluded.

- Per-number counting: a prefix index stores cumulative appearances, eligible-draw counts and last-seen draw positions for each of 52 numbers. Any contiguous selected range uses endpoint subtraction; last positions before its start are discarded. Eligibility uses 1–49 before May 14, 2019; 1–50 before April 14, 2026; 1–52 thereafter. Build O(52N), range lookup O(52), memory O(52N), approximately 0.76 MiB of typed-array storage for the current 1,275 main draws. Last-seen gaps count subsequent selected draws, not elapsed days.
- Combination enumeration: choose all pairs, triplets and quadruplets from each seven-number result (21 + 35 + 35 groups), accumulate canonical-key Maps. Consecutive groups are filtered from the complete maps before ranking. A bounded sorted top-K selection keeps at most 15 rows instead of fully sorting every distinct group: O(MK) time and O(K) selection space for M groups and fixed K=15. Tie order remains count descending, latest date descending, numeric lexicographic order. This is bounded insertion, not a heap.
- Histograms: odd counts, seven-number sums and set-membership overlap with the preceding selected main draw. The first selected draw has no predecessor comparison.
- Period selection: main draws sorted once per statistics engine. Lower/upper-bound binary searches find inclusive custom-date and rule-period boundaries in O(log N); extracting D selected draws costs O(D). Last-N selection uses slicing. A least-recently-used Map cache holds at most 12 ranges; equivalent periods reuse frozen statistics and draw-array results. Presets consume validated build-time results without enumeration; custom/fallback misses enumerate combinations. The prefix index is built lazily on the first custom/fallback calculation. Initialized sections still update their DOM.

Pagination and HTML escaping are in `dist/lotto-view.mjs`, tested in `tests/lotto-view.test.mjs`.

Appearance gaps (`dist/lotto-charts.mjs`): sort selected main draws, retain each appearance’s draw index, and subtract adjacent appearance indices minus one. This counts strictly intervening main draws; UTC date subtraction supplies elapsed days. Compute before pagination so page boundaries retain correct gaps. Complexity O(N log N) sorting, O(N) scan; tested in `tests/lotto-visuals.test.mjs`. Sum-chart buckets use a Map keyed by the lower multiple of ten, O(K) over observed sums. Exact-value tables remain unbinned.

Rule-period evidence: [historical BCLC conditions (1–49)](https://corporate.bclc.com/content/dam/bclccorporate/documents/terms-and-conditions/rules-and-regulations/lotto/lotto-max-game-conditions2014-december24.PDF), [May 14, 2019 changes (1–50)](https://corporate.bclc.com/articles/our-business/2019/lotto-max-enters-new-era--record-jackpots-of-up-to--70m-and-draw.html), and [OLG current rules (1–52)](https://www.olg.ca/en/frequently-asked-questions/lottery-games/lotto-max.html).

Superseded early timings are replaced by the reproducible benchmark below.
# Advanced main-draw charts

Display update: jackpot chart labels are fixed at $10M intervals through $90M on a taller plot. Dollar values use a linear zero-to-$90M mapping; zero is not labeled, preserving low historical jackpots. Extra count overlays were removed from visible chart/table/tooltips, although counts remain in compatibility data. Zoom and nearest-point algorithms are unchanged. History uses the same jackpot metadata; fixed-size number/bonus grid columns prevent row jitter from one- versus two-digit bonuses. The checker is first; its clear-number action invalidates outstanding searches and clears inputs/results without changing pools or threshold.

The bell curve uses exact combination-sum dynamic programming, not a normal approximation. Descending chosen-count and sum loops count each distinct combination once; distributions are cached by number range. Work is O(maximum × 7 × maximumSum), with O(7 × maximumSum) memory. Mixed rule periods are weighted by their selected draw counts. Observed and expected percentages both use the selected main-draw count as denominator. A personal seven-number entry highlights its sum only; it is not a winning-odds prediction or a ticket check.

Hit/miss scans selected main draws chronologically for each of 52 numbers, excludes bonuses, and skips ineligible rule periods. Miss counters start at the selected period boundary; visible columns show only the requested latest 20/50/100 draws. A Set holds session pins; deterministic sorting puts pinned rows first, then the selected frequency/streak order, then number order. Each immutable selected draw array has a WeakMap-backed cache with at most three window results. Pin/sort changes reuse those results, avoiding archive rescans; DOM rendering still occurs. Jackpot series and observed bell data are also cached per selected draw array. Weak keys allow those caches to be collected when ranges leave the bounded statistics cache and are no longer used.

Jackpot metadata joins the workbook’s `max` rows to main draws by date, converting millions into integer dollars. Extra-pool counts remain in compatibility metadata but are no longer chart overlays. Tooltips contain main numbers only. Date zoom and drag selection use lower/upper-bound searches on sorted dates/timestamps. Hover uses nearest-point binary search, choosing the earlier point on an equal-distance tie: O(log D) instead of an O(D) scan per pointer movement. Timestamps are computed once per chart render; unchanged point selections skip repeated detail text updates. Drag zoom ignores tiny gestures; date controls provide an accessible alternative.

## Performance verification (October 6, 2026)

## Build-time summaries and split loading

Implemented in `scripts/lotto-export.mjs`, `dist/lotto-contract.mjs`, `dist/lotto-loader.mjs` and `dist/lotto-runtime.mjs`.

- Partition validated records into main, Maxmillions and Max Plus shards using O(N) scans. SHA-256 of source data/metadata and contract versions identifies immutable filenames. Calculate seven presets using the same statistics algorithms at build time. Retain full JSON/JS compatibility downloads.
- Validate/stage payloads before publication; write immutable files first, compatibility files next, and atomically rename the manifest last. Failure preserves the previous manifest/referenced data and restores compatibility bytes. Existing immutable filenames must match their bytes; retain older snapshots.
- Startup loads only manifest, main and current summary. Other summaries load on period selection; extras only on checker submission. Main metadata includes per-date extra counts without their winning numbers. Max Plus is null before launch. Charts join those counts by date in a Map; no extra-shard fetch is needed for overlays.
- Cache successful/in-flight promises by resource identity, sharing concurrent calls. Evict failures for retry. Recursively freeze accepted payloads. One validated manifest governs the page session; reject schema/snapshot/path/pool/count/coverage mismatches. Empty extras and empty era summaries are valid.
- Optional-summary failure calculates from validated main draws with a notice. Main/manifest failure exposes retry. A failed selected checker pool rejects the whole search, never incomplete matches.
- Independent generation counters implement latest-request-wins for statistics and checker operations. Input changes invalidate old successes and errors in O(1). Completed obsolete downloads may remain cached without replacing current UI.

## Lazy rendering

`dist/lotto-lazy.mjs` retains the latest section state. IntersectionObserver initializes combinations, patterns and each advanced chart independently with a 250px pre-entry margin, then disconnects. Controls force initialization; unsupported observers use eager fallback. Frequency SVG is created only in chart view. Headings/controls/placeholders remain available before content.

Disclosure controllers create exact-value rows only while open, refresh immediately on period/zoom/highlight changes, and clear closed stale rows. Pattern open-state survives period changes. Replaced listeners are detached. Jackpot, bell and hit/miss calculations use independent caches rather than a joint eager summary. Empty/invalid periods hide stale content.

Tradeoffs: several small requests replace one full archive request. Checking all pools eventually downloads all winning-number data. Build output/storage grows; custom ranges and initialized sections still cost calculation/rendering. Retained snapshots need a future retention policy. Compression is still a hosting setting, not enabled by this pass.

## Reproducible calculation benchmarks

The current data-only startup payload (manifest + main + current summary) measures 251,644 bytes raw, 31,452 Gzip or 22,639 Brotli, versus the full archive’s 1,163,104 / 134,195 / 95,217 bytes. That is 78.4% / 76.6% / 76.2% smaller. Each response is compressed separately; HTML/CSS/modules/headers are excluded. Preview compression is not enabled. Real-loader integration verifies exactly three startup resources without extras; browser automation did not expose Performance resource entries, so no browser network trace or page-load timing is claimed.

Browser DOM inspection measured 963 elements and no SVGs/combination cards/closed-table rows at top startup; after visiting lower sections, 3,836 elements, five SVGs and nine cards, still no closed-table rows. Viewport and active state affect these counts. Regression suite: 54 tests passing; workbook extraction preserves its hash.

Run `node scripts/benchmark-lotto.mjs`. It compares the retained test-only baseline with current algorithms and asserts equivalent all-history statistics and partial matches before reporting timings. Regression tests in `tests/lotto-performance.test.mjs` cover binary boundaries, nearest-point ties, cache reuse/eviction, prefix eligibility and last-seen boundaries, top-K tie order, all match thresholds/pools, mixed eras and baseline parity.

Example medians on this development machine, 8,884 records / 1,275 main draws:

| Calculation | Baseline | Optimized |
|---|---:|---:|
| All-history statistics, uncached | 126.243 ms | 73.852 ms |
| Revisited statistics range | 126.243 ms recalculation | 0.002 ms cache lookup |
| Partial match, 3+ numbers, all pools | 1.488 ms | 0.563 ms |
| Hit/miss, latest 100 columns | 1.972 ms recalculation | 0.001 ms cached window |

Samples exclude network transfers, initial index construction, DOM work/rendering and mobile CPU costs. They are not speed guarantees. Rendering remains a separate performance concern. Dataset records must remain immutable for the page session; loading a changed archive creates new engines/indexes. No backend, bitmask matching, incremental archive updates or Web Worker was added in this optimization pass.
