import { eraMaximum, validDate } from "./lotto-stats.mjs";
export function validateDataset(dataset) {
  if (!dataset || !Array.isArray(dataset.records) || !dataset.records.length)
    throw new Error("Missing draw records.");
  if (
    dataset.version !== undefined &&
    (dataset.version !== 1 || !validDate(dataset.lastDraw) || !validDate(dataset.retrievedAt))
  )
    throw new Error("Invalid archive metadata.");
  const ids = new Set();
  const today = new Date().toISOString().slice(0, 10);
  for (const r of dataset.records) {
    if (!validDate(r.date) || r.date > today || r.date < "2009-09-25")
      throw new Error(`Invalid date: ${r.date}`);
    if (
      !["main", "maxmillions", "maxplus"].includes(r.pool) ||
      typeof r.id !== "string" ||
      !r.id ||
      ids.has(r.id)
    )
      throw new Error("Invalid pool or duplicate ID.");
    ids.add(r.id);
    if (
      !Array.isArray(r.numbers) ||
      r.numbers.length !== 7 ||
      new Set(r.numbers).size !== 7 ||
      r.numbers.some(
        (n, i) =>
          !Number.isInteger(n) || n < 1 || n > eraMaximum(r.date) || (i && n <= r.numbers[i - 1]),
      )
    )
      throw new Error(`Invalid numbers: ${r.id}`);
    if (!Number.isInteger(r.drawNo) || (r.pool === "main" ? r.drawNo !== 0 : r.drawNo < 1))
      throw new Error("Invalid draw number.");
    if (
      r.pool === "main"
        ? !Number.isInteger(r.bonus) ||
          r.bonus < 1 ||
          r.bonus > eraMaximum(r.date) ||
          r.numbers.includes(r.bonus)
        : r.bonus !== null
    )
      throw new Error("Invalid bonus.");
    if (r.pool === "maxplus" && r.date < "2026-04-14")
      throw new Error("Max Plus predates its launch.");
    if (
      r.jackpot !== undefined &&
      r.jackpot !== null &&
      (!Number.isSafeInteger(r.jackpot) || r.jackpot <= 0 || r.pool !== "main")
    )
      throw new Error("Invalid jackpot amount.");
  }
  if (
    dataset.lastDraw !== undefined &&
    dataset.lastDraw !==
      dataset.records
        .map((r) => r.date)
        .sort()
        .at(-1)
  )
    throw new Error("Archive coverage mismatch.");
}
