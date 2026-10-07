import fs from "node:fs";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { referenceStatistics, referenceMatches } from "../tests/helpers/lotto-reference.mjs";
import { calculateStatistics, createStatisticsEngine } from "../dist/lotto-stats.mjs";
import { buildExactIndex, buildPartialIndex, findMatches } from "../dist/lotto-checker.mjs";
import { hitMissData, createAdvancedEngine } from "../dist/lotto-advanced-stats.mjs";
import { nearestIndex } from "../dist/lotto-performance.mjs";
const records = JSON.parse(
  fs.readFileSync(new URL("../dist/data/lotto-draws.json", import.meta.url)),
).records;
const dataRoot = new URL("../dist/", import.meta.url),
  manifestBytes = fs.readFileSync(new URL("data/lotto-manifest.json", dataRoot)),
  manifest = JSON.parse(manifestBytes);
const startup = [
  manifestBytes,
  ...[manifest.pools.main.path, manifest.summaries.current.path].map((path) =>
    fs.readFileSync(new URL(path, dataRoot)),
  ),
];
const sizes = (files) => ({
  raw: files.reduce((n, b) => n + b.length, 0),
  gzip: files.reduce((n, b) => n + gzipSync(b).length, 0),
  brotli: files.reduce((n, b) => n + brotliCompressSync(b).length, 0),
});
const full = sizes([fs.readFileSync(new URL("data/lotto-draws.json", dataRoot))]),
  initial = sizes(startup);
assert.ok(initial.raw < full.raw && initial.gzip < full.gzip && initial.brotli < full.brotli);
console.log(
  "Data payload bytes (responses compressed separately): " +
    JSON.stringify({
      fullArchive: full,
      startup: initial,
      savingsPercent: Object.fromEntries(
        Object.keys(full).map((k) => [k, Number(((1 - initial[k] / full[k]) * 100).toFixed(1))]),
      ),
    }),
);
console.log(
  "Sizes exclude HTML/CSS/modules and headers. Gzip/Brotli are measured possibilities; preview does not enable compression. Extras load only on selected checker submissions.",
);
function measure(label, run, iterations = 25) {
  for (let i = 0; i < 5; i++) run();
  const samples = [];
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    run();
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  console.log(
    `${label}: median ${samples[Math.floor(samples.length / 2)].toFixed(3)} ms (${iterations} samples)`,
  );
}
const engine = createStatisticsEngine(records),
  selected = engine.get({ period: "all" }),
  advanced = createAdvancedEngine(records),
  exact = buildExactIndex(records),
  partial = buildPartialIndex(records),
  query = [2, 4, 20, 23, 25, 41, 47],
  pools = new Set(["main", "maxmillions", "maxplus"]);
assert.deepEqual(selected.stats, referenceStatistics(selected.draws));
assert.deepEqual(
  findMatches(records, exact, query, pools, 3, partial),
  referenceMatches(records, query, pools, 3),
);
console.log(
  `Archive: ${records.length} records; ${selected.draws.length} main draws. Desktop Node calculation-only timings; excludes download, DOM/rendering, initial indexing and mobile CPU costs.`,
);
measure("Statistics baseline", () => referenceStatistics(records));
measure("Statistics optimized uncached", () => calculateStatistics(records));
measure("Statistics cached period", () => engine.get({ period: "all" }));
measure("Partial match baseline scan", () => referenceMatches(records, query, pools, 3), 100);
measure(
  "Partial match inverted index",
  () => findMatches(records, exact, query, pools, 3, partial),
  100,
);
measure("Hit/miss baseline recalculation", () => hitMissData(selected.draws, 100));
measure("Hit/miss cached window", () => advanced.hit(selected.draws, 100));
const dates = selected.draws.map((r) => Date.parse(r.date)),
  target = (dates[0] + dates.at(-1)) / 2;
measure(
  "Hover baseline scan",
  () => {
    let best = 0;
    for (let i = 1; i < dates.length; i++)
      if (Math.abs(dates[i] - target) < Math.abs(dates[best] - target)) best = i;
    return best;
  },
  1000,
);
measure("Hover binary search", () => nearestIndex(dates, target), 1000);
