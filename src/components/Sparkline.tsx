import { useId, useRef, useState, type PointerEvent } from "react";
import { formatClock } from "@/utils/format";

interface SparklineProps {
  values: number[];
  width?: number;
  height?: number;
  max?: number;
  color?: string;
  fill?: string;
  secondaryValues?: number[];
  secondaryColor?: string;
  interactive?: boolean;
  primaryLabel?: string;
  secondaryLabel?: string;
  timestamps?: number[];
  formatValue?: (val: number) => string;
}

export function Sparkline({
  values,
  width = 128,
  height = 30,
  max,
  color = "#28b4eb",
  fill = "#72daff",
  secondaryValues,
  secondaryColor = "var(--sh-spark-secondary, #2d4c72)",
  interactive = false,
  primaryLabel = "主序列",
  secondaryLabel = "辅序列",
  timestamps,
  formatValue = (v) => v.toFixed(1),
}: SparklineProps) {
  const gradId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const safeVals = values.length > 0 ? values : [0];
  const combined = secondaryValues ? [...safeVals, ...secondaryValues] : safeVals;
  const maxVal = max ?? Math.max(1, ...combined);
  const pad = 4;
  const innerW = Math.max(1, width - pad * 2);
  const innerH = Math.max(1, height - pad * 2);

  const buildPoints = (series: number[]) => {
    if (series.length === 1) {
      const y = pad + innerH - (Math.min(maxVal, Math.max(0, series[0])) / maxVal) * innerH;
      return [
        { x: pad, y },
        { x: width - pad, y },
      ];
    }
    return series.map((v, i) => {
      const x = pad + (i / (series.length - 1)) * innerW;
      const y = pad + innerH - (Math.min(maxVal, Math.max(0, v)) / maxVal) * innerH;
      return { x, y };
    });
  };

  const pts = buildPoints(safeVals);
  const lineD = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${(height - pad).toFixed(1)} L${pts[0].x.toFixed(1)},${(height - pad).toFixed(1)} Z`;

  const secPts = secondaryValues && secondaryValues.length > 0 ? buildPoints(secondaryValues) : null;
  const secD = secPts
    ? secPts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
    : "";

  const last = pts[pts.length - 1];
  const activeIdx =
    interactive && hoverIdx !== null
      ? Math.max(0, Math.min(safeVals.length - 1, hoverIdx))
      : null;
  const activePt =
    activeIdx !== null ? (safeVals.length === 1 ? pts[pts.length - 1] : pts[activeIdx]) : null;
  const activeSecPt =
    activeIdx !== null && secPts
      ? secondaryValues && secondaryValues.length === 1
        ? secPts[secPts.length - 1]
        : secPts[Math.min(secPts.length - 1, activeIdx)]
      : null;

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!interactive || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    if (safeVals.length <= 1) {
      setHoverIdx(0);
      return;
    }
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(relX * (safeVals.length - 1));
    setHoverIdx(idx);
  };

  const tooltipPctX = activePt ? (activePt.x / width) * 100 : 0;
  const tooltipAlignClass =
    tooltipPctX < 18 ? "is-left" : tooltipPctX > 82 ? "is-right" : "is-center";

  return (
    <div
      className={`sh-spark-wrap ${interactive ? "is-interactive" : ""}`}
      onPointerMove={interactive ? handlePointerMove : undefined}
      onPointerLeave={interactive ? () => setHoverIdx(null) : undefined}
    >
      <svg
        ref={svgRef}
        className="sh-spark-svg"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fill} stopOpacity="0.42" />
            <stop offset="100%" stopColor={fill} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line
          x1={pad}
          y1={height - pad}
          x2={width - pad}
          y2={height - pad}
          stroke="var(--sh-chart-axis, #cfe2ee)"
          strokeWidth="1"
        />
        <path className="sh-spark-area" d={areaD} fill={`url(#${gradId})`} />
        <path
          className="sh-spark-line"
          d={lineD}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {secD ? (
          <path
            className="sh-spark-line"
            d={secD}
            fill="none"
            stroke={secondaryColor}
            strokeWidth="1.6"
            strokeDasharray="3 2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {/* Endpoint glowing pulse dot */}
        <g
          className="sh-spark-endpoint"
          style={{ transform: `translate(${last.x}px, ${last.y}px)` }}
        >
          <circle className="sh-spark-pulse" cx={0} cy={0} r={3.6} fill={color} />
          <circle cx={0} cy={0} r={2.6} fill="#fff" stroke={color} strokeWidth="1.7" />
        </g>

        {/* Interactive crosshair & active dots */}
        {activePt ? (
          <g className="sh-spark-hover-layer">
            <line
              className="sh-spark-crosshair"
              x1={activePt.x}
              y1={pad}
              x2={activePt.x}
              y2={height - pad}
              stroke="var(--sh-spark-crosshair, rgba(45, 76, 114, 0.38))"
              strokeWidth="1"
              strokeDasharray="3 2"
            />
            {activeSecPt ? (
              <circle
                cx={activeSecPt.x}
                cy={activeSecPt.y}
                r={3.2}
                fill="#fff"
                stroke={secondaryColor}
                strokeWidth="1.8"
              />
            ) : null}
            <circle
              cx={activePt.x}
              cy={activePt.y}
              r={3.8}
              fill="#fff"
              stroke={color}
              strokeWidth="2"
            />
          </g>
        ) : null}
      </svg>

      {activeIdx !== null && activePt ? (
        <div
          className={`sh-spark-tooltip ${tooltipAlignClass}`}
          style={{ left: `${tooltipPctX.toFixed(2)}%` }}
          role="status"
          aria-live="polite"
        >
          {timestamps && timestamps[activeIdx] ? (
            <div className="sh-spark-tooltip__time">
              {formatClock(new Date(timestamps[activeIdx]))}
            </div>
          ) : (
            <div className="sh-spark-tooltip__time">采样 #{activeIdx + 1}</div>
          )}
          <div className="sh-spark-tooltip__row">
            <i style={{ background: color }} />
            <span>{primaryLabel}</span>
            <strong>{formatValue(safeVals[activeIdx] ?? 0)}</strong>
          </div>
          {secondaryValues && secondaryValues.length > 0 ? (
            <div className="sh-spark-tooltip__row">
              <i style={{ background: secondaryColor }} />
              <span>{secondaryLabel}</span>
              <strong>
                {formatValue(
                  secondaryValues[Math.min(secondaryValues.length - 1, activeIdx)] ?? 0,
                )}
              </strong>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
