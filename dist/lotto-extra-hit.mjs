import { eraMaximum } from "./lotto-stats.mjs";
import { boundedMemo } from "./lotto-performance.mjs";
import { escapeHtml } from "./lotto-view.mjs";

export const extraPoolLabels = { maxmillions: "Maxmillions", maxplus: "Max Plus" };

export function createExtraHitEngine(records, pool) {
  if (!Object.hasOwn(extraPoolLabels, pool)) throw new Error("Unknown extra draw pool.");
  const byDate = indexDrawsByDate(records, pool);
  const periods = new WeakMap();
  return {
    get(selected, window = 20) {
      const size = Math.max(1, Math.min(100, Math.floor(Number(window)) || 20));
      // Immutable period identities share at most three rendered-window calculations.
      if (!periods.has(selected)) periods.set(selected, boundedMemo(3));
      return periods
        .get(selected)
        .get(size, () => calculatePeriodHits(selected, pool, byDate, size));
    },
  };
}

function indexDrawsByDate(records, pool) {
  // Hash aggregation: build one frequency histogram per date, separately for each pool.
  const byDate = new Map();
  for (const record of records) {
    if (record.pool !== pool) continue;
    if (!byDate.has(record.date))
      byDate.set(record.date, { total: 0, counts: new Uint32Array(53) });
    const date = byDate.get(record.date);
    date.total++;
    for (const number of record.numbers) date.counts[number]++;
  }
  return byDate;
}

function calculatePeriodHits(selected, pool, byDate, size) {
  const draws = selected
    .filter((r) => r.pool === "main")
    .sort((a, b) => a.date.localeCompare(b.date));
  const start = Math.max(0, draws.length - size);
  const rows = Array.from({ length: 52 }, (_, index) => {
    const number = index + 1,
      cells = [];
    let misses = null,
      count = 0,
      eligibleDraws = 0;
    draws.forEach(({ date }, position) => {
      const eligible = number <= eraMaximum(date) && (pool !== "maxplus" || date >= "2026-04-14");
      const group = byDate.get(date);
      const total = eligible ? group?.total || 0 : 0;
      const appearances = total ? group.counts[number] : 0;
      if (total) {
        eligibleDraws++;
        count += appearances;
        misses = appearances ? 0 : (misses ?? 0) + 1;
      }
      let status = "recorded";
      if (!eligible) status = "ineligible";
      else if (!total) status = "unavailable";
      if (position >= start)
        cells.push({
          date,
          count: appearances,
          total,
          percent: total ? (appearances / total) * 100 : null,
          status,
          misses: total ? misses : null,
        });
    });
    return { number, count, eligibleDraws, currentMiss: misses, cells };
  });
  return {
    pool,
    dates: draws.slice(start).map((r) => r.date),
    rows,
    totalCombinations: draws.reduce((sum, r) => sum + (byDate.get(r.date)?.total || 0), 0),
    recordedDates: draws.filter((r) => byDate.has(r.date)).length,
  };
}

export function extraHitCellLabel(pool, number, cell) {
  const prefix = `${cell.date}, ${extraPoolLabels[pool]}, number ${number}: `;
  if (cell.status === "ineligible") return prefix + "not eligible under this date’s rules.";
  if (cell.status === "unavailable")
    return prefix + "No combinations recorded for this date; not counted as a miss.";
  return (
    prefix +
    `${cell.count} of ${cell.total} combinations (${cell.percent.toFixed(1)}%)` +
    (cell.count ? "." : `; ${cell.misses} consecutive draw-date misses within the selected period.`)
  );
}

export function extraHitColumns(data) {
  // Run-length grouping is presentation-only: retain original cell indexes and streaks.
  const columns = [];
  data.dates.forEach((date, index) => {
    if (data.pool === "maxmillions" && data.rows[0]?.cells[index].status === "unavailable") {
      if (columns.at(-1)?.kind !== "gap") columns.push({ kind: "gap", dates: [] });
      columns.at(-1).dates.push(date);
    } else columns.push({ kind: "date", date, index });
  });
  return columns;
}

export function extraHitMatrixMarkup(data, rows = data.rows, pins = new Set()) {
  const columns = extraHitColumns(data);
  return /* HTML */ `
    <table>
      <caption>
        ${extraPoolLabels[data.pool]} · appearances across combinations on each date
      </caption>
      <thead>
        <tr class="extra-count-row">
          <th scope="col" rowspan="2" class="extra-number-heading">Number / pin</th>
          ${columns.map((column) => renderTotalHeading(column, data)).join("")}
        </tr>
        <tr class="extra-date-row">${columns.map(renderDateHeading).join("")}</tr>
      </thead>
      <tbody>${rows.map((row) => renderNumberRow(row, data, columns, pins)).join("")}</tbody>
    </table>
  `;
}

function renderTotalHeading(column, data) {
  if (column.kind === "gap")
    return '<th scope="col" aria-label="No Maxmillions combinations recorded for grouped dates">—</th>';
  const cell = data.rows[0].cells[column.index];
  const summary = describeDateTotal(cell, data.pool);
  const label = escapeHtml(`${column.date}: ${summary.label}`);
  return /* HTML */ `
    <th scope="col" class="extra-date-count" aria-label="${label}">${summary.text}</th>
  `;
}

function describeDateTotal(cell, pool) {
  if (cell.status === "ineligible") return { label: "Not eligible", text: "N/A" };
  if (cell.status === "unavailable")
    return { label: `No ${extraPoolLabels[pool]} combinations recorded`, text: "—" };
  return {
    label: `${cell.total} ${extraPoolLabels[pool]} combinations drawn`,
    text: `${cell.total.toLocaleString("en-CA")} draws`,
  };
}

function renderDateHeading(column) {
  if (column.kind === "date")
    return `<th scope="col" class="date-heading">${escapeHtml(column.date)}</th>`;
  const label = escapeHtml(
    `No Maxmillions combinations recorded: ${column.dates.join(", ")}. These dates do not increase miss counters.`,
  );
  return /* HTML */ `
    <th scope="col" class="extra-gap-heading">
      <button type="button" data-gap title="${label}" aria-label="${label}">
        No Maxmillions
        <small>${column.dates.length} ${column.dates.length === 1 ? "date" : "dates"}</small>
      </button>
    </th>
  `;
}

function renderNumberRow(row, data, columns, pins) {
  const rowIndex = data.rows.indexOf(row);
  const pinned = pins.has(row.number);
  return /* HTML */ `
    <tr class="${pinned ? "pinned-row" : ""}">
      <th scope="row">
        <button
          type="button"
          data-extra-pin="${row.number}"
          aria-pressed="${pinned}"
          aria-label="${pinned ? "Unpin" : "Pin"} number ${row.number}"
        >
          ${row.number}
          <span aria-hidden="true">${pinned ? "★" : "☆"}</span>
        </button>
      </th>
      ${columns.map((column) => renderNumberCell(column, row, rowIndex, data.pool)).join("")}
    </tr>
  `;
}

function renderNumberCell(column, row, rowIndex, pool) {
  if (column.kind === "gap") return '<td class="extra-gap-cell"></td>';
  const cell = row.cells[column.index];
  const label = escapeHtml(extraHitCellLabel(pool, row.number, cell));
  return /* HTML */ `
    <td class="${cell.status === "recorded" ? "" : "na-cell"}">
      <button
        type="button"
        class="extra-date-cell"
        data-cell="${rowIndex}:${column.index}"
        title="${label}"
        aria-label="${label}"
      >
        ${renderCellContent(row.number, cell)}
      </button>
    </td>
  `;
}

function renderCellContent(number, cell) {
  if (cell.count) {
    const level = percentageShade(cell.percent);
    const multiplier =
      cell.count > 1
        ? `<span class="extra-hit-multiplier" aria-hidden="true">×${cell.count}</span>`
        : "";
    return /* HTML */ `
      <span class="extra-hit-ball" data-level="${level}">${number}${multiplier}</span>
    `;
  }
  if (cell.status === "ineligible") return '<span class="extra-unavailable">N/A</span>';
  if (cell.status === "unavailable") return '<span class="extra-unavailable">—</span>';
  return `<span class="extra-miss-count">${cell.misses}</span>`;
}

function percentageShade(percent) {
  // Fixed percentage bands compare dates fairly, regardless of their combination counts.
  if (percent <= 10) return 1;
  if (percent <= 20) return 2;
  if (percent <= 35) return 3;
  if (percent <= 50) return 4;
  return 5;
}
