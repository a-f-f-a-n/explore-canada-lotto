import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeAssets } from "./image-assets.mjs";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectDirectory = resolve(scriptDirectory, "..");
const dataDirectory = resolve(projectDirectory, "dist", "data");

const snapshot = JSON.parse(await readFile(resolve(dataDirectory, "snapshot.json"), "utf8"));
let manifest = { assets: [] };
try {
  manifest = JSON.parse(await readFile(resolve(dataDirectory, "image-manifest.json"), "utf8"));
} catch {
  // A refresh can still use OLG-hosted images when a local cached copy is unavailable.
}

manifest = await normalizeAssets(manifest, resolve(projectDirectory, "dist", "assets", "tickets"));
const localImageByUrl = new Map(
  manifest.assets.map((asset) => [
    asset.url,
    `assets/tickets/${basename(asset.path || `${asset.id}${extname(asset.url)}`)}`,
  ]),
);

const cleanNumber = (value) => Number(String(value).replace(/[^0-9.]/g, "")) || 0;
const normalize = (value) =>
  String(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

const friendlyNames = new Map([
  ["250FRENZY", "$250 FRENZY"],
  ["7XMULTIPLR", "7X MULTIPLIER"],
  ["CASHFORLIFE", "CASH FOR LIFE"],
  ["300BOOM", "$300 BOOM"],
  ["BINGODBLR", "BINGO DOUBLER"],
  ["CROSSTRIPLER", "CROSSWORD TRIPLER"],
  ["FULLOF500S", "FULL OF $500s"],
  ["JACKPOTMULT", "JACKPOT MULTIPLIER"],
  ["MONEYMCHN", "MONEY MACHINE"],
  ["WILDCASHMLT", "WILD CASH MULTIPLIER"],
  ["BEAUTIFULGM", "THE BEAUTIFUL GAME"],
  ["BIGGERSPIN", "THE BIGGER SPIN"],
  ["BINGOMULTIP", "BINGO MULTIPLIER"],
  ["CROSSDELUXE", "CROSSWORD DELUXE"],
  ["DIAMONDDLX", "DIAMOND DELUXE"],
  ["GLDNFORTUNE", "GOLDEN FORTUNE"],
  ["SUPERMONEY", "SUPER MONEY MULTIPLIER"],
  ["ULTRA", "$1,000,000 ULTRA"],
  ["WILDMULT", "WILD MULTIPLIERS"],
  ["FRTNROYALE", "FORTUNE ROYALE"],
  ["SPRMASSMULTI", "SUPER MASSIVE MULTIPLIER"],
  ["THE80S", "THE 80s"],
  ["CROSSEXTREM", "CROSSWORD EXTREME"],
]);

const uniqueCatalog = [...new Map(snapshot.catalog.map((item) => [item.image, item])).values()];

const games = snapshot.prizes.map((game) => {
  const gameNumbers = [...new Set(game.rows.map((row) => String(row[1])))];
  const catalogMatch = uniqueCatalog.find((item) =>
    gameNumbers.some((number) => item.image.includes(number)),
  );
  const details = game.rows.map(([price, gameNumber, prize, total, unclaimed]) => ({
    price,
    gameNumber: String(gameNumber),
    prize,
    prizeValue: cleanNumber(prize),
    total: Number(total),
    unclaimed: Number(unclaimed),
  }));
  const availableDetails = details.filter((row) => row.unclaimed > 0);
  const highestAvailable = availableDetails.reduce(
    (best, row) => (row.prizeValue > best.prizeValue ? row : best),
    { prizeValue: 0, prize: "Special prize" },
  );
  const totalPrizes = details.reduce((sum, row) => sum + row.total, 0);
  const unclaimedPrizes = details.reduce((sum, row) => sum + row.unclaimed, 0);
  const rawName = catalogMatch?.name || friendlyNames.get(normalize(game.name)) || game.name;

  return {
    id: gameNumbers.join("-"),
    name: rawName,
    sourceName: game.name,
    price: cleanNumber(details[0]?.price),
    gameNumbers,
    image: catalogMatch ? localImageByUrl.get(catalogMatch.image) || catalogMatch.image : null,
    olgUrl: catalogMatch?.href || "https://www.olg.ca/en/instants/in-store.html",
    totalPrizes,
    unclaimedPrizes,
    availablePercent: totalPrizes ? (unclaimedPrizes / totalPrizes) * 100 : 0,
    highestAvailablePrizeValue: highestAvailable.prizeValue,
    highestAvailablePrizeLabel: highestAvailable.prize,
    details,
  };
});

const output = {
  retrievedAt: snapshot.sourceUpdatedAt,
  source: {
    prizes: "https://www.olg.ca/en/winners/unclaimed-instant-prizes.html",
    games: "https://www.olg.ca/en/instants/in-store.html",
  },
  games,
};

await writeFile(
  resolve(dataDirectory, "data.js"),
  `window.OLG_DATA = ${JSON.stringify(output)};\n`,
  "utf8",
);

console.log(
  `Prepared ${games.length} games and ${games.reduce((sum, game) => sum + game.details.length, 0)} prize rows.`,
);
