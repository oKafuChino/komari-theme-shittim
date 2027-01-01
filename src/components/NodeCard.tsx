import type { CSSProperties } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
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
  return (
    <div className="sh-meter">
      <div className="sh-meter__head">
        <span className="sh-meter__label">
          <MetricIcon name={icon} size={17} />
          {label}
        </span>
        <span className="sh-meter__val">{detail}</span>
      </div>
      <div className="sh-meter__track" aria-hidden="true">
        <div
          className={`sh-meter__fill ${fillTone(clamped, online)}`}
          style={{ transform: `scaleX(${(clamped / 100).toFixed(4)})` }}
        />
      </div>
    </div>
  );
}

interface NodeCardProps {
  item: NodeWithStatus;
  index: number;
  density: DensityMode;
  themeSettings?: ThemeSettings;
  onSelect: (item: NodeWithStatus) => void;
}

export function NodeCard({ item, index, density, themeSettings, onSelect }: NodeCardProps) {
  const { node, status, ping } = item;
  const memTotal = status.ramTotal || node.mem_total || 0;
  const diskTotal = status.diskTotal || node.disk_total || 0;
  const memPct = formatPercent(status.ramUsed, memTotal);
  const diskPct = formatPercent(status.diskUsed, diskTotal);
  const tags = parseTags(node.tags);
  const compact = density === "compact";
  const showPingTrend = themeSettings?.showPingTrend ?? true;
  const showTags = themeSettings?.showNodeTags ?? true;
  const staggerMs = Math.min(index * 30, 240);

  return (
    <article
      data-node-uuid={node.uuid}
      className={`sh-node-card sh-node-card--clickable ${compact ? "sh-node-card--compact" : ""} ${
        status.online ? "" : "sh-node-card--offline"
      }`}
      style={{ "--sh-stagger-delay": `${staggerMs}ms` } as CSSProperties}
      role="link"
      tabIndex={0}
      aria-label={`查看 ${node.name} 详情`}
      onClick={() => onSelect(item)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(item);
        }
      }}
    >
      <img
        src="./ba/background/Image_AngleBtn_Deco.png"
        alt=""
        aria-hidden="true"
        className="sh-node-card__deco"
      />

      <div className="sh-node-head">
        <div className="sh-node-title-group">
          <div className="sh-node-title-line">
            <FlagIcon region={node.region} />
            <h3 className="sh-node-name" title={node.name}>
              {node.name}
            </h3>
          </div>
          <p className="sh-node-spec sh-node-os">
            <OsIcon os={node.os} size={14} />
            <span>{node.os || "未知系统"}</span>
          </p>
        </div>

        <span
          className={`sh-status ${status.online ? "sh-status--online" : "sh-status--offline"}`}
        >
          <span className="sh-status__dot" aria-hidden="true" />
          {status.online ? "ONLINE" : "OFFLINE"}
        </span>
      </div>

      <div className="sh-meters">
        <Meter
          icon="cpu"
          label="CPU"
          value={status.cpuUsage}
          detail={
            status.online
              ? `${status.cpuUsage.toFixed(1)}% · L1 ${status.load1.toFixed(2)}`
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
              ? `${formatBytes(status.ramUsed)} / ${formatBytes(memTotal)} (${memPct.toFixed(0)}%)`
              : `— / ${formatBytes(memTotal)}`
          }
          online={status.online}
        />
        <Meter
          icon="disk"
          label="DISK"
          value={diskPct}
          detail={`${formatBytes(status.diskUsed)} / ${formatBytes(diskTotal)} (${diskPct.toFixed(0)}%)`}
          online={status.online}
        />
      </div>

      {!compact && showPingTrend ? (
        <PingTrend ping={ping} online={status.online} themeSettings={themeSettings} />
      ) : null}

      {showTags && tags.length > 0 && !compact ? (
        <div className="sh-tags">
          {tags.slice(0, 4).map((tag) => (
            <span key={tag} className="sh-tag-chip">
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      <div className="sh-node-foot">
        <div className="sh-net-stats">
          <span className="sh-net-in" title="下行速率">
            <ArrowDown size={12} aria-hidden="true" />
            {formatSpeedCompact(status.online ? status.netIn : 0)}
          </span>
          <span className="sh-net-out" title="上行速率">
            <ArrowUp size={12} aria-hidden="true" />
            {formatSpeedCompact(status.online ? status.netOut : 0)}
          </span>
        </div>

        <span className="sh-uptime-inline" title="运行时长">
          <MetricIcon name="uptime" size={14} />
          {status.online ? formatUptime(status.uptime) : "—"}
        </span>
      </div>
    </article>
  );
}
