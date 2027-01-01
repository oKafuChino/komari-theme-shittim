import { useEffect, useRef } from "react";
import type { SakuraDensity } from "@/types/komari";

interface Petal {
  x: number;
  y: number;
  size: number;
  speedX: number;
  speedY: number;
  rotation: number;
  spin: number;
  swayPhase: number;
  swaySpeed: number;
  swayAmp: number;
  flipPhase: number;
  flipSpeed: number;
  opacity: number;
  colorIndex: number;
}

const PETAL_COLORS_LIGHT: readonly [string, string][] = [
  ["#fff0f5", "#ffabc6"],
  ["#ffe6ee", "#ff99bc"],
  ["#fff7fa", "#ffb8d0"],
  ["#ffebf2", "#f5a0bf"],
];

const PETAL_COLORS_DARK: readonly [string, string][] = [
  ["#ffffff", "#e2c8ff"],
  ["#fff0f7", "#f2b8d4"],
  ["#eef5ff", "#b8d6ff"],
  ["#f5eeff", "#d4bdf7"],
];

const SPRITE_BASE_RADIUS = 18;

/**
 * Pre-renders each sakura petal color into an offscreen bitmap once so the
 * animation loop only executes fast GPU-friendly drawImage blits with zero
 * per-frame radial gradient or Bezier allocations.
 */
function buildPetalSprites(
  palette: readonly [string, string][],
  dpr: number,
): HTMLCanvasElement[] {
  const dim = Math.ceil(SPRITE_BASE_RADIUS * 2.4 * dpr);
  const half = dim / 2;

  return palette.map(([inner, outer]) => {
    const off = document.createElement("canvas");
    off.width = dim;
    off.height = dim;
    const octx = off.getContext("2d");
    if (!octx) return off;

    octx.setTransform(dpr, 0, 0, dpr, half, half);
    const s = SPRITE_BASE_RADIUS;
    const grad = octx.createRadialGradient(0, s * 0.15, s * 0.08, 0, 0, s);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    octx.fillStyle = grad;

    octx.beginPath();
    octx.moveTo(0, s * 0.65);
    octx.bezierCurveTo(-s * 0.78, s * 0.35, -s * 0.72, -s * 0.55, -s * 0.16, -s * 0.78);
    octx.quadraticCurveTo(0, -s * 0.5, s * 0.16, -s * 0.78);
    octx.bezierCurveTo(s * 0.72, -s * 0.55, s * 0.78, s * 0.35, 0, s * 0.65);
    octx.closePath();
    octx.fill();

    octx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    octx.lineWidth = 0.9;
    octx.stroke();

    return off;
  });
}

function createPetal(width: number, height: number, scatterY: boolean): Petal {
  const size = 7.5 + Math.random() * 9.5;
  return {
    x: Math.random() * (width + 120) - 60,
    y: scatterY ? Math.random() * height : -size * 2 - Math.random() * 40,
    size,
    speedX: 16 + Math.random() * 26,
    speedY: 22 + Math.random() * 34,
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 1.4,
    swayPhase: Math.random() * Math.PI * 2,
    swaySpeed: 0.7 + Math.random() * 1.1,
    swayAmp: 12 + Math.random() * 22,
    flipPhase: Math.random() * Math.PI * 2,
    flipSpeed: 1.1 + Math.random() * 1.5,
    opacity: 0.68 + Math.random() * 0.28,
    colorIndex: Math.floor(Math.random() * 4),
  };
}

interface SakuraPetalsProps {
  enabled: boolean;
  density?: SakuraDensity;
  dark?: boolean;
}

const DENSITY_CONFIG: Record<SakuraDensity, { divisor: number; min: number; max: number }> = {
  light: { divisor: 56000, min: 9, max: 22 },
  medium: { divisor: 32000, min: 16, max: 40 },
  dense: { divisor: 19000, min: 28, max: 66 },
};

function releaseSprites(sprites: HTMLCanvasElement[]) {
  for (const sprite of sprites) {
    sprite.width = 0;
    sprite.height = 0;
  }
}

export function SakuraPetals({ enabled, density = "medium", dark = false }: SakuraPetalsProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const darkRef = useRef(dark);
  darkRef.current = dark;

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let resizeRafId = 0;
    let running = false;
    let lastTime = performance.now();

    let lightSprites = buildPetalSprites(PETAL_COLORS_LIGHT, dpr);
    let darkSprites = buildPetalSprites(PETAL_COLORS_DARK, dpr);

    const targetCount = () => {
      const cfg = DENSITY_CONFIG[density] ?? DENSITY_CONFIG.medium;
      const base = Math.round((width * height) / cfg.divisor);
      const isMobile = width < 768;
      const isHiDpi = dpr > 1.5;
      const isLowSpec = (navigator.hardwareConcurrency ?? 4) <= 4;
      const scale =
        (isMobile ? 0.45 : isLowSpec ? 0.65 : 1) * (isHiDpi ? 0.82 : 1);
      const minCount = isMobile || isLowSpec ? Math.min(8, cfg.min) : cfg.min;
      return Math.max(minCount, Math.min(cfg.max, Math.round(base * scale)));
    };

    const resize = () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      const dprChanged = nextDpr !== dpr;
      width = nextW;
      height = nextH;
      dpr = nextDpr;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (dprChanged) {
        releaseSprites(lightSprites);
        releaseSprites(darkSprites);
        lightSprites = buildPetalSprites(PETAL_COLORS_LIGHT, dpr);
        darkSprites = buildPetalSprites(PETAL_COLORS_DARK, dpr);
      }
    };

    resize();
    let petals: Petal[] = Array.from({ length: targetCount() }, () =>
      createPetal(width, height, true),
    );

    const onResize = () => {
      if (resizeRafId) return;
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = 0;
        resize();
        const desired = targetCount();
        if (petals.length < desired) {
          while (petals.length < desired) {
            petals.push(createPetal(width, height, true));
          }
        } else if (petals.length > desired) {
          petals = petals.slice(0, desired);
        }
      });
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      running = false;
    };

    const drawSizeFactor = 2.4;

    const tick = (now: number) => {
      if (document.hidden || reducedMotion.matches) {
        stopLoop();
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const sprites = darkRef.current ? darkSprites : lightSprites;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < petals.length; i++) {
        let p = petals[i];
        p.swayPhase += p.swaySpeed * dt;
        p.flipPhase += p.flipSpeed * dt;
        p.rotation += p.spin * dt;
        p.x += (p.speedX + Math.sin(p.swayPhase) * p.swayAmp) * dt;
        p.y += p.speedY * dt;

        if (p.y > height + p.size * 2 || p.x > width + 80) {
          p = createPetal(width, height, false);
          petals[i] = p;
        }

        const sprite = sprites[p.colorIndex % sprites.length];
        const drawDim = p.size * drawSizeFactor;
        const half = drawDim / 2;
        const flip = Math.cos(p.flipPhase);
        const scaleY = 0.32 + 0.68 * Math.abs(flip);
        const cos = Math.cos(p.rotation);
        const sin = Math.sin(p.rotation);

        ctx.setTransform(
          cos * dpr,
          sin * dpr,
          -sin * scaleY * dpr,
          cos * scaleY * dpr,
          p.x * dpr,
          p.y * dpr,
        );
        ctx.globalAlpha = p.opacity;
        ctx.drawImage(sprite, -half, -half, drawDim, drawDim);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (running || document.hidden || reducedMotion.matches) return;
      running = true;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const onMotionChange = () => {
      if (reducedMotion.matches) {
        stopLoop();
        ctx.clearRect(0, 0, width, height);
      } else {
        startLoop();
      }
    };

    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    reducedMotion.addEventListener("change", onMotionChange);
    startLoop();

    return () => {
      stopLoop();
      if (resizeRafId) {
        window.cancelAnimationFrame(resizeRafId);
      }
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotion.removeEventListener("change", onMotionChange);
      ctx.clearRect(0, 0, width, height);
      releaseSprites(lightSprites);
      releaseSprites(darkSprites);
    };
  }, [enabled, density]);

  if (!enabled) return null;

  return <canvas ref={canvasRef} className="sh-sakura-canvas" aria-hidden="true" />;
}
