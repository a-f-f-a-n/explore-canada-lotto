import { createAdvancedEngine, sortHitRows, dragRange } from "./lotto-advanced-stats.mjs";
import { lowerBound, upperBound, nearestIndex, sliceDateRange } from "./lotto-performance.mjs";
import { validateSelection } from "./lotto-checker.mjs";
import { deferSection, deferDisclosure } from "./lotto-lazy.mjs";
import { jackpotAxis } from "./lotto-charts.mjs";
import { setupStickyPins } from "./lotto-view.mjs";
const formatNumber = (n) => n.toLocaleString("en-CA"),
  formatDate = (drawDate) =>
    new Date(drawDate + "T12:00:00Z").toLocaleDateString("en-CA", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
function jackpotSectionMarkup() {
  return /* HTML */ `
    <section class="advanced-section">
      <div class="panel-heading">
        <h3>Jackpot history</h3>
        <button id="jackpot-reset" type="button" disabled>Reset zoom</button>
      </div>
      <p class="muted">
        Main jackpot amounts on a fixed scale, labeled every $10 million up to $90 million.
      </p>
      <div class="advanced-legend"><span class="legend-main">━ Main jackpot</span></div>
      <p class="muted">
        Drag horizontally across the chart to zoom. Hover, focus or tap a point for its main winning
        numbers. You can also zoom using dates below.
      </p>
      <form id="jackpot-zoom-form" class="advanced-controls">
        <label>
          From
          <input id="jackpot-from" type="date" required />
        </label>
        <label>
          To
          <input id="jackpot-to" type="date" required />
        </label>
        <button type="submit">Zoom to dates</button>
      </form>
      <p id="jackpot-status" role="status"></p>
      <div id="jackpot-plot" class="advanced-plot"></div>
      <div id="jackpot-detail" class="point-detail" role="status" aria-live="polite">
        Select a main-draw point to see its numbers.
      </div>
      <details>
        <summary>View jackpot data table</summary>
        <div id="jackpot-table" class="table-scroll"></div>
      </details>
    </section>
  `;
}

function hitMissSectionMarkup() {
  return /* HTML */ `
    <section class="advanced-section">
      <h3>Hit or miss</h3>
      <p class="muted">
        ✓ means the main number was drawn; other cells show consecutive eligible misses within the
        selected date range. N/A means the number was not eligible under that draw’s rules. Bonus
        numbers are excluded.
      </p>
      <div class="advanced-controls">
        <label>
          Show latest
          <select id="hit-window">
            <option value="20">20 draws</option>
            <option value="50">50 draws</option>
            <option value="100">100 draws</option>
          </select>
        </label>
        <label>
          Sort
          <select id="hit-sort">
            <option value="number">Number</option>
            <option value="frequency">Most appearances</option>
            <option value="miss">Longest current miss streak</option>
          </select>
        </label>
        <button id="clear-pins" type="button" disabled>Clear pins</button>
      </div>
      <p class="muted">
        Use the star beside a number to pin it above other rows while scrolling. Streaks include
        earlier draws in the selected period, not just visible columns.
      </p>
      <p id="hit-status" role="status"></p>
      <div id="hit-matrix" class="hit-matrix"></div>
    </section>
  `;
}

function bellSectionMarkup() {
  return /* HTML */ `
    <section class="advanced-section">
      <h3>Bell curve · sum of seven numbers</h3>
      <p class="muted">
        Observed draw sums compared with the exact theoretical distribution, weighted for the rule
        periods in your date range.
      </p>
      <div class="advanced-controls">
        <label>
          Chart units
          <select id="bell-units">
            <option value="count">Draw counts</option>
            <option value="percent">Percentages</option>
          </select>
        </label>
        <label>
          Sum range
          <select id="bell-range">
            <option value="full">Full possible range</option>
            <option value="observed">Observed range</option>
          </select>
        </label>
      </div>
      <form id="bell-form" class="bell-form" novalidate>
        <p>Enter seven different numbers to highlight their sum. This does not check a ticket.</p>
        <div class="number-inputs">
          ${Array.from(
            { length: 7 },
            (_, i) => /* HTML */ `
              <label class="field">
                <span>Number ${i + 1}</span>
                <input
                  name="bell-number"
                  aria-label="Bell number ${i + 1}"
                  type="number"
                  min="1"
                  max="52"
                  step="1"
                  inputmode="numeric"
                />
              </label>
            `,
          ).join("")}
        </div>
        <div class="advanced-controls">
          <button type="submit">Highlight my sum</button>
          <label>
            <input id="bell-highlight" type="checkbox" disabled />
            Show my sum
          </label>
          <button id="bell-remove" type="button" disabled>Remove highlight</button>
        </div>
      </form>
      <p id="bell-status" role="status">No personal sum highlighted.</p>
      <p class="muted">
        Common sums do not make an individual combination more likely to win. Historical patterns do
        not change the next draw’s odds.
      </p>
      <div class="advanced-legend">
        <span>▮ Observed draws</span>
        <span class="legend-main">━ Expected distribution</span>
        <span class="legend-sum">┄ Your sum</span>
      </div>
      <div id="bell-plot" class="advanced-plot"></div>
      <p id="bell-detail" class="point-detail" role="status">
        Hover or focus a sum for its observed and expected values.
      </p>
      <details>
        <summary>View exact sum values</summary>
        <div id="bell-table" class="table-scroll"></div>
      </details>
    </section>
  `;
}

export function setupAdvancedCharts(container, records, overlays) {
  const getElement = (id) => container.querySelector("#" + id);
  let draws = [],
    series = [],
    bell = [],
    zoom = null,
    sum = null;
  const pins = new Set();
  const advancedEngine = createAdvancedEngine(records, overlays);
  container.innerHTML = jackpotSectionMarkup() + hitMissSectionMarkup() + bellSectionMarkup();
  const jackpotTable = deferDisclosure(
    getElement("jackpot-table").closest("details"),
    getElement("jackpot-table"),
    ({ rows }) => {
      getElement("jackpot-table").innerHTML = /* HTML */ `
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Jackpot</th>
              <th>Main numbers</th>
              <th>Bonus</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => /* HTML */ `
                  <tr>
                    <td>${r.date}</td>
                    <td>${r.jackpot === null ? "Unavailable" : "$" + formatNumber(r.jackpot)}</td>
                    <td>${r.numbers.join(" · ")}</td>
                    <td>${r.bonus}</td>
                  </tr>
                `,
              )
              .join("")}
          </tbody>
        </table>
      `;
    },
  );
  const bellTable = deferDisclosure(
    getElement("bell-table").closest("details"),
    getElement("bell-table"),
    ({ rows, inRange, highlight }) => {
      getElement("bell-table").innerHTML = /* HTML */ `
        <table>
          <thead>
            <tr>
              <th>Sum</th>
              <th>Observed draws</th>
              <th>Expected draws</th>
              <th>Observed %</th>
              <th>Expected %</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => /* HTML */ `
                  <tr class="${inRange && r.sum === highlight ? "highlight-sum-row" : ""}">
                    <td>${r.sum}</td>
                    <td>${r.actual}</td>
                    <td>${r.expected.toFixed(2)}</td>
                    <td>${r.actualPercent.toFixed(2)}%</td>
                    <td>${r.expectedPercent.toFixed(2)}%</td>
                  </tr>
                `,
              )
              .join("")}
          </tbody>
        </table>
      `;
    },
  );
  function renderJackpot() {
    series = advancedEngine.series(draws);
    const rows = zoom ? sliceDateRange(series, zoom[0], zoom[1]) : series;
    getElement("jackpot-reset").disabled = !zoom;
    if (!rows.length) {
      getElement("jackpot-plot").textContent = "No draws in this range.";
      return;
    }
    const left = 70,
      right = 1025,
      top = 35,
      bottom = 440,
      width = right - left,
      first = Date.parse(rows[0].date),
      last = Date.parse(rows.at(-1).date),
      span = last - first;
    const x = (r) =>
      span ? left + ((Date.parse(r.date) - first) / span) * width : (left + right) / 2;
    const timestamps = rows.map((r) => Date.parse(r.date));
    let lastDetail = -1;
    const axis = jackpotAxis(top, bottom),
      path = () => {
        let previous = false;
        return rows
          .map((r) => {
            if (r.jackpot === null) {
              previous = false;
              return "";
            }
            const segment = `${previous ? "L" : "M"}${x(r).toFixed(2)},${axis.position(r.jackpot).toFixed(2)}`;
            previous = true;
            return segment;
          })
          .join(" ");
      };
    const ticks = axis.ticks
      .map(
        ({ value, y }) => /* HTML */ `
          <line class="advanced-grid" x1="${left}" x2="${right}" y1="${y}" y2="${y}" />
          <text class="jackpot-y-tick" x="${left - 10}" y="${y + 4}" text-anchor="end">
            $${value}M
          </text>
        `,
      )
      .join("");
    const indices = [
      ...new Set(Array.from({ length: 6 }, (_, i) => Math.round((i / 5) * (rows.length - 1)))),
    ];
    getElement("jackpot-plot").innerHTML = /* HTML */ `
      <svg
        class="jackpot-svg"
        viewBox="0 0 1100 510"
        role="group"
        aria-label="Main jackpot history. Fixed scale up to 90 million dollars. Drag to zoom; focus points for numbers."
      >
        ${ticks}
        <text x="${left}" y="20">Jackpot (millions of dollars)</text>
        ${indices
          .map(
            (i) => /* HTML */ `
              <text x="${x(rows[i])}" y="475" text-anchor="middle">${rows[i].date}</text>
            `,
          )
          .join("")}
        <path class="jackpot-line" d="${path()}" />
        ${rows
          .map((r, i) =>
            r.jackpot === null
              ? ""
              : /* HTML */ `
                  <circle
                    class="main-point"
                    data-point="${i}"
                    cx="${x(r)}"
                    cy="${axis.position(r.jackpot)}"
                    r="3"
                    tabindex="0"
                    role="button"
                    aria-label="${r.date}, jackpot $${formatNumber(r.jackpot)}, main numbers ${r.numbers.join(", ")}"
                  />
                `,
          )
          .join("")}
        <rect class="drag-brush" x="0" y="${top}" width="0" height="${bottom - top}" />
      </svg>
    `;
    getElement("jackpot-status").textContent =
      `${formatDate(rows[0].date)}–${formatDate(rows.at(-1).date)} · ${formatNumber(rows.length)} main draws${zoom ? " · zoomed" : ""}.`;
    getElement("jackpot-detail").textContent =
      "Hover, focus or tap a main-draw point to see its numbers.";
    const details = (i) => {
      if (i === lastDetail) return;
      lastDetail = i;
      const r = rows[i];
      getElement("jackpot-detail").textContent =
        `${formatDate(r.date)} · Jackpot ${r.jackpot === null ? "unavailable" : "$" + formatNumber(r.jackpot)} · Main numbers: ${r.numbers.join(" · ")} · Bonus: ${r.bonus}`;
    };
    jackpotTable.update({ rows });
    const svg = getElement("jackpot-plot").querySelector("svg"),
      brush = svg.querySelector(".drag-brush");
    let start = null;
    svg.querySelectorAll("[data-point]").forEach((p) => {
      const show = () => details(Number(p.dataset.point));
      p.onmouseenter = show;
      p.onfocus = show;
      p.onclick = show;
      p.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          show();
        }
      };
    });
    const local = (e) =>
      ((e.clientX - svg.getBoundingClientRect().left) / svg.getBoundingClientRect().width) * 1100;
    svg.onpointerdown = (e) => {
      if (e.button !== 0) return;
      const pos = local(e);
      if (pos < left || pos > right) return;
      start = pos;
      svg.setPointerCapture(e.pointerId);
    };
    svg.onpointermove = (e) => {
      const pos = Math.max(left, Math.min(right, local(e)));
      if (start !== null) {
        brush.setAttribute("x", Math.min(start, pos));
        brush.setAttribute("width", Math.abs(pos - start));
      } else details(nearestIndex(timestamps, first + ((pos - left) / width) * span));
    };
    svg.onpointerup = (e) => {
      if (start === null) return;
      const end = Math.max(left, Math.min(right, local(e))),
        begin = start;
      start = null;
      brush.setAttribute("width", 0);
      if (!dragRange(begin - left, end - left, width, rows.length) || !span) return;
      const low = first + ((Math.min(begin, end) - left) / width) * span,
        high = first + ((Math.max(begin, end) - left) / width) * span;
      const chosen = rows.slice(lowerBound(timestamps, low), upperBound(timestamps, high));
      if (chosen.length < 2) return;
      zoom = [chosen[0].date, chosen.at(-1).date];
      getElement("jackpot-from").value = zoom[0];
      getElement("jackpot-to").value = zoom[1];
      renderJackpot();
    };
    svg.onpointercancel = () => {
      start = null;
      brush.setAttribute("width", 0);
    };
  }
  const refreshHitPins = setupStickyPins(getElement("hit-matrix"));
  function renderHit() {
    const data = advancedEngine.hit(draws, Number(getElement("hit-window").value)),
      rows = sortHitRows(data.rows, getElement("hit-sort").value, pins);
    const oldTop = getElement("hit-matrix").scrollTop,
      oldLeft = getElement("hit-matrix").scrollLeft;
    getElement("clear-pins").disabled = !pins.size;
    getElement("hit-status").textContent =
      `Latest ${data.dates.length} selected main draws · ${pins.size} pinned numbers. Counts and streaks use the full selected period.`;
    getElement("hit-matrix").innerHTML = /* HTML */ `
      <table>
        <thead>
          <tr>
            <th>Number / pin</th>
            <th>Hits</th>
            <th class="miss-heading">
              Current
              <br />
              misses
            </th>
            ${data.dates
              .map(
                (d) => /* HTML */ `
                  <th class="date-heading">${formatDate(d)}</th>
                `,
              )
              .join("")}
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => /* HTML */ `
                <tr class="${pins.has(r.number) ? "pinned-row" : ""}">
                  <th>
                    <button
                      type="button"
                      data-pin="${r.number}"
                      aria-pressed="${pins.has(r.number)}"
                      aria-label="${pins.has(r.number) ? "Unpin" : "Pin"} number ${r.number}"
                    >
                      ${r.number} ${pins.has(r.number) ? "★" : "☆"}
                    </button>
                  </th>
                  <td>${r.eligibleDraws ? r.count : "N/A"}</td>
                  <td>${r.currentMiss ?? "N/A"}</td>
                  ${r.cells
                    .map((c) => {
                      const label = `${c.date}, number ${r.number}: ${!c.eligible ? "not eligible" : c.hit ? "drawn" : c.misses + " consecutive eligible misses"}`;
                      return /* HTML */ `
                        <td
                          class="${!c.eligible ? "na-cell" : c.hit ? "hit-cell" : "miss-cell"}"
                          title="${label}"
                          aria-label="${label}"
                        >
                          ${!c.eligible ? "N/A" : c.hit ? "✓" : c.misses}
                        </td>
                      `;
                    })
                    .join("")}
                </tr>
              `,
            )
            .join("")}
        </tbody>
      </table>
    `;
    refreshHitPins();
    getElement("hit-matrix").scrollTop = oldTop;
    getElement("hit-matrix").scrollLeft = oldLeft;
    getElement("hit-matrix")
      .querySelectorAll("[data-pin]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            const n = Number(b.dataset.pin);
            pins.has(n) ? pins.delete(n) : pins.add(n);
            renderHit();
            getElement("hit-matrix")
              .querySelector(`[data-pin="${n}"]`)
              .focus({ preventScroll: true });
          }),
      );
  }
  function renderBell() {
    bell = advancedEngine.bell(draws);
    if (!bell.length) return;
    const percent = getElement("bell-units").value === "percent",
      ak = percent ? "actualPercent" : "actual",
      ek = percent ? "expectedPercent" : "expected",
      left = 65,
      right = 1075,
      top = 35,
      bottom = 285,
      first = bell[0].sum,
      last = bell.at(-1).sum;
    const observedOnly = getElement("bell-range").value === "observed";
    const start = observedOnly ? bell.find((row) => row.actual > 0).sum : first;
    const end = observedOnly ? bell.findLast((row) => row.actual > 0).sum : last;
    const visible = bell.slice(start - first, end - first + 1);
    const plotLeft = start > first ? left + 64 : left;
    const plotRight = end < last ? right - 64 : right;
    const x = (s) =>
        start === end
          ? (plotLeft + plotRight) / 2
          : plotLeft + ((s - start) / (end - start)) * (plotRight - plotLeft),
      max = Math.max(0.01, ...visible.flatMap((r) => [r[ak], r[ek]])) * 1.12,
      y = (v) => bottom - (v / max) * (bottom - top),
      barWidth = Math.max(1, Math.min(18, (plotRight - plotLeft) / visible.length - 0.5)),
      active = sum !== null && getElement("bell-highlight").checked,
      possible = active && sum >= first && sum <= last,
      inRange = active && sum >= start && sum <= end;
    const axisLabels = [
      ...(start > first ? [[first, left]] : []),
      [start, x(start)],
      ...[75, 125, 175, 225, 275]
        .filter((s) => s > start && s < end && x(s) - x(start) >= 34 && x(end) - x(s) >= 34)
        .map((s) => [s, x(s)]),
      ...(end > start ? [[end, x(end)]] : []),
      ...(end < last ? [[last, right]] : []),
    ];
    const axisBreak = (center) => `l ${center - 9} 0 l 4 -5 l 5 10 l 5 -10 l 4 5`;
    const axisPath =
      `M ${left} ${bottom} ` +
      (start > first ? axisBreak((plotLeft - left) / 2) + " " : "") +
      (end < last ? `H ${plotRight} ${axisBreak((right - plotRight) / 2)} ` : "") +
      `H ${right}`;
    const value = (v) => (percent ? v.toFixed(2) + "%" : v.toFixed(2)),
      ticks = Array.from({ length: 5 }, (_, i) => {
        const v = (max * i) / 4;
        return /* HTML */ `
          ${i ? `<line class="advanced-grid" x1="${plotLeft}" x2="${plotRight}" y1="${y(v)}" y2="${y(v)}" />` : ""}
          <text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${value(v)}</text>
        `;
      }).join("");
    getElement("bell-plot").innerHTML = /* HTML */ `
      <svg viewBox="0 0 1100 360" role="group" aria-label="Observed and expected main draw sums">
        ${ticks}
        <path class="${observedOnly ? "bell-axis-break" : "bell-axis"}" d="${axisPath}" />
        <text x="${left}" y="20">
          ${percent ? "Percentage of selected draws" : "Draw count (expected counts may be fractional)"}
        </text>
        ${axisLabels
          .map(
            ([s, pos]) => /* HTML */ `
              <text x="${pos}" y="312" text-anchor="middle">${s}</text>
            `,
          )
          .join("")}
        <text x="570" y="345" text-anchor="middle">Sum of seven main numbers</text>
        ${visible
          .map(
            (r) => /* HTML */ `
              <g
                class="bell-point"
                data-sum="${r.sum}"
                tabindex="0"
                role="img"
                aria-label="Sum ${r.sum}, observed ${value(r[ak])}, expected ${value(r[ek])}"
              >
                <rect
                  x="${x(r.sum) - barWidth / 2}"
                  y="${top}"
                  width="${barWidth}"
                  height="${bottom - top}"
                  fill="transparent"
                />
                <rect
                  class="observed-bar"
                  x="${x(r.sum) - barWidth / 2}"
                  y="${y(r[ak])}"
                  width="${barWidth}"
                  height="${bottom - y(r[ak])}"
                />
              </g>
            `,
          )
          .join("")}
        <path
          class="expected-line"
          d="${visible.map((r, i) => `${i ? "L" : "M"}${x(r.sum)},${y(r[ek])}`).join(" ")}"
        />
        ${
          inRange
            ? /* HTML */ `
                <line
                  class="highlight-sum-line"
                  x1="${x(sum)}"
                  x2="${x(sum)}"
                  y1="${top}"
                  y2="${bottom}"
                />
                <text
                  class="highlight-sum-label"
                  x="${Math.max(left + 45, Math.min(right - 45, x(sum)))}"
                  y="30"
                  text-anchor="middle"
                >
                  Your sum: ${sum}
                </text>
              `
            : ""
        }
      </svg>
    `;
    if (active)
      getElement("bell-status").textContent = inRange
        ? `Your sum is ${sum}. Highlight shown.`
        : possible
          ? `Your sum is ${sum}. Switch to the full possible range to see its marker.`
          : `Your sum is ${sum}, outside the selected rule period’s possible sum range.`;
    getElement("bell-plot")
      .querySelectorAll("[data-sum]")
      .forEach((p) => {
        const show = () => {
          const r = bell[Number(p.dataset.sum) - first];
          getElement("bell-detail").textContent =
            `Sum ${r.sum} · Observed: ${formatNumber(r.actual)} draws (${r.actualPercent.toFixed(2)}%) · Expected: ${r.expected.toFixed(2)} draws (${r.expectedPercent.toFixed(2)}%).`;
        };
        p.onmouseenter = show;
        p.onfocus = show;
        p.onclick = show;
      });
    bellTable.update({ rows: bell, inRange: possible, highlight: sum });
  }
  const jackpotLazy = deferSection(getElement("jackpot-plot").closest("section"), renderJackpot),
    hitLazy = deferSection(getElement("hit-matrix").closest("section"), renderHit),
    bellLazy = deferSection(getElement("bell-plot").closest("section"), renderBell);
  for (const id of ["jackpot-plot", "hit-matrix", "bell-plot"])
    getElement(id).innerHTML =
      '<p class="muted lazy-placeholder">Chart loads when this section is in view.</p>';
  const force = (lazy, action) => () => {
    lazy.ensure();
    action();
  };
  getElement("jackpot-reset").onclick = force(jackpotLazy, () => {
    zoom = null;
    if (!series.length) return;
    getElement("jackpot-from").value = series[0].date;
    getElement("jackpot-to").value = series.at(-1).date;
    renderJackpot();
  });
  getElement("jackpot-zoom-form").onsubmit = (e) => {
    e.preventDefault();
    jackpotLazy.ensure();
    const from = getElement("jackpot-from").value,
      to = getElement("jackpot-to").value;
    if (
      from > to ||
      lowerBound(series, from, (r) => r.date) >= upperBound(series, to, (r) => r.date)
    ) {
      getElement("jackpot-status").textContent =
        "Choose a date range containing selected main draws, with From before To.";
      return;
    }
    zoom = [from, to];
    renderJackpot();
  };
  getElement("hit-window").onchange = () => hitLazy.ensure();
  getElement("hit-sort").onchange = () => hitLazy.ensure();
  getElement("clear-pins").onclick = force(hitLazy, () => {
    pins.clear();
    renderHit();
  });
  getElement("bell-units").onchange = () => bellLazy.ensure();
  getElement("bell-range").onchange = () => {
    getElement("bell-detail").textContent =
      "Hover or focus a sum for its observed and expected values.";
    bellLazy.ensure();
  };
  const clearSum = (message) => {
    sum = null;
    getElement("bell-highlight").checked = false;
    getElement("bell-highlight").disabled = true;
    getElement("bell-remove").disabled = true;
    getElement("bell-status").textContent = message;
    renderBell();
  };
  getElement("bell-form").onsubmit = (e) => {
    e.preventDefault();
    bellLazy.ensure();
    try {
      const numbers = validateSelection(
        [...container.querySelectorAll("[name=bell-number]")].map((n) => n.value),
      );
      sum = numbers.reduce((a, b) => a + b, 0);
      getElement("bell-highlight").disabled = false;
      getElement("bell-highlight").checked = true;
      getElement("bell-remove").disabled = false;
      renderBell();
    } catch (error) {
      clearSum(error.message);
    }
  };
  container
    .querySelectorAll("[name=bell-number]")
    .forEach(
      (n) =>
        (n.oninput = force(bellLazy, () =>
          clearSum("Entry changed. Apply your numbers again to highlight their sum."),
        )),
    );
  getElement("bell-highlight").onchange = () => {
    if (!getElement("bell-highlight").checked)
      getElement("bell-status").textContent = `Your sum (${sum}) is hidden.`;
    renderBell();
  };
  getElement("bell-remove").onclick = () =>
    clearSum("Highlight removed. Your entered numbers are unchanged.");
  return (selected) => {
    draws = selected;
    series = [];
    bell = [];
    zoom = null;
    getElement("bell-detail").textContent =
      "Hover or focus a sum for its observed and expected values.";
    jackpotTable.update({ rows: [] });
    bellTable.update({ rows: [], inRange: false, highlight: null });
    if (draws.length) {
      getElement("jackpot-from").value = draws[0].date;
      getElement("jackpot-to").value = draws.at(-1).date;
    }
    jackpotLazy.update(selected);
    hitLazy.update(selected);
    bellLazy.update(selected);
  };
}
