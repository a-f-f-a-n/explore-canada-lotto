import { barChart, sumBuckets } from "./lotto-charts.mjs";
import { calculateCombinationStatistics, calculateStatistics, validDate } from "./lotto-stats.mjs";
import {
  drawNumbers,
  escapeHtml,
  limitHistory,
  paginate,
  renderCombinationCards,
} from "./lotto-view.mjs";

const get = (id) => document.getElementById(`classic-${id}`);
const dateLabel = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "UTC" });
const formatDate = (date) => dateLabel.format(new Date(`${date}T00:00:00Z`));
const numberRange = Array.from({ length: 49 }, (_, index) => index + 1);
const currency = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});
let archive = [];
let selectedDraws = [];
let prizes = {};
let frequencies = [];

function isClassicDraw(draw) {
  if (!validDate(draw.date) || !Array.isArray(draw.numbers) || draw.numbers.length !== 6)
    return false;
  const balls = [...draw.numbers, draw.bonus];
  return (
    new Set(balls).size === 7 &&
    balls.every((number) => Number.isInteger(number) && number >= 1 && number <= 49)
  );
}

function amountLabel(amount) {
  return Number.isSafeInteger(amount) && amount > 0
    ? currency.format(amount)
    : "amount unavailable";
}

function historyPrizes(date) {
  const { classic, gold } = prizes?.[date] ?? {};
  const classicOutcome =
    classic?.winners === 0
      ? "not won"
      : Number.isSafeInteger(classic?.winners) && classic.winners > 0
        ? `won by ${classic.winners} ${classic.winners === 1 ? "ticket" : "tickets"}`
        : "outcome unavailable";
  const classicLine = `<small>Classic jackpot: ${amountLabel(classic?.amount)} · ${classicOutcome}</small>`;
  if (date < "2022-09-14") return classicLine;
  const goldOutcome =
    gold?.won === true
      ? "won"
      : gold?.won === false
        ? "not won · white ball paid $1,000,000"
        : "outcome unavailable";
  const code =
    typeof gold?.code === "string" && /^\d{8}-\d{2}$/.test(gold.code) ? gold.code : "unavailable";
  return `${classicLine}
    <small>Gold Ball jackpot: ${amountLabel(gold?.amount)} · ${goldOutcome}</small>
    <small>Gold Ball winning ticket number: ${code}</small>`;
}

function jackpotClasses(date) {
  const { classic, gold } = prizes?.[date] ?? {};
  const classicWon = Number.isSafeInteger(classic?.winners) && classic.winners > 0;
  return `${classicWon ? " jackpot-won" : ""}${gold?.won === true ? " gold-jackpot-won" : ""}`;
}

function renderRows(items, results, pages, emptyMessage, page = 1) {
  const view = paginate(items, page);
  results.innerHTML = view.items
    .map(
      (draw) => `
    <div class="result-row${draw.matched ? "" : jackpotClasses(draw.date)}">
      <div class="result-meta"><strong>${escapeHtml(formatDate(draw.date))}</strong>
      ${draw.matched ? `<small>${draw.matched.length} of 6 matched</small>` : historyPrizes(draw.date)}</div>
      ${drawNumbers(draw.numbers, draw.bonus, draw.matched)}
    </div>`,
    )
    .join("");
  if (!items.length) results.textContent = emptyMessage;
  pages.replaceChildren();
  if (view.totalPages <= 1) return;
  for (const [label, nextPage] of [
    ["Previous", view.page - 1],
    ["Next", view.page + 1],
  ]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.disabled = nextPage < 1 || nextPage > view.totalPages;
    button.addEventListener("click", () => {
      renderRows(items, results, pages, emptyMessage, nextPage);
      const controls = [...pages.querySelectorAll("button")];
      (
        controls.find((control) => control.textContent === label && !control.disabled) ??
        controls.find((control) => !control.disabled)
      )?.focus();
    });
    pages.append(button);
    if (label === "Previous") pages.append(` Page ${view.page} of ${view.totalPages} `);
  }
}

function renderFrequency() {
  const numbers = [...numberRange];
  const sort = get("frequency-sort").value;
  if (sort === "most") numbers.sort((a, b) => frequencies[b] - frequencies[a] || a - b);
  if (sort === "least") numbers.sort((a, b) => frequencies[a] - frequencies[b] || a - b);
  const chartRows = selectedDraws.length
    ? numbers.map((number) => ({ label: String(number), value: frequencies[number] }))
    : [];
  if (!get("frequency-chart").hidden) {
    get("frequency-chart").innerHTML = barChart(chartRows, {
      title: "Classic number frequency",
      xLabel: "Number",
      yLabel: "Draws",
      wide: true,
    });
  }
  get("frequency").innerHTML = selectedDraws.length
    ? `<table><caption>Classic number frequency</caption>
    <thead><tr><th scope="col">Number</th><th scope="col">Draws</th><th scope="col">Share of draws</th></tr></thead>
    <tbody>${numbers
      .map(
        (number) => `<tr><th scope="row">${number}</th><td>${frequencies[number]}</td>
      <td>${((100 * frequencies[number]) / selectedDraws.length).toFixed(1)}%</td></tr>`,
      )
      .join("")}</tbody></table>`
    : "No draws in this date range.";
}

function renderCombinations() {
  const stats = calculateCombinationStatistics(selectedDraws, {
    limit: 25,
    sort: get("combination-sort").value,
  });
  renderCombinationCards(get("combinations"), stats, selectedDraws, formatDate);
}

function renderStatistics(draws) {
  frequencies = Array(50).fill(0);
  for (const draw of draws) for (const number of draw.numbers) frequencies[number]++;
  renderFrequency();
  const stats = calculateStatistics(
    draws.map((draw) => ({ ...draw, pool: "main" })),
    [],
    { includeCombinations: false },
  );
  renderCombinations();
  const histogram = (rows, detail) =>
    rows.map(({ value, count }) => ({
      label: String(value),
      value: count,
      detail: detail(value),
    }));
  const patterns = [
    [
      "Odd / even balance",
      "Odd numbers in a draw",
      histogram(stats.oddEven, (n) => `${n} odd · ${6 - n} even`),
    ],
    [
      "Sum of six numbers",
      "Start of each 10-point sum range",
      sumBuckets(stats.sumDistribution).map((row) => ({
        ...row,
        tickLabel: row.label.split("–")[0],
      })),
      6,
    ],
    [
      "Repeated from previous draw",
      "Repeated main numbers",
      histogram(stats.overlapDistribution, (n) => `${n} repeated`),
    ],
  ];
  get("patterns").innerHTML = patterns
    .map(
      ([title, xLabel, rows, maxXTicks]) => `
    <article class="combination-card pattern-card">
      <h4>${title}</h4>
      ${barChart(rows, { title, xLabel, yLabel: "Draw count", maxXTicks })}
    </article>`,
    )
    .join("");
}

function renderHitMiss(draws) {
  const latest = draws
    .slice(-20)
    .map((draw) => ({ date: draw.date, numbers: new Set(draw.numbers) }));
  get("hit").innerHTML = latest.length
    ? `<table><caption>Classic main numbers by draw date</caption>
    <thead><tr><th scope="col">Number</th>${latest.map((draw) => `<th scope="col" class="date-heading">${draw.date}</th>`).join("")}</tr></thead>
    <tbody>${numberRange
      .map(
        (number) =>
          `<tr><th scope="row">${number}</th>${latest
            .map((draw) =>
              draw.numbers.has(number)
                ? `<td aria-label="Hit"><span class="ball">${number}</span></td>`
                : `<td aria-label="Miss">—</td>`,
            )
            .join("")}</tr>`,
      )
      .join("")}</tbody></table>`
    : "No draws in this date range.";
}

function renderHistory() {
  const query = get("history-search").value.trim().toLowerCase();
  const filtered = [...selectedDraws]
    .reverse()
    .filter(
      (draw) =>
        !query ||
        (/^\d{1,2}$/.test(query)
          ? draw.numbers.includes(Number(query))
          : draw.date.includes(query) || formatDate(draw.date).toLowerCase().includes(query)),
    );
  renderRows(
    limitHistory(filtered, get("history-limit").value),
    get("history"),
    get("history-pages"),
    "No Classic draws match this search in the selected period.",
  );
}

function renderPeriod() {
  const preset = get("period-preset").value;
  if (preset === "custom") {
    const from = get("from").value;
    const to = get("to").value;
    if (!validDate(from) || !validDate(to) || from > to) {
      get("period-status").textContent =
        "Choose a valid date range with the start on or before the end.";
      return;
    }
    selectedDraws = archive.filter((draw) => draw.date >= from && draw.date <= to);
  } else {
    selectedDraws = preset === "all" ? archive : archive.slice(-Number(preset.slice(4)));
  }
  get("period-status").textContent =
    `${selectedDraws.length.toLocaleString("en-CA")} Classic draws in this date range.`;
  renderStatistics(selectedDraws);
  renderHitMiss(selectedDraws);
  renderHistory();
}

get("numbers").innerHTML = Array.from(
  { length: 6 },
  (_, index) => `
  <label class="field"><span>Number ${index + 1}</span><input type="number" required min="1" max="49" step="1" inputmode="numeric" /></label>`,
).join("");
get("check").addEventListener("submit", (event) => {
  event.preventDefault();
  const selection = new Set(
    [...get("numbers").querySelectorAll("input")].map((input) => input.valueAsNumber),
  );
  if (
    selection.size !== 6 ||
    [...selection].some((number) => !Number.isInteger(number) || number < 1 || number > 49)
  ) {
    get("match-status").textContent = "Enter six distinct whole numbers from 1 to 49.";
    get("matches").replaceChildren();
    get("match-pages").replaceChildren();
    return;
  }
  const minimum = Number(get("minimum").value);
  const matches = archive
    .map((draw) => ({ ...draw, matched: draw.numbers.filter((number) => selection.has(number)) }))
    .filter((draw) => draw.matched.length >= minimum)
    .sort((a, b) => b.matched.length - a.matched.length || b.date.localeCompare(a.date));
  get("match-status").textContent =
    `${matches.length.toLocaleString("en-CA")} matching Classic draws across the archive.`;
  renderRows(matches, get("matches"), get("match-pages"), "No draws reached that match threshold.");
});
get("check").addEventListener("reset", () => {
  get("match-status").textContent = "";
  get("matches").replaceChildren();
  get("match-pages").replaceChildren();
});
get("period").addEventListener("submit", (event) => {
  event.preventDefault();
  renderPeriod();
});
get("history-limit").addEventListener("change", renderHistory);
get("history-search").addEventListener("input", renderHistory);
get("combination-sort").addEventListener("change", renderCombinations);
get("period-preset").addEventListener("change", () => {
  const isCustom = get("period-preset").value === "custom";
  get("custom-dates").hidden = !isCustom;
  if (isCustom) {
    get("from").focus();
    return;
  }
  renderPeriod();
});
get("frequency-sort").addEventListener("change", renderFrequency);
get("frequency-toggle").addEventListener("click", () => {
  const showChart = get("frequency-chart").hidden;
  get("frequency-chart").hidden = !showChart;
  get("frequency").hidden = showChart;
  get("frequency-toggle").textContent = showChart ? "Show table" : "Show chart";
  get("frequency-toggle").setAttribute("aria-pressed", String(showChart));
  renderFrequency();
});

async function loadArchive() {
  get("retry").hidden = true;
  get("status").textContent = "Loading Classic draw archive…";
  try {
    const [response, metadata] = await Promise.all([
      fetch("./data/lotto-649.json", { cache: "no-cache" }),
      fetch("./data/lotto-649-prizes.json", { cache: "no-cache" })
        .then((result) => (result.ok ? result.json() : {}))
        .catch(() => ({})),
    ]);
    if (!response.ok) throw new Error("Archive unavailable");
    const data = await response.json();
    if (
      data.version !== 1 ||
      !Array.isArray(data.records) ||
      !data.records.length ||
      !data.records.every(
        (draw, index) =>
          isClassicDraw(draw) && (!index || draw.date > data.records[index - 1].date),
      )
    ) {
      throw new Error("Invalid Classic archive");
    }
    archive = data.records;
    prizes = metadata;
    for (const input of [get("from"), get("to")]) {
      input.min = archive[0].date;
      input.max = archive.at(-1).date;
    }
    get("from").value = archive[0].date;
    get("to").value = archive.at(-1).date;
    renderPeriod();
    get("status").textContent =
      `${archive.length.toLocaleString("en-CA")} Classic draws · ${formatDate(archive[0].date)} to ${formatDate(archive.at(-1).date)}`;
    get("latest").textContent = formatDate(archive.at(-1).date);
    get("count").textContent = archive.length.toLocaleString("en-CA");
    get("content").hidden = false;
    const section = location.hash.slice(1);
    if (["checker", "statistics", "hit-miss", "history"].includes(section))
      document.getElementById(section).scrollIntoView();
  } catch (error) {
    console.error(error);
    get("status").textContent = "The Classic draw archive could not be loaded.";
    get("retry").hidden = false;
  }
}
get("retry").addEventListener("click", loadArchive);
loadArchive();
