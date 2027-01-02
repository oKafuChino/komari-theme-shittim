import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { BgPosition, BgType } from "@/types/komari";

const VIDEO_EXT_RE = /\.(mp4|webm|ogg|ogv|mov|m4v)$/i;
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
const SAFE_DATA_URI_RE =
  /^data:(?:image\/(?:png|jpe?g|webp|gif|avif|bmp|x-icon|svg\+xml)|video\/(?:mp4|webm|ogg));(?:charset=[^;,]+;)?(?:base64,|,)/i;

const POSITION_MAP: Record<BgPosition, string> = {
  center: "center center",
  top: "center top",
  bottom: "center bottom",
  left: "left center",
  right: "right center",
};

export function clampBgNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeBgUrl(raw?: string): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return null;

  if (SAFE_DATA_URI_RE.test(trimmed)) {
    return trimmed;
  }

  // Allow explicit same-origin paths, but reject protocol-relative URLs (//host/path).
  if (
    (trimmed.startsWith("/") && !trimmed.startsWith("//")) ||
    trimmed.startsWith("./") ||
    trimmed.startsWith("../")
  ) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    // Reject malformed URLs or unsupported schemes.
  }

  return null;
}

export function detectBgMediaKind(url: string, bgType: BgType): "image" | "video" {
  if (bgType === "image" || bgType === "video") return bgType;
  const lower = url.toLowerCase();
  if (lower.startsWith("data:video/")) return "video";
  if (lower.startsWith("data:image/")) return "image";

  const clean = url.split(/[?#]/, 1)[0];
  return VIDEO_EXT_RE.test(clean) ? "video" : "image";
}

interface CustomBackgroundProps {
  url: string;
  kind: "image" | "video";
  overlayOpacity: number;
  blur: number;
  position: BgPosition;
  onError: () => void;
}

export function CustomBackground({
  url,
  kind,
  overlayOpacity,
  blur,
  position,
  onError,
}: CustomBackgroundProps) {
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaKey = `${kind}:${url}`;
  const isLoaded = loadedKey === mediaKey;

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setPrefersReduced(e.matches);
    reducedMotion.addEventListener("change", onChange);
    return () => reducedMotion.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (kind !== "video") return;
    const video = videoRef.current;
    if (!video) return;

    const syncPlayback = () => {
      if (document.hidden || prefersReduced) {
        video.pause();
      } else {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => undefined);
        }
      }
    };

    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);

    return () => {
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, [kind, url, prefersReduced]);

  const safeBlur = clampBgNumber(blur, 0, 24, 0);
  const configuredAlpha = clampBgNumber(overlayOpacity, 0, 85, 18) / 100;
  // Ensure comfortable readability scrim floors in both light & dark modes while honoring higher admin overrides.
  const lightScrimAlpha = Math.max(0.42, configuredAlpha);
  const darkScrimAlpha = Math.max(0.56, configuredAlpha);
  const scrimStyle = {
    "--sh-scrim-light-alpha": lightScrimAlpha.toFixed(2),
    "--sh-scrim-dark-alpha": darkScrimAlpha.toFixed(2),
  } as CSSProperties;

  const mediaStyle: CSSProperties = {
    objectPosition: POSITION_MAP[position] ?? "center center",
    ...(safeBlur > 0
      ? {
          filter: `blur(${safeBlur}px)`,
          transform: `scale(${(1 + Math.min(0.12, safeBlur * 0.006)).toFixed(3)})`,
        }
      : undefined),
  };

  return (
    <div className="sh-custom-bg" aria-hidden="true">
      {kind === "video" ? (
        <video
          key={mediaKey}
          ref={videoRef}
          className={`sh-custom-bg__media ${isLoaded ? "is-loaded" : ""}`}
          src={url}
          autoPlay={!prefersReduced}
          loop
          muted
          playsInline
          disablePictureInPicture
          disableRemotePlayback
          preload={prefersReduced ? "metadata" : "auto"}
          style={mediaStyle}
          onLoadedMetadata={() => setLoadedKey(mediaKey)}
          onLoadedData={() => setLoadedKey(mediaKey)}
          onCanPlay={() => setLoadedKey(mediaKey)}
          onError={onError}
        />
      ) : (
        <img
          key={mediaKey}
          className={`sh-custom-bg__media ${isLoaded ? "is-loaded" : ""}`}
          src={url}
          alt=""
          decoding="async"
          draggable={false}
          style={mediaStyle}
          onLoad={() => setLoadedKey(mediaKey)}
          onError={onError}
        />
      )}
      <div className="sh-custom-bg__scrim" style={scrimStyle} />
    </div>
  );
}
