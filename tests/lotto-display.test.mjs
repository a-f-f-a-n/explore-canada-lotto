import test from "node:test";
import assert from "node:assert/strict";
test("jackpot axis labels each ten million to ninety without cropping low historical jackpots", async () => {
  const { jackpotAxis } = await import("../dist/lotto-charts.mjs"),
    axis = jackpotAxis(35, 440);
  assert.deepEqual(
    axis.ticks.map((r) => r.value),
    [10, 20, 30, 40, 50, 60, 70, 80, 90],
  );
  assert.equal(axis.position(90000000), 35);
  assert.equal(axis.position(10000000), 395);
  assert.equal(axis.position(5000000), 417.5);
});
test("history row includes formatted jackpot and separates seven numbers from bonus", async () => {
  const { historyRow } = await import("../dist/lotto-view.mjs");
  const html = historyRow(
    { date: "2026-09-29", numbers: [6, 10, 13, 22, 23, 43, 49], bonus: 17, jackpot: 70000000 },
    "Sep 29, 2026",
  );
  assert.match(html, /Jackpot: \$70,000,000/);
  assert.match(html, /class="draw-numbers"/);
  assert.match(html, /Bonus: 17/);
  assert.equal((html.match(/class="ball"/g) || []).length, 7);
  assert.match(
    historyRow(
      { date: "2009-09-25", numbers: [1, 2, 3, 4, 5, 6, 7], bonus: 8, jackpot: null },
      "<unsafe>",
    ),
    /Jackpot: unavailable/,
  );
  assert.match(
    historyRow({ numbers: [1, 2, 3, 4, 5, 6, 7], bonus: 8 }, "<unsafe>"),
    /&lt;unsafe&gt;/,
  );
});

test("bonus is an adjacent, separately labelled ball and never receives a main-match mark", async () => {
  const { drawNumbers } = await import("../dist/lotto-view.mjs");
  const html = drawNumbers([6, 10, 13, 22, 23, 43, 49], 17, [6, 17]);
  assert.ok(
    html.includes('class="ball bonus-ball"'),
    "Bonus should use the same circular ball markup",
  );
  assert.ok(html.includes('aria-label="Bonus: 17"'));
  assert.equal((html.match(/class="ball matched"/g) || []).length, 1);
  assert.ok(!html.includes("bonus-ball matched"));
  assert.ok(!drawNumbers([1, 2, 3, 4, 5, 6, 7], null).includes("bonus-ball"));
  assert.ok(!drawNumbers([1, 2, 3, 4, 5, 6, 7], undefined).includes("bonus-ball"));
});
