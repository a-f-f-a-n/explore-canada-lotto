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
export function limitHistory(newestFirst, limit) {
  return limit === "all" ? newestFirst : newestFirst.slice(0, Number(limit));
}

export function renderCombinationCards(stats, formatDate) {
  const categories = [
    ["pairs", "Common pairs"],
    ["triplets", "Common triplets"],
    ["quadruplets", "Common quadruplets"],
    ["consecutivePairs", "Consecutive pairs"],
    ["consecutiveTriplets", "Consecutive triplets"],
    ["consecutiveQuadruplets", "Consecutive quadruplets"],
  ];
  return categories
    .map(
      ([key, title]) => `
    <article class="combination-card">
      <h4>${title}</h4>
      ${
        stats[key]
          .map(
            (group) => `
        <div class="group-row">
          <span>
            ${group.numbers.join(" · ")}
            <small class="group-date">Last: ${escapeHtml(formatDate(group.lastDate))}</small>
          </span>
          <span>${group.count} ${group.count === 1 ? "draw" : "draws"}</span>
        </div>`,
          )
          .join("") || '<p class="muted">None observed for this date range.</p>'
      }
    </article>`,
    )
    .join("");
}

export function drawNumbers(numbers, bonus, matched = []) {
  const numberMarkup = numbers.map((number) => renderNumberBall(number, matched)).join("");
  const bonusMarkup = renderBonusBall(bonus);
  return /* HTML */ `
    <div class="draw-numbers">
      <span class="balls${bonus == null ? "" : " has-bonus"}">${numberMarkup}${bonusMarkup}</span>
    </div>
  `;
}

function renderBonusBall(bonus) {
  if (bonus == null) return "";
  return /* HTML */ `
    <span
      class="ball bonus-ball"
      role="img"
      aria-label="Bonus: ${escapeHtml(bonus)}"
      title="Bonus: ${escapeHtml(bonus)}"
    >
      ${escapeHtml(bonus)}
    </span>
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
export function historyRow(record, label, winners) {
  const jackpot =
    record.jackpot == null ? "unavailable" : "$" + record.jackpot.toLocaleString("en-CA");
  const won = Number.isSafeInteger(winners) && winners > 0;
  const outcome = won
    ? ` · won by ${winners} ${winners === 1 ? "ticket" : "tickets"}`
    : winners === 0
      ? " · not won"
      : "";
  const jackpotLabel = `Jackpot: ${jackpot}${outcome}`;
  return /* HTML */ `
    <div class="result-row${won ? " jackpot-won" : ""}">
      <div class="result-meta history-meta">
        <strong>${escapeHtml(label)}</strong>
        <small class="history-jackpot">${jackpotLabel}</small>
      </div>
      ${drawNumbers(record.numbers, record.bonus)}
    </div>
  `;
}
