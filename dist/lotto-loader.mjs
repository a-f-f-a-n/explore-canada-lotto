import {
  POOLS,
  PERIODS,
  validateManifest,
  validatePool,
  validateSummary,
  freezePayload,
} from "./lotto-contract.mjs";
export function createLottoLoader(fetcher = fetch) {
  const requests = new Map();

  function cached(key, load) {
    if (!requests.has(key)) {
      const promise = Promise.resolve()
        .then(load)
        .then(freezePayload)
        .catch((error) => {
          // Never cache failures; the next explicit request must be able to retry.
          requests.delete(key);
          throw error;
        });
      requests.set(key, promise);
    }
    return requests.get(key);
  }
  async function fetchJson(path) {
    const response = await fetcher(path);
    if (!response.ok)
      throw new Error(`Could not load draw data (${response.status}). Please retry.`);
    return response.json();
  }
  function loadManifest() {
    // One successful manifest fixes the snapshot for this entire page session.
    return cached("manifest", async () =>
      validateManifest(await fetchJson("data/lotto-manifest.json")),
    );
  }

  function loadPool(poolName) {
    return cached(`pool:${poolName}`, async () => {
      if (!POOLS.includes(poolName)) throw new Error("Unknown draw pool.");
      const manifest = await loadManifest();
      const payload = await fetchJson(manifest.pools[poolName].path);
      return validatePool(payload, manifest, poolName);
    });
  }

  function loadSummary(period) {
    return cached(`summary:${period}`, async () => {
      if (!PERIODS.includes(period)) throw new Error("Unknown statistics period.");
      const manifest = await loadManifest();
      const [summary, main] = await Promise.all([
        fetchJson(manifest.summaries[period].path),
        loadPool("main"),
      ]);
      return validateSummary(summary, manifest, period, main.records);
    });
  }

  return { manifest: loadManifest, pool: loadPool, summary: loadSummary };
}
