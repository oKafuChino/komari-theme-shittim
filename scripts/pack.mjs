import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";

const root = process.cwd();
const manifestPath = path.join(root, "komari-theme.json");
const distDir = path.join(root, "dist");
const releaseDir = path.join(root, "release");

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const rawShort = typeof manifest.short === "string" ? manifest.short.trim() : "";
if (!/^[A-Za-z0-9_-]+$/.test(rawShort) || rawShort.toLowerCase() === "default") {
  console.error(`Invalid manifest.short: "${rawShort}".`);
  process.exit(1);
}
const rawVersion = typeof manifest.version === "string" ? manifest.version.trim() : "0.0.0";
if (!/^[0-9A-Za-z._+-]+$/.test(rawVersion) || rawVersion.includes("..")) {
  console.error(`Invalid manifest.version: "${rawVersion}".`);
  process.exit(1);
}

const shortSlug = rawShort.toLowerCase();
const version = rawVersion;
const zipName = `komari-theme-${shortSlug}-v${version}.zip`;
const resolvedReleaseDir = path.resolve(releaseDir);
const zipPath = path.resolve(resolvedReleaseDir, zipName);
const relZip = path.relative(resolvedReleaseDir, zipPath);
if (relZip.startsWith("..") || path.isAbsolute(relZip)) {
  console.error(`Refusing to write archive outside release/: "${zipName}".`);
  process.exit(1);
}

function resolveInsideRoot(relativeEntry) {
  if (typeof relativeEntry !== "string" || !relativeEntry.trim()) return null;
  if (path.isAbsolute(relativeEntry)) return null;
  const resolvedRoot = path.resolve(root);
  const candidate = path.resolve(resolvedRoot, relativeEntry);
  const rel = path.relative(resolvedRoot, candidate);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return { candidate, normalized: rel.replace(/\\/g, "/") };
}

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
  const resolved = resolveInsideRoot(manifest.preview.trim());
  if (!resolved) {
    console.error(`Invalid preview path (must stay inside repository root): "${manifest.preview}".`);
    process.exit(1);
  }
  if (fs.existsSync(resolved.candidate)) {
    const stat = fs.lstatSync(resolved.candidate);
    if (!stat.isFile()) {
      console.error(`Preview path must be a regular file: "${manifest.preview}".`);
      process.exit(1);
    }
    zip.file(resolved.normalized, fs.readFileSync(resolved.candidate));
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
