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
test("rendered input is HTML escaped", () => {
  assert.equal(typeof api.escapeHtml, "function");
  assert.equal(api.escapeHtml('<script>"&'), "&lt;script&gt;&quot;&amp;");
});
