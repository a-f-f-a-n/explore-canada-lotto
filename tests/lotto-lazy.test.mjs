import test from "node:test";
import assert from "node:assert/strict";
const url = new URL("../dist/lotto-lazy.mjs", import.meta.url);
test("offscreen sections render latest state only when observed or forced; dispose disconnects", async () => {
  const { deferSection } = await import(url);
  let callback,
    disconnected = 0;
  class Observer {
    constructor(fn, options) {
      callback = fn;
      assert.equal(options.rootMargin, "250px");
    }
    observe() {}
    disconnect() {
      disconnected++;
    }
  }
  const target = { textContent: "" },
    controller = deferSection(target, (v) => (target.textContent = v), { Observer });
  controller.update("old");
  controller.update("latest");
  assert.equal(target.textContent, "");
  callback([{ isIntersecting: true }]);
  assert.equal(target.textContent, "latest");
  assert.equal(disconnected, 1);
  controller.update("new");
  assert.equal(target.textContent, "new");
  controller.dispose();
  controller.update("disposed");
  assert.equal(target.textContent, "new");
  const forced = { textContent: "" },
    c = deferSection(forced, (v) => (forced.textContent = v), { Observer });
  c.ensure();
  c.update("forced");
  assert.equal(forced.textContent, "forced");
  const fallback = { textContent: "" },
    d = deferSection(fallback, (v) => (fallback.textContent = v), { Observer: null });
  d.update("fallback");
  assert.equal(fallback.textContent, "fallback");
});
test("closed disclosures have no stale rows; open tables refresh current state and detach listeners", async () => {
  const { deferDisclosure } = await import(url),
    details = new EventTarget();
  details.open = false;
  const target = { textContent: "" };
  const c = deferDisclosure(details, target, (v) => (target.textContent = `rows:${v}`));
  c.update("old");
  c.update("latest");
  assert.equal(target.textContent, "");
  details.open = true;
  details.dispatchEvent(new Event("toggle"));
  assert.equal(target.textContent, "rows:latest");
  c.update("changed");
  assert.equal(target.textContent, "rows:changed");
  details.open = false;
  details.dispatchEvent(new Event("toggle"));
  c.update("fresh");
  assert.equal(target.textContent, "");
  details.open = true;
  details.dispatchEvent(new Event("toggle"));
  assert.equal(target.textContent, "rows:fresh");
  c.dispose();
  details.open = false;
  details.dispatchEvent(new Event("toggle"));
  assert.equal(target.textContent, "rows:fresh");
});
test("advanced chart methods compute independently using main overlay metadata", async () => {
  const { createAdvancedEngine } = await import("../dist/lotto-advanced-stats.mjs");
  const draw = {
    pool: "main",
    date: "2026-04-14",
    numbers: [1, 2, 3, 4, 5, 6, 7],
    bonus: 8,
    jackpot: 10000000,
  };
  const draws = Object.freeze([draw]),
    engine = createAdvancedEngine(draws, [{ date: draw.date, maxmillions: 3, maxplus: 21 }]);
  assert.equal(engine.series(draws)[0].maxmillions, 3);
  assert.equal(engine.series(draws)[0].maxplus, 21);
  assert.equal(engine.series(draws), engine.series(draws));
  assert.equal(engine.bell(draws), engine.bell(draws));
  assert.deepEqual(engine.summary(draws), {
    series: engine.series(draws),
    bell: engine.bell(draws),
  });
});
