export function paginate(items, page, pageSize = 20) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  page = Math.max(1, Math.min(totalPages, Math.trunc(page) || 1));
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    totalPages,
    totalItems: items.length,
  };
}
export function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}
export function drawNumbers(numbers, bonus, matched = []) {
  const numberMarkup = numbers.map((number) => renderNumberBall(number, matched)).join("");
  const bonusLabel = bonus === null ? "" : `Bonus: ${escapeHtml(bonus)}`;
  return /* HTML */ `
    <div class="draw-numbers">
      <span class="balls">${numberMarkup}</span>
      <span class="bonus">${bonusLabel}</span>
    </div>
  `;
}
function renderNumberBall(number, matchedNumbers) {
  const isMatched = matchedNumbers.includes(number);
  const matchedClass = isMatched ? " matched" : "";
  const accessibilityLabel = isMatched ? `aria-label="${escapeHtml(number)} matched"` : "";
  const matchMark = isMatched ? '<span class="match-mark" aria-hidden="true">✓</span>' : "";

  return /* HTML */ `
    <span class="ball${matchedClass}" ${accessibilityLabel}>${escapeHtml(number)}${matchMark}</span>
  `;
}
export function historyRow(record, label) {
  const jackpot =
    record.jackpot == null ? "unavailable" : "$" + record.jackpot.toLocaleString("en-CA");
  const jackpotLabel = `Jackpot: ${jackpot}`;
  return /* HTML */ `
    <div class="result-row">
      <div class="result-meta">
        <strong>${escapeHtml(label)}</strong>
        <small>${jackpotLabel}</small>
      </div>
      ${drawNumbers(record.numbers, record.bonus)}
    </div>
  `;
}
