import assert from "node:assert/strict";
import { readFile, writeFile, rename } from "node:fs/promises";
import { chromium } from "playwright";

const dataPath = new URL("../dist/data/lotto-max-winners.json", import.meta.url);
const pendingPath = new URL("./lotto-max-winners.pending", dataPath);
const { records } = JSON.parse(await readFile(new URL("./lotto-draws.json", dataPath)));
const mainDraws = new Map(
  records.filter((draw) => draw.pool === "main").map((draw) => [draw.date, draw]),
);
const source = "https://ontario.games/lotto-max/results/";
const winnersByDate = {};
const counts = { checked: 0, won: 0 };
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  for (let year = 2024; year <= Number([...mainDraws.keys()].sort().at(-1).slice(0, 4)); year++) {
    const response = await page.request.get(`${source}${year}/`, { timeout: 18000 });
    assert.ok(response.ok(), `Could not load the Lotto Max results for ${year}`);
    const rows = await page.evaluate(
      (html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        return [...doc.querySelectorAll('tr:has([data-label="Jackpot"])')].map((row) => ({
          date: row.querySelector("th a").getAttribute("href").split("/").filter(Boolean).at(-1),
          numbers: row
            .querySelector(".drawrows-numbers")
            .textContent.trim()
            .split(/\s+/)
            .map(Number),
          bonus: Number(row.querySelector('[data-label="Bonus"]').textContent),
          prize: row.querySelector('[data-label="Jackpot"]').textContent.trim(),
        }));
      },
      await response.text(),
    );
    assert.ok(rows.length, `No results found for ${year}`);
    for (const row of rows) {
      const draw = mainDraws.get(row.date);
      if (!draw) continue;
      assert.deepEqual(row.numbers, draw.numbers, `Main numbers differ on ${row.date}`);
      assert.equal(row.bonus, draw.bonus, `Bonus differs on ${row.date}`);
      const prize = row.prize.match(/^\$([\d,]+),\s*(?:(not won)\b|won by ([\d,]+) tickets?\b)/i);
      if (!prize) continue;
      assert.equal(
        Number(prize[1].replaceAll(",", "")),
        draw.jackpot,
        `Jackpot differs on ${row.date}`,
      );
      const winners = Number((prize[3] ?? "0").replaceAll(",", ""));
      assert.ok(Number.isSafeInteger(winners) && winners >= 0);
      assert.ok(!Object.hasOwn(winnersByDate, row.date), `Duplicate outcome for ${row.date}`);
      winnersByDate[row.date] = winners;
      counts.checked++;
      if (winners) counts.won++;
    }
  }
  assert.ok(counts.checked > 0 && counts.won > 0);
  await writeFile(pendingPath, JSON.stringify({ source, winnersByDate }));
  await rename(pendingPath, dataPath);
  console.log(counts);
} finally {
  await browser.close();
}
