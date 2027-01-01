import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";

const root = process.cwd();
const manifestPath = path.join(root, "komari-theme.json");
const distDir = path.join(root, "dist");
const releaseDir = path.join(root, "release");

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const shortSlug = String(manifest.short).toLowerCase();
const version = String(manifest.version || "0.0.0");
const zipName = `komari-theme-${shortSlug}-v${version}.zip`;
const zipPath = path.join(releaseDir, zipName);

function addDirectoryToZip(zip, sourceDir, targetPrefix) {
  const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(sourceDir, entry.name);
    const zipEntryPath = `${targetPrefix}/${entry.name}`;
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, fullPath, zipEntryPath);
    } else if (entry.isFile()) {
      zip.file(zipEntryPath, fs.readFileSync(fullPath));
    }
  }
}

const zip = new JSZip();
zip.file("komari-theme.json", fs.readFileSync(manifestPath));

if (
  typeof manifest.preview === "string" &&
  manifest.preview.trim() !== "" &&
  !/^https?:\/\//i.test(manifest.preview)
) {
  const previewPath = path.join(root, manifest.preview);
  if (fs.existsSync(previewPath)) {
    const normalizedPreview = manifest.preview.replace(/\\/g, "/").replace(/^\.?\//, "");
    zip.file(normalizedPreview, fs.readFileSync(previewPath));
  }
}

if (!fs.existsSync(distDir)) {
  console.error("dist/ directory not found. Run `npm run build` first.");
  process.exit(1);
}
addDirectoryToZip(zip, distDir, "dist");

fs.mkdirSync(releaseDir, { recursive: true });
const buffer = await zip.generateAsync({
  type: "nodebuffer",
  compression: "DEFLATE",
  compressionOptions: { level: 9 },
});

fs.writeFileSync(zipPath, buffer);

const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
fs.writeFileSync(`${zipPath}.sha256`, `${sha256}  ${zipName}\n`, "utf8");

console.log(`Created: ${path.relative(root, zipPath)} (${buffer.length} bytes)`);
console.log(`SHA-256: ${sha256}`);
