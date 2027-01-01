import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { FlagIcon } from "@/components/FlagIcon";
import { MetricIcon } from "@/components/MetricIcon";
import { OsIcon } from "@/components/OsIcon";
import { PingTrend } from "@/components/PingTrend";
import { Sparkline } from "@/components/Sparkline";
import type { NodeWithStatus, ThemeSettings } from "@/types/komari";
import {
  formatBytes,
  formatDateShort,
  formatPercent,
  formatSpeed,
  formatUptime,
  parseTags,
} from "@/utils/format";

interface NodeDetailPageProps {
  item: NodeWithStatus;
  themeSettings?: ThemeSettings;
  onBack: () => void;
  prevNode?: NodeWithStatus;
  nextNode?: NodeWithStatus;
  onSelectNode: (item: NodeWithStatus, direction?: "prev" | "next") => void;
  slideDirection?: "prev" | "next" | null;
}

export function NodeDetailPage({
  item,
  themeSettings,
  onBack,
  prevNode,
  nextNode,
  onSelectNode,
  slideDirection = null,
}: NodeDetailPageProps) {
  const { node, status, history, ping } = item;
  const memTotal = status.ramTotal || node.mem_total || 0;
  const swapTotal = status.swapTotal || node.swap_total || 0;
  const diskTotal = status.diskTotal || node.disk_total || 0;
  const memPct = formatPercent(status.ramUsed, memTotal);
  const swapPct = formatPercent(status.swapUsed, swapTotal);
  const diskPct = formatPercent(status.diskUsed, diskTotal);
  const tags = parseTags(node.tags);
  const showPingTrend = themeSettings?.showPingTrend ?? true;
  const slideClass =
    slideDirection === "prev"
      ? "sh-detail-content sh-detail-slide-prev"
      : slideDirection === "next"
        ? "sh-detail-content sh-detail-slide-next"
        : "sh-detail-content";

  return (
    <section className="sh-detail-page" aria-label={`${node.name} 节点详情`}>
      <div className="sh-detail-nav">
        <div className="sh-detail-nav__left">
          <button
            type="button"
            className="ba-button ba-button--white ba-button--sm"
            onClick={onBack}
          >
            <ArrowLeft className="sh-icon-inline" aria-hidden="true" />
            返回列表
          </button>
          <span className="sh-breadcrumb" aria-hidden="true">
            <span>节点总览</span>
            <span className="sh-breadcrumb__sep">/</span>
            <strong>{node.name}</strong>
          </span>
        </div>

        {prevNode || nextNode ? (
          <div className="sh-detail-nav__right">
            <button
              type="button"
              className="ba-button ba-button--white ba-button--sm ba-button--flat"
              disabled={!prevNode}
              onClick={() => prevNode && onSelectNode(prevNode, "prev")}
              title={prevNode ? `上一节点：${prevNode.node.name}` : undefined}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              上一节点
            </button>
            <button
              type="button"
              className="ba-button ba-button--white ba-button--sm ba-button--flat"
              disabled={!nextNode}
              onClick={() => nextNode && onSelectNode(nextNode, "next")}
              title={nextNode ? `下一节点：${nextNode.node.name}` : undefined}
            >
              下一节点
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      <div key={node.uuid} className={slideClass}>

      <div className="ba-card sh-detail-hero">
        <div className="ba-card__content">
          <div className="sh-detail-hero__top">
            <div className="sh-detail-hero__title">
              <FlagIcon region={node.region} size="lg" />
              <h2>{node.name}</h2>
              <span
                className={`sh-status ${status.online ? "sh-status--online" : "sh-status--offline"}`}
              >
                <span className="sh-status__dot" aria-hidden="true" />
                {status.online ? "ONLINE" : "OFFLINE"}
              </span>
              {node.group ? <span className="ba-tag">{node.group}</span> : null}
            </div>

            <div className="sh-detail-hero__stats">
              <span className="sh-net-in">
                <ArrowDown size={14} aria-hidden="true" />
                {formatSpeed(status.online ? status.netIn : 0)}
              </span>
              <span className="sh-net-out">
                <ArrowUp size={14} aria-hidden="true" />
                {formatSpeed(status.online ? status.netOut : 0)}
              </span>
            </div>
          </div>

          <div className="sh-detail-hero__meta">
            <span className="sh-node-os">
              <OsIcon os={node.os} size={15} />
              <span>{node.os || "未知系统"}</span>
            </span>
            <span className="sh-detail-meta-item">
              运行时长：{status.online ? formatUptime(status.uptime) : "—"}
            </span>
            <span className="sh-detail-meta-item">
              负载：{status.load1.toFixed(2)} / {status.load5.toFixed(2)} / {status.load15.toFixed(2)}
            </span>
          </div>

          {node.public_remark ? <p className="sh-detail-remark">{node.public_remark}</p> : null}

          {tags.length > 0 ? (
            <div className="sh-tags" style={{ marginTop: "0.55rem" }}>
              {tags.map((tag) => (
                <span key={tag} className="sh-tag-chip">
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="sh-detail-gauges">
        <div className="sh-gauge-card">
          <span className="sh-gauge-card__lbl">
            <MetricIcon name="cpu" size={18} />
            CPU 使用率
          </span>
          <span className="sh-gauge-card__val">
            {status.online ? `${status.cpuUsage.toFixed(1)}%` : "—"}
          </span>
          <div className="sh-meter__track" aria-hidden="true">
            <div
              className={`sh-meter__fill ${!status.online ? "sh-meter__fill--off" : ""}`}
              style={{
                transform: `scaleX(${(
                  (status.online ? Math.min(100, Math.max(0, status.cpuUsage)) : 0) / 100
                ).toFixed(4)})`,
              }}
            />
          </div>
          <span className="sh-gauge-card__sub">{node.cpu_cores ?? "—"} 核心</span>
        </div>

        <div className="sh-gauge-card">
          <span className="sh-gauge-card__lbl">
            <MetricIcon name="ram" size={18} />
            物理内存 RAM
          </span>
          <span className="sh-gauge-card__val">
            {status.online ? `${memPct.toFixed(1)}%` : "—"}
          </span>
          <div className="sh-meter__track" aria-hidden="true">
            <div
              className={`sh-meter__fill ${!status.online ? "sh-meter__fill--off" : ""}`}
              style={{
                transform: `scaleX(${(
                  (status.online ? Math.min(100, Math.max(0, memPct)) : 0) / 100
                ).toFixed(4)})`,
              }}
            />
          </div>
          <span className="sh-gauge-card__sub">
            {formatBytes(status.ramUsed)} / {formatBytes(memTotal)}
          </span>
        </div>

        <div className="sh-gauge-card">
          <span className="sh-gauge-card__lbl">
            <MetricIcon name="disk" size={18} />
            磁盘存储 DISK
          </span>
          <span className="sh-gauge-card__val">{diskPct.toFixed(1)}%</span>
          <div className="sh-meter__track" aria-hidden="true">
            <div
              className="sh-meter__fill"
              style={{
                transform: `scaleX(${(Math.min(100, Math.max(0, diskPct)) / 100).toFixed(4)})`,
              }}
            />
          </div>
          <span className="sh-gauge-card__sub">
            {formatBytes(status.diskUsed)} / {formatBytes(diskTotal)}
          </span>
        </div>

        {swapTotal > 0 ? (
          <div className="sh-gauge-card">
            <span className="sh-gauge-card__lbl">
              <MetricIcon name="swap" size={18} />
              交换分区 SWAP
            </span>
            <span className="sh-gauge-card__val">{swapPct.toFixed(1)}%</span>
            <div className="sh-meter__track" aria-hidden="true">
              <div
                className="sh-meter__fill"
                style={{
                  transform: `scaleX(${(Math.min(100, Math.max(0, swapPct)) / 100).toFixed(4)})`,
                }}
              />
            </div>
            <span className="sh-gauge-card__sub">
              {formatBytes(status.swapUsed)} / {formatBytes(swapTotal)}
            </span>
          </div>
        ) : null}
      </div>

      {showPingTrend ? (
        <div className="ba-panel" style={{ padding: "1.05rem 1.2rem" }}>
          <div className="sh-section-head" style={{ marginBottom: "0.7rem" }}>
            <h3 className="ba-option-title sh-label-icon" style={{ margin: 0, paddingBottom: 0, borderBottom: 0, fontWeight: 800, color: "var(--sh-navy)" }}>
              <MetricIcon name="net" size={20} />
              延迟与丢包监测
            </h3>
            <span className="sh-ping-window">
              近 {Math.max(1, Math.min(24, Math.round(Number(themeSettings?.pingHours ?? 1))))}h
            </span>
          </div>
          <PingTrend ping={ping} online={status.online} themeSettings={themeSettings} bars={42} />
        </div>
      ) : null}

      <div className="sh-detail-charts">
        <div className="sh-chart-box" style={{ marginTop: 0 }}>
          <div className="sh-chart-box__head">
            <span>CPU / 内存会话曲线（实线 CPU · 虚线 RAM）</span>
            <span style={{ fontFamily: "var(--sh-mono)" }}>{history.length} 采样点</span>
          </div>
          <Sparkline
            values={history.map((p) => p.cpu)}
            secondaryValues={history.map((p) => p.ramPct)}
            timestamps={history.map((p) => p.ts)}
            width={520}
            height={88}
            max={100}
            color="#24a4db"
            fill="#72daff"
            secondaryColor="var(--sh-spark-secondary, #2d4c72)"
            interactive
            primaryLabel="CPU"
            secondaryLabel="RAM"
            formatValue={(v) => `${v.toFixed(1)}%`}
          />
        </div>
        <div className="sh-chart-box" style={{ marginTop: 0 }}>
          <div className="sh-chart-box__head">
            <span>实时网络速率（实线下行 · 虚线上行）</span>
            <span style={{ fontFamily: "var(--sh-mono)" }}>
              ↓ {formatSpeed(status.netIn)} · ↑ {formatSpeed(status.netOut)}
            </span>
          </div>
          <Sparkline
            values={history.map((p) => p.netIn)}
            secondaryValues={history.map((p) => p.netOut)}
            timestamps={history.map((p) => p.ts)}
            width={520}
            height={88}
            color="#0e82b5"
            fill="#86e5ff"
            secondaryColor="var(--sh-spark-secondary, #2d4c72)"
            interactive
            primaryLabel="下行"
            secondaryLabel="上行"
            formatValue={formatSpeed}
          />
        </div>
      </div>

      <div className="sh-detail-specs">
        <h3 className="ba-option-title" style={{ fontWeight: 800, color: "var(--sh-navy)" }}>
          系统与硬件规格
        </h3>
        <dl className="sh-spec-table">
          <div className="sh-spec-item">
            <dt>操作系统</dt>
            <dd>{node.os || "—"}</dd>
          </div>
          <div className="sh-spec-item">
            <dt>系统架构</dt>
            <dd>{node.arch || "—"}</dd>
          </div>
          <div className="sh-spec-item">
            <dt>CPU 型号</dt>
            <dd>{node.cpu_name || "—"}</dd>
          </div>
          <div className="sh-spec-item">
            <dt>虚拟化类型</dt>
            <dd>{node.virtualization || "—"}</dd>
          </div>
          <div className="sh-spec-item">
            <dt>内核版本</dt>
            <dd>{node.kernel_version || "—"}</dd>
          </div>
          <div className="sh-spec-item">
            <dt>GPU</dt>
            <dd>{node.gpu_name || "—"}</dd>
          </div>
          <div className="sh-spec-item">
            <dt>累计下行流量</dt>
            <dd>{formatBytes(status.netTotalDown)}</dd>
          </div>
          <div className="sh-spec-item">
            <dt>累计上行流量</dt>
            <dd>{formatBytes(status.netTotalUp)}</dd>
          </div>
          <div className="sh-spec-item">
            <dt>进程数</dt>
            <dd>{status.process || "—"}</dd>
          </div>
          <div className="sh-spec-item">
            <dt>连接数 (TCP / UDP)</dt>
            <dd>
              {status.connectionsTcp} / {status.connectionsUdp}
            </dd>
          </div>
          {node.traffic_limit ? (
            <div className="sh-spec-item">
              <dt>流量限额</dt>
              <dd>
                {formatBytes(node.traffic_limit)} ({node.traffic_limit_type || "sum"})
              </dd>
            </div>
          ) : null}
          {node.expired_at ? (
            <div className="sh-spec-item">
              <dt>到期时间</dt>
              <dd>{formatDateShort(node.expired_at)}</dd>
            </div>
          ) : null}
          {typeof node.price === "number" && node.price > 0 ? (
            <div className="sh-spec-item">
              <dt>费用 / 周期</dt>
              <dd>
                {node.currency || ""}
                {node.price}
                {node.billing_cycle ? ` / ${node.billing_cycle}d` : ""}
              </dd>
            </div>
          ) : null}
          {status.updatedAt ? (
            <div className="sh-spec-item">
              <dt>最近上报</dt>
              <dd>{formatDateShort(status.updatedAt)}</dd>
            </div>
          ) : null}
          <div className="sh-spec-item">
            <dt>节点 UUID</dt>
            <dd>{node.uuid}</dd>
          </div>
        </dl>
      </div>
      </div>
    </section>
  );
}
