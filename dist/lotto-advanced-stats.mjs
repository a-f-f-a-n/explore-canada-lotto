import { eraMaximum } from "./lotto-stats.mjs";
import { boundedMemo } from "./lotto-performance.mjs";
export function createAdvancedEngine(records, overlays) {
  // Draw arrays are immutable snapshots supplied by the statistics engine.
  // Weak keys release period results when the bounded statistics cache evicts them.
  const summaries = new WeakMap(),
    hits = new WeakMap(),
    seriesCache = new WeakMap(),
    bellCache = new WeakMap();
  const series = (draws) => {
    if (!seriesCache.has(draws)) seriesCache.set(draws, jackpotSeries(draws, records, overlays));
    return seriesCache.get(draws);
  };
  const bell = (draws) => {
    if (!bellCache.has(draws)) bellCache.set(draws, bellData(draws));
    return bellCache.get(draws);
  };
  return {
    series,
    bell,
    summary(draws) {
      if (!summaries.has(draws)) summaries.set(draws, { series: series(draws), bell: bell(draws) });
      return summaries.get(draws);
    },
    hit(draws, window) {
      if (!hits.has(draws)) hits.set(draws, boundedMemo(3));
      return hits.get(draws).get(window, () => hitMissData(draws, window));
    },
  };
}
const distributionCache = new Map();
export function sumDistribution(maximum, choose = 7) {
  if (
    !Number.isInteger(maximum) ||
    maximum < choose ||
    maximum > 52 ||
    !Number.isInteger(choose) ||
    choose < 1 ||
    choose > 7
  )
    throw new Error("Invalid combination range.");
  const key = `${maximum}:${choose}`;
  if (distributionCache.has(key)) return distributionCache.get(key);
  const maximumSum = (choose * (2 * maximum - choose + 1)) / 2;
  // Dynamic programming (DP): combinationCounts[count][sum] counts distinct
  // ways to choose `count` numbers with this sum from the numbers processed so far.
  const combinationCounts = Array.from({ length: choose + 1 }, () => Array(maximumSum + 1).fill(0));
  combinationCounts[0][0] = 1;

  // Descending updates prevent the current number from being used twice in a combination.
  for (let number = 1; number <= maximum; number++) {
    for (let count = Math.min(number, choose); count >= 1; count--) {
      for (let sum = maximumSum; sum >= number; sum--) {
        combinationCounts[count][sum] += combinationCounts[count - 1][sum - number];
      }
    }
  }
  const counts = Object.freeze(combinationCounts[choose]);
  const result = Object.freeze({ counts, total: counts.reduce((a, b) => a + b, 0) });
  distributionCache.set(key, result);
  return result;
}
export function bellData(input) {
  const draws = input.filter((r) => r.pool === "main");
  if (!draws.length) return [];
  const eras = new Map(),
    actual = new Map();
  for (const r of draws) {
    const maximum = eraMaximum(r.date);
    eras.set(maximum, (eras.get(maximum) || 0) + 1);
    const sum = r.numbers.reduce((a, b) => a + b, 0);
    actual.set(sum, (actual.get(sum) || 0) + 1);
  }
  const distributions = [...eras].map(([maximum, count]) => ({
    count,
    ...sumDistribution(maximum),
  }));
  const maxSum = Math.max(...distributions.map((d) => d.counts.length - 1));
  return Array.from({ length: maxSum - 27 }, (_, i) => {
    const sum = i + 28;
    const expected = distributions.reduce(
      (n, d) => n + ((d.counts[sum] || 0) / d.total) * d.count,
      0,
    );
    const count = actual.get(sum) || 0;
    return {
      sum,
      actual: count,
      expected,
      actualPercent: (count / draws.length) * 100,
      expectedPercent: (expected / draws.length) * 100,
    };
  });
}
export function hitMissData(input, window = 20) {
  const draws = input.filter((r) => r.pool === "main").sort((a, b) => a.date.localeCompare(b.date));
  const size = Math.max(1, Math.min(100, Number(window) || 20)),
    start = Math.max(0, draws.length - size);
  const rows = Array.from({ length: 52 }, (_, i) => {
    const number = i + 1;
    let misses = null,
      count = 0,
      eligibleDraws = 0;
    const cells = [];
    draws.forEach((r, index) => {
      const eligible = number <= eraMaximum(r.date),
        hit = eligible && r.numbers.includes(number);
      if (eligible) {
        eligibleDraws++;
        if (hit) {
          count++;
          misses = 0;
        } else misses = (misses ?? 0) + 1;
      }
      if (index >= start)
        cells.push({ date: r.date, eligible, hit, misses: eligible ? misses : null });
    });
    return { number, count, eligibleDraws, currentMiss: misses, cells };
  });
  return { dates: draws.slice(start).map((r) => r.date), rows };
}
export function sortHitRows(rows, sort, pins = new Set()) {
  return [...rows].sort(
    (a, b) =>
      Number(pins.has(b.number)) - Number(pins.has(a.number)) ||
      (sort === "frequency"
        ? b.count - a.count
        : sort === "miss"
          ? (b.currentMiss ?? -1) - (a.currentMiss ?? -1)
          : 0) ||
      a.number - b.number,
  );
}
export function jackpotSeries(input, records, overlays) {
  const counts = new Map();
  for (const r of records) {
    if (!["maxmillions", "maxplus"].includes(r.pool)) continue;
    const key = `${r.pool}:${r.date}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const byDate = overlays ? new Map(overlays.map((r) => [r.date, r])) : null;
  return input
    .filter((r) => r.pool === "main")
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({
      date: r.date,
      jackpot: r.jackpot ?? null,
      numbers: [...r.numbers],
      bonus: r.bonus,
      maxmillions: byDate
        ? (byDate.get(r.date)?.maxmillions ?? 0)
        : counts.get(`maxmillions:${r.date}`) || 0,
      maxplus:
        r.date < "2026-04-14"
          ? null
          : byDate
            ? (byDate.get(r.date)?.maxplus ?? 0)
            : counts.get(`maxplus:${r.date}`) || 0,
    }));
}
export function dragRange(start, end, width, length) {
  if (width <= 0 || length < 2 || Math.abs(end - start) < 6) return null;
  const position = (x) => Math.max(0, Math.min(1, x / width)) * (length - 1);
  const a = position(Math.min(start, end)),
    b = position(Math.max(start, end));
  return [Math.floor(a), Math.ceil(b)];
}
