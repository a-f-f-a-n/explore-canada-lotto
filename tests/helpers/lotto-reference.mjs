// Test/benchmark-only baseline of the pre-optimization calculations.
// Deliberately independent of production search, ranking and prefix helpers.
export function referenceStatistics(input) {
  const draws = input.filter((r) => r.pool === "main").sort((a, b) => a.date.localeCompare(b.date));
  const frequencies = Array.from({ length: 52 }, (_, i) => {
    const number = i + 1,
      matches = draws.filter((r) => r.numbers.includes(number)),
      eligibleDraws = draws.filter(
        (r) => number <= (r.date < "2019-05-14" ? 49 : r.date < "2026-04-14" ? 50 : 52),
      ).length,
      lastDate = matches.at(-1)?.date || null;
    return {
      number,
      count: matches.length,
      eligibleDraws,
      percentage: eligibleDraws ? (matches.length / eligibleDraws) * 100 : null,
      lastDate,
      drawsAgo: lastDate ? draws.filter((r) => r.date > lastDate).length : null,
    };
  });
  const result = { frequencies };
  function enumerate(numbers, size, visit, start = 0, prefix = []) {
    if (prefix.length === size) {
      visit(prefix);
      return;
    }
    for (let i = start; i <= numbers.length - size + prefix.length; i++)
      enumerate(numbers, size, visit, i + 1, [...prefix, numbers[i]]);
  }
  const rank = (rows) =>
    [...rows]
      .sort(
        (a, b) =>
          b.count - a.count ||
          b.lastDate.localeCompare(a.lastDate) ||
          a.numbers.reduce((difference, n, i) => difference || n - b.numbers[i], 0),
      )
      .slice(0, 15);
  for (const [size, name] of [
    [2, "Pairs"],
    [3, "Triplets"],
    [4, "Quadruplets"],
  ]) {
    const counts = new Map();
    for (const draw of draws)
      enumerate(draw.numbers, size, (numbers) => {
        const key = numbers.join(","),
          row = counts.get(key) || { numbers, count: 0, lastDate: null };
        row.count++;
        row.lastDate = draw.date;
        counts.set(key, row);
      });
    result[name.toLowerCase()] = rank(counts.values());
    result["consecutive" + name] = rank(
      [...counts.values()].filter((r) =>
        r.numbers.every((n, i) => !i || n === r.numbers[i - 1] + 1),
      ),
    );
  }
  const histogram = (values) => {
    const counts = new Map();
    for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
    return [...counts].sort((a, b) => a[0] - b[0]).map(([value, count]) => ({ value, count }));
  };
  result.oddEven = histogram(draws.map((r) => r.numbers.filter((n) => n % 2).length));
  result.sumDistribution = histogram(draws.map((r) => r.numbers.reduce((a, b) => a + b, 0)));
  result.overlapDistribution = histogram(
    draws.slice(1).map((r, i) => r.numbers.filter((n) => draws[i].numbers.includes(n)).length),
  );
  return result;
}
export function referenceMatches(records, numbers, pools, minimum) {
  const query = new Set(numbers),
    matches = [];
  for (const r of records) {
    if (!pools.has(r.pool)) continue;
    const matchedNumbers = r.numbers.filter((n) => query.has(n));
    if (matchedNumbers.length >= minimum)
      matches.push({ ...r, matchedNumbers, matchCount: matchedNumbers.length });
  }
  return matches.sort(
    (a, b) =>
      b.matchCount - a.matchCount ||
      b.date.localeCompare(a.date) ||
      a.pool.localeCompare(b.pool) ||
      a.drawNo - b.drawNo,
  );
}
