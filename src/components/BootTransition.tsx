import { useEffect, useRef } from "react";

interface BootTransitionProps {
  mode: "arona" | "plana" | null;
  onDone: () => void;
}

interface BAMotionAPI {
  play: (
    ctx: CanvasRenderingContext2D,
    id: "arona" | "plana" | "sweep",
    opts?: {
      fit?: "contain" | "cover";
      speed?: number;
      onCovered?: () => void | Promise<void>;
    },
  ) => { cancel: () => void; finished: Promise<void> };
  prefersReducedMotion?: () => boolean;
}

const CURTAIN_HOLD_MS = 1400;
const PLAYBACK_SPEED = 0.68;

export function BootTransition({ mode, onDone }: BootTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!mode) return;
    const canvas = canvasRef.current;
    const api = (window as unknown as { BAMotion?: BAMotionAPI }).BAMotion;
    if (!canvas || !api) {
      onDoneRef.current();
      return;
    }

    if (api.prefersReducedMotion?.()) {
      onDoneRef.current();
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    };
    resize();

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      onDoneRef.current();
      return;
    }

    let finished = false;
    let holdTimer: number | undefined;

    const completeOnce = () => {
      if (finished) return;
      finished = true;
      if (holdTimer !== undefined) window.clearTimeout(holdTimer);
      onDoneRef.current();
    };

    const anim = api.play(ctx, mode, {
      fit: "cover",
      speed: PLAYBACK_SPEED,
      onCovered: () =>
        new Promise<void>((resolve) => {
          holdTimer = window.setTimeout(resolve, CURTAIN_HOLD_MS);
        }),
    });

    cancelRef.current = () => {
      if (holdTimer !== undefined) window.clearTimeout(holdTimer);
      anim.cancel();
      completeOnce();
    };

    anim.finished
      .catch(() => undefined)
      .finally(() => {
        completeOnce();
      });

    window.addEventListener("resize", resize);
    return () => {
      finished = true;
      if (holdTimer !== undefined) window.clearTimeout(holdTimer);
      window.removeEventListener("resize", resize);
      anim.cancel();
      cancelRef.current = null;
    };
  }, [mode]);

  if (!mode) return null;

  return (
    <div className="sh-boot-overlay" role="presentation">
      <canvas ref={canvasRef} className="sh-boot-canvas" />
      <button
        type="button"
        className="ba-button ba-button--white ba-button--sm sh-boot-skip"
        onClick={() => cancelRef.current?.()}
      >
        跳过转场
      </button>
    </div>
  );
}
