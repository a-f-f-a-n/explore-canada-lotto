import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import { paginate } from "../dist/lotto-view.mjs";
const api = await import("../dist/lotto-charts.mjs").catch(() => ({}));
test("appearance gaps exclude endpoints and retain gaps across pagination", () => {
  assert.equal(typeof api.appearanceGaps, "function");
  const draws = ["2026-04-14", "2026-04-17", "2026-04-21", "2026-04-24"].map((date, i) => ({
    date,
    pool: "main",
    numbers: i === 0 || i === 3 ? [1, 2, 3, 4, 5, 6, 7] : [2, 3, 4, 5, 6, 7, 8],
  }));
  const rows = api.appearanceGaps(draws, 1);
  assert.equal(rows[0].date, "2026-04-24");
  assert.equal(rows[0].between, 2);
  assert.equal(rows[0].days, 10);
  assert.equal(rows[1].between, null);
  assert.deepEqual(api.appearanceGaps(draws, 52), []);
});
test("appearance gaps remain correct at the actual twenty-row page boundary", () => {
  const draws = Array.from({ length: 41 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 3, 14 + i)).toISOString().slice(0, 10),
    pool: "main",
    numbers: i % 2 === 0 ? [1, 2, 3, 4, 5, 6, 7] : [2, 3, 4, 5, 6, 7, 8],
  }));
  const rows = api.appearanceGaps(draws, 1),
    first = paginate(rows, 1),
    second = paginate(rows, 2);
  assert.equal(first.items.length, 20);
  assert.equal(first.items.at(-1).between, 1);
  assert.equal(first.items.at(-1).days, 2);
  assert.equal(second.items.length, 1);
  assert.equal(second.items[0].between, null);
});
test("sum chart bins preserve all draw counts and fill empty ranges", () => {
  assert.deepEqual(
    api.sumBuckets([
      { value: 101, count: 2 },
      { value: 109, count: 3 },
      { value: 121, count: 4 },
    ]),
    [
      { label: "100–109", value: 5 },
      { label: "110–119", value: 0 },
      { label: "120–129", value: 4 },
    ],
  );
  assert.deepEqual(api.sumBuckets([]), []);
});
test("chart handles zero values, labelled axes and escaping", () => {
  assert.equal(typeof api.barChart, "function");
  const html = api.barChart(
    [
      { label: "<bad>", value: 0 },
      { label: "2", value: 4 },
    ],
    { title: "Frequency", xLabel: "Number", yLabel: "Draw count" },
  );
  assert.ok(html.includes("Draw count"));
  assert.ok(html.includes("&lt;bad&gt;"));
  assert.ok(!html.includes("NaN"));
  assert.ok(html.includes("<title>"));
  assert.ok(html.includes('tabindex="0"'));
});
test("shared theme follows device, persists toggle and tolerates unavailable storage", () => {
  const path = new URL("../dist/theme.js", import.meta.url);
  assert.ok(existsSync(path), "theme controller exists");
  for (const denied of [false, true]) {
    const root = { dataset: {} },
      button = {
        attrs: {},
        setAttribute(k, v) {
          this.attrs[k] = v;
        },
        addEventListener(k, f) {
          this.click = f;
        },
      },
      store = new Map();
    const context = {
      document: { documentElement: root, readyState: "complete", querySelectorAll: () => [button] },
      matchMedia: () => ({ matches: true, addEventListener() {} }),
      localStorage: {
        getItem(k) {
          if (denied) throw Error("denied");
          return store.get(k);
        },
        setItem(k, v) {
          if (denied) throw Error("denied");
          store.set(k, v);
        },
      },
      addEventListener() {},
    };
    vm.runInNewContext(readFileSync(path, "utf8"), context);
    assert.equal(root.dataset.theme, "dark");
    button.click();
    assert.equal(root.dataset.theme, "light");
    assert.equal(button.attrs["aria-pressed"], "false");
    if (!denied) assert.equal(store.get("lottery-theme"), "light");
  }
});
test("combination appearance gaps require the whole group in the main numbers", async () => {
  const { combinationAppearanceGaps } = await import("../dist/lotto-stats.mjs");
  const draws = [
    { date: "2026-11-13", numbers: [1, 2, 3, 4, 5, 6] },
    { date: "2026-11-10", numbers: [1, 2, 3, 5, 6, 7], bonus: 4 },
    { date: "2026-11-06", numbers: [1, 2, 3, 4, 5, 6] },
  ];
  const gaps = (numbers) =>
    combinationAppearanceGaps(draws, numbers).map(({ date, between, days }) => [
      date,
      between,
      days,
    ]);
  assert.deepEqual(gaps([1, 2]), [
    ["2026-11-13", 0, 3],
    ["2026-11-10", 0, 4],
    ["2026-11-06", null, null],
  ]);
  assert.deepEqual(gaps([1, 2, 3]), gaps([1, 2]));
  assert.deepEqual(gaps([1, 2, 3, 4]), [
    ["2026-11-13", 1, 7],
    ["2026-11-06", null, null],
  ]);
});
