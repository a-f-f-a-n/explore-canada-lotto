# Algorithm decisions

## Historical number checker

Status: implemented. Source: `dist/lotto-checker.mjs`; regression tests: `tests/lotto-checker.test.mjs`.

### Partial matches: set intersection

Create one JavaScript Set of the seven entered numbers. For each record in the selected draw pools, count how many of its seven winning numbers belong to the Set. Return records meeting the minimum match count, together with the matched numbers for highlighting. Bonus numbers are excluded.

Cost: O(7N) time for N selected records, O(7) working space excluding results. Reuse the query Set across records.

### Exact matches: canonical-key hash map

Sort seven numbers and join them with commas to create a canonical key. Build a JavaScript Map from each key to all historical records containing that combination. Retain multiple dates and draw pools. Search one key, then filter its occurrences by the selected pools.

Cost: O(N) index entries with fixed-size seven-number keys; average O(1) key lookup plus processing the matching occurrences. Build once per dataset load.

### Implementation tracking

The exact index is built once when `dist/lotto-page.mjs` loads the archive. Search-control changes invalidate rendered results. Tests cover unordered input, exact and partial thresholds, pool selection including none, repeated combinations, and bonus exclusion.

Bitmasks, inverted indexes, and subset hash indexes are not selected for this version. Reconsider only after profiling real searches.

## Main-draw statistics

Implemented in `dist/lotto-stats.mjs`, tested in `tests/lotto-stats.test.mjs`. Main draws only, with bonus balls excluded.

- Per-number counting: 52 fixed counters, eligible denominators based on 1–49 before May 14, 2019; 1–50 before April 14, 2026; 1–52 thereafter. Frequency percentages use only eligible draws. Last-seen gaps count subsequent draws within the selected period, not elapsed days.
- Combination enumeration: choose all pairs, triplets and quadruplets from each seven-number result (21 + 35 + 35 groups), accumulate canonical-key Maps. Consecutive groups are filtered from the complete maps before ranking. Top 15: count descending, latest date descending, numeric lexicographic order.
- Histograms: odd counts, seven-number sums and set-membership overlap with the preceding selected main draw. The first selected draw has no predecessor comparison.
- Period selection: chronological main-only filtering, inclusive custom dates and last-N slicing. Sorting is O(N log N); counting and fixed-size enumeration are O(N) before ranking the distinct groups. Memory is proportional to distinct observed groups.

Pagination and HTML escaping are in `dist/lotto-view.mjs`, tested in `tests/lotto-view.test.mjs`.

Appearance gaps (`dist/lotto-charts.mjs`): sort selected main draws, retain each appearance’s draw index, and subtract adjacent appearance indices minus one. This counts strictly intervening main draws; UTC date subtraction supplies elapsed days. Compute before pagination so page boundaries retain correct gaps. Complexity O(N log N) sorting, O(N) scan; tested in `tests/lotto-visuals.test.mjs`. Sum-chart buckets use a Map keyed by the lower multiple of ten, O(K) over observed sums. Exact-value tables remain unbinned.

Rule-period evidence: [historical BCLC conditions (1–49)](https://corporate.bclc.com/content/dam/bclccorporate/documents/terms-and-conditions/rules-and-regulations/lotto/lotto-max-game-conditions2014-december24.PDF), [May 14, 2019 changes (1–50)](https://corporate.bclc.com/articles/our-business/2019/lotto-max-enters-new-era--record-jackpots-of-up-to--70m-and-draw.html), and [OLG current rules (1–52)](https://www.olg.ca/en/frequently-asked-questions/lottery-games/lotto-max.html).

Measured on the full 8,884-record local archive: index construction about 20 ms; exact query about 0.35 ms; partial query about 13–28 ms including sorting. These are development-machine samples, not a latency guarantee.
# Advanced main-draw charts

The bell curve uses exact combination-sum dynamic programming, not a normal approximation. Descending chosen-count and sum loops count each distinct combination once; distributions are cached by number range. Work is O(maximum × 7 × maximumSum), with O(7 × maximumSum) memory. Mixed rule periods are weighted by their selected draw counts. Observed and expected percentages both use the selected main-draw count as denominator. A personal seven-number entry highlights its sum only; it is not a winning-odds prediction or a ticket check.

Hit/miss scans selected main draws chronologically for each of 52 numbers, excludes bonuses, and skips ineligible rule periods. Miss counters start at the selected period boundary; visible columns show only the requested latest 20/50/100 draws. A Set holds session pins; deterministic sorting puts pinned rows first, then the selected frequency/streak order, then number order.

Jackpot metadata joins the workbook’s `max` rows to main draws by date, converting millions into integer dollars. Extra-pool records are counted by date in a Map and rendered as independent optional overlays on a separate count axis. Tooltips contain main numbers only. Drag zoom maps horizontal coordinates to actual date timestamps, selects enclosed draws and ignores tiny gestures; date controls provide an accessible alternative.
