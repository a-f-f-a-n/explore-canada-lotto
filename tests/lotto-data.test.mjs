import test from "node:test";
import assert from "node:assert/strict";
const api = await import("../scripts/lotto-data-validation.mjs").catch(() => ({}));
const record = {
  id: "main:2026-04-14:0",
  date: "2026-04-14",
  pool: "main",
  numbers: [1, 2, 3, 4, 5, 6, 52],
  bonus: 8,
  drawNo: 0,
};
test("valid current draw survives validation", () => {
  assert.equal(typeof api.validateDataset, "function");
  assert.doesNotThrow(() => api.validateDataset({ records: [record] }));
});
test("malformed numbers, era ranges, bonus, dates and duplicate keys reject", () => {
  assert.equal(typeof api.validateDataset, "function");
  for (const bad of [
    { numbers: [1, 2, 3, 4, 5, 6] },
    { numbers: [1, 2, 3, 4, 5, 6, 6] },
    { date: "2018-01-05" },
    { bonus: 1 },
    { date: "2026-02-30" },
    { date: "2099-01-01" },
  ])
    assert.throws(() => api.validateDataset({ records: [{ ...record, ...bad }] }));
  assert.throws(() => api.validateDataset({ records: [record, record] }));
});
test("malformed archive metadata rejects before browser rendering", () => {
  for (const bad of [{ lastDraw: "bad" }, { retrievedAt: "2026-02-30" }, { version: 2 }])
    assert.throws(() =>
      api.validateDataset({
        version: 1,
        lastDraw: record.date,
        retrievedAt: "2026-10-06",
        records: [record],
        ...bad,
      }),
    );
});
