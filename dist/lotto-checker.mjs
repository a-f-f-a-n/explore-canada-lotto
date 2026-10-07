export function validateSelection(values) {
  if (values.length !== 7 || values.some((v) => String(v).trim() === ""))
    throw new Error("Enter all seven numbers.");
  const numbers = values.map(Number);
  if (numbers.some((n) => !Number.isInteger(n) || n < 1 || n > 52))
    throw new Error("Use whole numbers from 1 to 52.");
  if (new Set(numbers).size !== 7) throw new Error("Each number must be different.");
  return numbers.sort((a, b) => a - b);
}
export const canonicalKey = (numbers) => [...numbers].sort((a, b) => a - b).join(",");
const partialIndexes = new WeakMap();
export const compareMatches = (a, b) =>
  b.matchCount - a.matchCount ||
  b.date.localeCompare(a.date) ||
  a.pool.localeCompare(b.pool) ||
  a.drawNo - b.drawNo;
export function buildPartialIndex(records) {
  const postings = Array.from({ length: 53 }, () => []);
  records.forEach((record, id) => {
    for (const number of new Set(record.numbers)) postings[number].push(id);
  });
  const index = { records, postings };
  partialIndexes.set(records, index);
  return index;
}
export function buildExactIndex(records) {
  // Canonical-key hash-map indexing: number order does not affect an exact match.
  const index = new Map();
  for (const record of records) {
    const key = canonicalKey(record.numbers);
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(record);
  }
  return index;
}
function findPartialCandidates(records, query, pools, minimum, partialIndex) {
  if (partialIndex.records !== records) {
    throw new Error("Partial index belongs to a different archive.");
  }

  // Inverted-index candidate counting: posting lists identify draws sharing query numbers.
  // A draw contains at most seven query numbers, so a byte is enough for its count.
  const matchCounts = new Uint8Array(records.length);
  const touchedIndexes = [];
  for (const number of query) {
    for (const recordIndex of partialIndex.postings[number] || []) {
      if (matchCounts[recordIndex] === 0) touchedIndexes.push(recordIndex);
      matchCounts[recordIndex]++;
    }
  }

  const candidates = [];
  for (const recordIndex of touchedIndexes) {
    const record = records[recordIndex];
    if (matchCounts[recordIndex] >= minimum && pools.has(record.pool)) {
      candidates.push(record);
    }
  }
  return candidates;
}

export function findMatches(records, exactIndex, numbers, pools, minimum, partialIndex) {
  if (!pools.size) return [];
  if (![3, 4, 5, 6, 7].includes(minimum)) throw new Error("Invalid match threshold.");
  const query = new Set(numbers);
  let candidates;
  if (minimum === 7) {
    candidates = exactIndex.get(canonicalKey(numbers)) || [];
  } else {
    const partial = partialIndex || partialIndexes.get(records) || buildPartialIndex(records);
    candidates = findPartialCandidates(records, query, pools, minimum, partial);
  }

  const matches = [];
  for (const record of candidates) {
    if (!pools.has(record.pool)) continue;
    // Set-intersection verification also supplies the numbers highlighted in the results.
    const matchedNumbers = record.numbers.filter((n) => query.has(n));
    if (matchedNumbers.length >= minimum)
      matches.push({ ...record, matchedNumbers, matchCount: matchedNumbers.length });
  }
  return matches.sort(compareMatches);
}
