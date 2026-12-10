// Opt-in real-browser regression: node --test tests/lotto-extra-hit.browser.mjs
// Uses an installed Chrome; set LOTTO_BROWSER_PATH to use another Chromium executable.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

test("extra heatmaps load lazily, switch pools, expose counts and follow date selection", async () => {
  let browser;
  try {
    browser = await chromium.launch(
      process.env.LOTTO_BROWSER_PATH
        ? { executablePath: process.env.LOTTO_BROWSER_PATH }
        : { channel: "chrome" },
    );
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    // Replace only HTTP transport with local files; execute the real page, loader and data contracts.
    await page.route("http://lotto.test/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      try {
        const body = await readFile(new URL(`../dist${path}`, import.meta.url));
        const contentType =
          path.endsWith(".mjs") || path.endsWith(".js")
            ? "text/javascript"
            : path.endsWith(".css")
              ? "text/css"
              : path.endsWith(".json")
                ? "application/json"
                : "text/html";
        await route.fulfill({ status: 200, contentType, body });
      } catch {
        await route.fulfill({ status: 404 });
      }
    });
    const requests = [],
      errors = [];
    page.on("request", (r) => requests.push(r.url()));
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://lotto.test/lotto-max.html");
    await page
      .locator("#period-count")
      .filter({ hasText: /main draws/ })
      .waitFor();
    assert.ok(!requests.some((r) => /-(maxmillions|maxplus)\.json$/.test(r)));
    const chart = page.locator("#extra-hit-chart");
    await chart.waitFor();
    await chart.scrollIntoViewIfNeeded();
    await chart.locator(".extra-hit-ball").first().waitFor();
    assert.match(await chart.locator("caption").innerText(), /Maxmillions/);
    assert.ok(
      (await chart.locator(".extra-date-count").count()) > 0,
      "Horizontal draw totals should sit above dates",
    );
    assert.ok(
      await chart
        .locator(".extra-date-count")
        .evaluateAll((cells) =>
          cells.every((cell) => getComputedStyle(cell).writingMode === "horizontal-tb"),
        ),
    );
    const headings = await chart.locator("thead").evaluate((head) => ({
      date: getComputedStyle(head.querySelector(".date-heading")).writingMode,
      gap: getComputedStyle(head.querySelector(".extra-gap-heading")).writingMode,
      label: getComputedStyle(head.querySelector(".extra-gap-heading button")).writingMode,
    }));
    assert.equal(
      headings.gap,
      headings.date,
      "No Maxmillions columns must match date heading orientation",
    );
    assert.equal(headings.label, headings.date, "The interactive gap label must also be vertical");
    assert.equal(
      await chart.getByRole("button", { name: "Show full height", exact: true }).count(),
      1,
    );
    await chart.getByRole("button", { name: "Show full height", exact: true }).click();
    assert.ok(
      await chart
        .locator("#extra-hit-matrix")
        .evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
    );
    await chart.getByRole("button", { name: "Full screen", exact: true }).click();
    await page.waitForFunction(() => document.fullscreenElement?.id === "extra-hit-chart");
    assert.equal(
      await chart
        .getByRole("button", { name: "Exit full screen", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    await chart.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    const exitBounds = await chart
      .getByRole("button", { name: "Exit full screen", exact: true })
      .boundingBox();
    assert.ok(
      exitBounds.y >= 0 && exitBounds.y + exitBounds.height <= 900,
      "Full-screen exit must remain visible when the full-height chart is scrolled",
    );
    await chart.getByRole("button", { name: "Exit full screen", exact: true }).click();
    await page.waitForFunction(() => !document.fullscreenElement);
    await chart.getByRole("button", { name: "Max Plus", exact: true }).click();
    await chart
      .locator("caption")
      .filter({ hasText: /Max Plus/ })
      .waitFor();
    await chart.locator(".extra-hit-multiplier").first().waitFor();
    assert.ok(
      await chart
        .locator("#extra-hit-matrix")
        .evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
    );
    const previousLeft = await chart.locator("#extra-hit-matrix").evaluate((element) => {
      element.scrollLeft = 20;
      return element.scrollLeft;
    });
    assert.ok(previousLeft > 0, "Fixture must have horizontally scrollable dates");
    await chart.getByRole("button", { name: "Use compact height", exact: true }).click();
    assert.equal(
      await chart.locator("#extra-hit-matrix").evaluate((element) => element.scrollLeft),
      previousLeft,
      "Changing chart height must preserve the viewed dates",
    );
    await chart.getByRole("button", { name: "Full screen", exact: true }).click();
    await page.waitForFunction(() => document.fullscreenElement?.id === "extra-hit-chart");
    const fullscreenScroll = await chart.locator("#extra-hit-matrix").evaluate((element) => ({
      left: element.scrollLeft,
      maximum: element.scrollWidth - element.clientWidth,
    }));
    assert.equal(
      fullscreenScroll.left,
      Math.min(previousLeft, fullscreenScroll.maximum),
      "Full screen must preserve the viewed dates, clamping only at the new scroll boundary",
    );
    await chart.getByRole("button", { name: "Exit full screen", exact: true }).click();
    await page.waitForFunction(() => !document.fullscreenElement);
    const hit = chart
      .locator(".extra-date-cell")
      .filter({ has: page.locator(".extra-hit-multiplier") })
      .first();
    const label = await hit.getAttribute("aria-label");
    assert.match(label, /\d+ of \d+ combinations \([\d.]+%\)/);
    await hit.click();
    assert.equal(await chart.locator("#extra-hit-detail").innerText(), label);
    await chart.getByRole("button", { name: "Pin number 1", exact: true }).click();
    assert.equal(
      await chart
        .getByRole("button", { name: "Unpin number 1", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    await chart.getByRole("button", { name: "Pin number 52", exact: true }).click();
    const pinBounds = await chart
      .getByRole("button", { name: "Unpin number 52", exact: true })
      .evaluate((button) => {
        const rect = button.getBoundingClientRect();
        const clip = button.closest(".hit-matrix").getBoundingClientRect();
        const header = button.closest("table").querySelector("thead").getBoundingClientRect();
        return {
          top: rect.top,
          bottom: rect.bottom,
          headerBottom: header.bottom,
          clipTop: clip.top,
          clipBottom: clip.bottom,
          viewport: innerHeight,
        };
      });
    assert.ok(
      pinBounds.top >= Math.max(0, pinBounds.headerBottom) &&
        pinBounds.bottom <= Math.min(pinBounds.viewport, pinBounds.clipBottom),
      `A pinned lower row must keep keyboard focus visible: ${JSON.stringify(pinBounds)}`,
    );
    await chart.getByRole("button", { name: "Maxmillions", exact: true }).click();
    await chart
      .locator("caption")
      .filter({ hasText: /Maxmillions/ })
      .waitFor();
    await chart.getByRole("button", { name: "Pin number 2", exact: true }).click();
    await chart.getByRole("button", { name: "Clear all pins", exact: true }).click();
    assert.equal(
      await chart.getByRole("button", { name: "Unpin number 2", exact: true }).count(),
      0,
    );
    await chart.getByRole("button", { name: "Max Plus", exact: true }).click();
    await chart
      .locator("caption")
      .filter({ hasText: /Max Plus/ })
      .waitFor();
    assert.equal(await chart.getByRole("button", { name: /^Unpin number/ }).count(), 0);
    await chart.locator("#extra-hit-window").selectOption("50");
    await page.waitForFunction(
      () => document.querySelectorAll("#extra-hit-matrix thead .date-heading").length === 50,
    );
    await page.locator("#period").selectOption("era49");
    await chart
      .locator("#extra-hit-status")
      .filter({ hasText: /No Max Plus combinations/ })
      .waitFor();
    assert.equal(await chart.locator(".extra-hit-ball").count(), 0);
    await chart.getByRole("button", { name: "Maxmillions", exact: true }).click();
    await chart.locator(".extra-hit-ball").first().waitFor();
    assert.equal(requests.filter((r) => /-maxmillions\.json$/.test(r)).length, 1);
    assert.equal(requests.filter((r) => /-maxplus\.json$/.test(r)).length, 1);
    await page.locator("#period").selectOption("current");
    await chart.getByRole("button", { name: "Max Plus", exact: true }).click();
    await chart.locator(".extra-hit-ball").first().waitFor();
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
      const poolColors = await chart
        .locator("[data-extra-pool]")
        .evaluateAll((buttons) =>
          buttons.map((button) => getComputedStyle(button).backgroundColor),
        );
      assert.notEqual(
        poolColors[0],
        poolColors[1],
        `The selected pool must be visually distinct in ${theme} mode`,
      );
      await page.setViewportSize({ width: 390, height: 844 });
      await chart.scrollIntoViewIfNeeded();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.ok(
        await chart.locator("#extra-hit-matrix").evaluate((el) => el.scrollWidth > el.clientWidth),
      );
      const history = page.locator("#history-results .result-row").first();
      await history.scrollIntoViewIfNeeded();
      const layout = await history.evaluate((row) => {
        const date = row.querySelector(".result-meta strong").getBoundingClientRect();
        const jackpot = row.querySelector(".result-meta small").getBoundingClientRect();
        const main = row.querySelectorAll(".balls .ball:not(.bonus-ball)");
        const last = main[6].getBoundingClientRect();
        const bonus = row.querySelector(".bonus-ball");
        if (!bonus) return { hasBonus: false };
        const rect = bonus.getBoundingClientRect();
        return {
          hasBonus: true,
          sameHeaderLine: Math.abs(date.top - jackpot.top) < 8,
          jackpotAfterDate: jackpot.left > date.left,
          adjacent: rect.left >= last.right && Math.abs(rect.top - last.top) < 1,
          circle: Math.abs(rect.width - rect.height) < 1,
          differentShade:
            getComputedStyle(bonus).backgroundColor !== getComputedStyle(main[0]).backgroundColor,
        };
      });
      assert.deepEqual(layout, {
        hasBonus: true,
        sameHeaderLine: true,
        jackpotAfterDate: true,
        adjacent: true,
        circle: true,
        differentShade: true,
      });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.setViewportSize({ width: 320, height: 844 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "Eight-ball history rows must shrink without page overflow at 320px",
    );
    const narrowBonus = await page.locator("#history-results .bonus-ball").first().boundingBox();
    assert.ok(Math.abs(narrowBonus.width - narrowBonus.height) < 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
  }
});
