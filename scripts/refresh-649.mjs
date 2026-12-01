import assert from "node:assert/strict";
import { rename, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const historical = "https://loteries.lotoquebec.com/loteries/en/lotteries/lotto-6-49";
const recent = "https://ca.lottonumbers.com/lotto-649/numbers/2026";
const officialRecent =
  "https://loteries.lotoquebec.com/en/lotteries/game/draw-based/lotto-6-49/results";
const archivePath = new URL("../dist/data/lotto-649.json", import.meta.url);
const pendingPath = new URL("./lotto-649.pending", archivePath);
const browser = await chromium.launch({ channel: "chrome" });

try {
  const page = await browser.newPage();
  async function getHtml(url) {
    const response = await page.request.get(url, { timeout: 20000 });
    assert.ok(response.ok(), `Archive returned ${response.status()} for ${url}`);
    return response.text();
  }

  const records = [];
  for (let year = 1982; year <= 2025; year++) {
    const html = await getHtml(
      `${historical}?annee=${year}&widget=resultats-anterieurs&noProduit=212`,
    );
    const draws = await page.evaluate((source) => {
      const doc = new DOMParser().parseFromString(source, "text/html");
      return [...doc.querySelectorAll("tr")].flatMap((row) => {
        const date = row.cells[0]?.textContent.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
        const match = row.cells[1].textContent.match(
          /((?:\b\d{1,2}\s+){5}\d{1,2})\s*\(\s*(\d{1,2})\s*\)/,
        );
        if (!match) throw new Error(`Unreadable Classic numbers for ${date}`);
        return [
          { date, numbers: match[1].trim().split(/\s+/).map(Number), bonus: Number(match[2]) },
        ];
      });
    }, html);
    assert.ok(
      draws.length >= 29 && draws.every((draw) => draw.date.startsWith(String(year))),
      `Invalid archive for ${year}`,
    );
    records.push(...draws);
    await delay(200);
  }

  const latest = await page.evaluate(
    (source) => {
      const doc = new DOMParser().parseFromString(source, "text/html");
      return [...doc.querySelectorAll("tr:has(.balls-row)")].map((row) => {
        const date = row.querySelector(".details-btn").getAttribute("href").split("/").at(-1);
        const balls = [...row.querySelectorAll("ul.balls:first-of-type li")].map((ball) =>
          Number(ball.textContent),
        );
        if (balls.length !== 7) throw new Error(`Invalid Classic result for ${date}`);
        return { date, numbers: balls.slice(0, 6), bonus: balls[6] };
      });
    },
    await getHtml(recent),
  );
  assert.ok(latest.length > 90, "2026 results look incomplete");
  records.push(...latest);
  records.sort((a, b) => a.date.localeCompare(b.date));
  const timeZone = "America/Toronto";
  const retrievedAt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  for (const [index, draw] of records.entries()) {
    const date = new Date(`${draw.date}T00:00:00Z`);
    assert.equal(date.toISOString().slice(0, 10), draw.date);
    assert.ok(draw.date <= retrievedAt, `Unpublished date ${draw.date}`);
    assert.equal(draw.numbers.length, 6);
    const balls = [...draw.numbers, draw.bonus];
    assert.equal(new Set(balls).size, 7, `Repeated ball on ${draw.date}`);
    assert.ok(balls.every((n) => Number.isInteger(n) && n >= 1 && n <= 49));
    draw.numbers.sort((a, b) => a - b);
    if (index) {
      const days = (date - Date.parse(records[index - 1].date)) / 86400000;
      assert.ok(days > 0 && days <= 7, `Duplicate or gap around ${draw.date}`);
      if (draw.date >= "2026-01-01")
        assert.ok(days === 3 || days === 4, `Missing 2026 draw before ${draw.date}`);
    }
  }
  assert.equal(records[0].date, "1982-06-12");
  const last = records.at(-1);
  const official = await getHtml(`${officialRecent}/${last.date}`);
  const officialCheck = await page.evaluate(
    ({ source, expected }) => {
      const doc = new DOMParser().parseFromString(source, "text/html");
      const text = doc.body.textContent.replace(/\s+/g, " ");
      const main = expected.numbers
        .map((number) => String(number).padStart(2, "0"))
        .join("\\s*-\\s*");
      return new RegExp(
        `${main}\\s*Bonus\\s*\\(B\\)\\s*${String(expected.bonus).padStart(2, "0")}\\b`,
        "i",
      ).test(text);
    },
    { source: official, expected: last },
  );
  assert.ok(
    officialCheck,
    `Latest main numbers were not found in official results for ${last.date}`,
  );
  const data = { version: 1, retrievedAt, sources: [historical, recent, officialRecent], records };
  await writeFile(pendingPath, JSON.stringify(data));
  await rename(pendingPath, archivePath);
  console.log(
    `Imported ${records.length} Classic draws from ${records[0].date} through ${last.date}.`,
  );
} finally {
  await browser.close();
}
