import test from "node:test";
import assert from "node:assert/strict";
const api = await import("../scripts/lotto-workbook.mjs").catch(() => ({}));
const main = ["Fri September 25 2009", "1,2,3,4,5,6,7", 8];
const sheets = () => ({
  lottery_results: [main],
  max: [
    ["Date", "Jackpot", "Winner?", "# of maxmillions"],
    ["Fri September 25 2009", 10, "NONE"],
    [null, null, "Total draws", 0],
  ],
  "max plus": [
    ["Date"],
    ["Tue April 14 2026", 25, "NONE", 1, "1,2,3,4,5,6,52"],
    [null, null, "Total draws", 1],
  ],
});
test("reader retains first main draw with or without recognized header and reconciles zero extras", () => {
  assert.equal(typeof api.normalizeWorkbook, "function");
  for (const header of [[], [[null, "Winning Numbers", "Bonus", "Date"]]]) {
    const s = sheets();
    s.lottery_results = [...header, main];
    const r = api.normalizeWorkbook(s);
    assert.equal(r[0].date, "2009-09-25");
    assert.equal(r.length, 2);
  }
});
test("malformed dates, missing dates, mismatch and missing footer reject export", () => {
  assert.equal(typeof api.normalizeWorkbook, "function");
  for (const value of [null, "Fri February 30 2026", "bad"]) {
    const s = sheets();
    s.lottery_results = [[value, main[1], 8]];
    assert.throws(() => api.normalizeWorkbook(s));
  }
  const s = sheets();
  s.max.pop();
  assert.throws(() => api.normalizeWorkbook(s));
  const mismatch = sheets();
  mismatch["max plus"][1][3] = 2;
  assert.throws(() => api.normalizeWorkbook(mismatch));
});
