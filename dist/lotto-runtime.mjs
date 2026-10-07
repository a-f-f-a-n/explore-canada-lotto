import { createStatisticsEngine } from "./lotto-stats.mjs";
import {
  validateSelection,
  buildExactIndex,
  buildPartialIndex,
  findMatches,
  compareMatches,
} from "./lotto-checker.mjs";
import { POOLS, PERIODS } from "./lotto-contract.mjs";
export function createPeriodService(loader) {
  let engine;
  return {
    async get(filter = { period: "current" }) {
      const main = await loader.pool("main");
      engine ??= createStatisticsEngine(main.records);
      if (filter.period === "custom") return { ...engine.get(filter), notice: "" };
      if (!PERIODS.includes(filter.period)) throw new Error("Unknown period.");
      try {
        const summary = await loader.summary(filter.period);
        return { ...engine.get(filter, summary.stats), notice: "" };
      } catch {
        return {
          ...engine.get(filter),
          notice:
            "Preset statistics could not be loaded. These figures were calculated from the main draw archive.",
        };
      }
    },
  };
}
export function createPoolChecker(loader) {
  // Lazy memoization by immutable record-array identity, not by a copy of its contents.
  const indexesByRecords = new WeakMap();

  function searchShard(shard, numbers, minimum) {
    const records = shard.records;
    if (!indexesByRecords.has(records)) {
      indexesByRecords.set(records, {});
    }
    const indexes = indexesByRecords.get(records);

    // Exact and partial searches build their indexes independently, on first use.
    if (minimum === 7) {
      indexes.exact ??= buildExactIndex(records);
    } else {
      indexes.partial ??= buildPartialIndex(records);
    }
    return findMatches(
      records,
      indexes.exact,
      numbers,
      new Set([shard.pool]),
      minimum,
      indexes.partial,
    );
  }

  return {
    async check(values, pools, minimum) {
      const numbers = validateSelection(values);
      if (![3, 4, 5, 6, 7].includes(minimum)) throw new Error("Invalid match threshold.");
      const selectedPools = [...pools];
      if (selectedPools.some((pool) => !POOLS.includes(pool)))
        throw new Error("Unknown draw pool.");
      if (!selectedPools.length) return [];

      // A failed selected pool makes the whole search incomplete, not a partial success.
      const shards = await Promise.all(selectedPools.map((pool) => loader.pool(pool)));
      return shards.flatMap((shard) => searchShard(shard, numbers, minimum)).sort(compareMatches);
    },
  };
}
export function createRequestGeneration() {
  let generation = 0;
  return {
    start: () => ++generation,
    invalidate: () => {
      generation++;
    },
    isCurrent: (token) => token === generation,
  };
}
export function createLatestRequest() {
  const generation = createRequestGeneration();
  return {
    invalidate: generation.invalidate,
    async run(load, success, failure) {
      const token = generation.start();
      try {
        const value = await load();
        // Both outcomes are guarded: an old error is just as stale as an old success.
        if (generation.isCurrent(token)) success(value);
      } catch (error) {
        if (generation.isCurrent(token)) failure(error);
      }
    },
  };
}
