import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const moduleUrl = new URL("../scripts/image-assets.mjs", import.meta.url);
// These tests catch accepting HTML/truncated artwork and trusting misleading filenames.
test("valid WebP artwork is identified from bytes, not its jpg filename", async () => {
  const helpers = await import(moduleUrl).catch(() => ({}));
  assert.equal(typeof helpers.validateImage, "function", "image validation is available");
  const bytes = await readFile(
    new URL("../dist/assets/tickets/15a758406c96a269.jpg", import.meta.url),
  );
  const result = await helpers.validateImage(bytes);
  assert.equal(result.extension, ".webp");
  assert.equal(result.contentType, "image/webp");
});

test("invalid or truncated downloads are rejected before caching", async () => {
  const helpers = await import(moduleUrl).catch(() => ({}));
  assert.equal(typeof helpers.validateImage, "function", "image validation is available");
  await assert.rejects(() => helpers.validateImage(Buffer.from("<html>error</html>")));
  const bytes = await readFile(
    new URL("../dist/assets/tickets/15a758406c96a269.jpg", import.meta.url),
  );
  await assert.rejects(() => helpers.validateImage(bytes.subarray(0, 24)));
});
