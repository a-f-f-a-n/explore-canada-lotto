import test from "node:test";
import assert from "node:assert/strict";
import { findMatches, buildExactIndex } from "../dist/lotto-checker.mjs";
import { calculateStatistics, selectMainDraws } from "../dist/lotto-stats.mjs";
import { validateDataset } from "../scripts/lotto-data-validation.mjs";
const query = [1, 2, 3, 4, 5, 6, 7];
test("every partial threshold has a distinct boundary", () => {
  const records = [3, 4, 5, 6, 7].map((count) => ({
    id: String(count),
    date: "2026-04-14",
    pool: "main",
    drawNo: 0,
    bonus: 52,
    numbers: [...query.slice(0, count), ...Array.from({ length: 7 - count }, (_, i) => 20 + i)],
  }));
  for (const minimum of [3, 4, 5, 6, 7]) {
    const matches = findMatches(
      records,
      buildExactIndex(records),
      query,
      new Set(["main"]),
      minimum,
    );
    assert.deepEqual(
      matches.map((r) => r.matchCount),
      Array.from({ length: 8 - minimum }, (_, i) => 7 - i),
    );
  }
});
test("deterministic match ties use date, pool and extra position", () => {
  const records = [
    ["2026-04-14", "main", 0],
    ["2026-04-17", "maxplus", 2],
    ["2026-04-17", "maxmillions", 2],
    ["2026-04-17", "maxmillions", 1],
  ].map(([date, pool, drawNo], i) => ({
    id: String(i),
    date,
    pool,
    drawNo,
    numbers: query,
    bonus: null,
  }));
  assert.deepEqual(
    findMatches(
      records,
      buildExactIndex(records),
      query,
      new Set(["main", "maxmillions", "maxplus"]),
      7,
    ).map((r) => r.id),
    ["3", "2", "1", "0"],
  );
});
test("era 50 range and never-seen gaps", () => {
  const r = {
    id: "m",
    date: "2020-01-03",
    pool: "main",
    drawNo: 0,
    numbers: [1, 2, 3, 4, 5, 6, 51],
    bonus: 8,
  };
  assert.throws(() => validateDataset({ records: [r] }));
  r.numbers[6] = 50;
  assert.doesNotThrow(() => validateDataset({ records: [r] }));
  const stats = calculateStatistics([r]);
  assert.equal(stats.frequencies[48].drawsAgo, null);
  assert.equal(stats.frequencies[49].eligibleDraws, 1);
  assert.equal(stats.frequencies[50].eligibleDraws, 0);
  assert.equal(selectMainDraws([r], { period: "era50" }).length, 1);
});
test("last N truncation and deterministic combination ties", () => {
  const records = Array.from({ length: 25 }, (_, i) => ({
    date: `2026-05-${String(i + 1).padStart(2, "0")}`,
    pool: "main",
    numbers: query,
    bonus: 8,
  }));
  assert.equal(selectMainDraws(records, { period: "last20" })[0].date, "2026-05-06");
  const s = calculateStatistics(records);
  assert.deepEqual(s.pairs[0].numbers, [1, 2]);
  assert.deepEqual(s.consecutiveTriplets[0].numbers, [1, 2, 3]);
});
