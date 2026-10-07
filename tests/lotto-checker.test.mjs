import test from "node:test";
import assert from "node:assert/strict";
const api = await import("../dist/lotto-checker.mjs").catch(() => ({}));
const a = {
  id: "a",
  date: "2026-04-14",
  pool: "main",
  numbers: [1, 2, 3, 4, 5, 6, 7],
  bonus: 8,
  drawNo: 0,
};
const b = { ...a, id: "b", date: "2026-04-17", pool: "maxmillions", bonus: null, drawNo: 1 };
test("exact map retains all occurrences and filters pools", () => {
  assert.equal(typeof api.buildExactIndex, "function");
  const index = api.buildExactIndex([a, b]);
  assert.equal(
    api.findMatches([a, b], index, [7, 6, 5, 4, 3, 2, 1], new Set(["main", "maxmillions"]), 7)
      .length,
    2,
  );
  assert.equal(api.findMatches([a, b], index, a.numbers, new Set(["main"]), 7)[0].id, "a");
  assert.equal(api.findMatches([a, b], index, a.numbers, new Set(), 7).length, 0);
});
test("partial intersection excludes bonus and honours every threshold", () => {
  assert.equal(typeof api.findMatches, "function");
  for (const minimum of [3, 4, 5, 6, 7]) {
    const result = api.findMatches(
      [a],
      api.buildExactIndex([a]),
      [1, 2, 3, 4, 5, 6, 8],
      new Set(["main"]),
      minimum,
    );
    assert.equal(result.length, minimum === 7 ? 0 : 1);
    if (result.length) assert.equal(result[0].matchCount, 6);
  }
  assert.equal(
    api.findMatches([a], api.buildExactIndex([a]), [8, 9, 10, 11, 12, 13, 14], new Set(["main"]), 3)
      .length,
    0,
  );
});
test("selection rejects missing, duplicate, fractional and out-of-range entries", () => {
  assert.equal(typeof api.validateSelection, "function");
  assert.deepEqual(
    api.validateSelection(["7", "6", "5", "4", "3", "2", "1"]),
    [1, 2, 3, 4, 5, 6, 7],
  );
  for (const values of [
    ["", 2, 3, 4, 5, 6, 7],
    [1, 1, 3, 4, 5, 6, 7],
    [0, 2, 3, 4, 5, 6, 7],
    [53, 2, 3, 4, 5, 6, 7],
    [1.5, 2, 3, 4, 5, 6, 7],
  ])
    assert.throws(() => api.validateSelection(values));
});
