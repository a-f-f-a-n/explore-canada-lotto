import { readFile, writeFile } from "node:fs/promises";
import { normalizeAssets } from "./image-assets.mjs";
import { fileURLToPath } from "node:url";

const manifestPath = new URL("../dist/data/image-manifest.json", import.meta.url);
const directory = fileURLToPath(new URL("../dist/assets/tickets/", import.meta.url));
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const validated = await normalizeAssets(manifest, directory);
await writeFile(manifestPath, JSON.stringify(validated, null, 2), "utf8");
console.log(
  `Validated and normalized ${validated.assets.length} ticket images. Original files retained.`,
);
