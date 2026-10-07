import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { validateImage, normalizeAssets } from "./image-assets.mjs";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const snapshotPath = resolve(scriptDirectory, "..", "dist", "data", "snapshot.json");
const manifestPath = resolve(scriptDirectory, "..", "dist", "data", "image-manifest.json");
const ticketDirectory = resolve(scriptDirectory, "..", "dist", "assets", "tickets");
const browser = await chromium.launch({ headless: true });

try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  await page.goto("https://www.olg.ca/en/winners/unclaimed-instant-prizes.html", {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page
    .getByRole("button", { name: "OKAY" })
    .click({ timeout: 3_000 })
    .catch(() => {});
  await page
    .getByRole("button", { name: "SEE MORE UNCLAIMED PRIZES" })
    .click({ timeout: 20_000 })
    .catch(() => {});
  await page.waitForFunction(() => document.querySelectorAll("table").length > 20, null, {
    timeout: 30_000,
  });

  const prizes = await page.locator("table").evaluateAll((tables) =>
    tables.map((table) => {
      let name = "";
      let current = table;
      for (
        let level = 0;
        level < 5 && current && !name;
        level += 1, current = current.parentElement
      ) {
        const siblings = current.parentElement ? [...current.parentElement.children] : [];
        const position = siblings.indexOf(current);
        for (let index = position - 1; index >= 0; index -= 1) {
          const heading = siblings[index].matches?.("h2,h3")
            ? siblings[index]
            : siblings[index].querySelector?.("h2,h3");
          if (heading) {
            name = heading.textContent.trim();
            break;
          }
        }
      }
      const rows = [...table.querySelectorAll("tr")]
        .slice(1)
        .map((row) => [...row.querySelectorAll("td,th")].map((cell) => cell.textContent.trim()));
      return { name, rows };
    }),
  );

  await page.goto("https://www.olg.ca/en/instants/in-store.html", {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page.waitForSelector('a[href*="/instants/play-"] img', { timeout: 30_000 });
  const catalog = await page.locator('a[href*="/instants/play-"]:has(img)').evaluateAll((links) =>
    links.map((link) => {
      const image = link.querySelector("img");
      return {
        name: (image.alt || link.getAttribute("aria-label") || link.textContent).trim(),
        href: link.href,
        image: image.currentSrc || image.src,
      };
    }),
  );

  // Keep the scheduled refresh gentle: use two page visits, then fetch only
  // ticket images we have not cached before. Existing artwork is never re-downloaded.
  let manifest = { assets: [], failures: [] };
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch {
    // A first deployment may not have an image manifest yet.
  }
  await mkdir(ticketDirectory, { recursive: true });
  manifest = await normalizeAssets(manifest, ticketDirectory);
  const knownImageUrls = new Set(manifest.assets.map((asset) => asset.url));
  const newImages = [...new Map(catalog.map((item) => [item.image, item])).values()].filter(
    (item) => !knownImageUrls.has(item.image),
  );

  for (const item of newImages) {
    try {
      const imageUrl = new URL(item.image);
      if (
        imageUrl.protocol !== "https:" ||
        !(imageUrl.hostname === "olg.ca" || imageUrl.hostname.endsWith(".olg.ca"))
      )
        throw new Error("Unsupported image host");
      const response = await fetch(imageUrl, {
        headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,*/*" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > 2_000_000) throw new Error("Image exceeded 2 MB safety limit");
      const id = createHash("sha256").update(item.image).digest("hex").slice(0, 16);
      const format = await validateImage(bytes);
      const extension = format.extension;
      const filename = `${id}${extension}`;
      await writeFile(resolve(ticketDirectory, filename), bytes);
      manifest.assets.push({
        contentType: format.contentType,
        id,
        kind: "image",
        name: imageUrl.pathname.split("/").pop() || filename,
        path: resolve(ticketDirectory, filename),
        url: item.image,
      });
      await new Promise((finish) => setTimeout(finish, 250));
    } catch (error) {
      manifest.failures.push({ url: item.image, error: String(error.message || error) });
    }
  }
  const cachedUrls = new Set(manifest.assets.map((asset) => asset.url));
  if (catalog.some((item) => !cachedUrls.has(item.image))) {
    throw new Error(
      "Refresh rejected: ticket artwork is missing or invalid. Previous prize dataset retained.",
    );
  }
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf8");

  await writeFile(
    snapshotPath,
    JSON.stringify({ sourceUpdatedAt: new Date().toISOString(), prizes, catalog }, null, 2),
    "utf8",
  );
  await import(`./build-data.mjs?updated=${Date.now()}`);
  console.log(`OLG snapshot refreshed: ${prizes.length} games.`);
} finally {
  await browser.close();
}
