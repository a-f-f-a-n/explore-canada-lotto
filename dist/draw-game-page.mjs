import { drawGames, matchDraws, validDraw, validMainNumbers } from "./draw-games.mjs";
import { barChart, sumBuckets } from "./lotto-charts.mjs";
import { deferSection } from "./lotto-lazy.mjs";
import { calculateCombinationStatistics, calculateStatistics } from "./lotto-stats.mjs";
import {
  drawNumbers,
  escapeHtml,
  historyMatcher,
  limitHistory,
  paginate,
  renderCombinationCards,
  setupStickyPins,
} from "./lotto-view.mjs";

const main = document.querySelector("main[data-draw-game]");
const id = main.dataset.drawGame;
const { name, count, maximum, grandMaximum, earlyBird, official } = drawGames[id];
const extraLabel = grandMaximum ? "Grand Number" : "Bonus";
const get = (id) => document.getElementById(id);
const format = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "UTC" });
const dateLabel = (date) => format.format(new Date(date + "T00:00:00Z"));
const range = Array.from({ length: maximum }, (_, index) => index + 1);
const numberInput = (label, name, max) => `
  <label class="field"><span>${label}</span>
    <input name="${name}" type="number" min="1" max="${max}" inputmode="numeric" required />
  </label>`;

main.insertAdjacentHTML(
  "beforeend",
  `
  <p class="lotto-notice">Past draws do not predict future results. Use OLG to verify tickets.</p>
  <p id="draw-state" role="status">Loading ${name} draw archive…</p>
  <button id="draw-retry" type="button" hidden>Retry loading</button>
  <div id="draw-content" hidden>
    <section class="summary-grid" aria-label="Archive coverage">
      <article><span>Latest included draw</span><strong id="draw-latest"></strong></article>
      <article><span>Main draws in archive</span><strong id="draw-count"></strong></article>
    </section>
    <nav class="section-nav" aria-label="Page sections">
      <a href="#checker">Check my numbers</a><a href="#statistics">Explore statistics</a>
      <a href="#hit-miss">Hit or miss</a><a href="#history">Draw history</a>
    </nav>
    <section id="checker" class="lotto-panel" aria-labelledby="draw-check-heading">
      <p class="eyebrow">SEARCH THE FULL ARCHIVE</p>
      <h2 id="draw-check-heading">Have these numbers appeared before?</h2>
      <p>Enter ${count} distinct main numbers from 1 to ${maximum}.${grandMaximum ? " Enter a separate Grand Number from 1 to 7." : " The bonus is shown for reference."}</p>
      <form id="draw-check">
        <fieldset>
          <legend>Your numbers</legend>
          <div class="number-inputs">
            ${Array.from({ length: count }, (_, i) => numberInput(`Number ${i + 1}`, "main-number", maximum)).join("")}
            ${grandMaximum ? numberInput("Grand Number", "grand-number", grandMaximum) : ""}
          </div>
          <button type="reset">Clear numbers</button>
        </fieldset>
        <div class="checker-actions">
          <label class="field"><span>Minimum main numbers matched</span>
            <select name="minimum">${Array.from({ length: count }, (_, i) => `<option value="${count - i}">${count - i} of ${count}</option>`).join("")}</select>
          </label>
          ${grandMaximum ? '<label class="draw-grand-filter"><input name="require-grand" type="checkbox" checked /> Require Grand Number match</label>' : ""}
          <button type="submit">Check numbers</button>
        </div>
      </form>
      <p id="draw-match-status" role="status"></p>
      <div id="draw-matches"></div>
    </section>
    <section id="statistics" class="lotto-panel" aria-labelledby="draw-stats-heading">
      <div class="panel-heading">
        <div><p class="eyebrow">MAIN NUMBERS ONLY</p><h2 id="draw-stats-heading">Explore the statistics</h2></div>
        <span id="draw-period-status" class="count-badge" role="status"></span>
      </div>
      <form id="draw-period" class="period-controls">
        <label class="field"><span>Draw period</span>
          <select name="period">
            <option value="all">All archived draws</option>
            <option value="20">Last 20 draws</option>
            <option value="50">Last 50 draws</option>
            <option value="100" selected>Last 100 draws</option>
            <option value="custom">Custom date range</option>
          </select>
        </label>
        <div class="custom-dates" id="draw-custom" hidden>
          <label class="field"><span>From (inclusive)</span><input name="from" type="date" required /></label>
          <label class="field"><span>To (inclusive)</span><input name="to" type="date" required /></label>
          <button type="submit">Apply dates</button>
        </div>
      </form>
      <div class="panel-heading">
        <h3>Number frequency</h3>
        <div class="view-controls">
          <label class="field"><span>Sort numbers</span>
            <select id="draw-frequency-sort"><option value="number">Number order</option><option value="most">Most frequent</option><option value="least">Least frequent</option></select>
          </label>
          <button id="draw-frequency-toggle" type="button" aria-pressed="false">Show chart</button>
        </div>
      </div>
      <p class="muted">Share measures how often each number appeared in the selected draws.</p>
      <div id="draw-frequency" class="table-scroll"></div>
      <div class="panel-heading">
        <h3>Numbers drawn together</h3>
        <label class="field"><span>Sort combinations</span>
          <select id="draw-combination-sort"><option value="frequency">Most frequent</option><option value="recent">Most recent appearance</option></select>
        </label>
      </div>
      <p class="muted">Up to 25 groups per category. Expand a group to see dates and gaps.</p>
      <div id="draw-combinations" class="combination-grid">
        <p class="muted lazy-placeholder">Loading combinations…</p>
      </div>
      <h3>Draw patterns</h3>
      <div id="draw-patterns" class="combination-grid">
        <p class="muted lazy-placeholder">Loading draw patterns…</p>
      </div>
    </section>
    <section id="hit-miss" class="lotto-panel" aria-labelledby="draw-hit-heading">
      <div class="panel-heading">
        <h2 id="draw-hit-heading">Hit or miss</h2>
        <button id="draw-clear-pins" type="button" disabled>Clear pins</button>
      </div>
      <p class="muted">Latest 20 draws in the selected period. A dash marks a miss. Use a star to pin a number.</p>
      <div id="draw-hit" class="hit-matrix" role="region" aria-label="Main numbers by date" tabindex="0"></div>
    </section>
    <section id="history" class="lotto-panel" aria-labelledby="draw-history-heading">
      <div class="panel-heading">
        <div><p class="eyebrow">FULL MAIN-DRAW ARCHIVE</p><h2 id="draw-history-heading">Draw history</h2></div>
        <label class="field"><span>Search date or main number</span><input type="search" id="draw-history-search" /></label>
        <label class="field"><span>Draw history range</span>
          <select id="draw-history-limit"><option value="10">Last 10</option><option value="20">Last 20</option><option value="50">Last 50</option><option value="100">Last 100</option><option value="all" selected>All</option></select>
        </label>
      </div>
      <p class="muted">The gold circle shows the ${grandMaximum ? "Grand Number" : "bonus"}. Results appear newest first, 20 per page.${earlyBird ? " Early Bird results are shown where available." : ""}</p>
      <div id="draw-history"></div>
    </section>
    <section class="lotto-panel provenance">
      <h2>Archive coverage and sources</h2>
      <p id="draw-coverage"></p>
      <p><a href="${official}">OLG official results</a> ·
        <a href="https://lottizen.com">Lottizen</a> ·
        <a href="https://huggingface.co/datasets/lottizen/canada-lottery-draw-history">Canada Lottery Draw History</a>
        (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, reformatted for this site) ·
        <a href="https://lottocan.net/${id}/past-results">Canada Lotto Results</a>
        ${earlyBird || id === "ontario-49" ? ` · <a href="https://www.calotteries.com/${id}">CAlotteries</a>` : ""}
        ${id === "daily-grand" ? ' · <a href="https://www.wclc.com/display-on/display-on-downloads/daily-grand-since-inception.htm?channel=print">WCLC since-inception archive</a>' : ""}
        ${id === "ontario-49" ? ' · <a href="https://www.lotterycanada.com/ontario-49">Lottery Canada archive</a>' : ""}</p>
    </section>
  </div>
  `,
);

let archive = [];
let newestFirst = [];
let selected = [];
let frequencies = [];
const pins = new Set();
const checker = get("draw-check");
const period = get("draw-period");
const hit = get("draw-hit");
const refreshPins = setupStickyPins(hit);

function historyDetails(draw) {
  const jackpot = draw.jackpot?.toLocaleString("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  });
  const outcome =
    draw.winners === 0
      ? " · not won"
      : draw.winners > 0
        ? ` · won by ${draw.winners} ${draw.winners === 1 ? "ticket" : "tickets"}`
        : "";
  return `
    ${jackpot ? `<small>Jackpot: ${jackpot}${outcome}</small>` : ""}
    ${grandMaximum && draw.topPrize ? `<small>Top prize: ${escapeHtml(draw.topPrize)}${outcome}</small>` : ""}
    ${
      grandMaximum && draw.secondPrize && Number.isSafeInteger(draw.secondPrizeWinners)
        ? `<small>Second prize: ${escapeHtml(draw.secondPrize)} · ${draw.secondPrizeWinners} winning ${draw.secondPrizeWinners === 1 ? "ticket" : "tickets"}</small>`
        : ""
    }
    ${draw.earlyBird ? `<small>Early Bird: ${draw.earlyBird.join(" · ")}</small>` : ""}
  `;
}

function renderRows(container, rows, matching = false, page = 1) {
  const view = paginate(rows, page);
  if (!rows.length) {
    container.textContent = matching
      ? "No draws reached that match threshold."
      : "No draws match this search.";
    return;
  }
  container.innerHTML = view.items
    .map(
      (draw) => `
    <div class="result-row${!matching && draw.winners > 0 ? " jackpot-won" : ""}">
      <div class="result-meta history-meta">
        <strong>${dateLabel(draw.date)}</strong>
        ${matching ? `<small>${draw.matched.length} of ${count} main numbers matched${grandMaximum ? ` · Grand Number ${draw.grandMatched ? "matched" : "missed"}` : ""}</small>` : historyDetails(draw)}
      </div>
      ${drawNumbers(draw.numbers, draw.extra, draw.matched, { extraLabel, extraMatched: matching && draw.grandMatched })}
    </div>
  `,
    )
    .join("");
  if (view.totalPages === 1) return;
  container.insertAdjacentHTML(
    "beforeend",
    `
    <div class="pagination">
      <button type="button" data-step="-1" ${view.page === 1 ? "disabled" : ""}>Previous</button>
      <span>Page ${view.page} of ${view.totalPages} · ${view.totalItems.toLocaleString("en-CA")} results</span>
      <button type="button" data-step="1" ${view.page === view.totalPages ? "disabled" : ""}>Next</button>
    </div>`,
  );
  container.querySelectorAll("[data-step]").forEach((button) => {
    button.onclick = () => {
      const step = button.dataset.step;
      renderRows(container, rows, matching, view.page + Number(step));
      (
        container.querySelector(`[data-step="${step}"]:enabled`) ??
        container.querySelector("[data-step]:enabled")
      )?.focus();
    };
  });
}

function renderHistory() {
  const matches = newestFirst.filter(historyMatcher(get("draw-history-search").value, dateLabel));
  renderRows(get("draw-history"), limitHistory(matches, get("draw-history-limit").value));
}

function renderFrequency() {
  const target = get("draw-frequency");
  const sort = get("draw-frequency-sort").value;
  const numbers = [...range];
  if (sort !== "number") {
    const direction = sort === "most" ? -1 : 1;
    numbers.sort((a, b) => direction * (frequencies[a] - frequencies[b]) || a - b);
  }
  if (!selected.length) {
    target.textContent = "No draws in this date range.";
  } else if (get("draw-frequency-toggle").getAttribute("aria-pressed") === "true") {
    target.innerHTML = barChart(
      numbers.map((number) => ({ label: String(number), value: frequencies[number] })),
      {
        title: name + " main number frequency",
        xLabel: "Number",
        yLabel: "Draws",
        wide: true,
      },
    );
  } else {
    target.innerHTML = `<table><thead><tr><th scope="col">Number</th><th scope="col">Draws</th><th scope="col">Share of draws</th></tr></thead>
      <tbody>${numbers.map((number) => `<tr><th scope="row">${number}</th><td>${frequencies[number]}</td><td>${((100 * frequencies[number]) / selected.length).toFixed(1)}%</td></tr>`).join("")}</tbody></table>`;
  }
}

const combinations = deferSection(get("draw-combinations"), (draws) => {
  const stats = calculateCombinationStatistics(draws, {
    limit: 25,
    sort: get("draw-combination-sort").value,
  });
  renderCombinationCards(get("draw-combinations"), stats, draws, dateLabel);
});

const patterns = deferSection(get("draw-patterns"), (draws) => {
  const stats = calculateStatistics(draws, [], { includeCombinations: false });
  const histogram = (rows) =>
    rows.map(({ value, count }) => ({ label: String(value), value: count }));
  get("draw-patterns").innerHTML = [
    ["Odd / even balance", "Odd numbers in a draw", histogram(stats.oddEven)],
    [
      "Sum of main numbers",
      "Start of each 10-point sum range",
      sumBuckets(stats.sumDistribution).map((row) => ({
        ...row,
        tickLabel: row.label.split("–")[0],
      })),
    ],
    [
      "Repeated from previous archived draw",
      "Repeated main numbers",
      histogram(stats.overlapDistribution),
    ],
  ]
    .map(
      ([title, xLabel, rows]) => `
    <article class="combination-card pattern-card"><h4>${title}</h4>
      ${barChart(rows, { title, xLabel, yLabel: "Draws", maxXTicks: 6 })}
    </article>`,
    )
    .join("");
});

const hitMiss = deferSection(get("hit-miss"), (draws) => {
  const latest = draws.slice(-20).map(({ date, numbers }) => ({ date, numbers: new Set(numbers) }));
  const rows = [...pins, ...range.filter((number) => !pins.has(number))];
  const { scrollTop, scrollLeft } = hit;
  get("draw-clear-pins").disabled = pins.size === 0;
  hit.innerHTML = latest.length
    ? `<table><thead><tr><th scope="col">Number / pin</th>
        ${latest.map(({ date }) => `<th scope="col" class="date-heading">${dateLabel(date)}</th>`).join("")}</tr></thead>
        <tbody>${rows
          .map((number) => {
            const pinned = pins.has(number);
            return `<tr class="${pinned ? "pinned-row" : ""}">
            <th scope="row"><button type="button" data-pin="${number}" aria-pressed="${pinned}" aria-label="${pinned ? "Unpin" : "Pin"} number ${number}">${number} ${pinned ? "★" : "☆"}</button></th>
            ${latest.map(({ numbers }) => (numbers.has(number) ? '<td class="hit-cell" aria-label="Hit">✓</td>' : '<td class="miss-cell" aria-label="Miss">—</td>')).join("")}</tr>`;
          })
          .join("")}</tbody></table>`
    : "<p>No draws in this date range.</p>";
  refreshPins();
  hit.scrollTop = scrollTop;
  hit.scrollLeft = scrollLeft;
});

function renderPeriod() {
  const { period: preset, from, to } = period.elements;
  if (preset.value === "custom" && from.value > to.value) {
    get("draw-period-status").textContent = "Choose an end date on or after the start date.";
    return;
  }
  selected =
    preset.value === "all"
      ? archive
      : preset.value === "custom"
        ? archive.filter(({ date }) => date >= from.value && date <= to.value)
        : archive.slice(-Number(preset.value));
  get("draw-period-status").textContent = `${selected.length.toLocaleString("en-CA")} main draws`;
  frequencies = Array(maximum + 1).fill(0);
  for (const draw of selected) for (const number of draw.numbers) frequencies[number]++;
  renderFrequency();
  combinations.update(selected);
  patterns.update(selected);
  hitMiss.update(selected);
}

checker.onsubmit = (event) => {
  event.preventDefault();
  const numbers = [...checker.querySelectorAll('[name="main-number"]')].map(
    (input) => input.valueAsNumber,
  );
  const status = get("draw-match-status");
  const results = get("draw-matches");
  if (!validMainNumbers(numbers, count, maximum)) {
    status.textContent = `Enter ${count} distinct whole numbers from 1 to ${maximum}.`;
    results.replaceChildren();
    return;
  }
  const { minimum, "grand-number": grand, "require-grand": requireGrand } = checker.elements;
  const matches = matchDraws(
    archive,
    numbers,
    Number(minimum.value),
    grand?.valueAsNumber,
    requireGrand?.checked,
  );
  status.textContent = `${matches.length.toLocaleString("en-CA")} matching draws across the archive.`;
  renderRows(results, matches, true);
};
checker.onreset = () => {
  get("draw-match-status").textContent = "";
  get("draw-matches").replaceChildren();
};
period.onsubmit = (event) => {
  event.preventDefault();
  renderPeriod();
};
period.elements.period.onchange = () => {
  const custom = period.elements.period.value === "custom";
  get("draw-custom").hidden = !custom;
  if (!custom) renderPeriod();
};
get("draw-frequency-sort").onchange = renderFrequency;
get("draw-frequency-toggle").onclick = (event) => {
  const button = event.currentTarget;
  const chart = button.getAttribute("aria-pressed") === "false";
  button.setAttribute("aria-pressed", String(chart));
  button.textContent = chart ? "Show table" : "Show chart";
  renderFrequency();
};
get("draw-combination-sort").onchange = () => combinations.ensure();
get("draw-history-search").oninput = renderHistory;
get("draw-history-limit").onchange = renderHistory;
get("draw-clear-pins").onclick = () => {
  pins.clear();
  hitMiss.ensure();
};
hit.onclick = (event) => {
  const button = event.target.closest("[data-pin]");
  if (!button) return;
  const number = Number(button.dataset.pin);
  if (!pins.delete(number)) pins.add(number);
  hitMiss.ensure();
  hit.querySelector(`[data-pin="${number}"]`)?.focus({ preventScroll: true });
};

async function loadArchive() {
  get("draw-retry").hidden = true;
  get("draw-state").textContent = `Loading ${name} draw archive…`;
  try {
    const response = await fetch(`./data/${id}.json`, { cache: "no-cache" });
    if (!response.ok) throw new Error("Archive unavailable");
    const { game, records, missingDates } = await response.json();
    if (
      game !== id ||
      !Array.isArray(records) ||
      !records.length ||
      !records.every(
        (draw, index) =>
          validDraw(draw, drawGames[id]) && (!index || draw.date > records[index - 1].date),
      )
    ) {
      throw new Error("Invalid draw archive");
    }
    archive = records.map((draw) => ({ ...draw, pool: "main" }));
    newestFirst = [...archive].reverse();
    const first = archive[0].date;
    const last = archive.at(-1).date;
    for (const input of [period.elements.from, period.elements.to]) {
      input.min = first;
      input.max = last;
    }
    period.elements.from.value = first;
    period.elements.to.value = last;
    get("draw-latest").textContent = dateLabel(last);
    get("draw-count").textContent = archive.length.toLocaleString("en-CA");
    get("draw-coverage").textContent =
      `Main draws from ${dateLabel(first)} through ${dateLabel(last)}.${missingDates.length ? ` The archive has no record for: ${missingDates.map(dateLabel).join(", ")}.` : ""} Draw gaps and statistics use the records in this archive.`;
    renderPeriod();
    renderHistory();
    get("draw-state").hidden = true;
    get("draw-content").hidden = false;
    if (["#checker", "#statistics", "#hit-miss", "#history"].includes(location.hash))
      get(location.hash.slice(1)).scrollIntoView();
  } catch {
    get("draw-state").textContent = `Could not load the ${name} archive.`;
    get("draw-retry").hidden = false;
  }
}

get("draw-retry").onclick = loadArchive;
loadArchive();
