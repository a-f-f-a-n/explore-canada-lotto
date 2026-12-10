import {
  createExtraHitEngine,
  extraHitMatrixMarkup,
  extraHitCellLabel,
  extraPoolLabels,
} from "./lotto-extra-hit.mjs";
import { sortHitRows } from "./lotto-advanced-stats.mjs";
import { createLatestRequest } from "./lotto-runtime.mjs";
import { deferSection } from "./lotto-lazy.mjs";
import { setupStickyPins } from "./lotto-view.mjs";

function extraHitSectionMarkup() {
  return /* HTML */ `
    <div class="panel-heading">
      <div>
        <p class="eyebrow">USES THE SELECTED STATISTICS DATES</p>
        <h2 id="extra-hit-heading">Extra draws · hit or miss</h2>
      </div>
      <div class="extra-view-controls" role="group" aria-label="Chart display">
        <button id="extra-full-height" type="button" aria-pressed="false">Show full height</button>
        <button id="extra-fullscreen" type="button" aria-pressed="false">Full screen</button>
      </div>
    </div>
    <p class="muted">
      See how often each number appeared across the combinations on a draw date. Maxmillions and Max
      Plus are kept separate. Main-draw statistics above are unchanged.
    </p>
    <div class="extra-pool-switch" role="group" aria-label="Extra draw pool">
      <button
        type="button"
        data-extra-pool="maxmillions"
        aria-pressed="true"
        aria-controls="extra-hit-panel"
      >
        Maxmillions
      </button>
      <button
        type="button"
        data-extra-pool="maxplus"
        aria-pressed="false"
        aria-controls="extra-hit-panel"
      >
        Max Plus
      </button>
    </div>
    <div class="advanced-controls">
      <label>
        Show latest
        <select id="extra-hit-window">
          <option value="20">20 dates</option>
          <option value="50">50 dates</option>
          <option value="100">100 dates</option>
        </select>
      </label>
      <label>
        Sort numbers
        <select id="extra-hit-sort">
          <option value="number">Number order</option>
          <option value="frequency">Most appearances</option>
          <option value="miss">Longest current miss streak</option>
        </select>
      </label>
      <button id="extra-clear-pins" type="button" disabled>Clear all pins</button>
    </div>
    <div class="extra-hit-legend">
      <span>
        <span class="extra-legend-circle" aria-hidden="true"></span>
        Circle = appeared
      </span>
      <span>
        <strong>×4</strong>
        = appeared in 4 combinations
      </span>
      <span class="extra-shade-key">
        <span aria-hidden="true"></span>
        Lighter → darker = higher %
      </span>
    </div>
    <p class="muted">
      Plain numbers count consecutive dates without a hit, starting at the selected period’s
      boundary. Consecutive dates without Maxmillions are grouped into a blank “No Maxmillions”
      column; hover, focus or tap its heading for the dates. Missing Max Plus dates show —. Neither
      increases the miss counter. N/A means not eligible. Shade uses appearances ÷ combinations on
      that date, not the raw count. Use a star to pin a number.
    </p>
    <div id="extra-hit-panel">
      <p id="extra-hit-status" role="status">Chart loads when this section is in view.</p>
      <button id="extra-hit-retry" type="button" hidden>Retry extra draws</button>
      <p id="extra-hit-detail" class="point-detail" role="status" aria-live="polite">
        Hover, focus or tap a cell for exact counts.
      </p>
      <p id="extra-view-status" class="muted" role="status"></p>
      <div
        id="extra-hit-matrix"
        class="hit-matrix extra-hit-matrix"
        role="region"
        aria-label="Extra draw date heatmap"
        tabindex="0"
      ></div>
    </div>
    <p class="muted">Historical appearances are not a prediction of the next draw.</p>
  `;
}

export function setupExtraHitChart(container, loader) {
  container.innerHTML = extraHitSectionMarkup();
  const getElement = (id) => container.querySelector("#" + id);
  const matrix = getElement("extra-hit-matrix"),
    fullscreenButton = getElement("extra-fullscreen"),
    request = createLatestRequest();
  const refreshPins = setupStickyPins(matrix);
  const engines = new Map(),
    pinsByPool = { maxmillions: new Set(), maxplus: new Set() };
  let pool = "maxmillions",
    draws = [],
    data = null;
  const syncPinButton = () => {
    getElement("extra-clear-pins").disabled = !Object.values(pinsByPool).some((pins) => pins.size);
  };

  function renderHeatmap() {
    if (!data) return;
    const pins = pinsByPool[pool],
      top = matrix.scrollTop,
      left = matrix.scrollLeft;
    const rows = sortHitRows(data.rows, getElement("extra-hit-sort").value, pins);
    matrix.innerHTML = extraHitMatrixMarkup(data, rows, pins);
    refreshPins();
    matrix.scrollTop = top;
    matrix.scrollLeft = left;
    syncPinButton();
    getElement("extra-hit-status").textContent = data.totalCombinations
      ? `${extraPoolLabels[pool]} · latest ${data.dates.length} selected dates shown · ${data.totalCombinations.toLocaleString("en-CA")} combinations across ${data.recordedDates} dates in the full selected period. Sorting and miss streaks use that full period.`
      : `No ${extraPoolLabels[pool]} combinations recorded for this date range. Missing records are not zero-appearance results.${pool === "maxplus" ? " Max Plus was not available before April 14, 2026." : ""}`;
  }

  function loadSelectedPool() {
    const selectedPool = pool,
      selectedDraws = draws,
      visibleDateCount = Number(getElement("extra-hit-window").value);
    data = null;
    matrix.textContent = "";
    getElement("extra-hit-retry").hidden = true;
    getElement("extra-hit-detail").textContent = "Hover, focus or tap a cell for exact counts.";
    if (!draws.length) {
      request.invalidate();
      getElement("extra-hit-status").textContent =
        "Select a statistics period containing main draws to choose the chart’s dates.";
      return;
    }
    getElement("extra-hit-status").textContent = `Loading ${extraPoolLabels[selectedPool]}…`;
    return request.run(
      async () => {
        if (!engines.has(selectedPool)) {
          const shard = await loader.pool(selectedPool);
          engines.set(selectedPool, createExtraHitEngine(shard.records, selectedPool));
        }
        return engines.get(selectedPool).get(selectedDraws, visibleDateCount);
      },
      (result) => {
        data = result;
        renderHeatmap();
      },
      (error) => {
        getElement("extra-hit-status").textContent =
          `Could not load ${extraPoolLabels[selectedPool]}. ${error.message}`;
        getElement("extra-hit-retry").hidden = false;
      },
    );
  }

  const lazy = deferSection(container, loadSelectedPool);

  function selectPool(event) {
    pool = event.currentTarget.dataset.extraPool;
    container
      .querySelectorAll("[data-extra-pool]")
      .forEach((item) =>
        item.setAttribute("aria-pressed", String(item.dataset.extraPool === pool)),
      );
    syncPinButton();
    matrix.scrollLeft = 0;
    lazy.ensure();
  }

  function clearAllPins() {
    Object.values(pinsByPool).forEach((pins) => pins.clear());
    syncPinButton();
    renderHeatmap();
  }

  function toggleFullHeight() {
    const expanded = matrix.classList.toggle("is-full-height");
    getElement("extra-full-height").setAttribute("aria-pressed", String(expanded));
    getElement("extra-full-height").textContent = expanded
      ? "Use compact height"
      : "Show full height";
    if (!data) lazy.ensure();
  }

  async function toggleFullscreen() {
    getElement("extra-view-status").textContent = "";
    try {
      if (document.fullscreenElement === container) await document.exitFullscreen();
      else await container.requestFullscreen();
      if (!data) lazy.ensure();
    } catch {
      getElement("extra-view-status").textContent =
        "This browser could not open full screen. You can still use Show full height.";
    }
  }

  function syncFullscreenButton() {
    const active = document.fullscreenElement === container;
    fullscreenButton.textContent = active ? "Exit full screen" : "Full screen";
    fullscreenButton.setAttribute("aria-pressed", String(active));
  }

  function showCellDetails(target) {
    const gap = target.closest("[data-gap]");
    if (gap) {
      getElement("extra-hit-detail").textContent = gap.getAttribute("aria-label");
      return;
    }
    const button = target.closest("[data-cell]");
    if (!button || !data) return;
    const [rowIndex, columnIndex] = button.dataset.cell.split(":").map(Number);
    getElement("extra-hit-detail").textContent = extraHitCellLabel(
      pool,
      data.rows[rowIndex].number,
      data.rows[rowIndex].cells[columnIndex],
    );
  }

  function handleMatrixClick(event) {
    const button = event.target.closest("[data-extra-pin]");
    if (!button || !data) return showCellDetails(event.target);
    const number = Number(button.dataset.extraPin),
      pins = pinsByPool[pool];
    if (pins.has(number)) pins.delete(number);
    else pins.add(number);
    renderHeatmap();
    const focused = matrix.querySelector(`[data-extra-pin="${number}"]`);
    focused.focus({ preventScroll: true });
    focused.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }

  fullscreenButton.disabled =
    !document.fullscreenEnabled || typeof container.requestFullscreen !== "function";
  if (fullscreenButton.disabled)
    fullscreenButton.title = "Full screen is not available in this browser or embedded view.";

  // Keep control wiring together and give each action a descriptive handler.
  container.querySelectorAll("[data-extra-pool]").forEach((button) => {
    button.onclick = selectPool;
  });
  getElement("extra-hit-window").onchange = () => lazy.ensure();
  getElement("extra-hit-sort").onchange = renderHeatmap;
  getElement("extra-hit-retry").onclick = () => lazy.ensure();
  getElement("extra-clear-pins").onclick = clearAllPins;
  getElement("extra-full-height").onclick = toggleFullHeight;
  fullscreenButton.onclick = toggleFullscreen;
  document.addEventListener("fullscreenchange", syncFullscreenButton);
  matrix.onpointerover = (event) => showCellDetails(event.target);
  matrix.onfocusin = (event) => showCellDetails(event.target);
  matrix.onclick = handleMatrixClick;

  return (selected) => {
    request.invalidate();
    draws = selected;
    data = null;
    matrix.textContent = "";
    lazy.update(selected);
  };
}
