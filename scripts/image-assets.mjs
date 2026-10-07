import sharp from "sharp";
import { readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

export async function validateImage(bytes) {
  if (!bytes.length || bytes.length > 2_000_000) throw new Error("Invalid image size");
  const metadata = await sharp(bytes, { limitInputPixels: 20_000_000 }).metadata();
  const types = { webp: "image/webp", jpeg: "image/jpeg", png: "image/png" };
  if (!types[metadata.format] || !metadata.width || !metadata.height)
    throw new Error("Unsupported image");
  await sharp(bytes, { limitInputPixels: 20_000_000, failOn: "warning" }).raw().toBuffer();
  return {
    extension: metadata.format === "jpeg" ? ".jpg" : `.${metadata.format}`,
    contentType: types[metadata.format],
  };
}

export async function normalizeAssets(manifest, directory) {
  const assets = [];
  for (const asset of manifest.assets) {
    const original = resolve(directory, basename(asset.path));
    const bytes = await readFile(original);
    const format = await validateImage(bytes);
    const path = resolve(directory, `${asset.id}${format.extension}`);
    if (path !== original) await writeFile(path, bytes);
    assets.push({ ...asset, path, contentType: format.contentType });
  }
  return { ...manifest, assets };
}
