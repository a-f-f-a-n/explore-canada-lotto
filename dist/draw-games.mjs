import { validDate } from "./lotto-stats.mjs";

export const drawGames = {
  lottario: {
    name: "Lottario",
    count: 6,
    maximum: 45,
    earlyBird: true,
    official: "https://www.olg.ca/en/lottery/play-lottario-encore/past-results.html",
  },
  "daily-grand": {
    name: "Daily Grand",
    count: 5,
    maximum: 49,
    grandMaximum: 7,
    official: "https://www.olg.ca/en/lottery/play-daily-grand-encore/past-results.html",
  },
  "ontario-49": {
    name: "Ontario 49",
    count: 6,
    maximum: 49,
    official: "https://www.olg.ca/en/lottery/play-ontario-49-encore/past-results.html",
  },
};

const inRange = (number, maximum) => Number.isInteger(number) && number >= 1 && number <= maximum;

export function validMainNumbers(numbers, count, maximum) {
  return (
    Array.isArray(numbers) &&
    numbers.length === count &&
    new Set(numbers).size === count &&
    numbers.every((number) => inRange(number, maximum))
  );
}

export function validDraw(draw, game) {
  return (
    validDate(draw.date) &&
    validMainNumbers(draw.numbers, game.count, game.maximum) &&
    inRange(draw.extra, game.grandMaximum ?? game.maximum) &&
    (game.grandMaximum || !draw.numbers.includes(draw.extra)) &&
    (!draw.earlyBird || (game.earlyBird && validMainNumbers(draw.earlyBird, 4, game.maximum))) &&
    (draw.jackpot === undefined || (Number.isSafeInteger(draw.jackpot) && draw.jackpot > 0)) &&
    (draw.winners === undefined || (Number.isSafeInteger(draw.winners) && draw.winners >= 0))
  );
}

export function matchDraws(records, numbers, minimum, grandNumber, requireGrand = false) {
  const selected = new Set(numbers);
  return records
    .map((draw) => ({
      ...draw,
      matched: draw.numbers.filter((number) => selected.has(number)),
      grandMatched: grandNumber === draw.extra,
    }))
    .filter((draw) => draw.matched.length >= minimum && (!requireGrand || draw.grandMatched))
    .sort(
      (a, b) =>
        b.matched.length - a.matched.length ||
        Number(b.grandMatched) - Number(a.grandMatched) ||
        b.date.localeCompare(a.date),
    );
}
