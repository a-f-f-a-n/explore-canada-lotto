import { validDate } from "../dist/lotto-stats.mjs";

export const drawDays = {
  "daily-grand": [1, 4],
  "lotto-max": [2, 5],
  "lotto-649": [3, 6],
  "ontario-49": [3, 6],
  lottario: [6],
};

const torontoDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dayMs = 86_400_000;
const formatDay = (time) => new Date(time).toISOString().slice(0, 10);
const torontoHour = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto",
  hour: "2-digit",
  hourCycle: "h23",
});

export function isTorontoRefreshSlot(cron, now = new Date()) {
  const match = /^(0|17) (7|8) \* \* 0,2-6$/.exec(cron);
  if (!match) throw new Error("Unexpected draw refresh schedule.");
  const slot = new Date(now);
  slot.setUTCHours(Number(match[2]), Number(match[1]), 0, 0);
  return torontoHour.format(slot) === "03";
}

export function refreshDates(now = new Date()) {
  const today = torontoDate.format(now);
  return { today, yesterday: formatDay(Date.parse(today) - dayMs) };
}

export function scheduledGames(through, allGames = false) {
  if (!validDate(through)) throw new Error("Invalid draw cutoff date.");
  const weekday = new Date(through).getUTCDay();
  return Object.keys(drawDays).filter((game) => allGames || drawDays[game].includes(weekday));
}

export function missingDrawDates(game, latest, through) {
  if (!validDate(latest) || !validDate(through)) throw new Error("Invalid archive date.");
  const dates = [];
  for (let time = Date.parse(latest) + dayMs; time <= Date.parse(through); time += dayMs) {
    if (drawDays[game].includes(new Date(time).getUTCDay())) dates.push(formatDay(time));
  }
  return dates;
}
