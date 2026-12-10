import { validateSelection } from "./lotto-checker.mjs";
import { createLottoLoader } from "./lotto-loader.mjs";
import { createPeriodService, createPoolChecker, createLatestRequest } from "./lotto-runtime.mjs";
import { deferSection, deferDisclosure } from "./lotto-lazy.mjs";
import { calculateCombinationStatistics, eraMaximum, selectMainDraws } from "./lotto-stats.mjs";
import {
  paginate,
  historyRow,
  drawNumbers,
  limitHistory,
  historyMatcher,
  renderCombinationCards,
} from "./lotto-view.mjs";
import { appearanceGaps, barChart, sumBuckets } from "./lotto-charts.mjs";
import { setupAdvancedCharts } from "./lotto-advanced-page.mjs";
import { setupExtraHitChart } from "./lotto-extra-hit-page.mjs";
const getElement = (id) => document.getElementById(id),
  poolLabels = { main: "Main draw", maxmillions: "Maxmillions", maxplus: "Max Plus" };
const formatNumber = (n) => n.toLocaleString("en-CA"),
  formatDate = (drawDate) =>
    new Date(drawDate + "T12:00:00").toLocaleDateString("en-CA", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
const loader = createLottoLoader(),
  periodService = createPeriodService(loader),
  checker = createPoolChecker(loader);
function init(data, main) {
  const records = main.records;
  const mainArchive = selectMainDraws(records, { period: "all" });
  const newestFirst = [...mainArchive].reverse();
  const combinationsByPeriod = new Map();
  let draws = [],
    stats,
    historyPage = 1,
    jackpotWinners = {},
    matchPage = 1,
    matches = null,
    detailNumber = null,
    detailPage = 1,
    patternTables = [];
  const periodRequest = createLatestRequest(),
    checkerRequest = createLatestRequest();
  const updateAdvanced = setupAdvancedCharts(getElement("advanced-charts"), records, main.overlays);
  const updateExtraHits = setupExtraHitChart(getElement("extra-hit-chart"), loader);
  getElement("data-state").hidden = true;
  getElement("lotto-content").hidden = false;
  getElement("latest-draw").textContent = formatDate(data.lastDraw);
  getElement("archive-count").textContent = formatNumber(data.pools.main.count);
  for (const pool of Object.keys(poolLabels))
    getElement(`${pool}-count`).textContent = `(${formatNumber(data.pools[pool].count)})`;
  getElement("coverage").textContent = `Main archive: ${formatDate(
    records
      .filter((r) => r.pool === "main")
      .map((r) => r.date)
      .sort()[0],
  )}–${formatDate(data.lastDraw)}. Source data retrieved ${formatDate(data.retrievedAt)}. The archive is a local snapshot; new draws appear after a data rebuild, not automatically.`;
  getElement("to").value = data.lastDraw;
  getElement("number-inputs").innerHTML = Array.from(
    { length: 7 },
    (_, i) => /* HTML */ `
      <label class="field">
        <span>Number ${i + 1}</span>
        <input
          aria-label="Number ${i + 1}"
          name="number"
          type="number"
          min="1"
          max="52"
          step="1"
          inputmode="numeric"
          autocomplete="off"
        />
      </label>
    `,
  ).join("");
  function renderPaginated(container, items, page, render, onPage) {
    const p = paginate(items, page);
    container.innerHTML =
      render(p.items) +
      /* HTML */ `
        <div class="pagination">
          <button type="button" data-page="previous" ${p.page === 1 ? "disabled" : ""}>
            Previous
          </button>
          <span>Page ${p.page} of ${p.totalPages} · ${formatNumber(p.totalItems)} results</span>
          <button type="button" data-page="next" ${p.page === p.totalPages ? "disabled" : ""}>
            Next
          </button>
        </div>
      `;
    container.querySelector("[data-page=previous]").onclick = () => onPage(p.page - 1);
    container.querySelector("[data-page=next]").onclick = () => onPage(p.page + 1);
  }
  function renderHistory() {
    const filtered = newestFirst.filter(
      historyMatcher(getElement("history-search").value, formatDate),
    );
    renderPaginated(
      getElement("history-results"),
      limitHistory(filtered, getElement("history-limit").value),
      historyPage,
      (rows) =>
        rows.length
          ? rows.map((r) => historyRow(r, formatDate(r.date), jackpotWinners?.[r.date])).join("")
          : "<p>No main draws match this search.</p>",
      (p) => {
        historyPage = p;
        renderHistory();
      },
    );
  }
  function renderDetail() {
    if (detailNumber === null) {
      getElement("number-detail").hidden = true;
      return;
    }
    getElement("number-detail").hidden = false;
    const rows = appearanceGaps(draws, detailNumber);
    renderPaginated(
      getElement("number-detail"),
      rows,
      detailPage,
      (items) => /* HTML */ `
        <div class="panel-heading">
          <h3>Number ${detailNumber} · ${formatNumber(rows.length)} appearances</h3>
          <button type="button" id="close-detail">Close dates</button>
        </div>
        <p class="muted">
          Newest first. Gaps count main draws strictly between this date and the next older
          appearance in the selected period. Both appearance draws are excluded.
        </p>
        <div class="date-list">
          ${
            items
              .map(
                (r) => /* HTML */ `
                  <div class="appearance-step">
                    <span class="appearance-date">${formatDate(r.date)}</span>
                    ${
                      r.between !== null
                        ? /* HTML */ `
                            <span class="gap-badge">
                              ↓ ${r.between} ${r.between === 1 ? "draw" : "draws"} between
                              <small>${r.days} ${r.days === 1 ? "day" : "days"} elapsed</small>
                            </span>
                          `
                        : ""
                    }
                  </div>
                `,
              )
              .join("") || "No appearances in this period."
          }
        </div>
      `,
      (p) => {
        detailPage = p;
        renderDetail();
      },
    );
    getElement("close-detail").onclick = () => {
      detailNumber = null;
      renderDetail();
    };
  }
  function renderFrequency() {
    let rows = [...stats.frequencies];
    const order = getElement("frequency-sort").value;
    if (order !== "number")
      rows.sort(
        (a, b) =>
          (a.percentage === null) - (b.percentage === null) ||
          (order === "most" ? b.count - a.count : a.count - b.count) ||
          a.number - b.number,
      );
    getElement("frequency-table").innerHTML = /* HTML */ `
      <table>
        <thead>
          <tr>
            <th>Number</th>
            <th>Appearances</th>
            <th>Eligible draws</th>
            <th>Frequency</th>
            <th>Last seen</th>
            <th>Draws ago</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => /* HTML */ `
                <tr>
                  <td>
                    <button
                      class="number-link"
                      data-number="${r.number}"
                      aria-label="See dates for number ${r.number}"
                    >
                      ${r.number}
                    </button>
                  </td>
                  <td>${r.eligibleDraws ? formatNumber(r.count) : "—"}</td>
                  <td>${formatNumber(r.eligibleDraws)}</td>
                  <td>${r.percentage === null ? "Not eligible" : r.percentage.toFixed(1) + "%"}</td>
                  <td>
                    ${r.lastDate ? formatDate(r.lastDate) : r.eligibleDraws ? "Never drawn in this period" : "Not applicable"}
                  </td>
                  <td>${r.drawsAgo ?? "—"}</td>
                </tr>
              `,
            )
            .join("")}
        </tbody>
      </table>
    `;
    getElement("frequency-chart").innerHTML = getElement("frequency-chart").hidden
      ? ""
      : barChart(
          rows
            .filter((r) => r.eligibleDraws)
            .map((r) => ({
              label: String(r.number),
              number: r.number,
              value: r.count,
              detail: `${r.percentage.toFixed(1)}% of eligible draws; last ${r.lastDate || "never drawn"}; ${r.drawsAgo ?? "no"} draws ago`,
            })),
          {
            title: "Main-number frequency",
            xLabel:
              "Main number · sorted by " +
              getElement("frequency-sort").selectedOptions[0].textContent,
            yLabel: "Appearances (draws)",
            wide: true,
          },
        ) +
        '<p class="muted">Hover or focus a bar to see its count; activate it to view appearance dates. Scroll sideways on smaller screens. The table includes percentages, eligibility and last-seen dates.</p>';
    for (const container of [getElement("frequency-table"), getElement("frequency-chart")])
      container.querySelectorAll("[data-number]").forEach((b) => {
        const open = () => {
          detailNumber = Number(b.dataset.number);
          detailPage = 1;
          renderDetail();
          getElement("number-detail").scrollIntoView({ block: "nearest" });
        };
        b.onclick = open;
        if (b.tagName.toLowerCase() === "g")
          b.onkeydown = (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              open();
            }
          };
      });
  }
  function renderCombinations(periodStats) {
    const period = getElement("combination-period").value;
    let combinationStats = periodStats;
    let combinationDraws = draws;
    if (period !== "selected") {
      if (!combinationsByPeriod.has(period)) {
        const maxima = period.split(",").map(Number);
        const selected =
          period === "all"
            ? mainArchive
            : mainArchive.filter((draw) => maxima.includes(eraMaximum(draw.date)));
        combinationsByPeriod.set(period, {
          draws: selected,
          stats: calculateCombinationStatistics(selected),
        });
      }
      const selection = combinationsByPeriod.get(period);
      combinationStats = selection.stats;
      combinationDraws = selection.draws;
    }
    if (!combinationStats) {
      getElement("combinations").textContent = "";
      return;
    }
    renderCombinationCards(
      getElement("combinations"),
      combinationStats,
      combinationDraws,
      formatDate,
    );
  }
  function renderPatterns(value) {
    const openPatterns = new Set(
      [...getElement("patterns").querySelectorAll("details[open]")].map((d) => d.dataset.pattern),
    );
    patternTables.forEach((c) => c.dispose());
    patternTables = [];
    if (!value) {
      getElement("patterns").textContent = "";
      return;
    }
    const stats = value;
    getElement("patterns").innerHTML = [
      ["oddEven", "Odd / even balance", (v) => `${v} odd · ${7 - v} even`, "Odd numbers in a draw"],
      ["sumDistribution", "Sum of seven numbers", (v) => `Sum ${v}`, "Sum range (groups of 10)"],
      [
        "overlapDistribution",
        "Repeated from previous draw",
        (v) => `${v} repeated`,
        "Repeated main numbers",
      ],
    ]
      .map(([key, title, label, xLabel]) => {
        const chartRows =
          key === "sumDistribution"
            ? sumBuckets(stats[key]).map((r) => ({ ...r, tickLabel: r.label.split("–")[0] }))
            : Array.from({ length: 8 }, (_, value) => ({
                label: String(value),
                value: stats[key].find((r) => r.value === value)?.count || 0,
                detail: label(value),
              }));
        return /* HTML */ `
          <article class="combination-card pattern-card">
            <h4>${title}</h4>
            ${key === "overlapDistribution" ? '<p class="muted">Compared with the previous selected main draw; the first draw is excluded.</p>' : key === "sumDistribution" ? '<p class="muted">Sums grouped by 10; axis labels mark each range’s start. Exact sums are below.</p>' : '<p class="muted">Seven main numbers per draw. Even count = 7 minus odd count.</p>'}${barChart(chartRows, { title, xLabel, yLabel: "Draw count" })}
            <p class="chart-help muted">
              Hover or focus a bar for details. Scroll sideways if needed.
            </p>
            <details data-pattern="${key}" ${openPatterns.has(key) ? " open" : ""}>
              <summary>View exact values (${stats[key].length} observed)</summary>
              <div class="table-scroll"></div>
            </details>
          </article>
        `;
      })
      .join("");
    for (const details of getElement("patterns").querySelectorAll("details")) {
      const key = details.dataset.pattern,
        label = (v) =>
          key === "oddEven"
            ? `${v} odd · ${7 - v} even`
            : key === "sumDistribution"
              ? `Sum ${v}`
              : `${v} repeated`,
        target = details.querySelector("div");
      const controller = deferDisclosure(details, target, (rows) => {
        target.innerHTML = /* HTML */ `
          <table>
            <thead>
              <tr>
                <th>Pattern</th>
                <th>Draws</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) => /* HTML */ `
                    <tr>
                      <td>${label(r.value)}</td>
                      <td>${r.count}</td>
                    </tr>
                  `,
                )
                .join("")}
            </tbody>
          </table>
          ${rows.length ? "" : "<p>No comparisons available.</p>"}
        `;
      });
      controller.update(stats[key]);
      patternTables.push(controller);
    }
  }
  for (const id of ["combinations", "patterns"])
    getElement(id).innerHTML =
      '<p class="muted lazy-placeholder">Statistics load when this section is in view.</p>';
  const combinationsLazy = deferSection(getElement("combinations"), renderCombinations),
    patternsLazy = deferSection(getElement("patterns"), renderPatterns);
  function renderStats() {
    const filter = {
      period: getElement("period").value,
      from: getElement("from").value,
      to: getElement("to").value,
    };
    getElement("stats-body").hidden = true;
    getElement("stats-retry").hidden = true;
    getElement("stats-error").textContent = "";
    getElement("period-description").textContent = "Loading selected statistics…";
    getElement("period-count").textContent = "Loading…";
    draws = [];
    stats = null;
    updateExtraHits(draws);
    return periodRequest.run(
      () => periodService.get(filter),
      (result) => {
        ({ draws, stats } = result);
        getElement("stats-error").textContent = "";
        getElement("stats-body").hidden = !draws.length;
        getElement("period-count").textContent = `${formatNumber(draws.length)} main draws`;
        getElement("period-description").textContent =
          (draws.length
            ? `${formatDate(draws[0].date)}–${formatDate(draws.at(-1).date)} · Bonuses and extra draws excluded.`
            : "No main draws in this period.") + (result.notice ? " " + result.notice : "");
        detailNumber = null;
        renderDetail();
        combinationsLazy.update(draws.length ? stats : null);
        patternsLazy.update(draws.length ? stats : null);
        updateAdvanced(draws);
        updateExtraHits(draws);
        if (!draws.length) return;
        const eligible = stats.frequencies.filter((r) => r.eligibleDraws);
        const most = [...eligible]
            .sort((a, b) => b.count - a.count || a.number - b.number)
            .slice(0, 5),
          least = [...eligible]
            .sort((a, b) => a.count - b.count || a.number - b.number)
            .slice(0, 5);
        getElement("frequency-summary").innerHTML = /* HTML */ `
          <article>
            <span>Most frequent numbers</span>
            <strong>${most.map((r) => r.number).join(" · ")}</strong>
            <small>Ranked by appearance count</small>
          </article>
          <article>
            <span>Least frequent numbers</span>
            <strong>${least.map((r) => r.number).join(" · ")}</strong>
            <small>Among eligible numbers, including zero appearances</small>
          </article>
          <article>
            <span>What these figures mean</span>
            <strong>History, not a forecast</strong>
            <small>More or fewer past appearances do not change the next draw’s odds.</small>
          </article>
        `;
        renderFrequency();
      },
      (error) => {
        getElement("stats-error").textContent = error.message;
        getElement("stats-body").hidden = true;
        getElement("stats-retry").hidden = false;
        draws = [];
        stats = null;
        combinationsLazy.update(null);
        patternsLazy.update(null);
        updateAdvanced(draws);
        updateExtraHits(draws);
        detailNumber = null;
        renderDetail();
        getElement("period-count").textContent = "Statistics unavailable";
        getElement("period-description").textContent = "";
      },
    );
  }
  const selectedPools = () =>
    new Set([...document.querySelectorAll("input[name=pool]:checked")].map((e) => e.value));
  function clearMatches() {
    checkerRequest.invalidate();
    matches = null;
    matchPage = 1;
    getElement("checker-results").innerHTML = "";
    getElement("checker-retry").hidden = true;
    const none = !selectedPools().size;
    getElement("check-button").disabled = none;
    getElement("checker-message").textContent = none
      ? "Select at least one draw pool."
      : "Choose your numbers, then check the archive.";
  }
  function renderMatches() {
    renderPaginated(
      getElement("checker-results"),
      matches,
      matchPage,
      (rows) => /* HTML */ `
        <h3>${formatNumber(matches.length)} historical matches</h3>
        <p class="muted">
          Numbers marked ✓ match your entry. Bonus balls are shown separately and never counted.
        </p>
        ${
          rows
            .map(
              (r) => /* HTML */ `
                <div class="result-row">
                  <div class="result-meta">
                    <strong>${formatDate(r.date)}</strong>
                    <small>
                      ${poolLabels[r.pool]}${r.drawNo ? " · draw " + r.drawNo : ""} ·
                      ${r.matchCount} of 7 matched
                    </small>
                  </div>
                  ${drawNumbers(r.numbers, r.bonus, r.matchedNumbers)}
                </div>
              `,
            )
            .join("") ||
          "<p>No matches at this threshold in the selected draw pools. This does not make the combination more likely to win.</p>"
        }
      `,
      (p) => {
        matchPage = p;
        renderMatches();
      },
    );
  }
  function checkNumbers() {
    clearMatches();
    try {
      const numbers = validateSelection(
          [...document.querySelectorAll("input[name=number]")].map((e) => e.value),
        ),
        pools = selectedPools();
      if (!pools.size) return;
      const minimum = Number(getElement("minimum").value);
      getElement("checker-message").textContent =
        "Loading selected draw pools and checking numbers…";
      return checkerRequest.run(
        () => checker.check(numbers, pools, minimum),
        (result) => {
          matches = result;
          matchPage = 1;
          getElement("checker-message").textContent =
            `Checked ${numbers.join(" · ")} against ${[...pools].map((p) => poolLabels[p]).join(", ")}.`;
          renderMatches();
        },
        (error) => {
          getElement("checker-results").textContent = "";
          getElement("checker-message").textContent = "Check incomplete: " + error.message;
          getElement("checker-retry").hidden = false;
        },
      );
    } catch (error) {
      getElement("checker-message").textContent = error.message;
    }
  }
  function bindCheckerControls() {
    getElement("checker-form").onsubmit = (e) => {
      e.preventDefault();
      checkNumbers();
    };
    getElement("checker-retry").onclick = checkNumbers;
    getElement("stats-retry").onclick = renderStats;
    getElement("clear-numbers").onclick = () => {
      document
        .querySelectorAll("#checker-form input[name=number]")
        .forEach((input) => (input.value = ""));
      clearMatches();
      document.querySelector("#checker-form input[name=number]").focus({ preventScroll: true });
    };
    getElement("checker-form").addEventListener("input", clearMatches);
    getElement("checker-form").addEventListener("change", clearMatches);
    for (const [id, checked] of [
      ["all-pools", true],
      ["no-pools", false],
    ])
      getElement(id).onclick = () => {
        document.querySelectorAll("input[name=pool]").forEach((e) => (e.checked = checked));
        clearMatches();
      };
  }

  function bindStatisticsControls() {
    getElement("period").onchange = () => {
      getElement("custom-dates").hidden = getElement("period").value !== "custom";
      renderStats();
    };
    getElement("period-form").onsubmit = (e) => {
      e.preventDefault();
      renderStats();
    };
    for (const id of ["from", "to"])
      getElement(id).oninput = () => {
        periodRequest.invalidate();
        getElement("stats-body").hidden = true;
        draws = [];
        stats = null;
        getElement("period-description").textContent = "Apply dates to view this range.";
      };
    getElement("frequency-sort").onchange = () => {
      if (stats) renderFrequency();
    };
    const resetHistoryPage = () => {
      historyPage = 1;
      renderHistory();
    };
    getElement("history-search").oninput = resetHistoryPage;
    getElement("history-limit").onchange = resetHistoryPage;
    getElement("combination-period").onchange = () => combinationsLazy.ensure();
    getElement("frequency-toggle").onclick = () => {
      const chart = getElement("frequency-chart").hidden;
      getElement("frequency-chart").hidden = !chart;
      getElement("frequency-table").hidden = chart;
      getElement("frequency-toggle").textContent = chart ? "Show table" : "Show chart";
      getElement("frequency-toggle").setAttribute("aria-pressed", String(chart));
      if (stats) renderFrequency();
    };
  }

  bindCheckerControls();
  bindStatisticsControls();
  renderHistory();
  deferSection(getElement("history"), async () => {
    try {
      const response = await fetch("./data/lotto-max-winners.json", { cache: "no-cache" });
      if (!response.ok) return;
      const results = await response.json();
      jackpotWinners = results.winnersByDate;
      renderHistory();
    } catch {
      // Draw history can still be shown when the optional outcomes file is missing.
    }
  }).update(true);
  renderStats().then(() => {
    const anchor = location.hash.slice(1);
    if (["statistics", "checker", "extra-hit-chart", "history"].includes(anchor))
      getElement(anchor).scrollIntoView({ block: "start", behavior: "instant" });
  });
  clearMatches();
}
async function startup() {
  getElement("data-retry").hidden = true;
  getElement("data-message").textContent = "Loading main draw archive…";
  try {
    const [data, main] = await Promise.all([loader.manifest(), loader.pool("main")]);
    init(data, main);
  } catch (error) {
    getElement("lotto-content").hidden = true;
    getElement("data-state").hidden = false;
    getElement("data-message").textContent = "Draw data is unavailable. " + error.message;
    getElement("data-retry").hidden = false;
  }
}
getElement("data-retry").onclick = startup;
startup();
