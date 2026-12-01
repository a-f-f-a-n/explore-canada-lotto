import test from "node:test";
import assert from "node:assert/strict";
const api = await import("../dist/lotto-stats.mjs").catch(() => ({}));
const draws = [
  { date: "2026-04-14", pool: "main", numbers: [1, 2, 3, 4, 5, 6, 7], bonus: 8 },
  { date: "2026-04-17", pool: "main", numbers: [1, 2, 3, 8, 9, 10, 11], bonus: 12 },
];
test("main frequencies, combinations and patterns reconcile", () => {
  assert.equal(typeof api.calculateStatistics, "function");
  const s = api.calculateStatistics(draws);
  assert.equal(s.frequencies[0].count, 2);
  assert.equal(s.frequencies[3].count, 1);
  assert.equal(s.frequencies[7].count, 1);
  assert.equal(s.pairs.find((r) => r.numbers.join(",") === "1,2").count, 2);
  assert.equal(s.triplets.find((r) => r.numbers.join(",") === "1,2,3").count, 2);
  assert.deepEqual(s.sumDistribution, [
    { value: 28, count: 1 },
    { value: 44, count: 1 },
  ]);
  assert.deepEqual(s.overlapDistribution, [{ value: 3, count: 1 }]);
  assert.deepEqual(s.oddEven, [{ value: 4, count: 2 }]);
});
test("combination recency ranks the full set before applying the result limit", () => {
  const classic = [
    { date: "2026-11-28", numbers: [21, 22, 23, 24, 25, 26] },
    { date: "2026-11-21", numbers: [1, 2, 3, 4, 5, 6] },
    { date: "2026-11-25", numbers: [1, 2, 3, 4, 5, 6] },
  ];
  const recent = api.calculateCombinationStatistics(classic, { limit: 25, sort: "recent" });
  const frequent = api.calculateCombinationStatistics(classic, { limit: 25 });
  for (const key of ["pairs", "triplets", "quadruplets"]) {
    assert.equal(recent[key].length, 25);
    assert.equal(recent[key][0].lastDate, "2026-11-28");
    assert.equal(recent[key][0].count, 1);
    assert.equal(frequent[key][0].lastDate, "2026-11-25");
    assert.equal(frequent[key][0].count, 2);
  }
});
test("eligible denominators and unavailable values respect rule eras", () => {
  assert.equal(typeof api.calculateStatistics, "function");
  const s = api.calculateStatistics([{ ...draws[0], date: "2018-01-05" }, draws[1]]);
  assert.equal(s.frequencies[51].eligibleDraws, 1);
  assert.equal(s.frequencies[51].count, 0);
  assert.equal(s.frequencies[51].lastDate, null);
  assert.equal(
    api.calculateStatistics([{ ...draws[0], date: "2018-01-05" }]).frequencies[51].percentage,
    null,
  );
});
test("date filters select only main records and inclusive boundaries", () => {
  assert.equal(typeof api.selectMainDraws, "function");
  assert.equal(
    api.selectMainDraws([...draws, { ...draws[0], pool: "maxplus" }], { period: "all" }).length,
    2,
  );
  assert.equal(
    api.selectMainDraws(draws, { period: "custom", from: "2026-04-14", to: "2026-04-14" }).length,
    1,
  );
  assert.throws(() =>
    api.selectMainDraws(draws, { period: "custom", from: "bad", to: "2026-04-14" }),
  );
  assert.throws(() =>
    api.selectMainDraws(draws, { period: "custom", from: "2026-04-17", to: "2026-04-14" }),
  );
  assert.equal(api.selectMainDraws(draws, { period: "era49" }).length, 0);
  assert.equal(api.selectMainDraws(draws, { period: "last20" }).length, 2);
});
