import { validateDataset } from "./lotto-data-validation.mjs";
import { validDate, selectMainDraws, eraMaximum } from "./lotto-stats.mjs";
export const POOLS = ["main", "maxmillions", "maxplus"];
export const PERIODS = ["current", "era49", "era50", "all", "last20", "last50", "last100"];
const assertValid = (ok, message) => {
  if (!ok) throw new Error(message);
};
const isNonnegativeInteger = (n) => Number.isSafeInteger(n) && n >= 0;
export function coverage(records) {
  const dates = records.map((r) => r.date).sort();
  return { count: records.length, firstDate: dates[0] ?? null, lastDate: dates.at(-1) ?? null };
}
function validateDescriptor(d, snapshot, key) {
  assertValid(
    d && d.path === `data/lotto-${snapshot}-${key}.json` && isNonnegativeInteger(d.count),
    "Invalid data descriptor.",
  );
  assertValid(
    d.count === 0
      ? d.firstDate === null && d.lastDate === null
      : validDate(d.firstDate) && validDate(d.lastDate) && d.firstDate <= d.lastDate,
    "Invalid coverage.",
  );
}
function validateCoverage(value, expected) {
  assertValid(
    ["count", "firstDate", "lastDate"].every((k) => value[k] === expected[k]),
    "Data coverage mismatch.",
  );
}
export function validateManifest(manifest) {
  assertValid(
    manifest?.format === 2 &&
      manifest.summaryVersion === 1 &&
      /^[a-f0-9]{64}$/.test(manifest.snapshot),
    "Unsupported data snapshot.",
  );
  assertValid(
    validDate(manifest.retrievedAt) &&
      validDate(manifest.firstDraw) &&
      validDate(manifest.lastDraw) &&
      manifest.firstDraw <= manifest.lastDraw &&
      Array.isArray(manifest.sources),
    "Invalid manifest metadata.",
  );
  for (const p of POOLS) validateDescriptor(manifest.pools?.[p], manifest.snapshot, p);
  for (const p of PERIODS) validateDescriptor(manifest.summaries?.[p], manifest.snapshot, p);
  assertValid(
    manifest.pools.main.count > 0 &&
      manifest.pools.main.firstDate === manifest.firstDraw &&
      manifest.pools.main.lastDate === manifest.lastDraw,
    "Invalid main coverage.",
  );
  return manifest;
}
export function validatePool(value, manifest, pool) {
  assertValid(
    POOLS.includes(pool) &&
      value?.format === 2 &&
      value.snapshot === manifest.snapshot &&
      value.pool === pool &&
      Array.isArray(value.records),
    "Invalid pool snapshot.",
  );
  assertValid(
    value.records.every((r) => r.pool === pool),
    "Wrong draw pool.",
  );
  if (value.records.length) validateDataset({ records: value.records });
  validateCoverage(coverage(value.records), manifest.pools[pool]);
  if (pool === "main") {
    assertValid(
      Array.isArray(value.overlays) && value.overlays.length === value.records.length,
      "Missing overlay counts.",
    );
    const dates = new Set(value.records.map((r) => r.date)),
      seen = new Set();
    for (const r of value.overlays) {
      assertValid(
        dates.has(r.date) &&
          !seen.has(r.date) &&
          isNonnegativeInteger(r.maxmillions) &&
          (r.date < "2026-04-14" ? r.maxplus === null : isNonnegativeInteger(r.maxplus)),
        "Invalid overlay counts.",
      );
      seen.add(r.date);
    }
  } else assertValid(value.overlays === undefined, "Unexpected extra-pool overlays.");
  return value;
}
export function validateSummary(summary, manifest, period, main) {
  assertValid(
    PERIODS.includes(period) &&
      summary?.format === 2 &&
      summary.summaryVersion === 1 &&
      summary.snapshot === manifest.snapshot &&
      summary.period === period,
    "Invalid summary snapshot.",
  );
  const draws = selectMainDraws(main, { period }),
    selectedCoverage = coverage(draws);
  validateCoverage(summary, selectedCoverage);
  validateCoverage(manifest.summaries[period], selectedCoverage);
  const stats = summary.stats,
    isWithinSelectedRange = (d) =>
      validDate(d) &&
      selectedCoverage.count > 0 &&
      d >= selectedCoverage.firstDate &&
      d <= selectedCoverage.lastDate;
  assertValid(
    stats && Array.isArray(stats.frequencies) && stats.frequencies.length === 52,
    "Invalid frequency rows.",
  );
  const seen = new Set();
  for (const r of stats.frequencies) {
    assertValid(
      Number.isInteger(r.number) &&
        r.number >= 1 &&
        r.number <= 52 &&
        !seen.has(r.number) &&
        isNonnegativeInteger(r.count) &&
        isNonnegativeInteger(r.eligibleDraws) &&
        r.count <= r.eligibleDraws &&
        r.eligibleDraws <= selectedCoverage.count,
      "Invalid frequency counts.",
    );
    seen.add(r.number);
    const eligible = draws.filter((d) => r.number <= eraMaximum(d.date)).length;
    assertValid(
      r.eligibleDraws === eligible &&
        (eligible
          ? typeof r.percentage === "number" &&
            Number.isFinite(r.percentage) &&
            Math.abs(r.percentage - (r.count / eligible) * 100) < 1e-9
          : r.percentage === null),
      "Invalid frequency percentage.",
    );
    assertValid(
      r.count === 0
        ? r.lastDate === null && r.drawsAgo === null
        : isWithinSelectedRange(r.lastDate) &&
            isNonnegativeInteger(r.drawsAgo) &&
            r.drawsAgo < selectedCoverage.count,
      "Invalid last appearance.",
    );
  }
  const rank = (a, b) =>
    b.count - a.count ||
    b.lastDate.localeCompare(a.lastDate) ||
    a.numbers.reduce((diff, n, i) => diff || n - b.numbers[i], 0);
  for (const [key, size, consecutive] of [
    ["pairs", 2],
    ["triplets", 3],
    ["quadruplets", 4],
    ["consecutivePairs", 2, true],
    ["consecutiveTriplets", 3, true],
    ["consecutiveQuadruplets", 4, true],
  ]) {
    const rows = stats[key];
    assertValid(Array.isArray(rows) && rows.length <= 15, "Invalid groups.");
    const keys = new Set();
    rows.forEach((r, i) => {
      assertValid(
        Array.isArray(r.numbers) &&
          r.numbers.length === size &&
          r.numbers.every(
            (n, j) =>
              Number.isInteger(n) &&
              n >= 1 &&
              n <= 52 &&
              (!j || n > r.numbers[j - 1]) &&
              (!consecutive || !j || n === r.numbers[j - 1] + 1),
          ) &&
          isNonnegativeInteger(r.count) &&
          r.count > 0 &&
          r.count <= selectedCoverage.count &&
          isWithinSelectedRange(r.lastDate) &&
          (!i || rank(rows[i - 1], r) <= 0) &&
          !keys.has(r.numbers.join(",")),
        "Invalid group row.",
      );
      keys.add(r.numbers.join(","));
    });
  }
  for (const [key, min, max, total] of [
    ["oddEven", 0, 7, selectedCoverage.count],
    ["sumDistribution", 28, 343, selectedCoverage.count],
    ["overlapDistribution", 0, 7, Math.max(0, selectedCoverage.count - 1)],
  ]) {
    const rows = stats[key];
    assertValid(Array.isArray(rows), "Invalid histogram.");
    assertValid(
      rows.every(
        (r, i) =>
          Number.isInteger(r.value) &&
          r.value >= min &&
          r.value <= max &&
          isNonnegativeInteger(r.count) &&
          r.count > 0 &&
          (!i || r.value > rows[i - 1].value),
      ) && rows.reduce((n, r) => n + r.count, 0) === total,
      "Invalid histogram counts.",
    );
  }
  return summary;
}
export function freezePayload(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezePayload);
    Object.freeze(value);
  }
  return value;
}
