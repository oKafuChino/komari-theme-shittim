import { useEffect, useRef, useState } from "react";

interface BootTransitionProps {
  mode: "arona" | "plana" | null;
  isInitialBoot?: boolean;
  ready?: boolean;
  onDone: () => void;
}

interface BAMotionAPI {
  play: (
    ctx: CanvasRenderingContext2D,
    id: "arona" | "plana" | "sweep",
    opts?: {
      fit?: "contain" | "cover";
      speed?: number;
      loading?: boolean;
      onCovered?: () => void | Promise<void>;
    },
  ) => { cancel: () => void; finished: Promise<void> };
  prefersReducedMotion?: () => boolean;
}

const REPLAY_HOLD_MS = 1000;
const MOTION_SCRIPT_WAIT_MS = 1500;
const BOOT_READY_TIMEOUT_MS = 4000;
const PLAYBACK_SPEED = 0.68;

function withTimeout(promise: Promise<void>, ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    promise.finally(() => {
      window.clearTimeout(timer);
      resolve();
    });
  });
}

function waitForWindowLoad(): Promise<void> {
  if (typeof window === "undefined" || document.readyState === "complete") {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    window.addEventListener("load", () => resolve(), { once: true });
  });
}

function waitForFonts(): Promise<void> {
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (!fonts?.ready) return Promise.resolve();
  return fonts.ready.then(
    () => undefined,
    () => undefined,
  );
}

function waitForBAMotion(): Promise<BAMotionAPI | null> {
  const win = window as unknown as { BAMotion?: BAMotionAPI };
  if (win.BAMotion) return Promise.resolve(win.BAMotion);

  return new Promise<BAMotionAPI | null>((resolve) => {
    const start = Date.now();
    const poll = window.setInterval(() => {
      if (win.BAMotion) {
        window.clearInterval(poll);
        resolve(win.BAMotion);
      } else if (Date.now() - start >= MOTION_SCRIPT_WAIT_MS) {
        window.clearInterval(poll);
        resolve(null);
      }
    }, 30);
  });
}

export function BootTransition({
  mode,
  isInitialBoot = false,
  ready = true,
  onDone,
}: BootTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const readyRef = useRef(ready);
  readyRef.current = ready;
  const resolveReadyRef = useRef<(() => void) | null>(null);

  const [showBackdrop, setShowBackdrop] = useState(isInitialBoot);

  useEffect(() => {
    if (ready && resolveReadyRef.current) {
      resolveReadyRef.current();
      resolveReadyRef.current = null;
    }
  }, [ready]);

  useEffect(() => {
    if (!mode) {
      setShowBackdrop(false);
      return;
    }

    setShowBackdrop(isInitialBoot);
    // Remove the pre-paint CSS curtain now that React's overlay owns the viewport.
    delete document.documentElement.dataset.shBootPending;

    const canvas = canvasRef.current;
    if (!canvas) {
      onDoneRef.current();
      return;
    }

    let disposed = false;
    let finished = false;
    let holdTimer: number | undefined;
    let animHandle: { cancel: () => void; finished: Promise<void> } | null = null;
    let removeResize: (() => void) | undefined;

    const completeOnce = () => {
      if (finished) return;
      finished = true;
      if (holdTimer !== undefined) window.clearTimeout(holdTimer);
      resolveReadyRef.current = null;
      setShowBackdrop(false);
      onDoneRef.current();
    };

    const startPlayback = async () => {
      const api = await waitForBAMotion();
      if (disposed) return;
      if (!api || api.prefersReducedMotion?.()) {
        completeOnce();
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const resize = () => {
        canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
        canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      };
      resize();
      window.addEventListener("resize", resize);
      removeResize = () => window.removeEventListener("resize", resize);

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        completeOnce();
        return;
      }

      animHandle = api.play(ctx, mode, {
        fit: "cover",
        speed: PLAYBACK_SPEED,
        loading: false,
        onCovered: () => {
          // Canvas is now 100% opaque; drop the pre-cover backdrop so reveal exposes the page.
          if (!disposed) setShowBackdrop(false);

          if (!isInitialBoot) {
            return new Promise<void>((resolve) => {
              holdTimer = window.setTimeout(resolve, REPLAY_HOLD_MS);
            });
          }

          const appReadyPromise = readyRef.current
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                resolveReadyRef.current = resolve;
              });

          return withTimeout(
            Promise.all([
              waitForWindowLoad(),
              waitForFonts(),
              appReadyPromise,
            ]).then(() => undefined),
            BOOT_READY_TIMEOUT_MS,
          );
        },
      });

      animHandle.finished
        .catch(() => undefined)
        .finally(() => {
          completeOnce();
        });
    };

    void startPlayback();

    return () => {
      disposed = true;
      finished = true;
      if (holdTimer !== undefined) window.clearTimeout(holdTimer);
      resolveReadyRef.current = null;
      removeResize?.();
      animHandle?.cancel();
    };
  }, [mode, isInitialBoot]);

  if (!mode) return null;

  const backdropClass = showBackdrop
    ? mode === "plana"
      ? "sh-boot-overlay--plana-backdrop"
      : "sh-boot-overlay--arona-backdrop"
    : "";

  return (
    <div className={`sh-boot-overlay ${backdropClass}`} role="presentation">
      <canvas ref={canvasRef} className="sh-boot-canvas" />
    </div>
  );
}
