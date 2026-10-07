import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { referenceStatistics } from "./helpers/lotto-reference.mjs";
const fast = await import("../dist/lotto-performance.mjs").catch(() => ({}));
const checker = await import("../dist/lotto-checker.mjs");
const stats = await import("../dist/lotto-stats.mjs");
const advanced = await import("../dist/lotto-advanced-stats.mjs");
const records = JSON.parse(
  fs.readFileSync(new URL("../dist/data/lotto-draws.json", import.meta.url)),
).records;
const main = (date, numbers) => ({ date, pool: "main", numbers, bonus: 8, drawNo: 0 });
const fixture = [
  main("2018-01-05", [1, 2, 3, 4, 5, 6, 7]),
  main("2026-04-14", [2, 3, 4, 5, 6, 7, 52]),
  main("2026-04-17", [1, 3, 4, 5, 6, 7, 51]),
];
test("binary boundaries include duplicate endpoints and nearest-point ties favour earlier point", () => {
  assert.equal(typeof fast.lowerBound, "function");
  const rows = [1, 3, 3, 7];
  assert.equal(fast.lowerBound(rows, 3), 1);
  assert.equal(fast.upperBound(rows, 3), 3);
  assert.equal(fast.lowerBound([], 3), 0);
  assert.equal(fast.nearestIndex(rows, 5), 2);
  assert.equal(fast.nearestIndex([], 5), -1);
  assert.equal(fast.nearestIndex(rows, -9), 0);
  assert.equal(fast.nearestIndex(rows, 99), 3);
  assert.deepEqual(fast.sliceDateRange(fixture, "2026-04-14", "2026-04-14"), [fixture[1]]);
  assert.deepEqual(fast.sliceDateRange(fixture, "2027-01-01", "2027-02-01"), []);
});
test("bounded memo reuses recent calculations and evicts least recently used results", () => {
  assert.equal(typeof fast.boundedMemo, "function");
  const memo = fast.boundedMemo(2);
  let calls = 0;
  const calc = () => ++calls;
  assert.equal(memo.get("a", calc), 1);
  assert.equal(memo.get("b", calc), 2);
  assert.equal(memo.get("a", calc), 1);
  memo.get("c", calc);
  assert.equal(memo.get("a", calc), 1);
  assert.equal(memo.get("b", calc), 4);
  assert.throws(() => fast.boundedMemo(0));
});
test("top-k preserves full-sort ordering, ties and does not mutate source", () => {
  assert.equal(typeof fast.topK, "function");
  const rows = [
    { score: 2, id: 3 },
    { score: 5, id: 2 },
    { score: 5, id: 1 },
    { score: 1, id: 4 },
  ];
  const compare = (a, b) => b.score - a.score || a.id - b.id;
  assert.deepEqual(
    fast.topK(rows, 2, compare).map((r) => r.id),
    [1, 2],
  );
  assert.deepEqual(
    rows.map((r) => r.id),
    [3, 2, 1, 4],
  );
  assert.deepEqual(fast.topK(rows, 0, compare), []);
  let seed = 9;
  const many = Array.from({ length: 500 }, (_, id) => {
    seed = (seed * 16807) % 2147483647;
    return { id, score: seed % 20 };
  });
  assert.deepEqual(fast.topK(many, 15, compare), [...many].sort(compare).slice(0, 15));
});
test("prefix counts honour selected-range endpoints, last appearance and rule eligibility", () => {
  assert.equal(typeof stats.buildFrequencyIndex, "function");
  const index = stats.buildFrequencyIndex(fixture);
  const rows = index.range(1, 3);
  assert.equal(rows[0].count, 1);
  assert.equal(rows[0].lastDate, "2026-04-17");
  assert.equal(rows[0].drawsAgo, 0);
  assert.equal(rows[51].count, 1);
  assert.equal(rows[51].eligibleDraws, 2);
  assert.equal(rows[51].drawsAgo, 1);
  assert.equal(index.range(0, 1)[51].percentage, null);
  assert.equal(index.range(1, 2)[0].lastDate, null);
  assert.equal(index.range(1, 2)[0].drawsAgo, null);
  assert.equal(index.range(1, 1)[0].eligibleDraws, 0);
});
test("statistics engine reuses identical ranges and isolates caches by dataset", () => {
  assert.equal(typeof stats.createStatisticsEngine, "function");
  const engine = stats.createStatisticsEngine(fixture);
  const all = engine.get({ period: "all" });
  assert.strictEqual(engine.get({ period: "all" }), all);
  assert.strictEqual(engine.get({ period: "custom", from: "2018-01-05", to: "2026-04-17" }), all);
  assert.equal(all.stats.frequencies[0].count, 2);
  assert.throws(() => {
    all.stats.frequencies[0].count = 99;
  });
  assert.equal(
    stats.createStatisticsEngine(fixture.slice(1)).get({ period: "all" }).stats.frequencies[0]
      .count,
    1,
  );
  assert.equal(
    engine.get({ period: "custom", from: "2027-01-01", to: "2027-02-01" }).draws.length,
    0,
  );
  assert.throws(() => engine.get({ period: "custom", from: "bad", to: "2026-04-17" }));
});
test("prefix frequencies agree with independent scans across real archive ranges", () => {
  assert.equal(typeof stats.buildFrequencyIndex, "function");
  const main = records
      .filter((r) => r.pool === "main")
      .sort((a, b) => a.date.localeCompare(b.date)),
    index = stats.buildFrequencyIndex(main);
  for (const [start, end] of [
    [0, main.length],
    [1, 2],
    [500, 510],
    [main.length - 20, main.length],
    [0, 0],
  ]) {
    const selected = main.slice(start, end),
      rows = index.range(start, end);
    for (let n = 1; n <= 52; n++) {
      const appearances = selected
          .map((r, i) => (r.numbers.includes(n) ? i : -1))
          .filter((i) => i >= 0),
        eligible = selected.filter(
          (r) => n <= (r.date < "2019-05-14" ? 49 : r.date < "2026-04-14" ? 50 : 52),
        ).length,
        last = appearances.at(-1);
      assert.deepEqual(rows[n - 1], {
        number: n,
        count: appearances.length,
        eligibleDraws: eligible,
        percentage: eligible ? (appearances.length / eligible) * 100 : null,
        lastDate: last === undefined ? null : selected[last].date,
        drawsAgo: last === undefined ? null : selected.length - 1 - last,
      });
    }
  }
});
test("inverted checker agrees with independent set intersection for every threshold and pool", () => {
  assert.equal(typeof checker.buildPartialIndex, "function");
  const exact = checker.buildExactIndex(records),
    partial = checker.buildPartialIndex(records);
  const query = [2, 4, 20, 23, 25, 41, 47],
    q = new Set(query);
  for (const pools of [
    new Set(),
    new Set(["main"]),
    new Set(["maxmillions"]),
    new Set(["maxplus"]),
    new Set(["main", "maxmillions", "maxplus"]),
  ])
    for (const minimum of [3, 4, 5, 6, 7]) {
      const want = records
        .filter((r) => pools.has(r.pool))
        .map((r) => ({ ...r, matchedNumbers: r.numbers.filter((n) => q.has(n)) }))
        .filter((r) => r.matchedNumbers.length >= minimum)
        .map((r) => ({ ...r, matchCount: r.matchedNumbers.length }))
        .sort(
          (a, b) =>
            b.matchCount - a.matchCount ||
            b.date.localeCompare(a.date) ||
            a.pool.localeCompare(b.pool) ||
            a.drawNo - b.drawNo,
        );
      assert.deepEqual(checker.findMatches(records, exact, query, pools, minimum, partial), want);
    }
});
test("advanced engine reuses hit/miss windows and summaries without leaking between periods", () => {
  assert.equal(typeof advanced.createAdvancedEngine, "function");
  const engine = advanced.createAdvancedEngine(fixture),
    all = Object.freeze([...fixture]),
    recent = Object.freeze(fixture.slice(1));
  const hits = engine.hit(all, 20),
    summary = engine.summary(all);
  assert.strictEqual(engine.hit(all, 20), hits);
  assert.strictEqual(engine.summary(all), summary);
  assert.notStrictEqual(engine.hit(all, 50), hits);
  assert.equal(engine.hit(recent, 20).rows[0].count, 1);
  assert.equal(engine.hit(all, 20).rows[0].count, 2);
  assert.equal(
    engine.summary(recent).bell.reduce((n, r) => n + r.actual, 0),
    2,
  );
});
test("partial indexes reject cross-dataset reuse", () => {
  const other = [fixture[0]];
  const partial = checker.buildPartialIndex(other);
  assert.throws(() =>
    checker.findMatches(
      fixture,
      checker.buildExactIndex(fixture),
      [1, 2, 3, 4, 5, 6, 7],
      new Set(["main"]),
      3,
      partial,
    ),
  );
});
test("optimized statistics retain every baseline value and ranking across rule periods", () => {
  const engine = stats.createStatisticsEngine(records);
  for (const filter of [
    { period: "all" },
    { period: "current" },
    { period: "era49" },
    { period: "era50" },
    { period: "last20" },
    { period: "custom", from: "2019-05-10", to: "2019-05-21" },
  ]) {
    const actual = engine.get(filter);
    assert.deepEqual(actual.stats, referenceStatistics(actual.draws));
  }
});
