import assert from "node:assert/strict";
import { readFile, writeFile, rename } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { chromium } from "playwright";

const numbersSource = "https://ca.lottonumbers.com/lotto-649/numbers/";
const winnersSource = "https://ontario.games/lotto-649/results/";
const dataFile = new URL("../dist/data/lotto-649-prizes.json", import.meta.url);
const tempFile = new URL("./lotto-649-prizes.pending", dataFile);
const { records } = JSON.parse(await readFile(new URL("./lotto-649.json", dataFile)));
const draws = new Map(records.map((draw) => [draw.date, draw]));
const prizes = {};
const browser = await chromium.launch({ channel: "chrome" });

try {
  const page = await browser.newPage();
  async function fetchPage(url) {
    const response = await page.request.get(url, { timeout: 18000 });
    assert.ok(response.ok(), `HTTP ${response.status()} for ${url}`);
    return response.text();
  }

  for (let year = 2011; year <= Number(records.at(-1).date.slice(0, 4)); year++) {
    const rows = await page.evaluate(
      (html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        return [...doc.querySelectorAll("tr:has(.balls-row)")].map((row) => {
          const date = row.querySelector(".details-btn").getAttribute("href").split("/").at(-1);
          const balls = [...row.querySelectorAll("ul.balls:first-of-type li")].map((ball) =>
            Number(ball.textContent),
          );
          const cell = row.querySelector('[data-title="Jackpot"]');
          const advertised = cell?.textContent.match(/\$([\d,.]+)\s*(Million|Thousand)?/i);
          const scale = { million: 1000000, thousand: 1000 }[advertised?.[2]?.toLowerCase()] ?? 1;
          const amount = advertised
            ? Math.round(Number(advertised[1].replaceAll(",", "")) * scale)
            : undefined;
          const winnerText = cell?.querySelector(".jpWinner")?.textContent;
          const count = winnerText?.match(/\b(\d+)\s+Winners?\b/i);
          const goldCode = row.querySelector(".subGame")?.textContent.match(/\b\d{8}-\d{2}\b/)?.[0];
          return {
            date,
            balls,
            amount,
            winnerCount: count ? Number(count[1]) : undefined,
            goldCode,
          };
        });
      },
      await fetchPage(numbersSource + year),
    );
    assert.ok(rows.length > 0, `Empty results for ${year}`);
    for (const row of rows) {
      const draw = draws.get(row.date);
      if (!draw) continue;
      assert.deepEqual(row.balls, [...draw.numbers, draw.bonus], `Numbers differ on ${row.date}`);
      if (Number.isSafeInteger(row.amount) && row.amount > 0) {
        prizes[row.date] = { classic: { amount: row.amount, winners: row.winnerCount ?? 0 } };
      }
      if (row.goldCode) (prizes[row.date] ??= {}).gold = { code: row.goldCode };
    }
    await pause(250);
  }

  const goldVerified = new Map();
  for (let year = 2024; year <= Number(records.at(-1).date.slice(0, 4)); year++) {
    const annual = await page.evaluate(
      (html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        const rows = [...doc.querySelectorAll("tr:has(.drawrows-prize)")].map((row) => ({
          date: row.querySelector("th a").getAttribute("href").split("/").filter(Boolean).at(-1),
          numbers: row
            .querySelector(".drawrows-numbers")
            .textContent.trim()
            .split(/\s+/)
            .map(Number),
          bonus: Number(row.querySelector('[data-label="Bonus"]').textContent),
          classic: row.querySelector(".drawrows-prize").textContent.trim(),
        }));
        const summary = [...doc.querySelectorAll("p")].find((el) =>
          /the gold ball came up/i.test(el.textContent),
        );
        return { rows, summary: summary?.textContent };
      },
      await fetchPage(winnersSource + year + "/"),
    );
    assert.ok(annual.rows.length && annual.summary, `Missing jackpot summary for ${year}`);
    const goldWins = new Map();
    for (const match of annual.summary.matchAll(/([A-Z][a-z]+ \d{1,2})\s*\(\$([\d,]+)\)/g)) {
      const date = new Date(`${match[1]} ${year} UTC`).toISOString().slice(0, 10);
      goldWins.set(date, Number(match[2].replaceAll(",", "")));
    }
    assert.ok(goldWins.size > 0, `No Gold Ball win dates for ${year}`);
    for (const row of annual.rows) {
      const draw = draws.get(row.date);
      if (!draw) continue;
      assert.deepEqual(row.numbers, draw.numbers);
      assert.equal(row.bonus, draw.bonus);
      const classic = row.classic.match(/^\$([\d,]+),\s*(?:won by ([\d,]+) tickets?|not won)/i);
      if (classic) {
        const amount = Number(classic[1].replaceAll(",", ""));
        const winners = Number((classic[2] ?? "0").replaceAll(",", ""));
        const entry = (prizes[row.date] ??= {});
        if (entry.classic)
          assert.deepEqual(
            entry.classic,
            { amount, winners },
            `Classic sources differ on ${row.date}`,
          );
        entry.classic = { amount, winners };
      }
      goldVerified.set(row.date, goldWins.get(row.date) ?? 0);
    }
    await pause(250);
  }

  // A winning gold ball resets the next jackpot to $10M. A white ball adds $2M.
  // Check each published winning amount against the progression before using it.
  let next;
  let previousDate;
  for (const [date, wonAmount] of [...goldVerified].sort(([a], [b]) => a.localeCompare(b))) {
    const entry = (prizes[date] ??= {});
    const gap = (Date.parse(date) - Date.parse(previousDate)) / 86400000;
    if (gap !== 3 && gap !== 4) next = undefined;
    if (gap === 3 || gap === 4) {
      if (wonAmount && next !== undefined)
        assert.equal(wonAmount, next, `Gold Ball progression disagrees on ${date}`);
    }
    entry.gold = { ...entry.gold, won: wonAmount > 0, amount: wonAmount || next };
    next = wonAmount ? 10000000 : next === undefined ? undefined : next + 2000000;
    previousDate = date;
  }

  // Work back to the start of coverage from the first documented win.
  let amount;
  let followingDate;
  for (const [date, wonAmount] of [...goldVerified].sort(([a], [b]) => b.localeCompare(a))) {
    const gap = (Date.parse(followingDate) - Date.parse(date)) / 86400000;
    if (gap !== 3 && gap !== 4) amount = undefined;
    followingDate = date;
    if (wonAmount) amount = wonAmount;
    else if (prizes[date].gold.amount === undefined && amount !== undefined) {
      amount -= 2000000;
      assert.ok(amount >= 10000000, `Invalid Gold Ball amount on ${date}`);
      prizes[date].gold.amount = amount;
    }
  }

  // Spot-check a draw with both jackpot types against Loto-Québec and Lottery.ca.
  assert.deepEqual(prizes["2026-11-28"], {
    classic: { amount: 5000000, winners: 1 },
    gold: { code: "68732880-05", won: false, amount: 12000000 },
  });
  await writeFile(tempFile, JSON.stringify(prizes));
  await rename(tempFile, dataFile);
  const entries = Object.values(prizes);
  console.log(
    `Classic jackpots: ${entries.filter((r) => r.classic).length}; Gold Ball codes: ${entries.filter((r) => r.gold?.code).length}; Gold Ball outcomes: ${goldVerified.size}.`,
  );
} finally {
  await browser.close();
}
