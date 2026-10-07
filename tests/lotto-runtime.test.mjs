import test from "node:test";
import assert from "node:assert/strict";
import { archive, bundle, transport } from "./helpers/lotto-transport.mjs";
import {
  selectMainDraws,
  calculateStatistics,
  createStatisticsEngine,
} from "../dist/lotto-stats.mjs";
import { buildExactIndex, findMatches } from "../dist/lotto-checker.mjs";
const moduleUrl = new URL("../dist/lotto-runtime.mjs", import.meta.url);
test("precomputed presets bypass calculation; custom and failed summaries use cached main fallback", async () => {
  const { createPeriodService } = await import(moduleUrl),
    { createLottoLoader } = await import("../dist/lotto-loader.mjs"),
    t = transport(),
    service = createPeriodService(createLottoLoader(t.fetch));
  for (const period of Object.keys(bundle.manifest.summaries)) {
    const result = await service.get({ period });
    assert.deepEqual(
      result.stats,
      calculateStatistics(selectMainDraws(archive.records, { period })),
    );
    assert.equal(result.notice, "");
  }
  const a = await service.get({ period: "custom", from: "2026-04-14", to: "2026-04-14" }),
    b = await service.get({ period: "custom", from: "2026-04-14", to: "2026-04-15" });
  assert.equal(a.stats, b.stats);
  assert.equal(a.draws.length, 1);
  const failed = transport();
  failed.failures.set(bundle.manifest.summaries.current.path, "offline");
  const fallback = await createPeriodService(createLottoLoader(failed.fetch)).get({
    period: "current",
  });
  assert.match(fallback.notice, /calculated/i);
  assert.deepEqual(
    fallback.stats,
    calculateStatistics(selectMainDraws(archive.records, { period: "current" })),
  );
  assert.ok(
    !t.requests.some(
      (x) =>
        x === bundle.manifest.pools.maxplus.path || x === bundle.manifest.pools.maxmillions.path,
    ),
  );
  // The engine accepts validated stats and preserves their identity, not an enumerated replacement.
  const engine = createStatisticsEngine(archive.records),
    preset = JSON.parse(bundle.files.get(bundle.manifest.summaries.current.path)).stats;
  assert.equal(engine.get({ period: "current" }, preset).stats, preset);
});
test("per-pool checker preserves exact/partial global ordering and retries incomplete searches", async () => {
  const { createPoolChecker } = await import(moduleUrl),
    { createLottoLoader } = await import("../dist/lotto-loader.mjs"),
    t = transport(),
    checker = createPoolChecker(createLottoLoader(t.fetch)),
    numbers = [2, 4, 20, 23, 25, 41, 47],
    all = new Set(["main", "maxmillions", "maxplus"]);
  await assert.rejects(checker.check([1], all, 3));
  assert.deepEqual(await checker.check(numbers, new Set(), 3), []);
  assert.equal(t.requests.length, 0);
  await checker.check(numbers, new Set(["main"]), 7);
  assert.ok(!t.requests.includes(bundle.manifest.pools.maxplus.path));
  t.failures.set(bundle.manifest.pools.maxplus.path, "offline");
  await assert.rejects(checker.check(numbers, all, 3));
  for (const minimum of [3, 4, 5, 6, 7])
    for (const pools of [all, new Set(["main"]), new Set(["maxplus", "maxmillions"])])
      assert.deepEqual(
        await checker.check(numbers, pools, minimum),
        findMatches(archive.records, buildExactIndex(archive.records), numbers, pools, minimum),
      );
  assert.equal(t.requests.filter((x) => x === bundle.manifest.pools.main.path).length, 1);
});
test("new requests and input invalidation reject delayed old successes and errors", async () => {
  const { createRequestGeneration } = await import(moduleUrl),
    guard = createRequestGeneration(),
    pending = [];
  const run = () => {
    const token = guard.start();
    return new Promise((resolve, reject) => pending.push({ resolve, reject })).then(
      (value) => (guard.isCurrent(token) ? value : null),
      (error) => (guard.isCurrent(token) ? error.message : null),
    );
  };
  const a = run(),
    b = run(),
    c = run();
  pending[1].reject(new Error("old error"));
  pending[0].resolve("old success");
  pending[2].resolve("latest");
  assert.deepEqual(await Promise.all([a, b, c]), [null, null, "latest"]);
  const d = run();
  guard.invalidate();
  pending[3].reject(new Error("input changed"));
  assert.equal(await d, null);
});
test("real export startup fetches only manifest/main/current; delayed periods publish latest state", async () => {
  const { createPeriodService, createLatestRequest } = await import(moduleUrl),
    { createLottoLoader } = await import("../dist/lotto-loader.mjs"),
    t = transport(),
    loader = createLottoLoader(t.fetch),
    service = createPeriodService(loader);
  await service.get({ period: "current" });
  assert.deepEqual(t.requests, [
    "data/lotto-manifest.json",
    bundle.manifest.pools.main.path,
    bundle.manifest.summaries.current.path,
  ]);
  let release;
  const delayed = createLottoLoader(async (path) => {
      if (path === bundle.manifest.summaries.all.path)
        await new Promise((resolve) => (release = resolve));
      return t.fetch(path);
    }),
    periods = createPeriodService(delayed),
    request = createLatestRequest(),
    shown = [];
  const old = request.run(
    () => periods.get({ period: "all" }),
    (r) => shown.push(r.draws.length),
    (e) => shown.push(e.message),
  );
  while (!release) await new Promise((resolve) => setImmediate(resolve));
  await request.run(
    () => periods.get({ period: "last20" }),
    (r) => shown.push(r.draws.length),
    (e) => shown.push(e.message),
  );
  release();
  await old;
  assert.deepEqual(shown, [20]);
  let reject;
  const pending = request.run(
    () => new Promise((_, r) => (reject = r)),
    (r) => shown.push(r),
    (e) => shown.push(e.message),
  );
  request.invalidate();
  reject(new Error("stale checker failure"));
  await pending;
  assert.deepEqual(shown, [20]);
});
