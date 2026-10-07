import * as fs from "node:fs";
import { resolve, dirname } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { validateDataset } from "../dist/lotto-data-validation.mjs";
import { selectMainDraws, calculateStatistics } from "../dist/lotto-stats.mjs";
import {
  POOLS,
  PERIODS,
  coverage,
  validateManifest,
  validatePool,
  validateSummary,
} from "../dist/lotto-contract.mjs";
export function buildExportBundle(dataset) {
  validateDataset(dataset);
  const snapshot = createHash("sha256")
    .update(JSON.stringify({ format: 2, summaryVersion: 1, dataset }))
    .digest("hex");
  const main = selectMainDraws(dataset.records, { period: "all" });
  if (!main.length) throw new Error("Missing main draws.");
  const manifest = {
    format: 2,
    summaryVersion: 1,
    snapshot,
    retrievedAt: dataset.retrievedAt,
    firstDraw: main[0].date,
    lastDraw: main.at(-1).date,
    sources: dataset.sources,
    pools: {},
    summaries: {},
  };
  const files = new Map(),
    counts = new Map();
  for (const r of dataset.records)
    if (r.pool !== "main") {
      const key = `${r.pool}:${r.date}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  for (const pool of POOLS) {
    const records = dataset.records.filter((r) => r.pool === pool),
      path = `data/lotto-${snapshot}-${pool}.json`;
    manifest.pools[pool] = { path, ...coverage(records) };
    const payload = { format: 2, snapshot, pool, records };
    if (pool === "main")
      payload.overlays = main.map((r) => ({
        date: r.date,
        maxmillions: counts.get(`maxmillions:${r.date}`) || 0,
        maxplus: r.date < "2026-04-14" ? null : counts.get(`maxplus:${r.date}`) || 0,
      }));
    files.set(path, JSON.stringify(payload));
  }
  for (const period of PERIODS) {
    const draws = selectMainDraws(main, { period }),
      path = `data/lotto-${snapshot}-${period}.json`,
      c = coverage(draws);
    manifest.summaries[period] = { path, ...c };
    files.set(
      path,
      JSON.stringify({
        format: 2,
        summaryVersion: 1,
        snapshot,
        period,
        ...c,
        stats: calculateStatistics(draws),
      }),
    );
  }
  validateBundle({ manifest, files });
  return { manifest, files };
}
function validateBundle({ manifest, files }) {
  validateManifest(manifest);
  const main = JSON.parse(files.get(manifest.pools.main.path)).records;
  for (const p of POOLS) validatePool(JSON.parse(files.get(manifest.pools[p].path)), manifest, p);
  for (const p of PERIODS)
    validateSummary(JSON.parse(files.get(manifest.summaries[p].path)), manifest, p, main);
}
export function publishExportBundle(distRoot, bundle, compatibilityFiles, io = fs) {
  validateBundle(bundle);
  const staged = [],
    backups = new Map(),
    token = randomUUID(),
    manifestPath = resolve(distRoot, "data/lotto-manifest.json");
  const stage = (path, content) => {
    io.mkdirSync(dirname(path), { recursive: true });
    const temp = `${path}.${token}.tmp`;
    staged.push(temp);
    io.writeFileSync(temp, content);
    return temp;
  };
  try {
    // Stage every payload before switching any reference. Existing immutable files must match exactly.
    const immutable = [];
    for (const [relative, content] of bundle.files) {
      const path = resolve(distRoot, relative);
      if (io.existsSync(path)) {
        if (io.readFileSync(path, "utf8") !== content)
          throw new Error("Immutable export differs: " + relative);
      } else immutable.push([path, stage(path, content)]);
    }
    const compatibility = [];
    for (const [relative, content] of compatibilityFiles) {
      if (!["data/lotto-draws.json", "data/lotto-draws.js"].includes(relative))
        throw new Error("Invalid compatibility path.");
      const path = resolve(distRoot, relative);
      backups.set(path, io.existsSync(path) ? io.readFileSync(path) : null);
      compatibility.push([path, stage(path, content)]);
    }
    const manifestTemp = stage(manifestPath, JSON.stringify(bundle.manifest));
    for (const [path, temp] of immutable) io.renameSync(temp, path);
    for (const [path, temp] of compatibility) io.renameSync(temp, path);
    io.renameSync(manifestTemp, manifestPath); // Commit point: all referenced files exist.
  } catch (error) {
    for (const [path, content] of backups) {
      if (content !== null) io.writeFileSync(path, content);
      else if (io.existsSync(path)) io.unlinkSync(path);
    }
    throw error;
  } finally {
    for (const temp of staged) if (io.existsSync(temp)) io.unlinkSync(temp);
  }
}
