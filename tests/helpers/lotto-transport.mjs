import { readFileSync } from "node:fs";
import { buildExportBundle } from "../../scripts/lotto-export.mjs";
export const archive = JSON.parse(
  readFileSync(new URL("../../dist/data/lotto-draws.json", import.meta.url)),
);
export const bundle = buildExportBundle(archive);
export function transport() {
  const requests = [],
    failures = new Map();
  return {
    requests,
    failures,
    fetch: async (path) => {
      requests.push(path);
      if (failures.has(path)) {
        const failure = failures.get(path);
        failures.delete(path);
        return new Response(typeof failure === "string" ? failure : JSON.stringify(failure), {
          status: typeof failure === "string" ? 503 : 200,
        });
      }
      return new Response(
        path === "data/lotto-manifest.json"
          ? JSON.stringify(bundle.manifest)
          : bundle.files.get(path),
        { status: bundle.files.has(path) || path === "data/lotto-manifest.json" ? 200 : 404 },
      );
    },
  };
}
