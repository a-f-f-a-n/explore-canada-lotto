import { combinationAppearanceGaps } from "./lotto-stats.mjs";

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

export function historyMatcher(input, formatDate) {
  const query = input.trim().toLowerCase();
  if (!query) return () => true;
  if (/^\d{1,2}$/.test(query)) return (draw) => draw.numbers.includes(Number(query));

  const iso = query.match(/^(\d{4})(?:\s*[-/.]\s*(\d{1,2})(?:\s*[-/.]\s*(\d{1,2}))?)?$/);
  const local = query.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})(?:\s*[-/.]\s*(\d{4}|\d{2}))?$/);
  if (iso || local) {
    const [, year, month, day] = iso ?? [null, local[3], local[2], local[1]];
    return ({ date }) => {
      const [drawYear, drawMonth, drawDay] = date.split("-");
      return (
        (!year || drawYear.endsWith(year)) &&
        (!month || Number(drawMonth) === Number(month)) &&
        (!day || Number(drawDay) === Number(day))
      );
    };
  }
  return (draw) => formatDate(draw.date).toLowerCase().includes(query);
}

export function setupStickyPins(matrix) {
  function update() {
    const table = matrix.querySelector("table");
    if (!table) return;
    let top = table.tHead.offsetHeight;
    for (const row of table.querySelectorAll(".pinned-row")) {
      const height = row.offsetHeight;
      // Leave room below the pins for scrolling through the other numbers.
      const fits = top + 3 * height <= matrix.clientHeight;
      row.classList.toggle("sticky-pin", fits);
      if (fits) {
        row.style.setProperty("--pin-top", `${top}px`);
        top += height;
      }
    }
  }
  new ResizeObserver(update).observe(matrix);
  return update;
}

export function renderCombinationCards(container, stats, draws, formatDate) {
  const categories = [
    ["pairs", "Common pairs"],
    ["triplets", "Common triplets"],
    ["quadruplets", "Common quadruplets"],
    ["consecutivePairs", "Consecutive pairs"],
    ["consecutiveTriplets", "Consecutive triplets"],
    ["consecutiveQuadruplets", "Consecutive quadruplets"],
  ];
  container.innerHTML = categories
    .map(
      ([key, title]) => `
    <article class="combination-card">
      <h4>${title}</h4>
      ${
        stats[key]
          .map(
            (group) => `
        <details class="group-appearances" data-numbers="${group.numbers.join(",")}">
          <summary class="group-row" title="Show or hide appearance dates">
            <span>
              ${group.numbers.join(" · ")}
              <small class="group-date">Last: ${escapeHtml(formatDate(group.lastDate))}</small>
            </span>
            <span class="group-count">${group.count} ${group.count === 1 ? "draw" : "draws"}</span>
            <span class="group-toggle" aria-hidden="true"></span>
          </summary>
          <div class="group-dates"></div>
        </details>`,
          )
          .join("") || '<p class="muted">None observed for this date range.</p>'
      }
    </article>`,
    )
    .join("");

  for (const disclosure of container.querySelectorAll(".group-appearances")) {
    disclosure.ontoggle = () => {
      if (!disclosure.open) return;
      const panel = disclosure.querySelector(".group-dates");
      if (panel.hasChildNodes()) return;
      const numbers = disclosure.dataset.numbers.split(",").map(Number);
      const dates = combinationAppearanceGaps(draws, numbers);
      if (dates.length > 10) {
        panel.classList.add("is-scrollable");
        panel.tabIndex = 0;
        panel.setAttribute("role", "region");
        panel.setAttribute("aria-label", `Appearance dates for ${numbers.join(", ")}`);
      }
      panel.innerHTML = `<ol>${dates
        .map(
          ({ date, between, days }) => `
            <li>
              <time datetime="${escapeHtml(date)}">${escapeHtml(formatDate(date))}</time>
              ${
                between === null
                  ? ""
                  : `<small>↓ ${between} ${between === 1 ? "draw" : "draws"} between · ${days} ${days === 1 ? "day" : "days"} elapsed</small>`
              }
            </li>`,
        )
        .join("")}</ol>`;
    };
  }
}

export function drawNumbers(
  numbers,
  bonus,
  matched = [],
  { extraLabel = "Bonus", extraMatched = false } = {},
) {
  const numberMarkup = numbers.map((number) => renderNumberBall(number, matched)).join("");
  const bonusMarkup = renderBonusBall(bonus, extraLabel, extraMatched);
  return /* HTML */ `
    <div class="draw-numbers">
      <span class="balls${bonus == null ? "" : " has-bonus"}">${numberMarkup}${bonusMarkup}</span>
    </div>
  `;
}

function renderBonusBall(bonus, label, matched) {
  if (bonus == null) return "";
  return /* HTML */ `
    <span
      class="ball bonus-ball${matched ? " matched" : ""}"
      role="img"
      aria-label="${escapeHtml(label)}: ${escapeHtml(bonus)}${matched ? " matched" : ""}"
      title="${escapeHtml(label)}: ${escapeHtml(bonus)}"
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
