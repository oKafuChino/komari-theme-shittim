import { memo } from "react";
import { FlagIcon } from "@/components/FlagIcon";
import { MetricIcon } from "@/components/MetricIcon";
import type { NodeWithStatus, SortDir, SortKey, ThemeSettings } from "@/types/komari";
import {
  formatBytesCompact,
  formatOsShort,
  formatPercent,
  formatSpeedCompact,
  formatUptime,
} from "@/utils/format";
import { getPrimaryPingSummary } from "@/utils/ping";

function tableBarTone(pct: number, online: boolean): string {
  if (!online) return "is-off";
  if (pct >= 88) return "is-high";
  if (pct >= 70) return "is-warn";
  return "";
}

interface NodeTableProps {
  items: NodeWithStatus[];
  sortKey: SortKey;
  sortDir: SortDir;
  privacyMode?: boolean;
  themeSettings?: ThemeSettings;
  onChangeSort: (key: SortKey) => void;
  onSelect: (item: NodeWithStatus) => void;
}

export const NodeTable = memo(function NodeTable({
  items,
  sortKey,
  sortDir,
  privacyMode = false,
  themeSettings,
  onChangeSort,
  onSelect,
}: NodeTableProps) {
  const arrow = (key: SortKey) => (sortKey === key ? (sortDir === "asc" ? "↑" : "↓") : "");
  const ariaSort = (key: SortKey): "ascending" | "descending" | "none" =>
    sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : "none";
  const showPing = themeSettings?.showPingTrend ?? true;

  return (
    <div className="ba-panel sh-table-panel">
      <div className="sh-table-scroll">
        <table className="sh-table">
          <thead>
            <tr>
              <th aria-sort={ariaSort("name")}>
                <button type="button" className="sh-th-btn" onClick={() => onChangeSort("name")}>
                  节点 {arrow("name")}
                </button>
              </th>
              <th>状态</th>
              <th>分组 / 系统</th>
              <th aria-sort={ariaSort("cpu")}>
                <button type="button" className="sh-th-btn" onClick={() => onChangeSort("cpu")}>
                  <MetricIcon name="cpu" size={14} /> CPU {arrow("cpu")}
                </button>
              </th>
              <th aria-sort={ariaSort("ram")}>
                <button type="button" className="sh-th-btn" onClick={() => onChangeSort("ram")}>
                  <MetricIcon name="ram" size={14} /> 内存 {arrow("ram")}
                </button>
              </th>
              <th aria-sort={ariaSort("disk")}>
                <button type="button" className="sh-th-btn" onClick={() => onChangeSort("disk")}>
                  <MetricIcon name="disk" size={14} /> 磁盘 {arrow("disk")}
                </button>
              </th>
              {showPing ? <th>延迟 / 丢包</th> : null}
              {privacyMode ? null : (
                <>
                  <th aria-sort={ariaSort("netIn")}>
                    <button type="button" className="sh-th-btn" onClick={() => onChangeSort("netIn")}>
                      <MetricIcon name="net" size={14} /> 网络 ↓ / ↑ {arrow("netIn")}
                    </button>
                  </th>
                  <th aria-sort={ariaSort("uptime")}>
                    <button type="button" className="sh-th-btn" onClick={() => onChangeSort("uptime")}>
                      <MetricIcon name="uptime" size={14} /> 运行时长 {arrow("uptime")}
                    </button>
                  </th>
                  <th>操作</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const { node, status, ping } = item;
              const memTotal = status.ramTotal || node.mem_total || 0;
              const diskTotal = status.diskTotal || node.disk_total || 0;
              const memPct = formatPercent(status.ramUsed, memTotal);
              const diskPct = formatPercent(status.diskUsed, diskTotal);
              const cpuPct = status.online ? Math.min(100, Math.max(0, status.cpuUsage)) : 0;
              const fullGroupOs = [node.group, node.os].filter(Boolean).join(" · ") || "—";
              const shortGroupOs =
                [node.group, node.os ? formatOsShort(node.os) : ""].filter(Boolean).join(" · ") ||
                "—";
              const pingSummary =
                showPing && status.online
                  ? getPrimaryPingSummary(ping, themeSettings, privacyMode)
                  : null;

              return (
                <tr
                  key={node.uuid}
                  className={privacyMode ? undefined : "sh-table-row--clickable"}
                  role={privacyMode ? undefined : "link"}
                  tabIndex={privacyMode ? undefined : 0}
                  aria-label={privacyMode ? undefined : `查看 ${node.name} 详情`}
                  onClick={
                    privacyMode
                      ? undefined
                      : (e) => {
                          const target = e.target as HTMLElement | null;
                          if (target?.closest("button, a, input, select, textarea")) return;
                          const sel = window.getSelection();
                          if (sel && sel.toString().length > 0) return;
                          onSelect(item);
                        }
                  }
                  onKeyDown={
                    privacyMode
                      ? undefined
                      : (e) => {
                          const target = e.target as HTMLElement | null;
                          if (target?.closest("button, a, input, select, textarea")) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelect(item);
                          }
                        }
                  }
                >
                  <td className="sh-table-node-cell">
                    <span className="sh-label-icon sh-table-node-inner" title={node.name}>
                      <FlagIcon region={node.region} size="sm" />
                      <span className="sh-ellipsis">{node.name}</span>
                    </span>
                  </td>
                  <td>
                    <span
                      className={`sh-status ${status.online ? "sh-status--online" : "sh-status--offline"}`}
                    >
                      <span className="sh-status__dot" aria-hidden="true" />
                      {status.online ? "ONLINE" : "OFFLINE"}
                    </span>
                  </td>
                  <td className="sh-table-os-cell" title={fullGroupOs}>
                    <span className="sh-ellipsis">{shortGroupOs}</span>
                  </td>
                  <td>
                    <div className="sh-table-bar-cell">
                      <span className="sh-table-cell-mono sh-table-pct">
                        {status.online ? `${cpuPct.toFixed(1)}%` : "—"}
                      </span>
                      <span className="sh-table-bar" aria-hidden="true">
                        {status.online && cpuPct > 0 ? (
                          <span className={`sh-table-bar__cap ${tableBarTone(cpuPct, status.online)}`} />
                        ) : null}
                        <i
                          className={tableBarTone(cpuPct, status.online)}
                          style={{ transform: `scaleX(${(cpuPct / 100).toFixed(4)})` }}
                        />
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="sh-table-bar-cell">
                      <span className="sh-table-cell-mono sh-table-pct-sm">
                        {status.online ? `${memPct.toFixed(0)}%` : "—"}
                      </span>
                      <span className="sh-table-bar" aria-hidden="true">
                        {status.online && memPct > 0 ? (
                          <span className={`sh-table-bar__cap ${tableBarTone(memPct, status.online)}`} />
                        ) : null}
                        <i
                          className={tableBarTone(memPct, status.online)}
                          style={{
                            transform: `scaleX(${(
                              (status.online ? Math.min(100, Math.max(0, memPct)) : 0) / 100
                            ).toFixed(4)})`,
                          }}
                        />
                      </span>
                    </div>
                  </td>
                  <td>
                    <div
                      className={`sh-table-bar-cell sh-table-bar-cell--disk ${
                        privacyMode ? "is-privacy" : ""
                      }`}
                    >
                      <span className="sh-table-cell-mono sh-table-pct-sm">
                        {privacyMode && !status.online ? "—" : `${diskPct.toFixed(0)}%`}
                      </span>
                      <span className="sh-table-bar" aria-hidden="true">
                        {(!privacyMode || status.online) && diskPct > 0 ? (
                          <span
                            className={`sh-table-bar__cap ${tableBarTone(
                              diskPct,
                              !privacyMode || status.online,
                            )}`}
                          />
                        ) : null}
                        <i
                          className={tableBarTone(diskPct, !privacyMode || status.online)}
                          style={{
                            transform: `scaleX(${(
                              (!privacyMode || status.online
                                ? Math.min(100, Math.max(0, diskPct))
                                : 0) / 100
                            ).toFixed(4)})`,
                          }}
                        />
                      </span>
                      {privacyMode ? null : (
                        <span className="sh-table-cell-mono sh-table-disk-size">
                          {formatBytesCompact(status.diskUsed)}
                        </span>
                      )}
                    </div>
                  </td>
                  {showPing ? (
                    <td
                      className={`sh-table-cell-mono sh-table-ping-cell ${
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
                      {pingSummary ? (
                        <span
                          className={
                            pingSummary.severity === "bad" ? "sh-table-ping-alert" : undefined
                          }
                        >
                          {pingSummary.compactLabel}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  ) : null}
                  {privacyMode ? null : (
                    <>
                      <td className="sh-table-cell-mono sh-table-net-cell">
                        {status.online
                          ? `↓${formatSpeedCompact(status.netIn)} ↑${formatSpeedCompact(status.netOut)}`
                          : "—"}
                      </td>
                      <td className="sh-table-cell-mono">
                        {status.online ? formatUptime(status.uptime) : "—"}
                      </td>
                      <td className="sh-table-action-cell">
                        <button
                          type="button"
                          className="ba-button ba-button--secondary sh-detail-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelect(item);
                          }}
                        >
                          详情
                        </button>
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
});
