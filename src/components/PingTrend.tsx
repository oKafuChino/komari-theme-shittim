import { Fragment, memo, useEffect, useMemo, type PointerEvent } from "react";
import { Activity, WifiOff } from "lucide-react";
import type { NodePingData, PingSample, ThemeSettings } from "@/types/komari";
import { formatLatencySpaced, selectPingTasks, summarizePingWindow } from "@/utils/ping";

interface PingTrendProps {
  ping?: NodePingData;
  online: boolean;
  themeSettings?: ThemeSettings;
  privacyMode?: boolean;
  bars?: number;
}

type BarTone = "good" | "mid" | "warn" | "bad" | "empty";

const TONE_FILL: Record<BarTone, string> = {
  good: "#55c57a",
  mid: "#84cc3b",
  warn: "#f5a623",
  bad: "#e05a3a",
  empty: "var(--sh-ping-empty, #dde8f0)",
};

const TONE_ORDER: readonly BarTone[] = ["good", "mid", "warn", "bad", "empty"];

function latencyTone(ms: number): BarTone {
  if (!Number.isFinite(ms) || ms < 0) return "bad";
  if (ms < 80) return "good";
  if (ms < 160) return "mid";
  if (ms < 260) return "warn";
  return "bad";
}

function lossValueTone(loss: number): BarTone {
  if (!Number.isFinite(loss) || loss <= 0) return "good";
  if (loss < 5) return "mid";
  if (loss < 15) return "warn";
  return "bad";
}

function formatBarTime(ts: number): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function buildSlots(samples: PingSample[], count: number): (PingSample | null)[] {
  const recent = samples.slice(-count);
  const padCount = Math.max(0, count - recent.length);
  return [...Array<null>(padCount).fill(null), ...recent];
}

function formatLossNumber(loss: number): string {
  if (!Number.isFinite(loss) || loss <= 0) return "0.0";
  return loss.toFixed(1);
}

// Single rounded-rect subpath appended into a shared color path (1 <path> per color tone).
const SLOT_W = 8.5;
const SLOT_GAP = 2.5;
const SLOT_STEP = SLOT_W + SLOT_GAP;
const STRIP_H = 11;
const PILL_R = 2.2;

function roundedRectSubpath(x: number, w: number, h: number, r: number): string {
  const x1 = x.toFixed(1);
  const xr = (x + r).toFixed(1);
  const xwr = (x + w - r).toFixed(1);
  const xw = (x + w).toFixed(1);
  const hr = (h - r).toFixed(1);
  return `M${xr},0H${xwr}Q${xw},0 ${xw},${r}V${hr}Q${xw},${h} ${xwr},${h}H${xr}Q${x1},${h} ${x1},${hr}V${r}Q${x1},0 ${xr},0Z`;
}

// Shared zero-DOM-overhead singleton tooltip appended lazily to document.body only on hover.
let sharedTipEl: HTMLDivElement | null = null;
let sharedTipScrollBound = false;

function hideSharedPingTooltip() {
  if (sharedTipEl) {
    sharedTipEl.style.visibility = "hidden";
  }
}

function getSharedPingTooltip(): HTMLDivElement | null {
  if (typeof document === "undefined") return null;
  if (!sharedTipEl) {
    const el = document.createElement("div");
    el.className = "sh-ping-float-tooltip";
    el.setAttribute("role", "tooltip");
    el.style.visibility = "hidden";
    document.body.appendChild(el);
    sharedTipEl = el;
  }
  if (!sharedTipScrollBound) {
    sharedTipScrollBound = true;
    window.addEventListener("scroll", hideSharedPingTooltip, { passive: true, capture: true });
    window.addEventListener("blur", hideSharedPingTooltip, { passive: true });
  }
  return sharedTipEl;
}

const PingStripSvg = memo(function PingStripSvg({
  taskName,
  slots,
  bars,
  lossLabel,
}: {
  taskName: string;
  slots: (PingSample | null)[];
  bars: number;
  lossLabel: string;
}) {
  const viewW = bars * SLOT_STEP - SLOT_GAP;

  const mergedPaths = useMemo(() => {
    const buckets: Record<BarTone, string> = {
      good: "",
      mid: "",
      warn: "",
      bad: "",
      empty: "",
    };
    for (let i = 0; i < slots.length; i++) {
      const sample = slots[i];
      const tone: BarTone = sample ? latencyTone(sample.value) : "empty";
      buckets[tone] += roundedRectSubpath(i * SLOT_STEP, SLOT_W, STRIP_H, PILL_R);
    }
    return TONE_ORDER.filter((tone) => buckets[tone].length > 0).map((tone) => ({
      tone,
      d: buckets[tone],
      fill: TONE_FILL[tone],
    }));
  }, [slots]);

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === "touch") return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = Math.max(0, Math.min(0.9999, (e.clientX - rect.left) / rect.width));
    const idx = Math.floor(relX * slots.length);
    const sample = slots[idx];
    const tip = getSharedPingTooltip();
    if (!tip) return;

    const timeLabel = sample ? formatBarTime(sample.ts) : "";
    const valText = sample ? formatLatencySpaced(sample.value) : "无采样";
    const isBad = sample ? !Number.isFinite(sample.value) || sample.value < 0 : false;
    tip.textContent = timeLabel ? `${taskName} · ${valText} · ${timeLabel}` : `${taskName} · ${valText}`;
    tip.classList.toggle("is-bad", isBad);
    tip.style.visibility = "visible";

    // Center tooltip over hovered pill column and clamp within viewport bounds.
    const slotCenterX = rect.left + ((idx + 0.5) / slots.length) * rect.width;
    const tipW = tip.offsetWidth || 168;
    const tipH = tip.offsetHeight || 26;
    const x = Math.max(8, Math.min(window.innerWidth - tipW - 8, Math.round(slotCenterX - tipW / 2)));
    const aboveY = rect.top - tipH - 7;
    const y = aboveY >= 8 ? Math.round(aboveY) : Math.round(rect.bottom + 7);
    tip.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  };

  return (
    <svg
      className="sh-ping-svg"
      viewBox={`0 0 ${viewW.toFixed(1)} ${STRIP_H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`${taskName} 延迟与丢包时间轴，丢包率 ${lossLabel}%`}
      onPointerMove={handlePointerMove}
      onPointerLeave={hideSharedPingTooltip}
      onPointerCancel={hideSharedPingTooltip}
    >
      {mergedPaths.map((p) => (
        <path key={p.tone} d={p.d} fill={p.fill} />
      ))}
    </svg>
  );
});

export const PingTrend = memo(function PingTrend({
  ping,
  online,
  themeSettings,
  privacyMode = false,
  bars = 28,
}: PingTrendProps) {
  const hours = Math.max(1, Math.min(24, Math.round(Number(themeSettings?.pingHours ?? 1))));
  const selected = selectPingTasks(ping?.tasks ?? [], themeSettings, privacyMode);

  useEffect(() => {
    return () => {
      hideSharedPingTooltip();
    };
  }, []);

  if (!online) {
    return (
      <div className="sh-ping-box sh-ping-box--empty">
        <div className="sh-ping-box__head">
          <span className="sh-card-spark__label">延迟与丢包监测</span>
          <span className="sh-ping-window">近 {hours}h</span>
        </div>
        <div className="sh-ping-empty-state">
          <WifiOff size={18} className="sh-ping-empty-icon" aria-hidden="true" />
          <p className="sh-ping-empty-text">节点离线，暂无探测数据</p>
        </div>
      </div>
    );
  }

  if (selected.length === 0) {
    return (
      <div className="sh-ping-box sh-ping-box--empty">
        <div className="sh-ping-box__head">
          <span className="sh-card-spark__label">延迟与丢包监测</span>
          <span className="sh-ping-window">近 {hours}h</span>
        </div>
        <div className="sh-ping-empty-state">
          <Activity size={18} className="sh-ping-empty-icon" aria-hidden="true" />
          <p className="sh-ping-empty-text">暂无 Ping 探测任务数据</p>
        </div>
      </div>
    );
  }

  return (
    <div className="sh-ping-box sh-ping-box--grid">
      {selected.map((task) => {
        const recentSamples = task.samples.slice(-bars);
        const slots = buildSlots(task.samples, bars);
        // Compute displayed stats strictly from the exact sample window rendered below.
        const win = summarizePingWindow(recentSamples, task);
        const latTone = latencyTone(win.latest);
        const losTone = lossValueTone(win.loss);
        const lossLabel = formatLossNumber(win.loss);
        const isSubMs = Number.isFinite(win.latest) && win.latest > 0 && win.latest < 1;

        return (
          <Fragment key={task.id}>
            <span className="sh-ping-task-name" title={task.name}>
              {task.name}
            </span>
            {!Number.isFinite(win.latest) ? (
              <strong className="sh-ping-stat-lat">—</strong>
            ) : win.latest < 0 ? (
              <strong className="sh-ping-stat-lat sh-ping-tone--bad">超时</strong>
            ) : (
              <strong
                className={`sh-ping-stat-lat sh-ping-tone--${latTone}`}
                data-unit=" ms"
              >
                {isSubMs ? "<1" : Math.round(win.latest)}
              </strong>
            )}
            <strong
              className={`sh-ping-stat-loss sh-ping-tone--${losTone}`}
              data-unit="%"
            >
              {lossLabel}
            </strong>
            <PingStripSvg
              taskName={task.name}
              slots={slots}
              bars={bars}
              lossLabel={lossLabel}
            />
          </Fragment>
        );
      })}
    </div>
  );
});
