import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("failed ticket displays a fallback and retry can restore the image", async () => {
  const code = await readFile(new URL("../dist/image-fallback.js", import.meta.url), "utf8").catch(
    () => "",
  );
  const context = vm.createContext({});
  vm.runInContext(code, context);
  assert.equal(typeof context.wireTicketImages, "function", "fallback handler is available");
  const image = new EventTarget();
  Object.assign(image, {
    hidden: false,
    complete: false,
    naturalWidth: 0,
    src: "ticket.webp",
    loading: "lazy",
  });
  const retry = new EventTarget();
  const fallback = { hidden: true, querySelector: () => retry };
  image.closest = () => ({ querySelector: () => fallback });
  context.wireTicketImages({ querySelectorAll: () => [image] });
  image.dispatchEvent(new Event("error"));
  assert.equal(image.hidden, true);
  assert.equal(fallback.hidden, false);
  retry.dispatchEvent(new Event("click"));
  assert.equal(image.loading, "eager");
  image.naturalWidth = 180;
  image.dispatchEvent(new Event("load"));
  assert.equal(image.hidden, false);
  assert.equal(fallback.hidden, true);
});
