import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dataset = JSON.parse(readFileSync(new URL("../dist/data/lotto-draws.json", import.meta.url)));
const exportsUrl = new URL("../scripts/lotto-export.mjs", import.meta.url);
const contractUrl = new URL("../dist/lotto-contract.mjs", import.meta.url);
test("partitions preserve all records and every preset reproduces existing statistics", async () => {
  const { buildExportBundle } = await import(exportsUrl),
    { selectMainDraws, calculateStatistics } = await import("../dist/lotto-stats.mjs");
  const a = buildExportBundle(dataset),
    b = buildExportBundle(dataset);
  assert.deepEqual(a, b);
  const pools = Object.keys(a.manifest.pools).map((p) =>
    JSON.parse(a.files.get(a.manifest.pools[p].path)),
  );
  assert.deepEqual(
    pools.flatMap((p) => p.records).sort((a, b) => a.id.localeCompare(b.id)),
    [...dataset.records].sort((a, b) => a.id.localeCompare(b.id)),
  );
  assert.deepEqual(
    pools.map((p) => p.records.length),
    pools.map((p) => dataset.records.filter((r) => r.pool === p.pool).length),
  );
  assert.equal(pools[0].overlays.length, pools[0].records.length);
  assert.equal(pools[0].overlays[0].maxplus, null);
  for (const period of Object.keys(a.manifest.summaries))
    assert.deepEqual(
      JSON.parse(a.files.get(a.manifest.summaries[period].path)).stats,
      calculateStatistics(selectMainDraws(dataset.records, { period })),
    );
  assert.notEqual(
    buildExportBundle({ ...dataset, retrievedAt: "2026-10-05" }).manifest.snapshot,
    a.manifest.snapshot,
  );
});
test("empty extra pools and empty eras are valid; corrupted coverage/schema/paths/stats reject", async () => {
  const { buildExportBundle } = await import(exportsUrl),
    { validateManifest, validatePool, validateSummary } = await import(contractUrl);
  const record = dataset.records.find((r) => r.pool === "main" && r.date === "2026-04-14");
  const b = buildExportBundle({ ...dataset, records: [record], lastDraw: record.date });
  const main = JSON.parse(b.files.get(b.manifest.pools.main.path));
  assert.equal(b.manifest.pools.maxplus.count, 0);
  assert.equal(b.manifest.summaries.era49.count, 0);
  validatePool(JSON.parse(b.files.get(b.manifest.pools.maxplus.path)), b.manifest, "maxplus");
  const summary = JSON.parse(b.files.get(b.manifest.summaries.current.path));
  validateSummary(summary, b.manifest, "current", main.records);
  for (const mutate of [
    (m) => (m.format = 1),
    (m) => (m.pools.main.path = "https://bad.test/data.json"),
    (m) => (m.pools.main.path = "../data/x.json"),
    (m) => (m.pools.main.count = 0),
  ]) {
    const m = structuredClone(b.manifest);
    mutate(m);
    assert.throws(() => validateManifest(m));
  }
  for (const mutate of [
    (p) => (p.snapshot = "0".repeat(64)),
    (p) => (p.pool = "maxplus"),
    (p) => (p.records = []),
    (p) => p.records.push(p.records[0]),
    (p) => (p.overlays[0].maxplus = null),
  ]) {
    const p = structuredClone(main);
    mutate(p);
    assert.throws(() => validatePool(p, b.manifest, "main"));
  }
  for (const mutate of [
    (s) => s.stats.frequencies.pop(),
    (s) => (s.count = 2),
    (s) => (s.stats.oddEven[0].count = 100),
    (s) => (s.stats.frequencies[0].percentage = 999),
    (s) => (s.stats.pairs[0].numbers = [1, 1]),
  ]) {
    const s = structuredClone(summary);
    mutate(s);
    assert.throws(() => validateSummary(s, b.manifest, "current", main.records));
  }
  assert.throws(() => buildExportBundle({ ...dataset, records: [record, record] }));
});
test("publisher keeps previous manifest and compatibility bytes on write or rename failure", async () => {
  const { buildExportBundle, publishExportBundle } = await import(exportsUrl);
  const tiny = {
    ...dataset,
    records: dataset.records.filter((r) => r.pool === "main").slice(0, 1),
  };
  tiny.lastDraw = tiny.records[0].date;
  const old = buildExportBundle(tiny),
    next = buildExportBundle({ ...tiny, retrievedAt: "2026-10-05" });
  for (const operation of ["writeFileSync", "renameSync", "manifest"]) {
    const root = mkdtempSync(join(tmpdir(), "lotto-export-"));
    try {
      publishExportBundle(
        root,
        old,
        new Map([
          ["data/lotto-draws.json", "old-json"],
          ["data/lotto-draws.js", "old-js"],
        ]),
      );
      const manifest = readFileSync(join(root, "data/lotto-manifest.json"), "utf8");
      let calls = 0;
      const method = operation === "manifest" ? "renameSync" : operation;
      const io = {
        ...fs,
        [method](...args) {
          if (operation === "manifest" ? args[1].endsWith("lotto-manifest.json") : ++calls === 3)
            throw new Error("forced failure");
          return fs[method](...args);
        },
      };
      assert.throws(
        () =>
          publishExportBundle(
            root,
            next,
            new Map([
              ["data/lotto-draws.json", "new-json"],
              ["data/lotto-draws.js", "new-js"],
            ]),
            io,
          ),
        /forced/,
      );
      assert.equal(readFileSync(join(root, "data/lotto-manifest.json"), "utf8"), manifest);
      assert.equal(readFileSync(join(root, "data/lotto-draws.json"), "utf8"), "old-json");
      for (const path of old.files.keys())
        assert.equal(readFileSync(join(root, path), "utf8"), old.files.get(path));
      const path = next.files.keys().next().value;
      writeFileSync(join(root, path), "corrupt");
      assert.throws(() => publishExportBundle(root, next, new Map()), /Immutable/);
      assert.ok(existsSync(join(root, "data/lotto-manifest.json")));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});
