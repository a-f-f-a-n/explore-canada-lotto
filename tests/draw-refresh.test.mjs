import assert from "node:assert/strict";
import test from "node:test";
import {
  isTorontoRefreshSlot,
  missingDrawDates,
  refreshDates,
  scheduledGames,
} from "../scripts/draw-refresh-plan.mjs";
import { verifyDrawSources } from "../scripts/draw-result-sources.mjs";

test("schedules only the preceding Toronto draw night in winter and summer", () => {
  const winter = refreshDates(new Date("2026-12-06T08:00:00Z"));
  assert.deepEqual(winter, { today: "2026-12-06", yesterday: "2026-12-05" });
  assert.deepEqual(scheduledGames(winter.yesterday), ["lotto-649", "ontario-49", "lottario"]);
  const summer = refreshDates(new Date("2026-07-07T07:00:00Z"));
  assert.deepEqual(scheduledGames(summer.yesterday), ["daily-grand"]);
  assert.deepEqual(scheduledGames("2026-12-06"), []);
  assert.equal(scheduledGames("2026-12-06", true).length, 5);
  assert.deepEqual(missingDrawDates("lotto-max", "2026-11-27", "2026-12-08"), [
    "2026-12-01",
    "2026-12-04",
    "2026-12-08",
  ]);
});

test("selects the Toronto UTC slot across both daylight saving transitions and runner delays", () => {
  for (const [date, hour] of [
    ["2026-03-07", 8],
    ["2026-03-08", 7],
    ["2026-10-31", 7],
    ["2026-11-01", 8],
  ]) {
    const later = new Date(date + "T21:00:00Z");
    assert.equal(isTorontoRefreshSlot(`0 ${hour} * * 0,2-6`, later), true);
    assert.equal(isTorontoRefreshSlot(`17 ${hour} * * 0,2-6`, later), true);
    assert.equal(isTorontoRefreshSlot(`17 ${15 - hour} * * 0,2-6`, later), false);
  }
});

const main = {
  headline: "Lotto Max December 8, 2026",
  numbers: ["02", "04", "13", "24", "25", "41", "42"],
  extra: "18",
  tiers: [["7/7", "0", "$2,000,000.00"]],
};
const supplemental = {
  advertised: "2",
  sets: [
    ["01", "03", "05", "17", "23", "44", "52"],
    ["01", "08", "09", "11", "35", "40", "46"],
  ],
};
supplemental.rows = supplemental.sets.map((numbers) => ({ numbers, payout: ["0", "$100,000.00"] }));

test("Max rejects a source that drops a supplemental line or disagrees on a payout", () => {
  const primary = { ...main, maxplus: supplemental, maxmillions: { sets: [], rows: [] } };
  const secondary = { ...main, maxplus: [...supplemental.sets].reverse(), maxmillions: [] };
  assert.equal(verifyDrawSources("lotto-max", "2026-12-08", primary, secondary).maxplus.length, 2);
  assert.equal(verifyDrawSources("lotto-max", "2026-12-08", primary, secondary).winners, 0);
  assert.throws(
    () => verifyDrawSources("lotto-max", "2026-12-08", { ...primary, tiers: [] }, secondary),
    /Loto-Québec has not published the Lotto Max jackpot payout yet/,
  );
  assert.throws(
    () =>
      verifyDrawSources("lotto-max", "2026-12-08", primary, {
        ...secondary,
        tiers: [["7/7", "", "$2,000,000.00"]],
      }),
    /Canada Lotto Results has not published the Lotto Max jackpot payout yet/,
  );
  assert.throws(
    () =>
      verifyDrawSources("lotto-max", "2026-12-08", primary, {
        ...secondary,
        maxplus: secondary.maxplus.slice(1),
      }),
    /Supplemental numbers disagree/,
  );
  assert.throws(
    () =>
      verifyDrawSources("lotto-max", "2026-12-08", primary, {
        ...secondary,
        tiers: [["7/7", "1", "$2,000,000.00"]],
      }),
    /Jackpot winner count disagrees/,
  );
  assert.throws(
    () => verifyDrawSources("lotto-max", "2026-12-04", primary, secondary),
    /different draw/,
  );
});

test("Lotto 6/49 keeps a white-ball payout separate from the Gold Ball jackpot", () => {
  const classic = {
    headline: "Lotto 6/49 December 5, 2026",
    numbers: ["20", "25", "27", "33", "36", "41"],
    extra: "04",
    tiers: [["6/6", "0", "$5,000,000.00"]],
  };
  const primary = {
    ...classic,
    goldCode: "08378219-03",
    goldType: "WHITE BALL",
    goldPayout: "$1,000,000",
  };
  const secondary = {
    ...classic,
    gold: "Guaranteed prize number 08378219-03 — a white ball was drawn. The Gold Ball jackpot at stake was $16 million.",
  };
  assert.deepEqual(verifyDrawSources("lotto-649", "2026-12-05", primary, secondary).gold, {
    code: "08378219-03",
    won: false,
    amount: 16_000_000,
  });
  assert.throws(
    () =>
      verifyDrawSources("lotto-649", "2026-12-05", primary, {
        ...secondary,
        gold: secondary.gold.replace("08378219-03", "18378219-03"),
      }),
    /ticket numbers disagree/,
  );
});
