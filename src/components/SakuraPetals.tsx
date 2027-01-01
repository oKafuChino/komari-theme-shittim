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

const PETAL_COLORS_LIGHT: [string, string][] = [
  ["#fff0f5", "#ffabc6"],
  ["#ffe6ee", "#ff99bc"],
  ["#fff7fa", "#ffb8d0"],
  ["#ffebf2", "#f5a0bf"],
];

const PETAL_COLORS_DARK: [string, string][] = [
  ["#ffffff", "#e2c8ff"],
  ["#fff0f7", "#f2b8d4"],
  ["#eef5ff", "#b8d6ff"],
  ["#f5eeff", "#d4bdf7"],
];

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

function drawPetal(ctx: CanvasRenderingContext2D, p: Petal, dark: boolean) {
  const palette = dark ? PETAL_COLORS_DARK : PETAL_COLORS_LIGHT;
  const [inner, outer] = palette[p.colorIndex % palette.length];
  const s = p.size;
  const flip = Math.cos(p.flipPhase);
  const scaleY = 0.32 + 0.68 * Math.abs(flip);

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.scale(1, scaleY);
  ctx.globalAlpha = p.opacity;

  const grad = ctx.createRadialGradient(0, s * 0.15, s * 0.08, 0, 0, s);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;

  // Classic notched sakura petal silhouette.
  ctx.beginPath();
  ctx.moveTo(0, s * 0.65);
  ctx.bezierCurveTo(-s * 0.78, s * 0.35, -s * 0.72, -s * 0.55, -s * 0.16, -s * 0.78);
  ctx.quadraticCurveTo(0, -s * 0.5, s * 0.16, -s * 0.78);
  ctx.bezierCurveTo(s * 0.72, -s * 0.55, s * 0.78, s * 0.35, 0, s * 0.65);
  ctx.closePath();
  ctx.fill();

  // Subtle rim highlight so petals stay crisp against pale sky tones.
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.restore();
}

interface SakuraPetalsProps {
  enabled: boolean;
  density?: SakuraDensity;
  dark?: boolean;
}

const DENSITY_CONFIG: Record<SakuraDensity, { divisor: number; min: number; max: number }> = {
  light: { divisor: 52000, min: 10, max: 24 },
  medium: { divisor: 28000, min: 20, max: 48 },
  dense: { divisor: 16000, min: 34, max: 82 },
};

export function SakuraPetals({ enabled, density = "medium", dark = false }: SakuraPetalsProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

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
    let running = false;
    let lastTime = performance.now();

    const targetCount = () => {
      const cfg = DENSITY_CONFIG[density] ?? DENSITY_CONFIG.medium;
      const base = Math.round((width * height) / cfg.divisor);
      const isMobile = width < 768;
      const isLowSpec = (navigator.hardwareConcurrency ?? 4) <= 4;
      const scale = isMobile ? 0.45 : isLowSpec ? 0.65 : 1;
      const minCount = isMobile || isLowSpec ? Math.min(8, cfg.min) : cfg.min;
      return Math.max(minCount, Math.min(cfg.max, Math.round(base * scale)));
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    let petals: Petal[] = Array.from({ length: targetCount() }, () =>
      createPetal(width, height, true),
    );

    const onResize = () => {
      resize();
      const desired = targetCount();
      if (petals.length < desired) {
        while (petals.length < desired) {
          petals.push(createPetal(width, height, true));
        }
      } else if (petals.length > desired) {
        petals = petals.slice(0, desired);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      running = false;
    };

    const tick = (now: number) => {
      if (document.hidden || reducedMotion.matches) {
        stopLoop();
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.swayPhase += p.swaySpeed * dt;
        p.flipPhase += p.flipSpeed * dt;
        p.rotation += p.spin * dt;
        p.x += (p.speedX + Math.sin(p.swayPhase) * p.swayAmp) * dt;
        p.y += p.speedY * dt;

        if (p.y > height + p.size * 2 || p.x > width + 80) {
          petals[i] = createPetal(width, height, false);
        }
        drawPetal(ctx, petals[i], dark);
      }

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

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibilityChange);
    reducedMotion.addEventListener("change", onMotionChange);
    startLoop();

    return () => {
      stopLoop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotion.removeEventListener("change", onMotionChange);
      ctx.clearRect(0, 0, width, height);
    };
  }, [enabled, density, dark]);

  if (!enabled) return null;

  return <canvas ref={canvasRef} className="sh-sakura-canvas" aria-hidden="true" />;
}
