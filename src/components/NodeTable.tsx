import { FlagIcon } from "@/components/FlagIcon";
import { MetricIcon } from "@/components/MetricIcon";
import type { NodeWithStatus, SortDir, SortKey } from "@/types/komari";
import {
  formatBytes,
  formatPercent,
  formatSpeedCompact,
  formatUptime,
} from "@/utils/format";

interface NodeTableProps {
  items: NodeWithStatus[];
  sortKey: SortKey;
  sortDir: SortDir;
  onChangeSort: (key: SortKey) => void;
  onSelect: (item: NodeWithStatus) => void;
}

export function NodeTable({
  items,
  sortKey,
  sortDir,
  onChangeSort,
  onSelect,
}: NodeTableProps) {
  const arrow = (key: SortKey) => (sortKey === key ? (sortDir === "asc" ? "↑" : "↓") : "");

  return (
    <div className="ba-panel sh-table-panel">
      <div className="sh-table-scroll">
        <table className="sh-table">
          <thead>
            <tr>
              <th>
                <button type="button" className="sh-th-btn" onClick={() => onChangeSort("name")}>
                  节点 {arrow("name")}
                </button>
              </th>
              <th>状态</th>
              <th>分组 / 系统</th>
              <th>
                <button type="button" className="sh-th-btn" onClick={() => onChangeSort("cpu")}>
                  <MetricIcon name="cpu" size={15} /> CPU {arrow("cpu")}
                </button>
              </th>
              <th>
                <button type="button" className="sh-th-btn" onClick={() => onChangeSort("ram")}>
                  <MetricIcon name="ram" size={15} /> 内存 {arrow("ram")}
                </button>
              </th>
              <th>
                <button type="button" className="sh-th-btn" onClick={() => onChangeSort("disk")}>
                  <MetricIcon name="disk" size={15} /> 磁盘 {arrow("disk")}
                </button>
              </th>
              <th>
                <button type="button" className="sh-th-btn" onClick={() => onChangeSort("netIn")}>
                  <MetricIcon name="net" size={15} /> 网络 ↓ / ↑ {arrow("netIn")}
                </button>
              </th>
              <th>
                <button type="button" className="sh-th-btn" onClick={() => onChangeSort("uptime")}>
                  <MetricIcon name="uptime" size={15} /> 运行时长 {arrow("uptime")}
                </button>
              </th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const { node, status } = item;
              const memTotal = status.ramTotal || node.mem_total || 0;
              const diskTotal = status.diskTotal || node.disk_total || 0;
              const memPct = formatPercent(status.ramUsed, memTotal);
              const diskPct = formatPercent(status.diskUsed, diskTotal);

              return (
                <tr key={node.uuid}>
                  <td style={{ fontWeight: 800, color: "var(--sh-navy)" }}>
                    <span className="sh-label-icon" style={{ gap: "0.42rem" }}>
                      <FlagIcon region={node.region} size="sm" />
                      <span>{node.name}</span>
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
                  <td style={{ color: "var(--sh-muted)", fontSize: "0.78rem" }}>
                    {[node.group, node.os].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td>
                    <div className="sh-table-bar-cell">
                      <span className="sh-table-cell-mono" style={{ minWidth: "46px" }}>
                        {status.online ? `${status.cpuUsage.toFixed(1)}%` : "—"}
                      </span>
                      <span className="sh-table-bar" aria-hidden="true">
                        <i
                          style={{
                            transform: `scaleX(${(
                              (status.online ? Math.min(100, Math.max(0, status.cpuUsage)) : 0) / 100
                            ).toFixed(4)})`,
                          }}
                        />
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="sh-table-bar-cell">
                      <span className="sh-table-cell-mono" style={{ minWidth: "40px" }}>
                        {status.online ? `${memPct.toFixed(0)}%` : "—"}
                      </span>
                      <span className="sh-table-bar" aria-hidden="true">
                        <i
                          style={{
                            transform: `scaleX(${(
                              (status.online ? Math.min(100, Math.max(0, memPct)) : 0) / 100
                            ).toFixed(4)})`,
                          }}
                        />
                      </span>
                    </div>
                  </td>
                  <td className="sh-table-cell-mono">
                    {diskPct.toFixed(0)}% ({formatBytes(status.diskUsed)})
                  </td>
                  <td className="sh-table-cell-mono">
                    {status.online
                      ? `↓ ${formatSpeedCompact(status.netIn)} / ↑ ${formatSpeedCompact(status.netOut)}`
                      : "—"}
                  </td>
                  <td className="sh-table-cell-mono">
                    {status.online ? formatUptime(status.uptime) : "—"}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="ba-button ba-button--secondary sh-detail-btn"
                      style={{ paddingInline: "0.75rem" }}
                      onClick={() => onSelect(item)}
                    >
                      详情
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
