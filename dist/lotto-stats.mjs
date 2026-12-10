import { lowerBound, upperBound, boundedMemo, topK } from "./lotto-performance.mjs";
export const eraMaximum = (date) => (date < "2019-05-14" ? 49 : date < "2026-04-14" ? 50 : 52);
export function validDate(date) {
  return (
    typeof date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  );
}
export function combinationAppearanceGaps(draws, numbers) {
  const sorted = [...draws].sort((a, b) => a.date.localeCompare(b.date));
  const appearances = [];
  for (let index = sorted.length - 1; index >= 0; index--) {
    const draw = sorted[index];
    if (numbers.every((number) => draw.numbers.includes(number)))
      appearances.push({ ...draw, index });
  }
  return appearances.map((draw, index) => {
    const older = appearances[index + 1];
    return {
      ...draw,
      between: older ? draw.index - older.index - 1 : null,
      days: older ? (Date.parse(draw.date) - Date.parse(older.date)) / 86400000 : null,
    };
  });
}
export function selectMainDraws(records, filter = { period: "current" }) {
  return selectSortedMainDraws(
    records.filter((r) => r.pool === "main").sort((a, b) => a.date.localeCompare(b.date)),
    filter,
  );
}
function selectSortedMainDraws(draws, filter) {
  // Lower/upper-bound binary searches locate date boundaries in the sorted main draws.
  const period = filter.period;
  const dateOfDraw = (r) => r.date;
  if (period === "custom") {
    if (!validDate(filter.from) || !validDate(filter.to) || filter.from > filter.to)
      throw new Error("Choose valid dates with the start on or before the end.");
    draws = draws.slice(
      lowerBound(draws, filter.from, dateOfDraw),
      upperBound(draws, filter.to, dateOfDraw),
    );
  } else if (period === "current") draws = draws.slice(lowerBound(draws, "2026-04-14", dateOfDraw));
  else if (period === "era49") draws = draws.slice(0, lowerBound(draws, "2019-05-14", dateOfDraw));
  else if (period === "era50")
    draws = draws.slice(
      lowerBound(draws, "2019-05-14", dateOfDraw),
      lowerBound(draws, "2026-04-14", dateOfDraw),
    );
  else if (/^last(20|50|100)$/.test(period)) draws = draws.slice(-Number(period.slice(4)));
  else if (period !== "all") throw new Error("Unknown period.");
  return draws;
}
function visitCombinations(numbers, size, visit, start = 0, prefix = []) {
  // Recursive combination enumeration: increasing indices avoid permutations and repeats.
  if (prefix.length === size) {
    visit(prefix);
    return;
  }
  for (let i = start; i <= numbers.length - size + prefix.length; i++)
    visitCombinations(numbers, size, visit, i + 1, [...prefix, numbers[i]]);
}
function rank(rows, limit, sort) {
  return topK(rows, limit, (a, b) => {
    const frequency = b.count - a.count;
    const recency = b.lastDate.localeCompare(a.lastDate);
    return (
      (sort === "recent" ? recency || frequency : frequency || recency) ||
      a.numbers.reduce((difference, n, i) => difference || n - b.numbers[i], 0)
    );
  });
}
export function buildFrequencyIndex(draws) {
  const columns = Array.from({ length: 52 }, () => ({
    counts: new Uint32Array(draws.length + 1),
    eligible: new Uint32Array(draws.length + 1),
    last: new Int32Array(draws.length + 1).fill(-1),
  }));
  draws.forEach((draw, i) => {
    const hit = new Set(draw.numbers),
      maximum = eraMaximum(draw.date);
    columns.forEach((column, n) => {
      column.counts[i + 1] = column.counts[i] + Number(hit.has(n + 1));
      column.eligible[i + 1] = column.eligible[i] + Number(n + 1 <= maximum);
      column.last[i + 1] = hit.has(n + 1) ? i : column.last[i];
    });
  });
  return {
    range(start, end) {
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end < start ||
        end > draws.length
      )
        throw new Error("Invalid frequency range.");
      return columns.map((column, n) => {
        const count = column.counts[end] - column.counts[start],
          eligibleDraws = column.eligible[end] - column.eligible[start],
          last = column.last[end];
        return {
          number: n + 1,
          count,
          eligibleDraws,
          percentage: eligibleDraws ? (count / eligibleDraws) * 100 : null,
          lastDate: last >= start ? draws[last].date : null,
          drawsAgo: last >= start ? end - 1 - last : null,
        };
      });
    },
  };
}
function freezeStatistics(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeStatistics(child);
    Object.freeze(value);
  }
  return value;
}
export function createStatisticsEngine(records) {
  const main = records
      .filter((r) => r.pool === "main")
      .sort((a, b) => a.date.localeCompare(b.date)),
    cache = boundedMemo(12);
  let index;
  return {
    get(filter = { period: "current" }, precomputed) {
      const draws = selectSortedMainDraws(main, filter),
        start = draws.length ? lowerBound(main, draws[0].date, (r) => r.date) : 0,
        end = start + draws.length;
      return cache.get(`${start}:${end}`, () => {
        if (!precomputed) index ??= buildFrequencyIndex(main);
        return {
          draws: Object.freeze(draws),
          stats: freezeStatistics(
            precomputed || calculateStatistics(draws, index.range(start, end)),
          ),
        };
      });
    },
  };
}
export function calculateCombinationStatistics(draws, { limit = 15, sort = "frequency" } = {}) {
  const result = {};
  for (const [size, name] of [
    [2, "Pairs"],
    [3, "Triplets"],
    [4, "Quadruplets"],
  ]) {
    const map = new Map();
    for (const draw of draws)
      visitCombinations(draw.numbers, size, (numbers) => {
        const key = numbers.join(",");
        const row = map.get(key) || { numbers, count: 0, lastDate: null };
        row.count++;
        if (row.lastDate === null || draw.date > row.lastDate) row.lastDate = draw.date;
        map.set(key, row);
      });
    result[name.toLowerCase()] = rank(map.values(), limit, sort);
    result[`consecutive${name}`] = rank(
      [...map.values()].filter((r) => r.numbers.every((n, i) => !i || n === r.numbers[i - 1] + 1)),
      limit,
      sort,
    );
  }
  return result;
}

export function calculateStatistics(
  input,
  precomputedFrequencies,
  { includeCombinations = true } = {},
) {
  const draws = input.filter((r) => r.pool === "main").sort((a, b) => a.date.localeCompare(b.date));
  const frequencies = precomputedFrequencies || buildFrequencyIndex(draws).range(0, draws.length);
  const result = {
    frequencies,
    ...(includeCombinations ? calculateCombinationStatistics(draws) : {}),
  };
  const histogram = (values) => {
    const counts = new Map();
    for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
    return [...counts].sort((a, b) => a[0] - b[0]).map(([value, count]) => ({ value, count }));
  };
  result.oddEven = histogram(draws.map((r) => r.numbers.filter((n) => n % 2).length));
  result.sumDistribution = histogram(draws.map((r) => r.numbers.reduce((a, b) => a + b, 0)));
  result.overlapDistribution = histogram(
    draws.slice(1).map((r, i) => r.numbers.filter((n) => draws[i].numbers.includes(n)).length),
  );
  return result;
}
