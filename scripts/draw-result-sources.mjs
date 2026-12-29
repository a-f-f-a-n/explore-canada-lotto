import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { validMainNumbers } from "../dist/draw-games.mjs";
import { eraMaximum } from "../dist/lotto-stats.mjs";

const names = {
  "lotto-max": "Lotto Max",
  "lotto-649": "Lotto 6/49",
  "daily-grand": "Daily Grand",
  "ontario-49": "Ontario 49",
  lottario: "Lottario",
};
const quebecGames = {
  "lotto-max": "lotto-max",
  "lotto-649": "lotto-6-49",
  "daily-grand": "grande-vie",
};
const quebecDetailedMaxUrl =
  "https://loteries.lotoquebec.com/en/lotteries/lotto-max-resultats?outil=detailles";
const longDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const dateSlug = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const sourceUrls = (game, date) => {
  const day = new Date(date + "T00:00:00Z");
  const slug = dateSlug.format(day).toLowerCase().replace(",", "").replaceAll(" ", "-");
  const primary = quebecGames[game]
    ? `https://loteries.lotoquebec.com/en/lotteries/game/draw-based/${quebecGames[game]}/results/${date}`
    : `https://www.calotteries.com/${game}/numbers-${slug}`;
  return [primary, `https://lottocan.net/${game}/results/${date}`];
};

// Runs in a blank Chromium page. DOMParser reads the response without visiting it or running scripts.
function extract({ html, provider, date, day, archiveDay, gameName }) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const text = (element) => element?.textContent.replace(/\s+/g, " ").trim() ?? "";
  const values = (element, selector) => [...(element?.querySelectorAll(selector) ?? [])].map(text);
  const rowValues = (row) => [...(row?.cells ?? [])].map(text);
  const page = doc.querySelector("main") ?? doc.body;
  const headline = text(page.querySelector("h1"));
  const tables = [...page.querySelectorAll("table")];
  if (provider === "Ontario archive") {
    const draw = page.querySelector(".list-item:has(.winning-title)");
    if (!draw) {
      const winning = page.querySelector('ol[aria-label="Winning numbers"]');
      const earlyBird = [...page.querySelectorAll("div")].find(
        (el) => el.childElementCount === 0 && text(el) === "Early Bird",
      );
      const top = tables
        .flatMap((table) => [...table.rows])
        .map(rowValues)
        .find((row) => row[0] === "6/6");
      return {
        headline,
        numbers: values(winning, ":scope > li"),
        extra: text(winning?.parentElement.querySelector('[aria-label^="Bonus "]')),
        earlyBird: values(earlyBird?.nextElementSibling, "span > span"),
        top: top?.slice(1),
      };
    }
    const top = [...(page.querySelector(".data-table table")?.rows ?? [])]
      .map(rowValues)
      .find((row) => row[0] === "1" && /^6 numbers$/i.test(row[1]));
    return {
      headline,
      numbers: values(draw, ".draw-numbers:not(.supp):not(.early) > span"),
      extra: text(draw?.querySelector(".draw-numbers.supp > span")),
      earlyBird: values(draw, ".draw-numbers.early > span"),
      top: top?.slice(2),
    };
  }
  if (provider === "Lotto Lore") {
    const entries = [...page.querySelectorAll("b, table")];
    const isDrawHeading = (el) =>
      el.matches("b") && /^\w{3}, .+ - (Lottario|Ontario 49)$/.test(text(el));
    const start = entries.findIndex((el) => isDrawHeading(el) && text(el).includes(day));
    if (start < 0) return { headline: "" };
    const end = entries.findIndex((el, i) => i > start && isDrawHeading(el));
    const drawTables = entries
      .slice(start + 1, end < 0 ? undefined : end)
      .filter((el) => el.matches("table"));
    const main = rowValues(drawTables[0]?.rows[0]);
    const earlyBird = rowValues(
      drawTables.find((table) => text(table.rows[0]) === "Early Bird")?.rows[1],
    );
    const top = drawTables
      .flatMap((table) => [...table.rows])
      .map(rowValues)
      .find((row) => row[0] === "1st" && row[1] === "6");
    return {
      headline: text(entries[start]),
      numbers: main.slice(0, 6),
      extra: main[6]?.match(/^Bonus (\d+)$/)?.[1],
      earlyBird,
      tiers: top ? [["6/6", top[3], top[2]]] : [],
    };
  }
  if (provider === "Lottery Guru") {
    const entry = [...page.querySelectorAll(".lg-line")].find(
      (row) => text(row.querySelector(".lg-date.has-text-right")) === archiveDay,
    );
    if (!entry || !headline.includes(gameName)) return { headline: "" };
    const balls = values(entry, "ul.game-number li");
    const code = entry
      .querySelector(".boletin")
      ?.getAttribute("onclick")
      ?.match(/\b\d+\b/)?.[0];
    const payouts = code && doc.getElementById("prize" + code);
    const matchesDate = text(payouts?.querySelector("h3")) === "Prizes - " + archiveDay;
    const top =
      matchesDate &&
      [...payouts.querySelectorAll("tr")].map(rowValues).find((row) => row[0] === "6");
    return {
      headline: headline + " " + day,
      numbers: balls.slice(0, -1),
      extra: balls.at(-1),
      tiers: top ? [["6/6", top[2], top[1]]] : [],
    };
  }
  const supplemental = (name) =>
    [...(page.querySelector(`[aria-label="${name}"] table`)?.rows ?? [])].map((row) =>
      text(row.cells[1]).split(" "),
    );
  if (provider === "Canada Lotto Results") {
    const balls = page.querySelector("ul.balls");
    const gold = [...page.querySelectorAll("p")]
      .map(text)
      .find((line) => /^Guaranteed prize number /i.test(line));
    return {
      headline,
      numbers: values(balls, ":scope > li.ball"),
      extra: text(balls?.querySelector(".ball.bonus")),
      tiers: [...(tables[0]?.rows ?? [])].map(rowValues),
      gold,
      maxmillions: supplemental("MAXMILLIONS"),
      maxplus: supplemental("MAXPLUS"),
    };
  }

  const detailedMax = provider === "Loto-Québec detailed results";
  const archive = detailedMax && doc.querySelector(".lqZoneResultatsDetailles.lotto-max");
  if (detailedMax && text(archive?.querySelector("#dateAffichee")) !== date) {
    return { headline: "" };
  }
  const product = archive && archive.querySelector(".lqZoneProduit.principal.lotto-max");
  const header = detailedMax
    ? product?.querySelector(".lqZoneResultatsProduit")
    : page.querySelector(".details-results-header .lqZoneProduit.principal");
  const body = detailedMax
    ? product?.querySelector(".lqZoneDetailsStructuresLots")
    : page.querySelector(".details-results-body .lqZoneProduit.principal");
  const main = header?.querySelector(".numeros");
  const bonus = main?.querySelector(".num.complementaire, .num_gn");
  const gold = header?.querySelector(".numeros.bouleOr");
  const pool = (name) => {
    const label = [...(header?.querySelectorAll(".lqZoneDescriptionStructures") ?? [])].find(
      (element) => text(element) === name + " results",
    );
    const detail = [...(body?.querySelectorAll("h4") ?? [])].find((element) =>
      text(element).startsWith("Detailed " + name + " results"),
    );
    const advertised = text(label?.nextElementSibling).match(/^(\d+)\s*x\s*\$/i)?.[1];
    return {
      advertised,
      sets: [...(label?.parentElement.querySelectorAll(".numeros") ?? [])].map((element) =>
        values(element, ".num"),
      ),
      rows: [...(detail?.nextElementSibling?.rows ?? [])]
        .filter((row) => row.querySelector(".numeros"))
        .map((row) => ({ numbers: values(row, ".num"), payout: rowValues(row).slice(1) })),
    };
  };
  const drawHeadline = detailedMax && product
    ? "Lotto Max " + day
    : headline + " " + text(page.querySelector("h2"));
  return {
    headline: drawHeadline,
    numbers: values(main, ".num:not(.complementaire)"),
    extra: text(bonus),
    tiers: [...(body?.querySelector("table")?.rows ?? [])].map(rowValues),
    goldCode: text(gold),
    goldType: gold?.parentElement.querySelector("img")?.alt,
    goldPayout: text(gold?.parentElement.querySelector(".montantGrosLotBouleOr")),
    maxmillions: pool("Maxmillions"),
    maxplus: pool("Maxplus"),
  };
}

function integer(value) {
  assert.match(value ?? "", /^\d+(?:,\d{3})*$/, "Missing or invalid winner count/number");
  const result = Number(value.replaceAll(",", ""));
  assert.ok(Number.isSafeInteger(result));
  return result;
}

function cashCents(value) {
  const millions = value?.match(/^\$([\d]+(?:\.\d+)?) million\s*\**$/i);
  if (millions) {
    const cents = Number(millions[1]) * 100_000_000;
    assert.ok(Number.isSafeInteger(cents) && cents > 0);
    return cents;
  }
  const amount = value?.match(/^\$([\d,]+)(?:\.(\d{2}))?\s*\**$/);
  assert.ok(amount, `Invalid cash prize: ${value ?? "missing"}`);
  const cents = 100 * integer(amount[1]) + Number(amount[2] ?? 0);
  assert.ok(Number.isSafeInteger(cents) && cents > 0);
  return cents;
}

const balls = (values) => values.map(integer).sort((a, b) => a - b);
const tier = (data, label) =>
  data.tiers.find((row) => row[0].replace(/\s/g, "") === label)?.slice(1);
const key = (numbers) => numbers.join(",");

function verifyPool(primary, secondary, maximum) {
  const sets = primary.sets.map(balls);
  assert.deepEqual(
    sets.map(key).sort(),
    secondary.map(balls).map(key).sort(),
    "Supplemental numbers disagree",
  );
  if (!sets.length) {
    assert.ok(!primary.advertised && !primary.rows.length, "Missing supplemental results");
    return [];
  }
  assert.equal(sets.length, integer(primary.advertised), "Supplemental draw count differs");
  assert.equal(sets.length, primary.rows.length, "Supplemental payouts are incomplete");
  const payouts = primary.rows.map(({ numbers, payout }) => ({
    numbers: balls(numbers),
    winners: integer(payout[0]),
    prizeCents: cashCents(payout[1]),
  }));
  assert.deepEqual(payouts.map((entry) => key(entry.numbers)).sort(), sets.map(key).sort());
  assert.ok(payouts.every(({ numbers }) => validMainNumbers(numbers, 7, maximum)));
  return payouts;
}

export function verifyDrawSources(game, date, primary, secondary) {
  const day = longDate.format(new Date(date + "T00:00:00Z"));
  for (const result of [primary, secondary]) {
    assert.ok(
      result.headline.includes(day) &&
        result.headline.includes(
          result === primary && game === "daily-grand" ? "Grande Vie" : names[game],
        ),
      "Source returned a different draw or game",
    );
  }
  const numbers = balls(primary.numbers);
  const extra = integer(primary.extra);
  const maximum = game === "lotto-max" ? eraMaximum(date) : game === "lottario" ? 45 : 49;
  const count = game === "lotto-max" ? 7 : game === "daily-grand" ? 5 : 6;
  assert.ok(validMainNumbers(numbers, count, maximum), "Invalid main numbers");
  assert.ok(
    game === "daily-grand"
      ? extra >= 1 && extra <= 7
      : extra >= 1 && extra <= maximum && !numbers.includes(extra),
    "Invalid bonus or Grand Number",
  );
  assert.deepEqual(numbers, balls(secondary.numbers), "Main numbers disagree");
  assert.equal(extra, integer(secondary.extra), "Bonus or Grand Number disagrees");

  const draw = { date, numbers, extra };
  if (game === "daily-grand") {
    const top = tier(primary, "5/5+GN") ?? [];
    const second = tier(primary, "5/5") ?? [];
    const crossTop = tier(secondary, "5/5+1/1") ?? [];
    const crossSecond = tier(secondary, "5/5+0/1") ?? [];
    draw.winners = integer(top[0]);
    draw.secondPrizeWinners = integer(second[0]);
    assert.equal(draw.winners, integer(crossTop[0]), "Top prize winners disagree");
    assert.equal(draw.secondPrizeWinners, integer(crossSecond[0]), "Second prize winners disagree");
    draw.topPrize = top[1].replace(/\*+$/, "").trim();
    draw.secondPrize = second[1].replace(/\*+$/, "").trim();
    assert.match(draw.topPrize, /^\$[\d,.]+(?: a day for life)?$/);
    assert.match(draw.secondPrize, /^\$[\d,.]+(?: a year for life)?$/);
    draw.topPrizeCashCents = cashCents(crossTop[1]);
    draw.secondPrizeCashCents = cashCents(crossSecond[1]);
    return draw;
  }

  const category = game === "lotto-max" ? "7/7" : "6/6";
  const [winnerCount, prize] = primary.top ?? tier(primary, category) ?? [];
  const cross = tier(secondary, category) ?? [];
  if (game === "lotto-max") {
    assert.ok(winnerCount && prize, "Loto-Québec has not published the Lotto Max jackpot payout yet");
    assert.ok(
      cross[0] && cross[1],
      "Canada Lotto Results has not published the Lotto Max jackpot payout yet",
    );
  }
  draw.winners = integer(winnerCount);
  assert.equal(draw.winners, integer(cross[0]), "Jackpot winner count disagrees");
  const payout = cashCents(prize);
  assert.equal(payout, cashCents(cross[1]), "Jackpot payout disagrees");
  draw.jackpot = Math.round((payout * Math.max(1, draw.winners)) / 100);
  draw.jackpotPrizeCents = payout;
  if (game === "lotto-max") {
    draw.maxmillions = verifyPool(primary.maxmillions, secondary.maxmillions, maximum);
    draw.maxplus = verifyPool(primary.maxplus, secondary.maxplus, maximum);
    if (date >= "2026-04-14")
      assert.equal(
        draw.maxplus.length,
        Math.floor(draw.jackpot / 1_000_000),
        "Max Plus count differs from jackpot",
      );
  } else if (game === "lotto-649" && date >= "2022-09-14") {
    const code = primary.goldCode?.replace(/\s/g, "");
    assert.match(code ?? "", /^\d{8}-\d{2}$/);
    assert.match(primary.goldType ?? "", /^(?:the )?(white|gold) ball$/i);
    const won = /gold ball/i.test(primary.goldType);
    const actualPayout = cashCents(primary.goldPayout) / 100;
    assert.ok(secondary.gold?.includes(code), "Gold Ball ticket numbers disagree");
    assert.match(secondary.gold, won ? /\bgold ball was drawn\b/i : /\bwhite ball was drawn\b/i);
    const stake = secondary.gold.match(/jackpot at stake was \$([\d.]+) million/i);
    const amount = won ? actualPayout : Number(stake?.[1]) * 1_000_000;
    assert.ok(
      Number.isSafeInteger(amount) && amount >= 10_000_000,
      "Gold Ball jackpot amount unavailable",
    );
    assert.ok(won || actualPayout === 1_000_000, "Unexpected white-ball payout");
    if (won) {
      const awarded = secondary.gold.match(/won the (\$[\d.,]+(?: million)?) Gold Ball jackpot/i);
      assert.equal(cashCents(awarded?.[1]), amount * 100, "Gold Ball jackpots disagree");
    }
    draw.gold = { code, won, amount };
  } else if (game === "lottario") {
    draw.earlyBird = balls(primary.earlyBird);
    assert.ok(validMainNumbers(draw.earlyBird, 4, maximum), "Early Bird numbers are incomplete");
    if (secondary.earlyBird?.length)
      assert.deepEqual(draw.earlyBird, balls(secondary.earlyBird), "Early Bird numbers disagree");
  }
  return draw;
}

async function fetchHtml(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20_000),
    headers: { "User-Agent": "OntarioLotteryExplorer/1.0 (draw archive refresh)" },
  });
  assert.ok(response.ok, `HTTP ${response.status} for ${url}`);
  const final = new URL(response.url);
  assert.equal(final.origin, new URL(url).origin, `Unexpected redirect for ${url}`);
  const html = await response.text();
  assert.ok(html.length < 4_000_000, `Oversized result page for ${url}`);
  return html;
}

export async function verifyOntario49Sources(date, primary, secondary, getThirdSource) {
  function verifyPair(first, second) {
    return {
      draw: verifyDrawSources("ontario-49", date, first.result, second.result),
      urls: [first.url, second.url],
      providers: [first.provider, second.provider],
    };
  }

  try {
    return verifyPair(primary, secondary);
  } catch (error) {
    if (error.code !== "ERR_ASSERTION") throw error;
    const third = await getThirdSource();
    if (!third) throw error;

    // Require agreement on the entire draw from one pair of independent sources.
    for (const source of [primary, secondary]) {
      try {
        return verifyPair(source, third);
      } catch (mismatch) {
        if (mismatch.code !== "ERR_ASSERTION") throw mismatch;
      }
    }
    throw new Error(
      `No two Ontario 49 sources agreed (${primary.provider}, ${secondary.provider}, ${third.provider}). Initial check: ${error.message}`,
      { cause: error },
    );
  }
}

export async function openDrawSource({ getHtml = fetchHtml, channel } = {}) {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const browser = await chromium.launch({ channel });
  try {
    const page = await browser.newPage();
    return {
      async get(game, date) {
        const urls = sourceUrls(game, date);
        const providers = [
          quebecGames[game] ? "Loto-Québec" : "CAlotteries",
          "Canada Lotto Results",
        ];
        const provincial = !quebecGames[game];
        const month = date.slice(5, 7) + date.slice(2, 4);
        const loreGame = game === "lottario" ? "lott" : "on49";
        const loreUrl = `https://www.lottolore.com/${loreGame}${month}.html`;
        const guruUrl = `https://lotteryguru.com/canada-lottery-results/ca-${game}/ca-${game}-results-history`;
        const [primaryHtml, secondaryHtml] = await Promise.all([
          getHtml(urls[0]).catch((error) => {
            if (!provincial) throw error;
            urls[0] = loreUrl;
            providers[0] = "Lotto Lore";
            return getHtml(urls[0]);
          }),
          getHtml(urls[1]).catch((error) => {
            if (!provincial) throw error;
            urls[1] = guruUrl;
            providers[1] = "Lottery Guru";
            return getHtml(urls[1]);
          }),
        ]);
        const drawDate = new Date(date + "T00:00:00Z");
        const dateContext = {
          date,
          day: longDate.format(drawDate),
          archiveDay: new Intl.DateTimeFormat("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          }).format(drawDate),
          gameName: names[game],
        };
        const primary = await page.evaluate(extract, {
          ...dateContext,
          html: primaryHtml,
          provider: providers[0] === "CAlotteries" ? "Ontario archive" : providers[0],
        });
        const secondary = await page.evaluate(extract, {
          ...dateContext,
          html: secondaryHtml,
          provider: providers[1],
        });
        if (game === "ontario-49") {
          return verifyOntario49Sources(
            date,
            { result: primary, url: urls[0], provider: providers[0] },
            { result: secondary, url: urls[1], provider: providers[1] },
            async () => {
              const backup = [
                { url: loreUrl, provider: "Lotto Lore" },
                { url: guruUrl, provider: "Lottery Guru" },
              ].find(({ provider }) => !providers.includes(provider));
              if (!backup) return null;
              const html = await getHtml(backup.url);
              const result = await page.evaluate(extract, { ...dateContext, html, provider: backup.provider });
              return { ...backup, result };
            },
          );
        }
        const jackpotTier = game === "lotto-max" && tier(primary, "7/7");
        if (game === "lotto-max" && (!jackpotTier?.[0] || !jackpotTier[1])) {
          const provider = "Loto-Québec detailed results";
          const detailed = await page.evaluate(extract, {
            ...dateContext,
            html: await getHtml(quebecDetailedMaxUrl),
            provider,
          });
          if (!detailed.headline) {
            throw new Error(
              "Loto-Québec jackpot payout is pending and its detailed page has a different draw",
            );
          }
          const draw = verifyDrawSources(game, date, detailed, secondary);
          return { draw, urls: [quebecDetailedMaxUrl, urls[1]], providers: [provider, providers[1]] };
        }
        return { draw: verifyDrawSources(game, date, primary, secondary), urls, providers };
      },
      close: () => browser.close(),
    };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
