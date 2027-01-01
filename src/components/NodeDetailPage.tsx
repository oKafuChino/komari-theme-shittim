import { memo, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp } from "lucide-react";
import { fetchNodeLoadHistory, fetchNodePingHistory } from "@/api/komari";
import { createMockLoadHistory, createMockPingData } from "@/api/mock";
import { FlagIcon } from "@/components/FlagIcon";
import { HistoryChart, type ChartSeries } from "@/components/HistoryChart";
import { MetricIcon } from "@/components/MetricIcon";
import { OsIcon } from "@/components/OsIcon";
import type {
  ConnectionMode,
  HistoryRangeKey,
  LoadHistoryPoint,
  NodeLoadHistoryData,
  NodePingData,
  NodeWithStatus,
  ThemeSettings,
} from "@/types/komari";
import { HISTORY_RANGES } from "@/utils/chart";
import {
  formatBytes,
  formatBytesCompact,
  formatDateShort,
  formatDateTime,
  formatPercent,
  formatRelativeTime,
  formatSpeed,
  formatUptime,
  parseTags,
} from "@/utils/format";
import { formatLatencySpaced, selectPingTasks, summarizePingWindow } from "@/utils/ping";

const HISTORY_CACHE_TTL_MS = 20_000;
const MAX_CACHE_ENTRIES = 24;
const loadCache = new Map<string, NodeLoadHistoryData>();
const pingCache = new Map<string, NodePingData>();

function lruGet<T>(cache: Map<string, T>, key: string): T | undefined {
  const value = cache.get(key);
  if (value !== undefined) {
    cache.delete(key);
    cache.set(key, value);
  }
  return value;
}

function lruSet<T>(cache: Map<string, T>, key: string, value: T): void {
  if (cache.has(key)) {
    cache.delete(key);
  }
  cache.set(key, value);
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
}

const fmtPctTick = (v: number) => `${Math.round(v)}%`;
const fmtPctVal = (v: number) => `${v.toFixed(1)}%`;
const fmtLoadTick = (v: number) => (v >= 10 ? v.toFixed(0) : v.toFixed(v < 1 ? 2 : 1));
const fmtNetTick = (v: number) => `${formatBytesCompact(v)}/s`;
const fmtMsTick = (v: number) => `${Math.round(v)}ms`;
const fmtMsVal = (v: number) => formatLatencySpaced(v);

const PING_CHART_STYLES = [
  { color: "var(--sh-chart-ping-1, #0284c7)", dash: undefined },
  { color: "var(--sh-chart-ping-2, #0d9488)", dash: "5 3" },
  { color: "var(--sh-chart-ping-3, #d97706)", dash: "2.5 3" },
  { color: "var(--sh-chart-ping-4, #e05a3a)", dash: "6 2 1.5 2" },
] as const;

const ReportedTime = memo(function ReportedTime({ iso }: { iso: string }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const rel = formatRelativeTime(iso, nowMs);
  return (
    <dd>
      <span>{formatDateTime(iso)}</span>
      {rel ? <span className="sh-reported-rel"> · {rel}</span> : null}
    </dd>
  );
});

interface NodeDetailPageProps {
  item: NodeWithStatus;
  mode: ConnectionMode;
  themeSettings?: ThemeSettings;
  onBack: () => void;
}

function cacheKey(uuid: string, hours: number): string {
  return `${uuid}:${hours}`;
}

function isFresh(updatedAt: number | undefined): boolean {
  return typeof updatedAt === "number" && Date.now() - updatedAt < HISTORY_CACHE_TTL_MS;
}

function mergeLivePoint(
  base: LoadHistoryPoint[],
  livePoint: LoadHistoryPoint | null,
  hours: number,
): LoadHistoryPoint[] {
  if (!livePoint) return base;
  const cutoff = livePoint.ts - hours * 3600_000;
  const trimmed = base.filter((p) => p.ts >= cutoff);
  if (trimmed.length === 0) return [livePoint];

  const last = trimmed[trimmed.length - 1];
  if (livePoint.ts <= last.ts) {
    return trimmed;
  }

  const minStepMs = hours <= 1 ? 10_000 : hours <= 6 ? 30_000 : hours <= 24 ? 120_000 : 600_000;
  if (livePoint.ts - last.ts < minStepMs && trimmed.length >= 2) {
    return [...trimmed.slice(0, -1), livePoint];
  }
  return [...trimmed, livePoint];
}

export function NodeDetailPage({
  item,
  mode,
  themeSettings,
  onBack,
}: NodeDetailPageProps) {
  const { node, status, history, ping: overviewPing } = item;
  const memTotal = status.ramTotal || node.mem_total || 0;
  const swapTotal = status.swapTotal || node.swap_total || 0;
  const diskTotal = status.diskTotal || node.disk_total || 0;
  const memPct = formatPercent(status.ramUsed, memTotal);
  const swapPct = formatPercent(status.swapUsed, swapTotal);
  const diskPct = formatPercent(status.diskUsed, diskTotal);
  const tags = parseTags(node.tags);
  const showPingTrend = themeSettings?.showPingTrend ?? true;

  const [rangeKey, setRangeKey] = useState<HistoryRangeKey>("1h");
  const activeRange =
    HISTORY_RANGES.find((r) => r.key === rangeKey) ?? HISTORY_RANGES[1];
  const rangeIdx = Math.max(
    0,
    HISTORY_RANGES.findIndex((r) => r.key === rangeKey),
  );
  const isLiveRange = activeRange.key === "live";
  const pingHours = isLiveRange ? 1 : activeRange.hours;

  const initialKey = cacheKey(node.uuid, pingHours);
  const [loadData, setLoadData] = useState<NodeLoadHistoryData | null>(() =>
    isLiveRange ? null : (lruGet(loadCache, cacheKey(node.uuid, activeRange.hours)) ?? null),
  );
  const [pingHistory, setPingHistory] = useState<NodePingData | null>(
    () => lruGet(pingCache, initialKey) ?? overviewPing ?? null,
  );
  const [isFetching, setIsFetching] = useState<boolean>(() =>
    isLiveRange ? false : !isFresh(loadCache.get(cacheKey(node.uuid, activeRange.hours))?.updatedAt),
  );
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [liveTail, setLiveTail] = useState<LoadHistoryPoint[]>([]);

  const fallbacksRef = useRef({ ramTotal: memTotal, swapTotal, diskTotal });
  fallbacksRef.current = { ramTotal: memTotal, swapTotal, diskTotal };
  const nodeRef = useRef(node);
  nodeRef.current = node;
  const overviewPingRef = useRef(overviewPing);
  overviewPingRef.current = overviewPing;

  useEffect(() => {
    setLiveTail([]);
  }, [node.uuid, activeRange.key]);

  // Append real-time WebSocket / polling updates cleanly onto the active history view.
  useEffect(() => {
    if (!status.online) return;
    const nowMs = Date.now();
    const parsedTs = status.updatedAt ? Date.parse(status.updatedAt) : NaN;
    // Align with local clock when server clock differs by > 60s so live points stay monotonic.
    const ts =
      Number.isFinite(parsedTs) && parsedTs > 0 && Math.abs(parsedTs - nowMs) < 60_000
        ? parsedTs
        : nowMs;
    const pt: LoadHistoryPoint = {
      ts,
      cpu: Math.min(100, Math.max(0, status.cpuUsage)),
      ramPct: memPct,
      ramUsed: status.ramUsed,
      ramTotal: memTotal,
      swapPct,
      swapUsed: status.swapUsed,
      swapTotal,
      diskPct,
      diskUsed: status.diskUsed,
      diskTotal,
      load1: Math.max(0, status.load1),
      netIn: Math.max(0, status.netIn),
      netOut: Math.max(0, status.netOut),
    };
    setLiveTail((prev) => {
      if (prev.length > 0 && prev[prev.length - 1].ts === pt.ts) return prev;
      return [...prev.slice(-59), pt];
    });
  }, [
    node.uuid,
    status.online,
    status.updatedAt,
    status.cpuUsage,
    status.ramUsed,
    memTotal,
    memPct,
    status.swapUsed,
    swapTotal,
    swapPct,
    status.diskUsed,
    diskTotal,
    diskPct,
    status.load1,
    status.netIn,
    status.netOut,
  ]);

  // Fetch historical load & ping records for the active node + range.
  useEffect(() => {
    const loadKey = cacheKey(node.uuid, activeRange.hours);
    const pingKey = cacheKey(node.uuid, pingHours);
    const cachedLoad = isLiveRange ? null : lruGet(loadCache, loadKey);
    const cachedPing = lruGet(pingCache, pingKey);

    setLoadData(cachedLoad ?? null);
    if (cachedPing) setPingHistory(cachedPing);
    else if (pingHours === 1 && overviewPingRef.current) setPingHistory(overviewPingRef.current);
    else setPingHistory(null);

    const controller = new AbortController();
    let disposed = false;
    let inFlight = false;

    const runFetch = async (silent: boolean) => {
      if (inFlight) return;
      inFlight = true;
      if (mode === "mock") {
        try {
          const mockLoad = isLiveRange
            ? null
            : createMockLoadHistory(node.uuid, activeRange.hours, nodeRef.current);
          const mockPing = createMockPingData(node.uuid, pingHours);
          if (mockLoad) lruSet(loadCache, loadKey, mockLoad);
          lruSet(pingCache, pingKey, mockPing);
          if (!disposed) {
            if (mockLoad) setLoadData(mockLoad);
            setPingHistory(mockPing);
            setFetchError(null);
            setIsFetching(false);
          }
        } finally {
          inFlight = false;
        }
        return;
      }

      if (!silent) setIsFetching(true);
      try {
        const [nextLoad, nextPing] = await Promise.all([
          isLiveRange
            ? Promise.resolve(null)
            : fetchNodeLoadHistory(
                node.uuid,
                activeRange.hours,
                nodeRef.current,
                fallbacksRef.current,
                controller.signal,
              ),
          showPingTrend
            ? fetchNodePingHistory(node.uuid, pingHours, controller.signal).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (disposed || controller.signal.aborted) return;

        if (nextLoad) {
          lruSet(loadCache, loadKey, nextLoad);
          setLoadData(nextLoad);
        }
        if (nextPing) {
          lruSet(pingCache, pingKey, nextPing);
          setPingHistory(nextPing);
        }
        setFetchError(null);
      } catch (err) {
        if (disposed || controller.signal.aborted) return;
        setFetchError(err instanceof Error ? err.message : "历史记录加载失败");
      } finally {
        inFlight = false;
        if (!disposed && !controller.signal.aborted) {
          setIsFetching(false);
        }
      }
    };

    const needsLoadFetch = !isLiveRange && !isFresh(cachedLoad?.updatedAt);
    const needsPingFetch = showPingTrend && !isFresh(cachedPing?.updatedAt);
    if (needsLoadFetch || needsPingFetch) {
      void runFetch(Boolean(cachedLoad) || isLiveRange);
    } else {
      setIsFetching(false);
    }

    const pingRefreshMs =
      Math.max(30, Number(themeSettings?.pingRefreshInterval ?? 60)) * 1000;
    const intervalId = window.setInterval(() => {
      if (!document.hidden) {
        void runFetch(true);
      }
    }, pingRefreshMs);

    return () => {
      disposed = true;
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [
    node.uuid,
    activeRange.hours,
    pingHours,
    isLiveRange,
    mode,
    showPingTrend,
    themeSettings?.pingRefreshInterval,
  ]);

  // In live mode show real-time session samples with zero throttling; otherwise merge live tail.
  const mergedPoints = useMemo<LoadHistoryPoint[]>(() => {
    const sessionPoints: LoadHistoryPoint[] = history.map((p) => ({
      ts: p.ts,
      cpu: p.cpu,
      ramPct: p.ramPct,
      ramUsed: p.ramUsed ?? (p.ramPct / 100) * memTotal,
      ramTotal: memTotal,
      swapPct: p.swapPct ?? swapPct,
      swapUsed: p.swapUsed ?? status.swapUsed,
      swapTotal,
      diskPct: p.diskPct ?? diskPct,
      diskUsed: p.diskUsed ?? status.diskUsed,
      diskTotal,
      load1: p.load1 ?? status.load1,
      netIn: p.netIn,
      netOut: p.netOut,
    }));

    if (isLiveRange) {
      const merged = [...sessionPoints];
      for (const pt of liveTail) {
        if (merged.length > 0 && pt.ts - merged[merged.length - 1].ts < 1200) continue;
        merged.push(pt);
      }
      return merged.slice(-60);
    }

    const base: LoadHistoryPoint[] =
      loadData && loadData.points.length > 0 && loadData.hours === activeRange.hours
        ? loadData.points
        : sessionPoints;

    let combined = base;
    for (const pt of liveTail) {
      combined = mergeLivePoint(combined, pt, activeRange.hours);
    }
    return combined;
  }, [
    isLiveRange,
    loadData,
    activeRange.hours,
    history,
    liveTail,
    memTotal,
    swapTotal,
    swapPct,
    status.swapUsed,
    diskTotal,
    diskPct,
    status.diskUsed,
    status.load1,
  ]);

  const cpuLoadSeries = useMemo<ChartSeries[]>(
    () => [
      {
        id: "cpu",
        label: "CPU",
        color: "var(--sh-chart-cpu, #0284c7)",
        areaFill: true,
        yAxis: "left",
        formatValue: (v) => `${v.toFixed(1)}%`,
        points: mergedPoints.map((p) => ({ ts: p.ts, value: p.cpu })),
      },
      {
        id: "load1",
        label: "Load 1m",
        color: "var(--sh-chart-load, #0d9488)",
        dash: "5 3",
        yAxis: "right",
        formatValue: (v) => v.toFixed(2),
        points: mergedPoints.map((p) => ({ ts: p.ts, value: p.load1 })),
      },
    ],
    [mergedPoints],
  );

  const memSwapSeries = useMemo<ChartSeries[]>(
    () => [
      {
        id: "ram",
        label: "内存",
        color: "var(--sh-chart-cpu, #0284c7)",
        areaFill: true,
        formatValue: (v, pt) => (pt.meta ? `${v.toFixed(1)}% (${pt.meta})` : `${v.toFixed(1)}%`),
        points: mergedPoints.map((p) => ({
          ts: p.ts,
          value: p.ramPct,
          meta: p.ramUsed > 0 ? formatBytesCompact(p.ramUsed) : undefined,
        })),
      },
      {
        id: "swap",
        label: "Swap",
        color: "var(--sh-chart-swap, #d97706)",
        dash: "5 3",
        formatValue: (v, pt) => (pt.meta ? `${v.toFixed(1)}% (${pt.meta})` : `${v.toFixed(1)}%`),
        points: mergedPoints.map((p) => ({
          ts: p.ts,
          value: p.swapPct,
          meta: p.swapTotal > 0 ? formatBytesCompact(p.swapUsed) : undefined,
        })),
      },
    ],
    [mergedPoints],
  );

  const networkSeries = useMemo<ChartSeries[]>(
    () => [
      {
        id: "netIn",
        label: "下行 ↓",
        color: "var(--sh-chart-down, #0284c7)",
        areaFill: true,
        points: mergedPoints.map((p) => ({ ts: p.ts, value: p.netIn })),
      },
      {
        id: "netOut",
        label: "上行 ↑",
        color: "var(--sh-chart-up, #d97706)",
        dash: "5 3",
        points: mergedPoints.map((p) => ({ ts: p.ts, value: p.netOut })),
      },
    ],
    [mergedPoints],
  );

  const diskSeries = useMemo<ChartSeries[]>(
    () => [
      {
        id: "disk",
        label: "磁盘占用",
        color: "var(--sh-chart-disk, #0d9488)",
        areaFill: true,
        formatValue: (v, pt) => (pt.meta ? `${v.toFixed(1)}% (${pt.meta})` : `${v.toFixed(1)}%`),
        points: mergedPoints.map((p) => ({
          ts: p.ts,
          value: p.diskPct,
          meta: p.diskUsed > 0 ? formatBytes(p.diskUsed, 1) : undefined,
        })),
      },
    ],
    [mergedPoints],
  );

  const activePing = pingHistory ?? overviewPing;
  const pingTasks = useMemo(
    () => selectPingTasks(activePing?.tasks ?? [], themeSettings),
    [activePing, themeSettings],
  );

  const pingLatencySeries = useMemo<ChartSeries[]>(
    () =>
      pingTasks.map((task, idx) => {
        const style = PING_CHART_STYLES[idx % PING_CHART_STYLES.length];
        return {
          id: `ping-lat-${task.id}`,
          label: task.name,
          color: style.color,
          dash: style.dash,
          breakOnNegative: true,
          points: task.samples.map((s) => ({ ts: s.ts, value: s.value })),
        };
      }),
    [pingTasks],
  );

  const pingSubtitle = useMemo(() => {
    if (pingTasks.length === 0) return undefined;
    return (
      <span className="sh-chart-mono">
        均值 {pingTasks[0].avg > 0 ? `${Math.round(pingTasks[0].avg)} ms` : "—"}
        {pingTasks[0].max > 0 ? ` · 峰值 ${Math.round(pingTasks[0].max)} ms` : ""}
      </span>
    );
  }, [pingTasks]);

  const pointCountLabel = isLiveRange
    ? `实时流 · ${mergedPoints.length} 采样点`
    : mergedPoints.length > 0
      ? `${mergedPoints.length} 采样点`
      : isFetching
        ? "加载中..."
        : "暂无采样";

  const sparseNotice =
    !isLiveRange &&
    !isFetching &&
    activeRange.hours >= 168 &&
    mergedPoints.length > 0 &&
    mergedPoints.length <= 24
      ? " · 聚合数据"
      : "";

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
      </div>

      <div className="sh-detail-content">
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
                负载：{status.load1.toFixed(2)} / {status.load5.toFixed(2)} /{" "}
                {status.load15.toFixed(2)}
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
                <ReportedTime iso={status.updatedAt} />
              </div>
            ) : null}
            <div className="sh-spec-item">
              <dt>节点 UUID</dt>
              <dd>{node.uuid}</dd>
            </div>
          </dl>
        </div>

        {/* Historical Monitoring Section: 4 requested charts + Sliding Pill range selector */}
        <section className="ba-panel sh-history-section" aria-label="历史监控趋势">
          <div className="sh-history-head">
            <div className="sh-history-head__left">
              <h3 className="ba-option-title sh-label-icon sh-history-title">
                <MetricIcon name="cpu" size={19} />
                历史监控趋势
              </h3>
              <span className="sh-history-meta">
                {pointCountLabel}
                {sparseNotice}
                {fetchError ? " · 暂用会话缓存" : ""}
              </span>
            </div>

            <div
              className="ba-radio-group--segment sh-range-bar"
              role="radiogroup"
              aria-label="选择历史时间跨度"
            >
              <span
                aria-hidden="true"
                className="sh-range-slider"
                style={{
                  transform: `translate3d(calc(${rangeIdx} * (100% + 2px)), 0, 0)`,
                }}
              />
              {HISTORY_RANGES.map((opt) => (
                <label
                  key={opt.key}
                  className={`ba-radio--segment sh-range-item ${
                    rangeKey === opt.key ? "is-active" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="detail-history-range"
                    checked={rangeKey === opt.key}
                    onChange={() => setRangeKey(opt.key)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="sh-detail-charts">
            <HistoryChart
              title="CPU与系统负载"
              subtitle={
                <span className="sh-chart-mono">
                  CPU {status.online ? `${status.cpuUsage.toFixed(1)}%` : "—"} · L{" "}
                  {status.load1.toFixed(2)} / {status.load5.toFixed(2)} / {status.load15.toFixed(2)}
                </span>
              }
              series={cpuLoadSeries}
              xFormat={activeRange.xFormat}
              fixedMax={100}
              formatTick={fmtPctTick}
              formatValue={fmtPctVal}
              rightMinMax={0.5}
              formatRightTick={fmtLoadTick}
              loading={isFetching}
            />

            <HistoryChart
              title="内存与Swap使用率"
              subtitle={
                <span className="sh-chart-mono">
                  RAM {status.online ? `${memPct.toFixed(1)}%` : "—"} · Swap{" "}
                  {swapTotal > 0 ? `${swapPct.toFixed(1)}%` : "未启用"}
                </span>
              }
              series={memSwapSeries}
              xFormat={activeRange.xFormat}
              fixedMax={100}
              formatTick={fmtPctTick}
              formatValue={fmtPctVal}
              loading={isFetching}
            />

            <HistoryChart
              title="网络上下行速率"
              subtitle={
                <span className="sh-chart-mono">
                  ↓ {formatSpeed(status.online ? status.netIn : 0)} · ↑{" "}
                  {formatSpeed(status.online ? status.netOut : 0)}
                </span>
              }
              series={networkSeries}
              xFormat={activeRange.xFormat}
              binaryBytes
              minMax={1024}
              formatTick={fmtNetTick}
              formatValue={formatSpeed}
              loading={isFetching}
            />

            <HistoryChart
              title="磁盘使用情况"
              subtitle={
                <span className="sh-chart-mono">
                  {diskTotal > 0
                    ? `${formatBytes(status.diskUsed)} / ${formatBytes(diskTotal)} · ${diskPct.toFixed(1)}%`
                    : `${formatBytes(status.diskUsed)}`}
                </span>
              }
              series={diskSeries}
              xFormat={activeRange.xFormat}
              fixedMax={100}
              formatTick={fmtPctTick}
              formatValue={fmtPctVal}
              loading={isFetching}
            />
          </div>
        </section>

        {/* Latency & Packet Loss upgraded to linear statistics charts */}
        {showPingTrend ? (
          <section className="ba-panel sh-history-section" aria-label="延迟与丢包监测">
            <div className="sh-history-head">
              <div className="sh-history-head__left">
                <h3 className="ba-option-title sh-label-icon sh-history-title">
                  <MetricIcon name="net" size={19} />
                  延迟与丢包监测
                </h3>
                <span className="sh-ping-window">
                  近 {isLiveRange ? "1h" : activeRange.label}
                </span>
              </div>

              {pingTasks.length > 0 ? (
                <div className="sh-ping-summary-row" aria-label="探测点汇总">
                  {pingTasks.map((task, idx) => {
                    const style = PING_CHART_STYLES[idx % PING_CHART_STYLES.length];
                    const win = summarizePingWindow(task.samples, task);
                    const hasLatest = Number.isFinite(win.latest);
                    const isTimeout = hasLatest && win.latest < 0;
                    const highLoss = win.loss >= 15;
                    const midLoss = win.loss >= 5 && win.loss < 15;
                    return (
                      <div key={task.id} className="sh-ping-summary-chip">
                        <i style={{ background: style.color }} aria-hidden="true" />
                        <span className="sh-ping-summary-chip__name">{task.name}</span>
                        <strong className={isTimeout ? "sh-ping-tone--bad" : ""}>
                          {formatLatencySpaced(win.latest)}
                        </strong>
                        <span className="sh-ping-stat-sep" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`sh-ping-summary-chip__loss ${
                            highLoss
                              ? "sh-ping-tone--bad"
                              : midLoss
                                ? "sh-ping-tone--warn"
                                : "sh-ping-tone--good"
                          }`}
                        >
                          丢包 {win.loss.toFixed(1)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <HistoryChart
              title="Ping 延迟 (ms)"
              subtitle={pingSubtitle}
              series={pingLatencySeries}
              xFormat={isLiveRange ? "time" : activeRange.xFormat}
              height={210}
              minMax={20}
              formatTick={fmtMsTick}
              formatValue={fmtMsVal}
              loading={isFetching}
              emptyText="当前时间跨度暂无 Ping 延迟记录"
              isPing
            />
          </section>
        ) : null}
      </div>
    </section>
  );
}
