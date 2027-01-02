import { memo, type CSSProperties } from "react";
import { FlagIcon } from "@/components/FlagIcon";
import { MetricIcon, type MetricIconName } from "@/components/MetricIcon";
import { OsIcon } from "@/components/OsIcon";
import { PingTrend } from "@/components/PingTrend";
import type { DensityMode, NodeWithStatus, ThemeSettings } from "@/types/komari";
import {
  formatBytes,
  formatPercent,
  formatSpeedCompact,
  formatUptime,
  parseTags,
} from "@/utils/format";

function fillTone(pct: number, online: boolean): string {
  if (!online) return "sh-meter__fill--off";
  if (pct >= 88) return "sh-meter__fill--high";
  if (pct >= 70) return "sh-meter__fill--warn";
  return "";
}

function Meter({
  icon,
  label,
  value,
  detail,
  online,
}: {
  icon: MetricIconName;
  label: string;
  value: number;
  detail: string;
  online: boolean;
}) {
  const clamped = online ? Math.min(100, Math.max(0, value)) : 0;
  const tone = fillTone(clamped, online);
  const trackTone = !online ? "is-off" : clamped >= 88 ? "is-high" : clamped >= 70 ? "is-warn" : "";
  return (
    <>
      <span className="sh-meter__label">
        <MetricIcon name={icon} size={17} />
        {label}
      </span>
      <span className="sh-meter__val">{detail}</span>
      <div
        className={`sh-meter__track ${online && clamped > 0 ? "is-nonzero" : ""} ${trackTone}`}
        aria-hidden="true"
      >
        <div
          className={`sh-meter__fill ${tone}`}
          style={{ transform: `scaleX(${(clamped / 100).toFixed(4)})` }}
        />
      </div>
    </>
  );
}

interface NodeCardProps {
  item: NodeWithStatus;
  index: number;
  density: DensityMode;
  showTags?: boolean;
  privacyMode?: boolean;
  themeSettings?: ThemeSettings;
  onSelect: (item: NodeWithStatus) => void;
}

export const NodeCard = memo(function NodeCard({
  item,
  index,
  density,
  showTags = true,
  privacyMode = false,
  themeSettings,
  onSelect,
}: NodeCardProps) {
  const { node, status, ping } = item;
  const memTotal = status.ramTotal || node.mem_total || 0;
  const diskTotal = status.diskTotal || node.disk_total || 0;
  const memPct = formatPercent(status.ramUsed, memTotal);
  const diskPct = formatPercent(status.diskUsed, diskTotal);
  const tags = parseTags(node.tags);
  const compact = density === "compact";
  const showPingTrend = themeSettings?.showPingTrend ?? true;
  const canShowTags = !privacyMode && showTags && (themeSettings?.showNodeTags ?? true);
  const staggerMs = Math.min(index * 30, 240);

  return (
    <article
      data-node-uuid={node.uuid}
      className={`sh-node-card ${privacyMode ? "sh-node-card--readonly" : "sh-node-card--clickable"} ${
        compact ? "sh-node-card--compact" : ""
      } ${status.online ? "" : "sh-node-card--offline"}`}
      style={{ "--sh-stagger-delay": `${staggerMs}ms` } as CSSProperties}
      role={privacyMode ? undefined : "link"}
      tabIndex={privacyMode ? undefined : 0}
      aria-label={privacyMode ? undefined : `查看 ${node.name} 详情`}
      onClick={privacyMode ? undefined : () => onSelect(item)}
      onKeyDown={
        privacyMode
          ? undefined
          : (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(item);
              }
            }
      }
    >
      <img
        src="./ba/background/Image_AngleBtn_Deco.png"
        alt=""
        aria-hidden="true"
        decoding="async"
        className="sh-node-card__deco"
      />

      <div className="sh-node-head sh-node-head--grid">
        <h3 className="sh-node-name sh-node-title-line" title={node.name}>
          <FlagIcon region={node.region} />
          <span className="sh-ellipsis">{node.name}</span>
        </h3>
        <span
          className={`sh-status ${status.online ? "sh-status--online" : "sh-status--offline"}`}
        >
          {status.online ? "ONLINE" : "OFFLINE"}
        </span>
        <p className="sh-node-spec sh-node-os">
          <OsIcon os={node.os} size={14} />
          <span>{node.os || "未知系统"}</span>
        </p>
      </div>

      <div className="sh-meters">
        <Meter
          icon="cpu"
          label="CPU"
          value={status.cpuUsage}
          detail={
            status.online
              ? privacyMode
                ? `${status.cpuUsage.toFixed(1)}%`
                : `${status.cpuUsage.toFixed(1)}% · L1 ${status.load1.toFixed(2)}`
              : "—"
          }
          online={status.online}
        />
        <Meter
          icon="ram"
          label="RAM"
          value={memPct}
          detail={
            status.online
              ? privacyMode
                ? `${memPct.toFixed(0)}%`
                : `${formatBytes(status.ramUsed)} / ${formatBytes(memTotal)} (${memPct.toFixed(0)}%)`
              : privacyMode
                ? "—"
                : `— / ${formatBytes(memTotal)}`
          }
          online={status.online}
        />
        <Meter
          icon="disk"
          label="DISK"
          value={diskPct}
          detail={
            privacyMode
              ? status.online
                ? `${diskPct.toFixed(0)}%`
                : "—"
              : `${formatBytes(status.diskUsed)} / ${formatBytes(diskTotal)} (${diskPct.toFixed(0)}%)`
          }
          online={status.online}
        />
      </div>

      {!compact && showPingTrend ? (
        <PingTrend
          ping={ping}
          online={status.online}
          themeSettings={themeSettings}
          privacyMode={privacyMode}
        />
      ) : null}

      {canShowTags && tags.length > 0 && !compact ? (
        <div className="sh-tags">
          {tags.slice(0, 4).map((tag) => (
            <span key={tag} className="sh-tag-chip">
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {privacyMode ? null : (
        <div className="sh-node-foot">
          <span className="sh-net-in sh-net-arrow--down" title="下行速率">
            {formatSpeedCompact(status.online ? status.netIn : 0)}
          </span>
          <span className="sh-net-out sh-net-arrow--up" title="上行速率">
            {formatSpeedCompact(status.online ? status.netOut : 0)}
          </span>
          <span className="sh-uptime-inline" title="运行时长">
            <MetricIcon name="uptime" size={17} />
            {status.online ? formatUptime(status.uptime) : "—"}
          </span>
          <span className="sh-net-in sh-net-arrow--down sh-net-total" title="累计下行流量">
            {formatBytes(status.netTotalDown, 1)}
          </span>
          <span className="sh-net-out sh-net-arrow--up sh-net-total" title="累计上行流量">
            {formatBytes(status.netTotalUp, 1)}
          </span>
        </div>
      )}
    </article>
  );
});
