import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { validateDataset } from "./lotto-data-validation.mjs";
import { normalizeWorkbook } from "./lotto-workbook.mjs";
import { buildExportBundle, publishExportBundle } from "./lotto-export.mjs";
const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const workbookPath = resolve(
  process.argv[2] ||
    resolve(projectRoot, "../lotto-update-20261006/lottery_results_lotto_max_updated.xlsx"),
);

function hashWorkbook() {
  return createHash("sha256").update(readFileSync(workbookPath)).digest("hex");
}

function readWorkbook() {
  const readerPath = fileURLToPath(new URL("./read-lotto-workbook.py", import.meta.url));
  const reader = spawnSync(process.env.LOTTO_PYTHON || "python", [readerPath, workbookPath], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (reader.status !== 0) {
    throw new Error(reader.stderr || reader.error?.message || "Workbook reader failed.");
  }
  return JSON.parse(reader.stdout);
}

const workbookHashBefore = hashWorkbook();
const sheets = readWorkbook();
const records = normalizeWorkbook(sheets);
const dataset = {
  version: 1,
  // This is the source's verified retrieval date, not the current build time.
  retrievedAt: "2026-10-06",
  lastDraw: records
    .map((r) => r.date)
    .sort()
    .at(-1),
  sources: sheets.data_sources || [],
  records,
};
validateDataset(dataset);
if (hashWorkbook() !== workbookHashBefore) throw new Error("Workbook changed during extraction.");
publishExportBundle(
  resolve(projectRoot, "dist"),
  buildExportBundle(dataset),
  new Map([
    ["data/lotto-draws.json", JSON.stringify(dataset)],
    ["data/lotto-draws.js", `window.LOTTO_DATA=${JSON.stringify(dataset)};\n`],
  ]),
);
console.log(
  JSON.stringify({
    counts: Object.fromEntries(
      ["main", "maxmillions", "maxplus"].map((p) => [
        p,
        records.filter((r) => r.pool === p).length,
      ]),
    ),
    firstDraw: records.find((r) => r.pool === "main").date,
    lastDraw: dataset.lastDraw,
    workbookUnchanged: hashWorkbook() === workbookHashBefore,
  }),
);
