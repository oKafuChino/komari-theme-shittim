import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { BgPosition, BgType } from "@/types/komari";

const VIDEO_EXT_RE = /\.(mp4|webm|ogg|ogv|mov|m4v)$/i;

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
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (lower.startsWith("data:image/") || lower.startsWith("data:video/")) {
    return trimmed;
  }

  if (
    trimmed.startsWith("/") ||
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
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaKey = `${kind}:${url}`;
  const isLoaded = loadedKey === mediaKey;

  useEffect(() => {
    if (kind !== "video") return;
    const video = videoRef.current;
    if (!video) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const syncPlayback = () => {
      if (document.hidden || reducedMotion.matches) {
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
    reducedMotion.addEventListener("change", syncPlayback);

    return () => {
      document.removeEventListener("visibilitychange", syncPlayback);
      reducedMotion.removeEventListener("change", syncPlayback);
    };
  }, [kind, url]);

  const safeBlur = clampBgNumber(blur, 0, 24, 0);
  const overlayAlpha = clampBgNumber(overlayOpacity, 0, 85, 18) / 100;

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
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          style={mediaStyle}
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
      <div className="sh-custom-bg__scrim" style={{ opacity: overlayAlpha }} />
    </div>
  );
}
