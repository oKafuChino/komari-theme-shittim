import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const manifestPath = path.join(root, "komari-theme.json");
const packagePath = path.join(root, "package.json");
const distIndexPath = path.join(root, "dist", "index.html");

const errors = [];

function fail(message) {
  errors.push(message);
}

function isNonEmptyLocalizedOrString(value) {
  if (typeof value === "string") return value.trim().length > 0;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.values(value).some((v) => typeof v === "string" && v.trim().length > 0);
  }
  return false;
}

if (!fs.existsSync(manifestPath)) {
  fail("Missing komari-theme.json at repository root.");
} else {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (err) {
    fail(`Invalid JSON in komari-theme.json: ${err.message}`);
  }

  if (manifest) {
    if (!isNonEmptyLocalizedOrString(manifest.name)) {
      fail('Field "name" must be a non-empty string or localized object.');
    }

    if (typeof manifest.short !== "string" || !/^[A-Za-z0-9_-]+$/.test(manifest.short)) {
      fail('Field "short" must contain only letters, digits, underscores, or hyphens.');
    } else if (manifest.short.toLowerCase() === "default") {
      fail('Field "short" cannot be the reserved name "default".');
    }

    if (fs.existsSync(packagePath)) {
      const pkg = JSON.parse(fs.readFileSync(packagePath, "utf8"));
      if (manifest.version && pkg.version && manifest.version !== pkg.version) {
        fail(
          `Version mismatch: komari-theme.json has "${manifest.version}", package.json has "${pkg.version}".`,
        );
      }
    }

    if (
      manifest.version !== undefined &&
      (typeof manifest.version !== "string" ||
        !/^[0-9A-Za-z._+-]+$/.test(manifest.version.trim()) ||
        manifest.version.includes(".."))
    ) {
      fail('Field "version" must be a valid version string without path segments.');
    }

    if (
      typeof manifest.preview === "string" &&
      manifest.preview.trim() !== "" &&
      !/^https?:\/\//i.test(manifest.preview)
    ) {
      const trimmedPreview = manifest.preview.trim();
      const resolvedRoot = path.resolve(root);
      const previewPath = path.resolve(resolvedRoot, trimmedPreview);
      const relPreview = path.relative(resolvedRoot, previewPath);
      if (
        path.isAbsolute(trimmedPreview) ||
        !relPreview ||
        relPreview.startsWith("..") ||
        path.isAbsolute(relPreview)
      ) {
        fail(`Local preview path "${manifest.preview}" must stay inside the repository root.`);
      } else if (!fs.existsSync(previewPath) || !fs.lstatSync(previewPath).isFile()) {
        fail(`Local preview file "${manifest.preview}" does not exist or is not a regular file.`);
      }
    }

    if (manifest.configuration !== undefined) {
      const cfg = manifest.configuration;
      const validTypes = new Set(["managed", "raw", "redirect"]);
      if (!cfg || typeof cfg !== "object" || !validTypes.has(cfg.type)) {
        fail('Field "configuration.type" must be "managed", "raw", or "redirect".');
      } else if (cfg.type === "managed") {
        if (!Array.isArray(cfg.data)) {
          fail('Field "configuration.data" must be an array when type is "managed".');
        } else {
          const validItemTypes = new Set(["title", "switch", "string", "number", "select"]);
          const seenKeys = new Set();
          for (const [index, item] of cfg.data.entries()) {
            if (!item || typeof item !== "object" || !validItemTypes.has(item.type)) {
              fail(`configuration.data[${index}].type is invalid.`);
              continue;
            }
            if (item.type !== "title") {
              if (typeof item.key !== "string" || !item.key.trim()) {
                fail(`configuration.data[${index}].key is required for type "${item.type}".`);
              } else {
                const key = item.key.trim();
                if (seenKeys.has(key)) {
                  fail(`configuration.data[${index}].key "${key}" is duplicated.`);
                }
                seenKeys.add(key);
              }
            }
            if (item.type === "select") {
              if (typeof item.options !== "string" || !item.options.trim()) {
                fail(
                  `configuration.data[${index}].options must be a comma-separated string for type "select".`,
                );
              } else if (item.default !== undefined) {
                const opts = item.options
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean);
                if (!opts.includes(String(item.default))) {
                  fail(
                    `configuration.data[${index}].default "${item.default}" is not in options "${item.options}".`,
                  );
                }
              }
            }
            if (
              item.type === "number" &&
              item.default !== undefined &&
              (typeof item.default !== "number" || !Number.isFinite(item.default))
            ) {
              fail(`configuration.data[${index}].default must be a finite number.`);
            }
          }
        }
      }
    }
  }
}

if (!fs.existsSync(distIndexPath)) {
  fail("Missing dist/index.html. Run `npm run build` first.");
}

if (errors.length > 0) {
  console.error("Komari theme validation failed:");
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log("Komari theme validation passed.");
