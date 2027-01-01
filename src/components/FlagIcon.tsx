import { useState } from "react";

const CODE_ALIASES: Record<string, string> = {
  uk: "gb",
  en: "gb",
};

/**
 * Resolves Komari `node.region` (flag emoji like "🇯🇵" or ISO code like "JP")
 * to a lowercase ISO 3166-1 alpha-2 code for local `flag-icons` SVGs.
 */
export function resolveRegionCode(region?: string): string | null {
  if (!region) return null;
  const trimmed = region.trim();
  if (!trimmed) return null;

  // Decode Unicode regional indicator pair (e.g. 🇯🇵 -> "jp").
  const points = Array.from(trimmed).map((ch) => ch.codePointAt(0) ?? 0);
  if (
    points.length >= 2 &&
    points[0] >= 0x1f1e6 &&
    points[0] <= 0x1f1ff &&
    points[1] >= 0x1f1e6 &&
    points[1] <= 0x1f1ff
  ) {
    const code =
      String.fromCharCode(points[0] - 0x1f1e6 + 97) +
      String.fromCharCode(points[1] - 0x1f1e6 + 97);
    return CODE_ALIASES[code] ?? code;
  }

  // Handle direct 2-letter ISO code (e.g. "JP", "hk", "US").
  if (/^[A-Za-z]{2}$/.test(trimmed)) {
    const lower = trimmed.toLowerCase();
    return CODE_ALIASES[lower] ?? lower;
  }

  // Handle subdivision/special tags like "GB-ENG" if present.
  if (/^[A-Za-z]{2}-[A-Za-z]{2,3}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  return null;
}

interface FlagIconProps {
  region?: string;
  size?: "sm" | "md" | "lg";
}

export function FlagIcon({ region, size = "md" }: FlagIconProps) {
  const [failedCode, setFailedCode] = useState<string | null>(null);
  const code = resolveRegionCode(region);

  if (!region) return null;

  if (!code || failedCode === code) {
    return (
      <span className="sh-flag-fallback" aria-hidden="true">
        {region}
      </span>
    );
  }

  const dims =
    size === "sm"
      ? { width: 18, height: 13.5 }
      : size === "lg"
        ? { width: 26, height: 19.5 }
        : { width: 20, height: 15 };

  return (
    <img
      src={`./ba/flags/${code}.svg`}
      alt={code.toUpperCase()}
      width={dims.width}
      height={dims.height}
      className={`sh-flag-icon sh-flag-icon--${size}`}
      loading="lazy"
      decoding="async"
      onError={() => setFailedCode(code)}
    />
  );
}
