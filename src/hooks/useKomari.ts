import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createClientsWebSocket,
  createEmptyStatus,
  extractWsStatusMap,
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

const MAX_HISTORY_POINTS = 28;

export interface UseKomariResult {
  publicInfo: KomariPublicInfo | null;
  allItems: NodeWithStatus[];
  mode: ConnectionMode;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
}

function appendHistory(
  prev: Record<string, NodeHistoryPoint[]>,
  nextStatuses: Record<string, NodeStatus>,
  nodes: KomariNode[],
): Record<string, NodeHistoryPoint[]> {
  const ts = Date.now();
  const nodeMap = new Map(nodes.map((n) => [n.uuid, n]));
  const updated: Record<string, NodeHistoryPoint[]> = { ...prev };

  for (const [uuid, status] of Object.entries(nextStatuses)) {
    const node = nodeMap.get(uuid);
    const ramTotal = status.ramTotal || node?.mem_total || 0;
    const point: NodeHistoryPoint = {
      ts,
      cpu: status.online ? status.cpuUsage : 0,
      ramPct: status.online ? formatPercent(status.ramUsed, ramTotal) : 0,
      netIn: status.online ? status.netIn : 0,
      netOut: status.online ? status.netOut : 0,
    };
    const existing = updated[uuid] ?? [];
    updated[uuid] = [...existing.slice(-(MAX_HISTORY_POINTS - 1)), point];
  }
  return updated;
}

export function useKomari(): UseKomariResult {
  const [publicInfo, setPublicInfo] = useState<KomariPublicInfo | null>(null);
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
  nodesRef.current = nodes;
  const modeRef = useRef<ConnectionMode>("connecting");
  modeRef.current = mode;

  const applyStatuses = useCallback((next: Record<string, NodeStatus>, nodeList: KomariNode[]) => {
    setStatuses((prev) => ({ ...prev, ...next }));
    setHistory((prev) => appendHistory(prev, next, nodeList));
    setLastUpdated(new Date());
  }, []);

  const loadAllPings = useCallback(
    async (nodeList: KomariNode[], hours: number, isMock: boolean) => {
      const visible = nodeList.filter((n) => !n.hidden);
      if (isMock) {
        const next: Record<string, NodePingData> = {};
        for (const node of visible) {
          next[node.uuid] = createMockPingData(node.uuid);
        }
        setPingMap(next);
        return;
      }
      // Small concurrency limit so larger fleets do not spike Komari backend.
      const queue = [...visible];
      const next: Record<string, NodePingData> = {};
      const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (queue.length > 0) {
          const node = queue.shift();
          if (!node) break;
          try {
            next[node.uuid] = await fetchNodePingData(node.uuid, hours);
          } catch {
            // Skip nodes without ping records.
          }
        }
      });
      await Promise.all(workers);
      if (Object.keys(next).length > 0) {
        setPingMap((prev) => ({ ...prev, ...next }));
      }
    },
    [],
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (modeRef.current === "mock") {
        applyStatuses(createMockStatuses(), nodesRef.current);
        await loadAllPings(nodesRef.current, 1, true);
        return;
      }
      const [info, nodeList] = await Promise.all([fetchPublicInfo(), fetchNodes()]);
      setPublicInfo(info);
      setNodes(nodeList);
      nodesRef.current = nodeList;
      if (info.sitename) {
        document.title = info.sitename;
      }
      const latest = await fetchNodesLatestStatus(nodeList);
      applyStatuses(latest, nodeList);
      const showPing = info.theme_settings?.showPingTrend ?? true;
      if (showPing) {
        void loadAllPings(nodeList, Number(info.theme_settings?.pingHours ?? 1), false);
      }
      setError(null);
    } catch (err) {
      if (import.meta.env.DEV && modeRef.current === "mock") {
        applyStatuses(createMockStatuses(), nodesRef.current);
      } else {
        setError(err instanceof Error ? err.message : "刷新节点数据失败");
      }
    } finally {
      setRefreshing(false);
    }
  }, [applyStatuses, loadAllPings]);

  useEffect(() => {
    let disposed = false;
    let pollTimer: number | undefined;
    let pingTimer: number | undefined;
    let wsHandle: { stop: () => void } | undefined;

    const forceMock = import.meta.env.VITE_USE_MOCK === "true";

    const startMock = () => {
      if (disposed) return;
      setPublicInfo(MOCK_PUBLIC_INFO);
      setNodes(MOCK_NODES);
      nodesRef.current = MOCK_NODES;
      const initial = createMockStatuses();
      setStatuses(initial);
      setHistory(appendHistory({}, initial, MOCK_NODES));
      void loadAllPings(MOCK_NODES, 1, true);
      setLastUpdated(new Date());
      setMode("mock");
      setError(null);
      setLoading(false);
      pollTimer = window.setInterval(() => {
        const next = createMockStatuses();
        setStatuses(next);
        setHistory((prev) => appendHistory(prev, next, MOCK_NODES));
        setLastUpdated(new Date());
      }, 2000);
      pingTimer = window.setInterval(() => {
        void loadAllPings(MOCK_NODES, 1, true);
      }, 60_000);
    };

    const startPolling = (loadedNodes: KomariNode[], intervalSec: number) => {
      if (disposed) return;
      setMode("polling");
      const safeMs = Math.max(2, intervalSec || 5) * 1000;

      const tick = async () => {
        try {
          const latest = await fetchNodesLatestStatus(loadedNodes);
          if (!disposed) {
            applyStatuses(latest, loadedNodes);
          }
        } catch {
          // Keep last known metrics.
        }
      };

      void tick();
      pollTimer = window.setInterval(() => {
        void tick();
      }, safeMs);
    };

    const init = async () => {
      if (forceMock) {
        startMock();
        return;
      }

      try {
        const [info, nodeList] = await Promise.all([fetchPublicInfo(), fetchNodes()]);
        if (disposed) return;

        setPublicInfo(info);
        setNodes(nodeList);
        nodesRef.current = nodeList;
        setError(null);

        if (info.sitename) {
          document.title = info.sitename;
        }

        try {
          const initialStatuses = await fetchNodesLatestStatus(nodeList);
          if (!disposed) applyStatuses(initialStatuses, nodeList);
        } catch {
          // Continue and let WebSocket populate status.
        }

        setLoading(false);

        const showPing = info.theme_settings?.showPingTrend ?? true;
        if (showPing) {
          const pingHours = Number(info.theme_settings?.pingHours ?? 1);
          const pingIntervalMs =
            Math.max(15, Number(info.theme_settings?.pingRefreshInterval ?? 60)) * 1000;
          void loadAllPings(nodeList, pingHours, false);
          pingTimer = window.setInterval(() => {
            void loadAllPings(nodeList, pingHours, false);
          }, pingIntervalMs);
        }

        const refreshInterval = Number(info.theme_settings?.refreshInterval ?? 5);
        wsHandle = createClientsWebSocket({
          onOpen: () => {
            if (!disposed) setMode("websocket");
          },
          onMessage: (payload) => {
            if (disposed) return;
            const next = extractWsStatusMap(payload, nodeList);
            if (next) {
              applyStatuses(next, nodeList);
            }
          },
          onError: () => {
            if (!disposed && pollTimer === undefined) {
              startPolling(nodeList, refreshInterval);
            }
          },
          onClose: () => {
            if (!disposed && pollTimer === undefined) {
              startPolling(nodeList, refreshInterval);
            }
          },
        });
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
      if (pollTimer !== undefined) window.clearInterval(pollTimer);
      if (pingTimer !== undefined) window.clearInterval(pingTimer);
      wsHandle?.stop();
    };
  }, [applyStatuses, loadAllPings]);

  const allItems = useMemo<NodeWithStatus[]>(() => {
    return nodes
      .filter((node) => !node.hidden)
      .sort((a, b) => (a.weight ?? 0) - (b.weight ?? 0))
      .map((node) => ({
        node,
        status: statuses[node.uuid] ?? createEmptyStatus(),
        history: history[node.uuid] ?? [],
        ping: pingMap[node.uuid],
      }));
  }, [nodes, statuses, history, pingMap]);

  return { publicInfo, allItems, mode, loading, refreshing, error, lastUpdated, refresh };
}
