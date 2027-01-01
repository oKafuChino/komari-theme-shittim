import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createClientsWebSocket,
  createEmptyStatus,
  extractWsStatusMap,
  fetchMe,
  fetchNodePingData,
  fetchNodes,
  fetchNodesLatestStatus,
  fetchPublicInfo,
} from "@/api/komari";
import { createMockPingData, createMockStatuses, MOCK_NODES, MOCK_PUBLIC_INFO } from "@/api/mock";
import type {
  ConnectionMode,
  KomariNode,
  KomariPublicInfo,
  NodeHistoryPoint,
  NodePingData,
  NodeStatus,
  NodeWithStatus,
} from "@/types/komari";
import { formatPercent } from "@/utils/format";

const MAX_HISTORY_POINTS = 60;

export interface UseKomariResult {
  publicInfo: KomariPublicInfo | null;
  allItems: NodeWithStatus[];
  isLoggedIn: boolean;
  mode: ConnectionMode;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
}

function isSameStatus(a: NodeStatus | undefined, b: NodeStatus): boolean {
  if (!a) return false;
  return (
    a.online === b.online &&
    a.updatedAt === b.updatedAt &&
    a.cpuUsage === b.cpuUsage &&
    a.ramUsed === b.ramUsed &&
    a.ramTotal === b.ramTotal &&
    a.swapUsed === b.swapUsed &&
    a.swapTotal === b.swapTotal &&
    a.diskUsed === b.diskUsed &&
    a.diskTotal === b.diskTotal &&
    a.netIn === b.netIn &&
    a.netOut === b.netOut &&
    a.netTotalUp === b.netTotalUp &&
    a.netTotalDown === b.netTotalDown &&
    a.load1 === b.load1 &&
    a.load5 === b.load5 &&
    a.load15 === b.load1 &&
    a.uptime === b.uptime &&
    a.process === b.process &&
    a.connectionsTcp === b.connectionsTcp &&
    a.connectionsUdp === b.connectionsUdp
  );
}

function appendHistory(
  prev: Record<string, NodeHistoryPoint[]>,
  nextStatuses: Record<string, NodeStatus>,
  changedUuids: string[],
  nodeMap: Map<string, KomariNode>,
): Record<string, NodeHistoryPoint[]> {
  if (changedUuids.length === 0) return prev;
  const nowMs = Date.now();
  const updated: Record<string, NodeHistoryPoint[]> = { ...prev };

  for (const uuid of changedUuids) {
    const status = nextStatuses[uuid];
    if (!status) continue;
    const node = nodeMap.get(uuid);
    const parsedTs = status.updatedAt ? Date.parse(status.updatedAt) : NaN;
    // Use server timestamp when close to local clock so live points align with historical DB curves.
    const ts =
      Number.isFinite(parsedTs) && Math.abs(parsedTs - nowMs) < 60_000
        ? parsedTs
        : nowMs;
    const ramTotal = status.ramTotal || node?.mem_total || 0;
    const swapTotal = status.swapTotal || node?.swap_total || 0;
    const diskTotal = status.diskTotal || node?.disk_total || 0;
    const point: NodeHistoryPoint = {
      ts,
      cpu: status.online ? status.cpuUsage : 0,
      ramPct: status.online ? formatPercent(status.ramUsed, ramTotal) : 0,
      ramUsed: status.online ? status.ramUsed : 0,
      swapPct: status.online ? formatPercent(status.swapUsed, swapTotal) : 0,
      swapUsed: status.online ? status.swapUsed : 0,
      diskPct: formatPercent(status.diskUsed, diskTotal),
      diskUsed: status.diskUsed,
      load1: status.online ? status.load1 : 0,
      netIn: status.online ? status.netIn : 0,
      netOut: status.online ? status.netOut : 0,
    };
    const existing = updated[uuid] ?? [];
    if (existing.length > 0 && existing[existing.length - 1].ts === ts) {
      updated[uuid] = [...existing.slice(0, -1), point];
    } else if (existing.length > 0 && ts < existing[existing.length - 1].ts) {
      const safeTs = Math.max(nowMs, existing[existing.length - 1].ts + 1);
      updated[uuid] = [...existing.slice(-(MAX_HISTORY_POINTS - 1)), { ...point, ts: safeTs }];
    } else {
      updated[uuid] = [...existing.slice(-(MAX_HISTORY_POINTS - 1)), point];
    }
  }
  return updated;
}

export function useKomari(): UseKomariResult {
  const [publicInfo, setPublicInfo] = useState<KomariPublicInfo | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [nodes, setNodes] = useState<KomariNode[]>([]);
  const [statuses, setStatuses] = useState<Record<string, NodeStatus>>({});
  const [history, setHistory] = useState<Record<string, NodeHistoryPoint[]>>({});
  const [pingMap, setPingMap] = useState<Record<string, NodePingData>>({});
  const [mode, setMode] = useState<ConnectionMode>("connecting");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const nodesRef = useRef<KomariNode[]>([]);
  const nodeMapRef = useRef<Map<string, KomariNode>>(new Map());
  nodesRef.current = nodes;
  const modeRef = useRef<ConnectionMode>("connecting");
  modeRef.current = mode;
  const statusesRef = useRef<Record<string, NodeStatus>>({});
  const itemCacheRef = useRef<Map<string, NodeWithStatus>>(new Map());
  const pingInFlightRef = useRef(false);
  const mountedRef = useRef(true);

  const syncNodes = useCallback((nextNodes: KomariNode[]) => {
    nodesRef.current = nextNodes;
    nodeMapRef.current = new Map(nextNodes.map((n) => [n.uuid, n]));
    setNodes(nextNodes);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const applyStatuses = useCallback((next: Record<string, NodeStatus>) => {
    const prev = statusesRef.current;
    const changedUuids: string[] = [];
    for (const [uuid, status] of Object.entries(next)) {
      if (!isSameStatus(prev[uuid], status)) {
        changedUuids.push(uuid);
      }
    }
    if (changedUuids.length === 0) return;

    const merged: Record<string, NodeStatus> = { ...prev };
    for (const uuid of changedUuids) {
      merged[uuid] = next[uuid];
    }
    statusesRef.current = merged;
    setStatuses(merged);
    setHistory((prevHist) => appendHistory(prevHist, merged, changedUuids, nodeMapRef.current));
    setLastUpdated(new Date());
  }, []);

  const loadAllPings = useCallback(
    async (nodeList: KomariNode[], hours: number, isMock: boolean, signal?: AbortSignal) => {
      if (pingInFlightRef.current) return;
      pingInFlightRef.current = true;
      try {
        const visible = nodeList.filter((n) => !n.hidden);
        if (isMock) {
          const next: Record<string, NodePingData> = {};
          for (const node of visible) {
            next[node.uuid] = createMockPingData(node.uuid);
          }
          if (mountedRef.current && !signal?.aborted) {
            setPingMap(next);
          }
          return;
        }
        // Small concurrency limit so larger fleets do not spike Komari backend.
        const queue = [...visible];
        const next: Record<string, NodePingData> = {};
        const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
          while (queue.length > 0 && mountedRef.current && !signal?.aborted) {
            const node = queue.shift();
            if (!node) break;
            try {
              next[node.uuid] = await fetchNodePingData(node.uuid, hours, signal);
            } catch {
              // Skip nodes without ping records or aborted requests.
            }
          }
        });
        await Promise.all(workers);
        if (mountedRef.current && !signal?.aborted && Object.keys(next).length > 0) {
          setPingMap((prev) => ({ ...prev, ...next }));
        }
      } finally {
        pingInFlightRef.current = false;
      }
    },
    [],
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (modeRef.current === "mock") {
        applyStatuses(createMockStatuses());
        await loadAllPings(nodesRef.current, 1, true);
        return;
      }
      const [info, nodeList, loggedIn] = await Promise.all([
        fetchPublicInfo(),
        fetchNodes(),
        fetchMe(),
      ]);
      if (!mountedRef.current) return;
      setPublicInfo(info);
      setIsLoggedIn(loggedIn);
      syncNodes(nodeList);
      if (info.sitename) {
        document.title = info.sitename;
      }
      const latest = await fetchNodesLatestStatus(nodeList);
      if (!mountedRef.current) return;
      applyStatuses(latest);
      const showPing = info.theme_settings?.showPingTrend ?? true;
      if (showPing) {
        void loadAllPings(nodeList, Number(info.theme_settings?.pingHours ?? 1), false);
      }
      setError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      if (import.meta.env.DEV && modeRef.current === "mock") {
        applyStatuses(createMockStatuses());
      } else {
        setError(err instanceof Error ? err.message : "刷新节点数据失败");
      }
    } finally {
      if (mountedRef.current) {
        setRefreshing(false);
      }
    }
  }, [applyStatuses, loadAllPings, syncNodes]);

  useEffect(() => {
    let disposed = false;
    let pollTimer: number | undefined;
    let pingTimer: number | undefined;
    let reconnectTimer: number | undefined;
    let wsHandle: { stop: () => void } | undefined;
    let pollInFlight = false;
    let reconnectAttempts = 0;
    const pingAbort = new AbortController();
    const authAbort = new AbortController();
    let activePingHours = 1;
    let activeShowPing = false;
    let activeRefreshInterval = 5;

    const forceMock = import.meta.env.VITE_USE_MOCK === "true";

    const stopPolling = () => {
      if (pollTimer !== undefined) {
        window.clearInterval(pollTimer);
        pollTimer = undefined;
      }
    };

    const stopReconnect = () => {
      if (reconnectTimer !== undefined) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }
    };

    const startMock = () => {
      if (disposed) return;
      setPublicInfo(MOCK_PUBLIC_INFO);
      setIsLoggedIn(false);
      syncNodes(MOCK_NODES);
      const initial = createMockStatuses();
      statusesRef.current = initial;
      setStatuses(initial);
      setHistory(appendHistory({}, initial, Object.keys(initial), nodeMapRef.current));
      void loadAllPings(MOCK_NODES, 1, true, pingAbort.signal);
      setLastUpdated(new Date());
      setMode("mock");
      setError(null);
      setLoading(false);
      pollTimer = window.setInterval(() => {
        if (document.hidden) return;
        applyStatuses(createMockStatuses());
      }, 2000);
      pingTimer = window.setInterval(() => {
        if (document.hidden) return;
        void loadAllPings(MOCK_NODES, 1, true, pingAbort.signal);
      }, 60_000);
    };

    const pollOnce = async () => {
      if (disposed || pollInFlight || document.hidden) return;
      pollInFlight = true;
      try {
        const latest = await fetchNodesLatestStatus(nodesRef.current);
        if (!disposed) {
          applyStatuses(latest);
        }
      } catch {
        // Keep last known metrics.
      } finally {
        pollInFlight = false;
      }
    };

    const startPolling = (intervalSec: number) => {
      if (disposed || pollTimer !== undefined) return;
      setMode("polling");
      const safeMs = Math.max(2, intervalSec || 5) * 1000;
      void pollOnce();
      pollTimer = window.setInterval(() => {
        void pollOnce();
      }, safeMs);
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer !== undefined) return;
      const delayMs = Math.min(30_000, 4000 * 2 ** Math.min(reconnectAttempts, 3));
      reconnectAttempts++;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = undefined;
        if (disposed) return;
        if (document.hidden) {
          scheduleReconnect();
          return;
        }
        connectWebSocket();
      }, delayMs);
    };

    const connectWebSocket = () => {
      if (disposed) return;
      wsHandle?.stop();
      try {
        wsHandle = createClientsWebSocket({
          onOpen: () => {
            if (disposed) return;
            reconnectAttempts = 0;
            stopReconnect();
            stopPolling();
            setMode("websocket");
          },
          onMessage: (payload) => {
            if (disposed) return;
            const next = extractWsStatusMap(payload, nodesRef.current);
            if (next) {
              applyStatuses(next);
            }
          },
          onError: () => {
            if (!disposed) {
              startPolling(activeRefreshInterval);
            }
          },
          onClose: () => {
            if (!disposed) {
              startPolling(activeRefreshInterval);
              scheduleReconnect();
            }
          },
        });
      } catch {
        startPolling(activeRefreshInterval);
        scheduleReconnect();
      }
    };

    const onVisibilityChange = () => {
      if (disposed || document.hidden) return;
      if (modeRef.current !== "mock") {
        void fetchMe(authAbort.signal).then((loggedIn) => {
          if (!disposed && !authAbort.signal.aborted) {
            setIsLoggedIn(loggedIn);
          }
        });
      }
      if (modeRef.current === "polling") {
        void pollOnce();
        if (reconnectTimer === undefined) {
          reconnectAttempts = 0;
          connectWebSocket();
        }
      }
      if (activeShowPing && modeRef.current !== "mock") {
        void loadAllPings(nodesRef.current, activePingHours, false, pingAbort.signal);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    const init = async () => {
      if (forceMock) {
        startMock();
        return;
      }

      try {
        const [info, nodeList, loggedIn] = await Promise.all([
          fetchPublicInfo(),
          fetchNodes(),
          fetchMe(authAbort.signal),
        ]);
        if (disposed) return;

        setPublicInfo(info);
        setIsLoggedIn(loggedIn);
        syncNodes(nodeList);
        setError(null);

        if (info.sitename) {
          document.title = info.sitename;
        }

        try {
          const initialStatuses = await fetchNodesLatestStatus(nodeList);
          if (!disposed) applyStatuses(initialStatuses);
        } catch {
          // Continue and let WebSocket populate status.
        }

        setLoading(false);

        activeShowPing = info.theme_settings?.showPingTrend ?? true;
        if (activeShowPing) {
          activePingHours = Number(info.theme_settings?.pingHours ?? 1);
          const pingIntervalMs =
            Math.max(15, Number(info.theme_settings?.pingRefreshInterval ?? 60)) * 1000;
          void loadAllPings(nodeList, activePingHours, false, pingAbort.signal);
          pingTimer = window.setInterval(() => {
            if (document.hidden) return;
            void loadAllPings(nodesRef.current, activePingHours, false, pingAbort.signal);
          }, pingIntervalMs);
        }

        activeRefreshInterval = Number(info.theme_settings?.refreshInterval ?? 5);
        connectWebSocket();
      } catch (err) {
        if (disposed) return;
        if (import.meta.env.DEV) {
          startMock();
          return;
        }
        setMode("error");
        setError(err instanceof Error ? err.message : "Failed to connect to Komari backend");
        setLoading(false);
      }
    };

    void init();

    return () => {
      disposed = true;
      pingAbort.abort();
      authAbort.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stopPolling();
      stopReconnect();
      if (pingTimer !== undefined) window.clearInterval(pingTimer);
      wsHandle?.stop();
    };
  }, [applyStatuses, loadAllPings, syncNodes]);

  const allItems = useMemo<NodeWithStatus[]>(() => {
    const cache = itemCacheRef.current;
    const seen = new Set<string>();
    const list = nodes
      .filter((node) => !node.hidden)
      .sort((a, b) => (a.weight ?? 0) - (b.weight ?? 0))
      .map((node) => {
        seen.add(node.uuid);
        const status = statuses[node.uuid] ?? createEmptyStatus();
        const hist = history[node.uuid] ?? [];
        const ping = pingMap[node.uuid];
        const prev = cache.get(node.uuid);
        if (
          prev &&
          prev.node === node &&
          prev.status === status &&
          prev.history === hist &&
          prev.ping === ping
        ) {
          return prev;
        }
        const entry: NodeWithStatus = { node, status, history: hist, ping };
        cache.set(node.uuid, entry);
        return entry;
      });
    for (const key of cache.keys()) {
      if (!seen.has(key)) cache.delete(key);
    }
    return list;
  }, [nodes, statuses, history, pingMap]);

  return {
    publicInfo,
    allItems,
    isLoggedIn,
    mode,
    loading,
    refreshing,
    error,
    lastUpdated,
    refresh,
  };
}
