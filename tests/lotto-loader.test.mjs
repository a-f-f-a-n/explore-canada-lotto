import test from "node:test";
import assert from "node:assert/strict";
import { bundle, transport } from "./helpers/lotto-transport.mjs";
const moduleUrl = new URL("../dist/lotto-loader.mjs", import.meta.url);
test("concurrent main requests share frozen data and never fetch extra pools", async () => {
  const { createLottoLoader } = await import(moduleUrl),
    t = transport(),
    loader = createLottoLoader(t.fetch);
  const [a, b] = await Promise.all([loader.pool("main"), loader.pool("main")]);
  assert.equal(a, b);
  assert.equal(await loader.pool("main"), a);
  assert.deepEqual(t.requests, ["data/lotto-manifest.json", bundle.manifest.pools.main.path]);
  assert.ok(Object.isFrozen(a.records[0].numbers));
  assert.throws(() => a.records.push({}));
  const summary = await loader.summary("current");
  assert.equal(summary.count, bundle.manifest.summaries.current.count);
  assert.deepEqual(t.requests, [
    "data/lotto-manifest.json",
    bundle.manifest.pools.main.path,
    bundle.manifest.summaries.current.path,
  ]);
});
test("failed HTTP, invalid JSON and wrong snapshots retry without refetching successful manifest", async () => {
  const { createLottoLoader } = await import(moduleUrl),
    t = transport(),
    loader = createLottoLoader(t.fetch),
    path = bundle.manifest.pools.main.path;
  t.failures.set(path, "temporarily unavailable");
  await assert.rejects(loader.pool("main"));
  const wrong = JSON.parse(bundle.files.get(path));
  wrong.snapshot = "0".repeat(64);
  t.failures.set(path, wrong);
  await assert.rejects(loader.pool("main"), /snapshot/);
  await loader.pool("main");
  assert.equal(t.requests.filter((x) => x === "data/lotto-manifest.json").length, 1);
  assert.equal(t.requests.filter((x) => x === path).length, 3);
  const l = createLottoLoader(async () => new Response("not json"));
  await assert.rejects(l.manifest());
  await assert.rejects(l.manifest());
  const frozenManifest = await loader.manifest();
  assert.equal(await loader.manifest(), frozenManifest);
});
