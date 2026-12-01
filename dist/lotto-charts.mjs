import { escapeHtml as esc } from "./lotto-view.mjs";
export function appearanceGaps(input, number) {
  const draws = input.filter((r) => r.pool === "main").sort((a, b) => a.date.localeCompare(b.date));
  const appearances = draws
    .map((r, index) => ({ ...r, index }))
    .filter((r) => r.numbers.includes(number))
    .reverse();
  return appearances.map((r, i) => ({
    ...r,
    between: appearances[i + 1] ? r.index - appearances[i + 1].index - 1 : null,
    days: appearances[i + 1]
      ? (Date.parse(r.date) - Date.parse(appearances[i + 1].date)) / 86400000
      : null,
  }));
}
export function barChart(rows, { title, xLabel, yLabel, wide = false, maxXTicks } = {}) {
  if (!rows.length) return '<p class="muted">No observations in this period.</p>';
  const width = wide ? 1200 : 400,
    height = 270,
    left = 54,
    right = 18,
    top = 30,
    bottom = 55,
    plotHeight = height - top - bottom;
  const max = Math.max(1, ...rows.map((r) => r.value)),
    ceiling = Math.max(1, Math.ceil(max / 4) * 4),
    step = (width - left - right) / rows.length;
  const tickStride = maxXTicks
    ? Math.ceil(rows.length / maxXTicks)
    : rows.length <= 12 || wide
      ? 1
      : Math.ceil(rows.length / 10);
  const plotCenter = left + (width - left - right) / 2;
  const ticks = Array.from({ length: 5 }, (_, i) => {
    const value = (ceiling * i) / 4,
      y = height - bottom - (value / ceiling) * plotHeight;
    return /* HTML */ `
      <line x1="${left}" x2="${width - right}" y1="${y}" y2="${y}" class="chart-grid" />
      <text x="${left - 9}" y="${y + 4}" text-anchor="end" class="chart-tick">
        ${Number(value.toFixed(1))}
      </text>
    `;
  }).join("");
  return /* HTML */ `
    <div class="chart-frame${wide ? " chart-wide" : ""}">
      <svg viewBox="0 0 ${width} ${height}" aria-label="${esc(title)}" role="group">
        <text x="${left}" y="15" class="chart-axis">${esc(yLabel)}</text>
        ${ticks}${rows
          .map((r, i) => {
            const x = left + i * step + step * 0.14,
              h = (r.value / ceiling) * plotHeight,
              y = height - bottom - h,
              w = step * 0.72;
            const tooltip = `${r.label}: ${r.value} draws${r.detail ? " · " + r.detail : ""}`;
            return /* HTML */ `
              <g
                class="chart-column"
                tabindex="0"
                role="${r.number ? "button" : "img"}"
                aria-label="${esc(tooltip)}"
                ${r.number ? ` data-number="${r.number}"` : ""}
              >
                <title>${esc(tooltip)}</title>
                <rect x="${x}" y="${top}" width="${w}" height="${plotHeight}" fill="transparent" />
                <rect class="chart-bar" x="${x}" y="${y}" width="${w}" height="${h}" rx="3" />
                <text
                  x="${x + w / 2}"
                  y="${Math.max(top + 10, y - 6)}"
                  text-anchor="middle"
                  class="chart-tooltip"
                >
                  ${r.value}
                </text>
                ${
                  i % tickStride === 0
                    ? /* HTML */ `
                        <text
                          x="${x + w / 2}"
                          y="${height - bottom + 20}"
                          text-anchor="middle"
                          class="chart-tick"
                        >
                          ${esc(r.tickLabel ?? r.label)}
                        </text>
                      `
                    : ""
                }
              </g>
            `;
          })
          .join("")}
        <text x="${plotCenter}" y="${height - 9}" text-anchor="middle" class="chart-axis">
          ${esc(xLabel)}
        </text>
      </svg>
    </div>
  `;
}
export function sumBuckets(rows) {
  const buckets = new Map();
  for (const r of rows) {
    const start = Math.floor(r.value / 10) * 10;
    buckets.set(start, (buckets.get(start) || 0) + r.count);
  }
  if (!buckets.size) return [];
  const min = Math.min(...buckets.keys()),
    max = Math.max(...buckets.keys());
  return Array.from({ length: (max - min) / 10 + 1 }, (_, i) => {
    const start = min + i * 10;
    return { label: `${start}–${start + 9}`, value: buckets.get(start) || 0 };
  });
}
// Label every $10m step; keep zero as the baseline for older, smaller jackpots.
export function jackpotAxis(top = 35, bottom = 440) {
  const position = (amount) => bottom - (amount / 90000000) * (bottom - top);
  return {
    position,
    ticks: Array.from({ length: 9 }, (_, i) => ({
      value: (i + 1) * 10,
      y: position((i + 1) * 10000000),
    })),
  };
}
