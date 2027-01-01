import { memo, type CSSProperties } from "react";
import { FlagIcon } from "@/components/FlagIcon";
import { MetricIcon } from "@/components/MetricIcon";
import { OsIcon } from "@/components/OsIcon";
import type { DensityMode, NodeWithStatus, ThemeSettings } from "@/types/komari";
import {
  formatBytesCompact,
  formatPercent,
  formatSpeedCompact,
  formatUptime,
  padIndex,
  parseTags,
} from "@/utils/format";
import { getPrimaryPingSummary } from "@/utils/ping";

interface NodeListRowProps {
  item: NodeWithStatus;
  index: number;
  density: DensityMode;
  showTags?: boolean;
  privacyMode?: boolean;
  themeSettings?: ThemeSettings;
  onSelect: (item: NodeWithStatus) => void;
}

export const NodeListRow = memo(function NodeListRow({
  item,
  index,
  density,
  showTags = true,
  privacyMode = false,
  themeSettings,
  onSelect,
}: NodeListRowProps) {
  const { node, status, ping } = item;
  const memTotal = status.ramTotal || node.mem_total || 0;
  const diskTotal = status.diskTotal || node.disk_total || 0;
  const memPct = formatPercent(status.ramUsed, memTotal);
  const diskPct = formatPercent(status.diskUsed, diskTotal);
  const tags = parseTags(node.tags);
  const compact = density === "compact";
  const showPing = themeSettings?.showPingTrend ?? true;
  const pingSummary =
    showPing && status.online ? getPrimaryPingSummary(ping, themeSettings, privacyMode) : null;

  const staggerMs = Math.min(index * 28, 240);

  return (
    <li
      data-node-uuid={node.uuid}
      className={`ba-content-row ba-content-row--accent sh-list-row ${
        compact ? "sh-list-row--compact" : ""
      } ${status.online ? "" : "sh-list-row--offline"}`}
      style={{ "--sh-stagger-delay": `${staggerMs}ms` } as CSSProperties}
    >
      <div className="ba-content-row__code sh-list-code" aria-hidden="true">
        {padIndex(index)}
      </div>

      <div className="ba-content-row__body">
        <h3 className="sh-label-icon">
          <FlagIcon region={node.region} />
          <span>{node.name}</span>
        </h3>
        <p className="sh-node-os">
          <OsIcon os={node.os} size={14} />
          <span>{node.os || "未知系统"}</span>
        </p>
        <div className="ba-content-row__meta">
          <span
            className={`sh-status ${status.online ? "sh-status--online" : "sh-status--offline"}`}
          >
            <span className="sh-status__dot" aria-hidden="true" />
            {status.online ? "ONLINE" : "OFFLINE"}
          </span>
          {!privacyMode && showTags && !compact
            ? tags.slice(0, 3).map((tag) => (
                <span key={tag} className="sh-tag-chip">
                  {tag}
                </span>
              ))
            : null}
        </div>
      </div>

      <div className={`sh-list-metrics ${showPing ? "has-ping" : ""} ${privacyMode ? "is-privacy" : ""}`}>
        <div className="sh-list-metric">
          <span className="sh-list-metric__lbl sh-label-icon">
            <MetricIcon name="cpu" size={14} /> CPU
          </span>
          <span className="sh-list-metric__val">
            {status.online ? `${status.cpuUsage.toFixed(1)}%` : "—"}
          </span>
        </div>
        <div className="sh-list-metric">
          <span className="sh-list-metric__lbl sh-label-icon">
            <MetricIcon name="ram" size={14} /> RAM
          </span>
          <span className="sh-list-metric__val">
            {status.online
              ? privacyMode
                ? `${memPct.toFixed(0)}%`
                : `${memPct.toFixed(0)}% · ${formatBytesCompact(status.ramUsed)}`
              : "—"}
          </span>
        </div>
        <div className="sh-list-metric">
          <span className="sh-list-metric__lbl sh-label-icon">
            <MetricIcon name="disk" size={14} /> DISK
          </span>
          <span className="sh-list-metric__val">
            {privacyMode
              ? status.online
                ? `${diskPct.toFixed(0)}%`
                : "—"
              : `${diskPct.toFixed(0)}% · ${formatBytesCompact(status.diskUsed)}`}
          </span>
        </div>
        {privacyMode ? null : (
          <>
            <div className="sh-list-metric">
              <span className="sh-list-metric__lbl sh-label-icon">
                <MetricIcon name="net" size={14} /> NET ↓ / ↑
              </span>
              <span className="sh-list-metric__val">
                {status.online
                  ? `${formatSpeedCompact(status.netIn)} / ${formatSpeedCompact(status.netOut)}`
                  : "—"}
              </span>
            </div>
            <div className="sh-list-metric">
              <span className="sh-list-metric__lbl sh-label-icon">
                <MetricIcon name="uptime" size={14} /> UP
              </span>
              <span className="sh-list-metric__val">
                {status.online ? formatUptime(status.uptime) : "—"}
              </span>
            </div>
          </>
        )}
        {showPing ? (
          <div className="sh-list-metric sh-list-metric--ping">
            <span className="sh-list-metric__lbl">PING</span>
            <span
              className={`sh-list-metric__val ${
                pingSummary
                  ? pingSummary.severity === "bad"
                    ? "sh-ping-tone--bad"
                    : pingSummary.severity === "warn"
                      ? "sh-ping-tone--warn"
                      : ""
                  : ""
              }`}
              title={
                pingSummary
                  ? `${pingSummary.taskName} · ${pingSummary.label}`
                  : undefined
              }
            >
              {pingSummary ? pingSummary.label : "—"}
            </span>
          </div>
        ) : null}
      </div>

      {privacyMode ? null : (
        <button
          type="button"
          className="ba-button sh-detail-btn"
          style={{ minWidth: "74px", minHeight: "38px" }}
          onClick={() => onSelect(item)}
        >
          详情
        </button>
      )}
    </li>
  );
});
