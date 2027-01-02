import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  computeNiceTicks,
  downsampleLTTB,
  downsamplePingSamples,
  findNearestIndex,
  formatAxisTime,
  formatTooltipTime,
} from "@/utils/chart";

export interface ChartPoint {
  ts: number;
  value: number;
  meta?: string;
}

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  dash?: string;
  areaFill?: boolean;
  breakOnNegative?: boolean;
  yAxis?: "left" | "right";
  formatValue?: (value: number, point: ChartPoint) => string;
  points: ChartPoint[];
}

interface HistoryChartProps {
  title: string;
  subtitle?: ReactNode;
  series: ChartSeries[];
  xFormat: "second" | "time" | "date";
  height?: number;
  fixedMax?: number;
  minMax?: number;
  binaryBytes?: boolean;
  formatTick: (value: number) => string;
  formatValue: (value: number) => string;
  rightFixedMax?: number;
  rightMinMax?: number;
  formatRightTick?: (value: number) => string;
  loading?: boolean;
  emptyText?: string;
  isPing?: boolean;
}

const PAD_TOP = 12;
const PAD_BOTTOM = 24;

function buildPath(
  points: ChartPoint[],
  xOf: (ts: number) => number,
  yOf: (val: number) => number,
  breakOnNegative = false,
): { lineD: string; areaD: string; singlePoints: { x: number; y: number }[] } {
  const segments: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];

  for (const pt of points) {
    if (!Number.isFinite(pt.value) || (breakOnNegative && pt.value < 0)) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
      continue;
    }
    current.push({ x: xOf(pt.ts), y: yOf(pt.value) });
  }
  if (current.length > 0) segments.push(current);

  const lineParts: string[] = [];
  const areaParts: string[] = [];
  const singlePoints: { x: number; y: number }[] = [];
  const baselineY = yOf(0);

  for (const seg of segments) {
    if (seg.length === 1) {
      singlePoints.push(seg[0]);
      continue;
    }
    const d = seg
      .map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
    lineParts.push(d);
    areaParts.push(
      `${d} L${seg[seg.length - 1].x.toFixed(1)},${baselineY.toFixed(1)} L${seg[0].x.toFixed(1)},${baselineY.toFixed(1)} Z`,
    );
  }

  return {
    lineD: lineParts.join(" "),
    areaD: areaParts.join(" "),
    singlePoints,
  };
}

export const HistoryChart = memo(function HistoryChart({
  title,
  subtitle,
  series,
  xFormat,
  height = 176,
  fixedMax,
  minMax,
  binaryBytes,
  formatTick,
  formatValue,
  rightFixedMax,
  rightMinMax,
  formatRightTick,
  loading = false,
  emptyText = "当前时间跨度暂无历史记录",
  isPing = false,
}: HistoryChartProps) {
  const gradBaseId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const hoverLayerRef = useRef<SVGGElement>(null);
  const crosshairRef = useRef<SVGLineElement>(null);
  const dotRefs = useRef<Map<string, SVGCircleElement>>(new Map());
  const tooltipRef = useRef<HTMLDivElement>(null);
  const tooltipTimeRef = useRef<HTMLDivElement>(null);
  const tooltipRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const tooltipValRefs = useRef<Map<string, HTMLElement>>(new Map());
  const svgRectRef = useRef<DOMRect | null>(null);
  const tipSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const pendingPointerRef = useRef<{ clientX: number; clientY: number } | null>(null);
  const hoverRafRef = useRef<number>(0);
  const lastPointerTypeRef = useRef<string>("");

  const [width, setWidth] = useState(520);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const measure = () => {
      svgRectRef.current = null;
      const next = Math.max(240, Math.floor(el.clientWidth));
      setWidth((prev) => (Math.abs(prev - next) >= 2 ? next : prev));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const hideHover = () => {
    if (hoverRafRef.current) {
      window.cancelAnimationFrame(hoverRafRef.current);
      hoverRafRef.current = 0;
    }
    pendingPointerRef.current = null;
    svgRectRef.current = null;
    if (hoverLayerRef.current) hoverLayerRef.current.style.visibility = "hidden";
    dotRefs.current.forEach((dot) => dot.setAttribute("visibility", "hidden"));
    if (tooltipRef.current) tooltipRef.current.style.visibility = "hidden";
  };

  useEffect(() => {
    const onScroll = () => {
      svgRectRef.current = null;
      if (lastPointerTypeRef.current === "touch") {
        hideHover();
      }
    };
    const onResize = () => {
      svgRectRef.current = null;
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onResize);
      if (hoverRafRef.current) {
        window.cancelAnimationFrame(hoverRafRef.current);
        hoverRafRef.current = 0;
      }
    };
  }, []);

  const hasRightFormatter = Boolean(formatRightTick);

  const visibleSeries = useMemo(() => {
    const active = series.filter((s) => !hiddenIds.has(s.id));
    return active.length > 0 ? active : series.slice(0, 1);
  }, [series, hiddenIds]);

  const hasLeftAxis = useMemo(
    () => visibleSeries.some((s) => (s.yAxis ?? "left") === "left"),
    [visibleSeries],
  );
  const hasRightAxis = useMemo(
    () => hasRightFormatter && visibleSeries.some((s) => s.yAxis === "right"),
    [visibleSeries, hasRightFormatter],
  );

  const padLeft = hasLeftAxis ? (binaryBytes ? 58 : 44) : 14;
  const padRight = hasRightAxis ? 42 : 14;
  const plotW = Math.max(40, width - padLeft - padRight);
  const plotH = Math.max(40, height - PAD_TOP - PAD_BOTTOM);

  const toggleSeries = (id: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        return next;
      }
      const remaining = series.filter((s) => !next.has(s.id));
      if (remaining.length <= 1) return prev;
      next.add(id);
      return next;
    });
  };

  // Downsample high-density ranges while preserving peaks & packet-loss timeouts.
  const sampledSeries = useMemo(() => {
    const maxPts = Math.max(96, Math.min(220, Math.floor(plotW / 2.6)));
    return visibleSeries.map((s) => {
      const pts =
        s.points.length > maxPts
          ? isPing || s.breakOnNegative
            ? downsamplePingSamples(s.points, maxPts)
            : downsampleLTTB(s.points, (p) => p.value, maxPts)
          : s.points;
      return { ...s, points: pts };
    });
  }, [visibleSeries, plotW, isPing]);

  const metrics = useMemo(() => {
    let minTs = Infinity;
    let maxTs = -Infinity;
    let rawLeftMax = 0;
    let rawRightMax = 0;
    let totalPoints = 0;
    const lossMarks: number[] = [];

    for (const s of sampledSeries) {
      totalPoints += s.points.length;
      const isRight = s.yAxis === "right" && hasRightFormatter;
      for (const p of s.points) {
        if (p.ts > 0) {
          if (p.ts < minTs) minTs = p.ts;
          if (p.ts > maxTs) maxTs = p.ts;
        }
        if (s.breakOnNegative && p.value < 0 && p.ts > 0) {
          lossMarks.push(p.ts);
        } else if (Number.isFinite(p.value)) {
          if (isRight) {
            if (p.value > rawRightMax) rawRightMax = p.value;
          } else {
            if (p.value > rawLeftMax) rawLeftMax = p.value;
          }
        }
      }
    }

    if (totalPoints === 0 || !Number.isFinite(minTs) || !Number.isFinite(maxTs)) {
      return null;
    }

    const tsSpan = Math.max(1, maxTs - minTs);
    const { ticks: leftTicks, max: leftMax } = computeNiceTicks(
      rawLeftMax * (fixedMax !== undefined ? 1 : 1.08),
      4,
      { fixedMax, minMax, binaryBytes },
    );
    const rightScale = hasRightAxis
      ? computeNiceTicks(
          rawRightMax * (rightFixedMax !== undefined ? 1 : 1.12),
          4,
          { fixedMax: rightFixedMax, minMax: rightMinMax },
        )
      : null;

    // Reference grid lines follow left axis when visible, otherwise right axis.
    const gridTicks = hasLeftAxis
      ? leftTicks.map((val) => ({ val, y: PAD_TOP + plotH - (val / leftMax) * plotH }))
      : rightScale
        ? rightScale.ticks.map((val) => ({
            val,
            y: PAD_TOP + plotH - (val / rightScale.max) * plotH,
          }))
        : [];

    const effectiveXFormat: "second" | "time" | "date" =
      xFormat === "date" && tsSpan < 48 * 3600_000 ? "time" : xFormat;
    const xTickCount = Math.max(3, Math.min(6, Math.floor(plotW / 92)));
    const xTicks: { ts: number; x: number; label: string }[] = [];
    if (maxTs === minTs) {
      xTicks.push({
        ts: minTs,
        x: padLeft + plotW / 2,
        label: formatAxisTime(minTs, effectiveXFormat),
      });
    } else {
      let lastLabel = "";
      for (let i = 0; i < xTickCount; i++) {
        const ratio = i / (xTickCount - 1);
        const ts = minTs + ratio * tsSpan;
        let label = formatAxisTime(ts, effectiveXFormat);
        if (xFormat === "date" && tsSpan < 48 * 3600_000) {
          const d = new Date(ts);
          const day = `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
          label = i === 0 || i === xTickCount - 1 ? `${day} ${hm}` : hm;
        }
        if (effectiveXFormat === "date" && label === lastLabel && i !== xTickCount - 1) {
          continue;
        }
        lastLabel = label;
        xTicks.push({
          ts,
          x: padLeft + ratio * plotW,
          label,
        });
      }
    }

    const xOf = (ts: number) =>
      maxTs === minTs
        ? padLeft + plotW / 2
        : padLeft + ((ts - minTs) / tsSpan) * plotW;
    const yOfLeft = (val: number) =>
      PAD_TOP + plotH - (Math.min(leftMax, Math.max(0, val)) / leftMax) * plotH;
    const yOfRight = (val: number) => {
      const rMax = rightScale?.max ?? leftMax;
      return PAD_TOP + plotH - (Math.min(rMax, Math.max(0, val)) / rMax) * plotH;
    };

    const paths = sampledSeries.map((s) => {
      const yFn = s.yAxis === "right" && rightScale ? yOfRight : yOfLeft;
      return {
        ...s,
        yFn,
        ...buildPath(s.points, xOf, yFn, s.breakOnNegative),
      };
    });

    const MAX_LOSS_MARKS = 128;
    let sampledLossMarks = lossMarks;
    if (lossMarks.length > MAX_LOSS_MARKS) {
      sampledLossMarks = [];
      const step = (lossMarks.length - 1) / (MAX_LOSS_MARKS - 1);
      for (let i = 0; i < MAX_LOSS_MARKS; i++) {
        sampledLossMarks.push(lossMarks[Math.round(i * step)]);
      }
    }

    return {
      minTs,
      maxTs,
      tsSpan,
      leftTicks,
      leftMax,
      rightScale,
      gridTicks,
      xTicks,
      xOf,
      yOfLeft,
      yOfRight,
      paths,
      lossMarks: sampledLossMarks,
    };
  }, [
    sampledSeries,
    fixedMax,
    minMax,
    binaryBytes,
    hasLeftAxis,
    hasRightAxis,
    hasRightFormatter,
    rightFixedMax,
    rightMinMax,
    plotW,
    plotH,
    padLeft,
    xFormat,
  ]);

  useEffect(() => {
    tipSizeRef.current = { w: 0, h: 0 };
  }, [series]);

  const handlePointerEnter = () => {
    if (svgRef.current) {
      svgRectRef.current = svgRef.current.getBoundingClientRect();
    }
  };

  const flushHover = () => {
    hoverRafRef.current = 0;
    const coords = pendingPointerRef.current;
    if (!coords || !metrics || !svgRef.current || !bodyRef.current) return;

    const rect = svgRectRef.current ?? svgRef.current.getBoundingClientRect();
    svgRectRef.current = rect;
    if (rect.width <= 0) return;

    const rawX = coords.clientX - rect.left;
    const clampedX = Math.max(padLeft, Math.min(padLeft + plotW, rawX));
    const ratio = (clampedX - padLeft) / plotW;
    const targetTs =
      metrics.maxTs === metrics.minTs
        ? metrics.minTs
        : metrics.minTs + ratio * metrics.tsSpan;

    let bestTs = targetTs;
    let bestDiff = Infinity;
    const matchedById = new Map<string, { series: (typeof metrics.paths)[number]; point: ChartPoint }>();
    for (const s of metrics.paths) {
      if (s.points.length === 0) continue;
      const idx = findNearestIndex(s.points, targetTs);
      const pt = s.points[idx];
      const diff = Math.abs(pt.ts - targetTs);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestTs = pt.ts;
      }
      matchedById.set(s.id, { series: s, point: pt });
    }

    const snapX = metrics.xOf(bestTs);

    if (crosshairRef.current) {
      crosshairRef.current.setAttribute("x1", snapX.toFixed(1));
      crosshairRef.current.setAttribute("x2", snapX.toFixed(1));
    }

    for (const s of series) {
      const dot = dotRefs.current.get(s.id);
      const row = tooltipRowRefs.current.get(s.id);
      const valEl = tooltipValRefs.current.get(s.id);
      const hit = matchedById.get(s.id);
      if (!hit) {
        if (dot) dot.setAttribute("visibility", "hidden");
        if (row) row.style.display = "none";
        continue;
      }
      const { point, series: matchedSeries } = hit;
      const isLoss = Boolean(s.breakOnNegative && point.value < 0);
      if (row) row.style.display = "flex";
      if (valEl) {
        valEl.textContent = isLoss
          ? "超时/丢包"
          : s.formatValue
            ? s.formatValue(point.value, point)
            : formatValue(point.value);
        valEl.classList.toggle("is-loss", isLoss);
      }
      if (dot) {
        if (isLoss) {
          dot.setAttribute("visibility", "hidden");
        } else {
          dot.setAttribute("cx", metrics.xOf(point.ts).toFixed(1));
          dot.setAttribute("cy", matchedSeries.yFn(point.value).toFixed(1));
          dot.setAttribute("visibility", "visible");
        }
      }
    }

    if (tooltipTimeRef.current) {
      tooltipTimeRef.current.textContent = formatTooltipTime(bestTs, xFormat);
    }

    if (hoverLayerRef.current) {
      hoverLayerRef.current.style.visibility = "visible";
    }

    const tip = tooltipRef.current;
    if (tip) {
      if (tipSizeRef.current.w === 0 || tipSizeRef.current.h === 0) {
        tipSizeRef.current = {
          w: tip.offsetWidth || 152,
          h: tip.offsetHeight || 64,
        };
      }
      const tipW = tipSizeRef.current.w;
      const tipH = tipSizeRef.current.h;
      const gap = 12;
      const canPlaceRight = snapX + gap + tipW <= width - padRight + 6;
      const rawTipX = canPlaceRight ? snapX + gap : snapX - gap - tipW;
      const tipX = Math.max(4, Math.min(width - tipW - 4, rawTipX));
      const rawY = coords.clientY - rect.top - tipH / 2;
      const tipY = Math.max(PAD_TOP, Math.min(height - PAD_BOTTOM - tipH, rawY));
      tip.style.transform = `translate3d(${Math.round(tipX)}px, ${Math.round(tipY)}px, 0)`;
      tip.style.visibility = "visible";
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!metrics || e.pointerType !== "touch") return;
    lastPointerTypeRef.current = e.pointerType;
    if (svgRef.current) {
      svgRectRef.current = svgRef.current.getBoundingClientRect();
    }
    pendingPointerRef.current = { clientX: e.clientX, clientY: e.clientY };
    if (!hoverRafRef.current) {
      hoverRafRef.current = window.requestAnimationFrame(flushHover);
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!metrics) return;
    lastPointerTypeRef.current = e.pointerType;
    pendingPointerRef.current = { clientX: e.clientX, clientY: e.clientY };
    if (!hoverRafRef.current) {
      hoverRafRef.current = window.requestAnimationFrame(flushHover);
    }
  };

  const hasSingleSpan = metrics && metrics.maxTs === metrics.minTs;

  return (
    <div className={`sh-chart-card ${loading ? "is-loading" : ""}`}>
      <div className="sh-chart-card__head">
        <div className="sh-chart-card__titles">
          <span className="sh-chart-card__title">{title}</span>
          {subtitle ? <span className="sh-chart-card__sub">{subtitle}</span> : null}
        </div>

        {series.length > 0 ? (
          <div className="sh-chart-legend" role="group" aria-label={`${title} 图例`}>
            {series.map((s) => {
              const hidden = hiddenIds.has(s.id) && visibleSeries.every((v) => v.id !== s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`sh-chart-legend__btn ${hidden ? "is-hidden" : ""}`}
                  aria-pressed={!hidden}
                  onClick={() => toggleSeries(s.id)}
                >
                  <svg width="16" height="6" viewBox="0 0 16 6" aria-hidden="true">
                    <line
                      x1="0"
                      y1="3"
                      x2="16"
                      y2="3"
                      stroke={s.color}
                      strokeWidth="2.2"
                      strokeDasharray={s.dash}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div
        ref={bodyRef}
        className="sh-chart-canvas"
        style={{ height }}
        onPointerEnter={metrics ? handlePointerEnter : undefined}
        onPointerDown={metrics ? handlePointerDown : undefined}
        onPointerMove={metrics ? handlePointerMove : undefined}
        onPointerLeave={hideHover}
        onPointerCancel={hideHover}
      >
        {metrics ? (
          <>
            <svg
              ref={svgRef}
              className="sh-chart-svg"
              width={width}
              height={height}
              viewBox={`0 0 ${width} ${height}`}
              aria-hidden="true"
            >
              <defs>
                {metrics.paths
                  .filter((s) => s.areaFill)
                  .map((s) => (
                    <linearGradient
                      key={s.id}
                      id={`${gradBaseId}-${s.id}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={s.color} stopOpacity="0.24" />
                      <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
                    </linearGradient>
                  ))}
              </defs>

              {/* Subtle horizontal gridlines */}
              {metrics.gridTicks.map((t, i) => {
                const isBase = i === 0;
                return (
                  <line
                    key={`grid-${i}`}
                    x1={padLeft}
                    y1={t.y}
                    x2={width - padRight}
                    y2={t.y}
                    stroke={
                      isBase
                        ? "var(--sh-chart-axis, #c6dce9)"
                        : "var(--sh-chart-grid, rgba(45, 76, 114, 0.1))"
                    }
                    strokeWidth="1"
                    strokeDasharray={isBase ? undefined : "3 3"}
                  />
                );
              })}

              {/* Left Y-axis labels */}
              {hasLeftAxis
                ? metrics.leftTicks.map((val) => {
                    const y = metrics.yOfLeft(val);
                    return (
                      <text
                        key={`yl-${val}`}
                        x={padLeft - 7}
                        y={y + 3.5}
                        textAnchor="end"
                        className="sh-chart-tick"
                      >
                        {formatTick(val)}
                      </text>
                    );
                  })
                : null}

              {/* Optional Right Y-axis labels */}
              {hasRightAxis && metrics.rightScale && formatRightTick
                ? metrics.rightScale.ticks.map((val) => {
                    const y = metrics.yOfRight(val);
                    return (
                      <text
                        key={`yr-${val}`}
                        x={width - padRight + 7}
                        y={y + 3.5}
                        textAnchor="start"
                        className="sh-chart-tick sh-chart-tick--right"
                      >
                        {formatRightTick(val)}
                      </text>
                    );
                  })
                : null}

              {/* X-axis time labels */}
              {metrics.xTicks.map((t, i) => {
                const anchor = hasSingleSpan
                  ? "middle"
                  : i === 0
                    ? "start"
                    : i === metrics.xTicks.length - 1
                      ? "end"
                      : "middle";
                return (
                  <text
                    key={`${t.ts}-${i}`}
                    x={t.x}
                    y={height - 6}
                    textAnchor={anchor}
                    className="sh-chart-tick"
                  >
                    {t.label}
                  </text>
                );
              })}

              {/* Packet loss / timeout bottom ticks for ping latency charts */}
              {metrics.lossMarks.map((ts, i) => (
                <line
                  key={`loss-${ts}-${i}`}
                  x1={metrics.xOf(ts)}
                  y1={PAD_TOP + plotH - 5}
                  x2={metrics.xOf(ts)}
                  y2={PAD_TOP + plotH}
                  stroke="#e05a3a"
                  strokeWidth="2"
                  strokeLinecap="round"
                  opacity="0.82"
                />
              ))}

              {/* Area fills */}
              {metrics.paths.map((s) =>
                s.areaFill && s.areaD ? (
                  <path
                    key={`area-${s.id}`}
                    d={s.areaD}
                    fill={`url(#${gradBaseId}-${s.id})`}
                  />
                ) : null,
              )}

              {/* Series lines */}
              {metrics.paths.map((s) => (
                <g key={`line-${s.id}`}>
                  {s.lineD ? (
                    <path
                      d={s.lineD}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={s.dash ? "1.8" : "2.1"}
                      strokeDasharray={s.dash}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : null}
                  {s.singlePoints.map((pt, idx) => (
                    <circle key={idx} cx={pt.x} cy={pt.y} r={2.8} fill={s.color} />
                  ))}
                  {s.points.length === 2
                    ? s.points
                        .filter((p) => !(s.breakOnNegative && p.value < 0))
                        .map((p, idx) => (
                          <circle
                            key={`dot-${idx}`}
                            cx={metrics.xOf(p.ts)}
                            cy={s.yFn(p.value)}
                            r={3.2}
                            fill="var(--sh-surface, #fff)"
                            stroke={s.color}
                            strokeWidth="2"
                          />
                        ))
                    : null}
                </g>
              ))}

              {/* Zero-latency imperative hover crosshair & dots */}
              <g ref={hoverLayerRef} style={{ visibility: "hidden", pointerEvents: "none" }}>
                <line
                  ref={crosshairRef}
                  x1={padLeft}
                  y1={PAD_TOP}
                  x2={padLeft}
                  y2={PAD_TOP + plotH}
                  stroke="var(--sh-spark-crosshair, rgba(45, 76, 114, 0.42))"
                  strokeWidth="1"
                  strokeDasharray="3 2"
                />
                {series.map((s) => (
                  <circle
                    key={`hdot-${s.id}`}
                    ref={(el) => {
                      if (el) dotRefs.current.set(s.id, el);
                      else dotRefs.current.delete(s.id);
                    }}
                    cx={0}
                    cy={0}
                    r={4}
                    fill="var(--sh-surface, #fff)"
                    stroke={s.color}
                    strokeWidth="2.2"
                    visibility="hidden"
                  />
                ))}
              </g>
            </svg>

            {/* Zero-latency tooltip positioned imperatively via transform — no mount animation */}
            <div
              ref={tooltipRef}
              className="sh-chart-tooltip"
              style={{ visibility: "hidden" }}
              aria-hidden="true"
            >
              <div ref={tooltipTimeRef} className="sh-chart-tooltip__time" />
              {series.map((s) => (
                <div
                  key={`tip-${s.id}`}
                  ref={(el) => {
                    if (el) tooltipRowRefs.current.set(s.id, el);
                    else tooltipRowRefs.current.delete(s.id);
                  }}
                  className="sh-chart-tooltip__row"
                >
                  <i style={{ background: s.color }} />
                  <span>{s.label}</span>
                  <strong
                    ref={(el) => {
                      if (el) tooltipValRefs.current.set(s.id, el);
                      else tooltipValRefs.current.delete(s.id);
                    }}
                  />
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="sh-chart-empty">{loading ? "正在加载历史监控数据..." : emptyText}</div>
        )}

        {loading && metrics ? (
          <div className="sh-chart-loading-pill" aria-live="polite">
            <span className="ba-spinner" style={{ width: 12, height: 12 }} aria-hidden="true" />
            <span>更新中</span>
          </div>
        ) : null}
      </div>
    </div>
  );
});
