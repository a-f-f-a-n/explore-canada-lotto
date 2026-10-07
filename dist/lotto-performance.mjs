// These searches require ascending, already-sorted input.
export function lowerBound(rows, value, key = (x) => x) {
  let low = 0,
    high = rows.length;
  while (low < high) {
    const middle = low + Math.floor((high - low) / 2);
    if (key(rows[middle]) < value) low = middle + 1;
    else high = middle;
  }
  return low;
}
export function upperBound(rows, value, key = (x) => x) {
  let low = 0,
    high = rows.length;
  while (low < high) {
    const middle = low + Math.floor((high - low) / 2);
    if (key(rows[middle]) <= value) low = middle + 1;
    else high = middle;
  }
  return low;
}
export function nearestIndex(rows, value) {
  if (!rows.length) return -1;
  const next = lowerBound(rows, value);
  if (!next) return 0;
  if (next === rows.length) return rows.length - 1;
  return value - rows[next - 1] <= rows[next] - value ? next - 1 : next;
}
export function sliceDateRange(rows, from, to) {
  return rows.slice(
    lowerBound(rows, from, (r) => r.date),
    upperBound(rows, to, (r) => r.date),
  );
}
export function boundedMemo(limit = 12) {
  if (!Number.isInteger(limit) || limit < 1) throw new Error("Cache limit must be positive.");
  const cache = new Map();
  return {
    get(key, calculate) {
      if (cache.has(key)) {
        const result = cache.get(key);
        cache.delete(key);
        cache.set(key, result);
        return result;
      }
      const result = calculate();
      cache.set(key, result);
      if (cache.size > limit) cache.delete(cache.keys().next().value);
      return result;
    },
  };
}
// A bounded sorted selection: at most K entries are moved per candidate.
export function topK(rows, k, compare) {
  const selected = [];
  if (k <= 0) return selected;
  for (const row of rows) {
    let low = 0,
      high = selected.length;
    while (low < high) {
      const middle = low + Math.floor((high - low) / 2);
      if (compare(selected[middle], row) <= 0) low = middle + 1;
      else high = middle;
    }
    if (low < k) {
      selected.splice(low, 0, row);
      if (selected.length > k) selected.pop();
    }
  }
  return selected;
}
