import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { appendFile, readFile, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { drawGames, validDraw } from "../dist/draw-games.mjs";
import { buildExportBundle, publishExportBundle } from "./lotto-export.mjs";
import { openDrawSource } from "./draw-result-sources.mjs";
import { missingDrawDates, refreshDates, scheduledGames } from "./draw-refresh-plan.mjs";

const { values } = parseArgs({
  options: {
    "all-games": { type: "boolean" },
    "dry-run": { type: "boolean" },
    through: { type: "string" },
    "dist-dir": { type: "string", default: fileURLToPath(new URL("../dist", import.meta.url)) },
  },
});
const { today, yesterday } = refreshDates();
const through = values.through ?? yesterday;
assert.ok(through <= yesterday, "The latest cutoff is yesterday in Toronto.");
const distRoot = resolve(values["dist-dir"]);
const games = scheduledGames(through, values["all-games"]);
const maxPerGame = 8;
const pathFor = (name) => resolve(distRoot, "data", name + ".json");
const readJson = async (name) => JSON.parse(await readFile(pathFor(name), "utf8"));
const dataFile = (game) => (game === "lotto-max" ? "lotto-draws" : game);
const archiveEnd = (game, data) =>
  game === "lotto-max" ? data.lastDraw : data.records.at(-1)?.date;

async function replaceJson(name, value) {
  const path = pathFor(name);
  const temporary = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(temporary, JSON.stringify(value) + "\n", { flag: "wx" });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function publishMax(data, results) {
  const winners = await readJson("lotto-max-winners");
  const sources = new Set(winners.sources ?? [winners.source].filter(Boolean));
  for (const { draw, urls, providers } of results) {
    const { date, numbers, extra, jackpot, jackpotPrizeCents } = draw;
    data.records.push({
      id: `main:${date}:0`,
      date,
      pool: "main",
      drawNo: 0,
      numbers,
      bonus: extra,
      jackpot,
      jackpotPrizeCents,
    });
    for (const pool of ["maxmillions", "maxplus"]) {
      draw[pool].forEach(({ numbers, winners, prizeCents }, index) => {
        const drawNo = index + 1;
        data.records.push({
          id: `${pool}:${date}:${drawNo}`,
          date,
          pool,
          drawNo,
          numbers,
          bonus: null,
          winners,
          prizeCents,
        });
      });
    }
    winners.winnersByDate[date] = draw.winners;
    urls.forEach((url) => sources.add(url));
    data.sources.push([
      date,
      "Main and supplemental draw results with confirmed prize outcomes",
      providers.join(" and "),
      urls.join(" | "),
    ]);
  }
  data.lastDraw = results.at(-1).draw.date;
  data.retrievedAt = today;
  winners.sources = [...sources];
  const bundle = buildExportBundle(data);
  const json = JSON.stringify(data);
  publishExportBundle(
    distRoot,
    bundle,
    new Map([
      ["data/lotto-draws.json", json],
      ["data/lotto-draws.js", `window.LOTTO_DATA=${json};\n`],
    ]),
  );
  await replaceJson("lotto-max-winners", winners);
}

async function publishClassic(data, results) {
  const prizes = await readJson("lotto-649-prizes");
  const sources = new Set(data.sources);
  for (const {
    draw: { date, numbers, extra, jackpot, winners, gold },
    urls,
  } of results) {
    data.records.push({ date, numbers, bonus: extra });
    prizes[date] = { classic: { amount: jackpot, winners }, ...(gold ? { gold } : {}) };
    for (const url of urls) sources.add(url);
  }
  data.sources = [...sources];
  data.retrievedAt = today;
  await replaceJson("lotto-649-prizes", prizes);
  await replaceJson("lotto-649", data);
}

async function publishOther(game, data, results) {
  assert.equal(data.game, game);
  for (const { draw, urls } of results) {
    assert.ok(validDraw(draw, drawGames[game]), `Invalid ${game} draw for ${draw.date}`);
    data.records.push({ ...draw, sources: urls });
  }
  data.retrievedAt = today;
  await replaceJson(game, data);
}

let source;
let incomplete = false;
try {
  for (const game of games) {
    const data = await readJson(dataFile(game));
    const pending = missingDrawDates(game, archiveEnd(game, data), through);
    if (!pending.length) {
      console.log(`${game}: archive is current through its last scheduled draw.`);
      continue;
    }
    source ??= await openDrawSource({ channel: process.env.LOTTO_CHROMIUM_CHANNEL });
    const results = [];
    for (const date of pending.slice(0, maxPerGame)) {
      try {
        const result = await source.get(game, date);
        results.push(result);
        console.log(`${game} ${date}: verified numbers and prize outcomes.`);
      } catch (error) {
        console.error(`${game} ${date}: ${error.message}`);
        break;
      }
    }
    if (results.length !== pending.length) {
      incomplete = true;
      console.error(
        `${game}: ${pending.length - results.length} unverified draw(s) will be retried on the next run.`,
      );
    }
    if (values["dry-run"] || !results.length) continue;
    if (game === "lotto-max") await publishMax(data, results);
    else if (game === "lotto-649") await publishClassic(data, results);
    else await publishOther(game, data, results);
  }
} finally {
  await source?.close();
}
if (process.env.GITHUB_OUTPUT) {
  await appendFile(process.env.GITHUB_OUTPUT, `incomplete=${incomplete}\n`);
} else if (incomplete) process.exitCode = 1;
