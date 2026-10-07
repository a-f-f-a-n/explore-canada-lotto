import test from "node:test";
import assert from "node:assert/strict";
import { normalizeWorkbook } from "../scripts/lotto-workbook.mjs";
import { validateDataset } from "../dist/lotto-data-validation.mjs";
const api = await import("../dist/lotto-advanced-stats.mjs").catch(() => ({}));
const main = (date, numbers = [1, 2, 3, 4, 5, 6, 7], jackpot = 10000000) => ({
  id: date,
  date,
  pool: "main",
  numbers,
  bonus: 8,
  drawNo: 0,
  jackpot,
});
test("exact sum distribution reconciles all combinations and symmetry", () => {
  assert.equal(typeof api.sumDistribution, "function");
  const small = api.sumDistribution(8, 7);
  assert.equal(small.total, 8);
  assert.deepEqual(small.counts.slice(28, 36), [1, 1, 1, 1, 1, 1, 1, 1]);
  const full = api.sumDistribution(52, 7);
  assert.equal(full.total, 133784560);
  assert.equal(full.counts[28], 1);
  assert.equal(full.counts[343], 1);
  assert.equal(full.counts[30], 2);
  assert.equal(full.counts[180], full.counts[191]);
});
test("bell expectations reconcile counts and percentages across eras", () => {
  assert.equal(typeof api.bellData, "function");
  const draws = [main("2018-01-05"), main("2026-04-14")];
  const rows = api.bellData(draws);
  assert.equal(
    rows.reduce((n, r) => n + r.actual, 0),
    2,
  );
  assert.ok(Math.abs(rows.reduce((n, r) => n + r.expected, 0) - 2) < 1e-10);
  assert.ok(Math.abs(rows.reduce((n, r) => n + r.expectedPercent, 0) - 100) < 1e-8);
  assert.equal(rows.find((r) => r.sum === 28).actual, 2);
  assert.deepEqual(api.bellData([]), []);
});
test("hit/miss excludes bonus, tracks streaks before visible window and marks eligibility", () => {
  assert.equal(typeof api.hitMissData, "function");
  const draws = [
    main("2026-04-14"),
    main("2026-04-17", [2, 3, 4, 5, 6, 7, 9]),
    main("2026-04-21", [2, 3, 4, 5, 6, 7, 9]),
  ];
  const result = api.hitMissData(draws, 2);
  const one = result.rows.find((r) => r.number === 1);
  assert.deepEqual(
    one.cells.map((c) => [c.hit, c.misses]),
    [
      [false, 1],
      [false, 2],
    ],
  );
  assert.equal(one.currentMiss, 2);
  assert.equal(result.rows.find((r) => r.number === 8).count, 0);
  assert.equal(api.hitMissData([main("2018-01-05")], 20).rows[51].cells[0].eligible, false);
});
test("pins precede deterministic sorting without changing data", () => {
  assert.equal(typeof api.sortHitRows, "function");
  const rows = [
    { number: 1, count: 1, currentMiss: 2 },
    { number: 2, count: 3, currentMiss: 0 },
    { number: 3, count: 0, currentMiss: null },
  ];
  assert.deepEqual(
    api.sortHitRows(rows, "frequency", new Set([1])).map((r) => r.number),
    [1, 2, 3],
  );
  assert.deepEqual(
    api.sortHitRows(rows, "miss", new Set()).map((r) => r.number),
    [1, 2, 3],
  );
  assert.equal(rows[0].number, 1);
});
test("jackpot series overlays have independent counts and no extra numbers", () => {
  assert.equal(typeof api.jackpotSeries, "function");
  const draw = main("2026-04-14");
  const series = api.jackpotSeries(
    [draw],
    [draw, { ...draw, pool: "maxplus", drawNo: 1 }, { ...draw, pool: "maxplus", drawNo: 2 }],
  );
  assert.equal(series[0].maxplus, 2);
  assert.equal(series[0].maxmillions, 0);
  assert.deepEqual(series[0].numbers, draw.numbers);
  assert.equal(api.jackpotSeries([main("2018-01-05")], [])[0].maxplus, null);
});
test("jackpot metadata joins by date and invalid amount rejects", () => {
  const sheets = {
    lottery_results: [["Fri September 25 2009", "1,2,3,4,5,6,7", 8]],
    max: [["Date"], ["Fri September 25 2009", 10, "NONE", 0], [null, null, "Total draws", 0]],
    "max plus": [["Date"], [null, null, "Total draws", 0]],
  };
  assert.equal(normalizeWorkbook(sheets)[0].jackpot, 10000000);
  sheets.max[1][1] = -10;
  assert.throws(() => normalizeWorkbook(sheets));
  assert.throws(() => validateDataset({ records: [{ ...main("2026-04-14"), jackpot: -1 }] }));
});
test("drag selection is direction-independent, clamps and ignores tiny gestures", () => {
  assert.equal(typeof api.dragRange, "function");
  assert.deepEqual(api.dragRange(90, 20, 100, 10), [1, 9]);
  assert.equal(api.dragRange(20, 22, 100, 10), null);
  assert.deepEqual(api.dragRange(-50, 200, 100, 10), [0, 9]);
});
