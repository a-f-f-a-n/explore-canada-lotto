import test from "node:test";
import assert from "node:assert/strict";

const api = await import("../dist/lotto-extra-hit.mjs").catch(() => ({}));
const main = (date) => ({ date, pool: "main", numbers: [1, 2, 3, 4, 5, 6, 7] });
const extra = (date, numbers, pool = "maxmillions") => ({ date, pool, numbers });
const dates = [main("2026-04-14"), main("2026-04-17"), main("2026-04-21")];
const records = [
  extra("2026-04-14", [1, 2, 3, 4, 5, 6, 7]),
  extra("2026-04-14", [1, 2, 8, 9, 10, 11, 12]),
  extra("2026-04-14", [1, 3, 8, 9, 10, 11, 12]),
  extra("2026-04-14", [1, 4, 8, 9, 10, 11, 12]),
  extra("2026-04-17", [2, 3, 4, 5, 6, 7, 8]),
  extra("2026-04-21", [2, 3, 4, 5, 6, 7, 8]),
  extra("2026-04-14", [2, 3, 4, 5, 6, 7, 8], "maxplus"),
];

// Catches mixing pools, counting dates instead of combinations, or dividing by seven balls.
test("extra heatmap counts each pool's combinations separately for each date", () => {
  assert.equal(typeof api.createExtraHitEngine, "function");
  const data = api.createExtraHitEngine(records, "maxmillions").get(dates, 20);
  const one = data.rows[0];
  assert.deepEqual(data.dates, ["2026-04-14", "2026-04-17", "2026-04-21"]);
  assert.equal(one.count, 4);
  assert.deepEqual(
    one.cells.map(({ count, total, percent, misses }) => [count, total, percent, misses]),
    [
      [4, 4, 100, 0],
      [0, 1, 0, 1],
      [0, 1, 0, 2],
    ],
  );
  assert.equal(data.rows[1].cells[0].percent, 50);
  const plus = api.createExtraHitEngine(records, "maxplus").get(dates, 20);
  assert.equal(plus.rows[0].count, 0);
  assert.equal(plus.rows[1].count, 1);
  assert.equal(plus.totalCombinations, 1);
});

// Catches counting unavailable dates as misses, losing pre-window streaks, or era errors.
test("misses count only recorded pool dates within the selected period and survive windowing", () => {
  assert.equal(typeof api.createExtraHitEngine, "function");
  const engine = api.createExtraHitEngine(records, "maxmillions");
  const selected = [dates[0], main("2026-04-15"), dates[1], dates[2]];
  const data = engine.get(selected, 2);
  assert.deepEqual(
    data.rows[0].cells.map((c) => c.misses),
    [1, 2],
  );
  assert.equal(engine.get(selected, 20).rows[0].cells[1].status, "unavailable");
  assert.equal(engine.get([dates[2]], 20).rows[0].cells[0].misses, 1);
  assert.equal(engine.get(selected, 2), data);
  const old = api.createExtraHitEngine([], "maxplus").get([main("2026-04-10")], 20);
  assert.equal(old.rows[0].cells[0].status, "ineligible");
  const era = api
    .createExtraHitEngine([extra("2018-01-05", [1, 2, 3, 4, 5, 6, 7])], "maxmillions")
    .get([main("2018-01-05")], 20);
  assert.equal(era.rows[49].cells[0].status, "ineligible");
  assert.deepEqual(engine.get([], 20).dates, []);
  assert.throws(() => api.createExtraHitEngine(records, "main"), /pool/i);
});

// Catches losing multiplier badges, treating unknown dates as zero, or hiding exact percentages.
test("heatmap markup exposes multipliers, distinct missing cells and accessible exact values", () => {
  assert.equal(typeof api.extraHitMatrixMarkup, "function");
  const data = api
    .createExtraHitEngine(records, "maxmillions")
    .get([dates[0], main("2026-04-15"), dates[1]], 20);
  const html = api.extraHitMatrixMarkup(data);
  assert.match(html, /×4/);
  assert.match(html, /4 of 4 combinations \(100\.0%\)/);
  assert.match(html, /data-level="5"/);
  assert.match(html, /No Maxmillions/);
  assert.match(html, /1 consecutive draw-date misses/);
  assert.match(html, /scope="row"/);
  assert.match(html, /data-cell="0:0"/);
});

test("Maxmillions collapses consecutive empty dates without changing hits or streaks", () => {
  assert.equal(typeof api.extraHitColumns, "function");
  const selected = [
    main("2026-04-10"),
    dates[0],
    main("2026-04-15"),
    main("2026-04-16"),
    dates[1],
    main("2026-04-20"),
    dates[2],
    main("2026-04-24"),
  ];
  const data = api.createExtraHitEngine(records, "maxmillions").get(selected, 20);
  const columns = api.extraHitColumns(data);
  assert.deepEqual(
    columns.map((c) => c.kind),
    ["gap", "date", "gap", "date", "gap", "date", "gap"],
  );
  assert.deepEqual(columns[2].dates, ["2026-04-15", "2026-04-16"]);
  assert.equal(columns[3].index, 4);
  assert.equal(data.rows[0].count, 4);
  assert.equal(data.rows[0].currentMiss, 2);
  const html = api.extraHitMatrixMarkup(data);
  assert.equal((html.match(/class="extra-gap-heading"/g) || []).length, 4);
  assert.match(html, /2026-04-15, 2026-04-16/);
  assert.match(html, /data-cell="0:4"/);
  assert.doesNotMatch(html, /data-cell="0:2"/);
  const plus = api.createExtraHitEngine(records, "maxplus").get(selected, 20);
  assert.equal(api.extraHitColumns(plus).length, 8);
  assert.ok(api.extraHitColumns(plus).every((c) => c.kind === "date"));
  const empty = api.createExtraHitEngine([], "maxmillions");
  assert.equal(api.extraHitColumns(empty.get(selected, 20)).length, 1);
  assert.deepEqual(api.extraHitColumns(empty.get([], 20)), []);
});

test("date headers show pool combination totals without treating missing records as zero", () => {
  const selected = [dates[0], main("2026-04-15"), dates[1]];
  const millions = api.extraHitMatrixMarkup(
    api.createExtraHitEngine(records, "maxmillions").get(selected),
  );
  assert.ok(
    millions.includes('class="extra-date-count"'),
    "A horizontal totals row must precede the dates",
  );
  assert.ok(millions.includes('aria-label="2026-04-14: 4 Maxmillions combinations drawn"'));
  assert.ok(millions.includes('aria-label="2026-04-17: 1 Maxmillions combinations drawn"'));
  assert.ok(millions.includes('rowspan="2"'));
  const plus = api.extraHitMatrixMarkup(api.createExtraHitEngine(records, "maxplus").get(selected));
  assert.ok(plus.includes('aria-label="2026-04-14: 1 Max Plus combinations drawn"'));
  assert.ok(plus.includes('aria-label="2026-04-15: No Max Plus combinations recorded"'));
  assert.ok(!plus.includes("0 draws"));
});

test("heatmap shade bands retain inclusive percentage boundaries", () => {
  for (const [appearances, expectedLevel] of [
    [1, 1],
    [2, 1],
    [3, 2],
    [4, 2],
    [5, 3],
    [7, 3],
    [8, 4],
    [10, 4],
    [11, 5],
  ]) {
    const combinations = Array.from({ length: 20 }, (_, index) =>
      extra("2026-04-14", index < appearances ? [1, 2, 3, 4, 5, 6, 7] : [2, 3, 4, 5, 6, 7, 8]),
    );
    const data = api.createExtraHitEngine(combinations, "maxmillions").get([dates[0]]);
    const html = api.extraHitMatrixMarkup(data);
    assert.ok(
      new RegExp(`class="extra-hit-ball"\\s+data-level="${expectedLevel}">\\s*1(?:<|\\s)`).test(
        html,
      ),
      `${appearances} of 20 combinations should use shade ${expectedLevel}`,
    );
  }
});
