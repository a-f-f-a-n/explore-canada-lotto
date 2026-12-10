import test from "node:test";
import assert from "node:assert/strict";
const api = await import("../dist/lotto-view.mjs").catch(() => ({}));
test("pagination clamps pages and reports empty results", () => {
  assert.equal(typeof api.paginate, "function");
  assert.equal(api.paginate([], 3).page, 1);
  assert.equal(api.paginate([], 3).totalPages, 1);
  assert.deepEqual(
    api.paginate(
      Array.from({ length: 21 }, (_, i) => i),
      9,
    ).items,
    [20],
  );
});
test("history outlines only confirmed jackpot wins", () => {
  const draw = { numbers: [1, 2, 3, 4, 5, 6, 7], bonus: 8, jackpot: 40000000 };
  const won = api.historyRow(draw, "Nov 27, 2026", 2);
  assert.match(won, /result-row jackpot-won/);
  assert.match(won, /won by 2 tickets/);
  const rollover = api.historyRow(draw, "Nov 27, 2026", 0);
  assert.match(rollover, /not won/);
  assert.doesNotMatch(rollover, /jackpot-won/);
  assert.doesNotMatch(api.historyRow(draw, "Nov 27, 2026"), /jackpot-won|not won/);
});
test("history search accepts day-first dates and keeps number searches on main balls", () => {
  const draw = { date: "2026-11-07", numbers: [1, 2, 3, 4, 5, 6, 7], bonus: 8 };
  for (const query of ["7/11", "07/11", "7/11/2026", "07.11.26", "2026-11", "2026-11-07", "07"]) {
    assert.equal(api.historyMatcher(query)(draw), true, query);
  }
  for (const query of ["11/07", "07/11/2025", "2026-01", "08"]) {
    assert.equal(api.historyMatcher(query)(draw), false, query);
  }
});
test("rendered input is HTML escaped", () => {
  assert.equal(typeof api.escapeHtml, "function");
  assert.equal(api.escapeHtml('<script>"&'), "&lt;script&gt;&quot;&amp;");
});
