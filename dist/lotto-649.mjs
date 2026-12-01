import { barChart } from "./lotto-charts.mjs";
import { calculateStatistics, validDate } from "./lotto-stats.mjs";
import { drawNumbers, escapeHtml, limitHistory, paginate } from "./lotto-view.mjs";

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

function renderRows(items, results, pages, emptyMessage, page = 1) {
  const view = paginate(items, page);
  results.innerHTML = view.items
    .map(
      (draw) => `
    <div class="result-row">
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

function renderStatistics(draws) {
  const frequencies = Array(50).fill(0);
  for (const draw of draws) for (const number of draw.numbers) frequencies[number]++;
  const chartRows = draws.length
    ? numberRange.map((number) => ({ label: String(number), value: frequencies[number] }))
    : [];
  get("frequency-chart").innerHTML = barChart(chartRows, {
    title: "Classic number frequency",
    xLabel: "Number",
    yLabel: "Draws",
    wide: true,
  });
  get("frequency").innerHTML = draws.length
    ? `<table><caption>Classic number frequency</caption>
    <thead><tr><th scope="col">Number</th><th scope="col">Draws</th><th scope="col">Share of draws</th></tr></thead>
    <tbody>${numberRange
      .map(
        (number) => `<tr><th scope="row">${number}</th><td>${frequencies[number]}</td>
      <td>${((100 * frequencies[number]) / draws.length).toFixed(1)}%</td></tr>`,
      )
      .join("")}</tbody></table>`
    : "No draws in this date range.";
  const stats = calculateStatistics(
    draws.map((draw) => ({ ...draw, pool: "main" })),
    [],
  );
  get("combinations").innerHTML = [
    ["pairs", "Pairs"],
    ["triplets", "Triples"],
    ["quadruplets", "Quadruples"],
  ]
    .map(
      ([key, label]) => `
    <article class="combination-card"><h4>${label}</h4>${
      stats[key].length
        ? `<ol>${stats[key]
            .slice(0, 10)
            .map(
              (group) => `
      <li>${group.numbers.join(" · ")} <small>(${group.count} draws)</small></li>`,
            )
            .join("")}</ol>`
        : "<p>None observed in this date range.</p>"
    }</article>`,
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
  renderRows(
    limitHistory([...selectedDraws].reverse(), get("history-limit").value),
    get("history"),
    get("history-pages"),
    "No draws in this date range.",
  );
}

function renderPeriod() {
  const from = get("from").value;
  const to = get("to").value;
  if (!validDate(from) || !validDate(to) || from > to) {
    get("period-status").textContent =
      "Choose a valid date range with the start on or before the end.";
    return;
  }
  selectedDraws = archive.filter((draw) => draw.date >= from && draw.date <= to);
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
get("period").addEventListener("reset", (event) => {
  event.preventDefault();
  get("from").value = archive[0].date;
  get("to").value = archive.at(-1).date;
  renderPeriod();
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
    get("content").hidden = false;
  } catch (error) {
    console.error(error);
    get("status").textContent = "The Classic draw archive could not be loaded.";
    get("retry").hidden = false;
  }
}
get("retry").addEventListener("click", loadArchive);
loadArchive();
