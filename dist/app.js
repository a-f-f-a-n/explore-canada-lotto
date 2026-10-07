const data = window.OLG_DATA;

const elements = {
  retrievedDate: document.querySelector("#retrieved-date"),
  gameCount: document.querySelector("#game-count"),
  prizeCount: document.querySelector("#prize-count"),
  largestPrize: document.querySelector("#largest-prize"),
  search: document.querySelector("#search"),
  priceMin: document.querySelector("#price-min"),
  priceMax: document.querySelector("#price-max"),
  prizeMin: document.querySelector("#prize-min"),
  prizeMax: document.querySelector("#prize-max"),
  sort: document.querySelector("#sort"),
  clear: document.querySelector("#clear-filters"),
  emptyClear: document.querySelector("#empty-clear"),
  resultCount: document.querySelector("#result-count"),
  grid: document.querySelector("#game-grid"),
  empty: document.querySelector("#empty-state"),
  quickSorts: [...document.querySelectorAll("[data-sort]")],
  openAllDetails: document.querySelector("#open-all-details"),
  collapseAllDetails: document.querySelector("#collapse-all-details"),
};

let allDetailsOpen = false;

const currency = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});
const integer = new Intl.NumberFormat("en-CA");
const percent = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 1 });

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function populatePriceOptions() {
  const prices = [...new Set(data.games.map((game) => game.price))].sort((a, b) => a - b);
  elements.priceMin.innerHTML = /* HTML */ `
    <option value="0">Any</option>
    ${prices
      .map(
        (price) => /* HTML */ `
          <option value="${price}">$${price}</option>
        `,
      )
      .join("")}
  `;
  elements.priceMax.innerHTML = /* HTML */ `
    <option value="Infinity">Any</option>
    ${prices
      .map(
        (price) => /* HTML */ `
          <option value="${price}">$${price}</option>
        `,
      )
      .join("")}
  `;
}

function resetFilters() {
  elements.search.value = "";
  elements.priceMin.value = "0";
  elements.priceMax.value = "Infinity";
  elements.prizeMin.value = "";
  elements.prizeMax.value = "";
  elements.sort.value = "unclaimed";
  render();
}

function getFilteredGames() {
  const query = elements.search.value.trim().toLowerCase();
  const minPrice = Number(elements.priceMin.value);
  const maxPrice = Number(elements.priceMax.value);
  const minPrize = elements.prizeMin.value === "" ? 0 : Number(elements.prizeMin.value);
  const maxPrize = elements.prizeMax.value === "" ? Infinity : Number(elements.prizeMax.value);

  const filtered = data.games.filter((game) => {
    const matchesSearch =
      !query ||
      `${game.name} ${game.sourceName} ${game.gameNumbers.join(" ")}`.toLowerCase().includes(query);
    const matchesPrice = game.price >= minPrice && game.price <= maxPrice;
    const matchesPrize = game.details.some(
      (row) => row.unclaimed > 0 && row.prizeValue >= minPrize && row.prizeValue <= maxPrize,
    );
    return matchesSearch && matchesPrice && matchesPrize;
  });

  const sorters = {
    unclaimed: (a, b) =>
      b.unclaimedPrizes - a.unclaimedPrizes ||
      b.highestAvailablePrizeValue - a.highestAvailablePrizeValue,
    percent: (a, b) =>
      b.availablePercent - a.availablePercent || b.unclaimedPrizes - a.unclaimedPrizes,
    prize: (a, b) =>
      b.highestAvailablePrizeValue - a.highestAvailablePrizeValue ||
      b.unclaimedPrizes - a.unclaimedPrizes,
    price: (a, b) => a.price - b.price || a.name.localeCompare(b.name),
    name: (a, b) => a.name.localeCompare(b.name),
  };
  return filtered.sort(sorters[elements.sort.value]);
}

function gameCard(game) {
  const image = game.image
    ? /* HTML */ `
        <img
          src="${escapeHtml(game.image)}"
          alt="${escapeHtml(game.name)} ticket"
          loading="lazy"
          width="180"
          height="253"
        />
        <div class="image-error" hidden>
          <span role="status">Image unavailable</span>
          <button type="button" aria-label="Retry ${escapeHtml(game.name)} ticket image">
            Retry image
          </button>
        </div>
      `
    : /* HTML */ `
        <div class="no-image" aria-label="Ticket image unavailable">No image</div>
      `;
  const rows = game.details
    .map(
      (row) => /* HTML */ `
        <tr>
          <td>${escapeHtml(row.prize)}</td>
          <td>${integer.format(row.total)}</td>
          <td><strong>${integer.format(row.unclaimed)}</strong></td>
          <td>
            <strong class="good">
              ${percent.format(row.total ? (row.unclaimed / row.total) * 100 : 0)}%
            </strong>
          </td>
        </tr>
      `,
    )
    .join("");

  return /* HTML */ `
    <article class="game-card">
      <div class="game-card-top">
        <div class="ticket-wrap">${image}</div>
        <div class="game-copy">
          <div class="game-meta"><span class="pill">$${game.price} ticket</span><span class="pill">${game.details.length} prize levels</span></div>
          <h3>${escapeHtml(game.name)}</h3>
          <p class="game-number">Game ${escapeHtml(game.gameNumbers.join(" / "))}</p>
          <div class="metric-grid">
            <div class="metric"><span>Unclaimed listed prizes</span><strong>${integer.format(game.unclaimedPrizes)}</strong></div>
            <div class="metric"><span>Still available</span><strong class="good">${percent.format(game.availablePercent)}%</strong></div>
          </div>
          <div class="prize-highlight"><span>Highest prize available</span><strong>${escapeHtml(game.highestAvailablePrizeLabel)}</strong></div>
        </div>
      </div>
      <div class="game-actions">
        <details${allDetailsOpen ? " open" : ""}>
          <summary>View all prize levels <span class="detail-icon detail-icon-plus" aria-hidden="true">+</span><span class="detail-icon detail-icon-minus" aria-hidden="true">–</span></summary>
        </details>
        <a href="${escapeHtml(game.olgUrl)}" target="_blank" rel="noreferrer">View on OLG <span aria-hidden="true">↗</span></a>
      </div>
      <div class="table-scroll"${allDetailsOpen ? "" : " hidden"}>
        <table>
          <thead><tr><th scope="col">Prize</th><th scope="col">Total</th><th scope="col">Unclaimed</th><th scope="col">% unclaimed</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </article>`;
}

function wireDetails() {
  document.querySelectorAll(".game-card details").forEach((details) => {
    details.addEventListener("toggle", () => {
      details.closest(".game-card").querySelector(".table-scroll").hidden = !details.open;
      const allDetails = [...document.querySelectorAll(".game-card details")];
      allDetailsOpen = allDetails.length > 0 && allDetails.every((item) => item.open);
      updateDetailControls();
    });
  });
}

function updateDetailControls() {
  const details = [...document.querySelectorAll(".game-card details")];
  const openCount = details.filter((item) => item.open).length;
  elements.openAllDetails.disabled = details.length === 0 || openCount === details.length;
  elements.collapseAllDetails.disabled = details.length === 0 || openCount === 0;
}

function setAllDetails(open) {
  allDetailsOpen = open;
  document.querySelectorAll(".game-card details").forEach((details) => {
    details.open = open;
    details.closest(".game-card").querySelector(".table-scroll").hidden = !open;
  });
  updateDetailControls();
}

function render() {
  const games = getFilteredGames();
  elements.resultCount.textContent = integer.format(games.length);
  elements.grid.innerHTML = games.map(gameCard).join("");
  elements.grid.hidden = games.length === 0;
  elements.empty.hidden = games.length !== 0;
  elements.quickSorts.forEach((button) =>
    button.classList.toggle("active", button.dataset.sort === elements.sort.value),
  );
  wireDetails();
  wireTicketImages(elements.grid);
  updateDetailControls();
}

function initialize() {
  if (!data?.games?.length) {
    elements.grid.innerHTML = /* HTML */ `
      <div class="empty-state">
        <strong>Prize data could not be loaded.</strong>
        <p>Run the data build and refresh this page.</p>
      </div>
    `;
    return;
  }
  populatePriceOptions();
  const retrieved = new Date(data.retrievedAt);
  elements.retrievedDate.textContent = retrieved.toLocaleDateString("en-CA", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  elements.gameCount.textContent = integer.format(data.games.length);
  elements.prizeCount.textContent = integer.format(
    data.games.reduce((sum, game) => sum + game.unclaimedPrizes, 0),
  );
  const largest = data.games.reduce(
    (best, game) =>
      game.highestAvailablePrizeValue > best.highestAvailablePrizeValue ? game : best,
    data.games[0],
  );
  elements.largestPrize.textContent =
    largest.highestAvailablePrizeLabel || currency.format(largest.highestAvailablePrizeValue);

  [
    elements.search,
    elements.priceMin,
    elements.priceMax,
    elements.prizeMin,
    elements.prizeMax,
    elements.sort,
  ].forEach((control) => {
    control.addEventListener(control.tagName === "INPUT" ? "input" : "change", render);
  });
  elements.clear.addEventListener("click", resetFilters);
  elements.emptyClear.addEventListener("click", resetFilters);
  elements.quickSorts.forEach((button) =>
    button.addEventListener("click", () => {
      elements.sort.value = button.dataset.sort;
      render();
    }),
  );
  elements.openAllDetails.addEventListener("click", () => setAllDetails(true));
  elements.collapseAllDetails.addEventListener("click", () => setAllDetails(false));
  render();
}

initialize();
