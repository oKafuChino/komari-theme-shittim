import type {
  KomariNode,
  KomariPublicInfo,
  NodePingData,
  NodeStatus,
  PingSample,
  PingTaskSeries,
} from "@/types/komari";

interface RpcResponse<T> {
  jsonrpc: "2.0";
  id: number | string;
  result?: T;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

interface RestResponse<T> {
  status?: string;
  message?: string;
  data?: T;
}

let rpcId = 1;

export async function rpcCall<T>(method: string, params?: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/rpc2", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method,
      params: params ?? {},
      id: rpcId++,
    }),
  });

  if (!res.ok) {
    throw new Error(`RPC HTTP error ${res.status} for ${method}`);
  }

  const payload = (await res.json()) as RpcResponse<T>;
  if (payload.error) {
    throw new Error(`RPC error (${payload.error.code}): ${payload.error.message}`);
  }
  return payload.result as T;
}

export async function fetchPublicInfo(): Promise<KomariPublicInfo> {
  try {
    const res = await fetch("/api/public");
    if (res.ok) {
      const json = (await res.json()) as RestResponse<KomariPublicInfo> | KomariPublicInfo;
      if (json && typeof json === "object" && "data" in json && json.data) {
        return json.data;
      }
      if (json && typeof json === "object" && "sitename" in json) {
        return json;
      }
    }
  } catch {
    // Fall through to RPC2.
  }
  return rpcCall<KomariPublicInfo>("common:getPublicInfo");
}

function normalizeNodeList(raw: unknown): KomariNode[] {
  if (Array.isArray(raw)) {
    return raw as KomariNode[];
  }
  if (raw && typeof raw === "object") {
    return Object.entries(raw as Record<string, Partial<KomariNode>>).map(([uuid, item]) => ({
      ...item,
      uuid: item.uuid || uuid,
      name: item.name || uuid,
    }));
  }
  return [];
}

export async function fetchNodes(): Promise<KomariNode[]> {
  try {
    const result = await rpcCall<unknown>("common:getNodes");
    return normalizeNodeList(result);
  } catch {
    const res = await fetch("/api/nodes");
    if (!res.ok) {
      throw new Error(`Failed to fetch nodes: HTTP ${res.status}`);
    }
    const json = (await res.json()) as RestResponse<unknown> | unknown;
    const raw =
      json && typeof json === "object" && "data" in json
        ? (json as RestResponse<unknown>).data
        : json;
    return normalizeNodeList(raw);
  }
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function createEmptyStatus(): NodeStatus {
  return {
    online: false,
    cpuUsage: 0,
    ramUsed: 0,
    ramTotal: 0,
    swapUsed: 0,
    swapTotal: 0,
    diskUsed: 0,
    diskTotal: 0,
    load1: 0,
    load5: 0,
    load15: 0,
    netIn: 0,
    netOut: 0,
    netTotalUp: 0,
    netTotalDown: 0,
    uptime: 0,
    process: 0,
    connectionsTcp: 0,
    connectionsUdp: 0,
    updatedAt: "",
  };
}

/**
 * Normalizes status payloads from either RPC2 (`common:getNodesLatestStatus`)
 * or WebSocket (`/api/clients`) across Komari server versions.
 */
export function normalizeStatus(raw: unknown, node?: KomariNode): NodeStatus {
  const item = asRecord(raw);
  if (!item) return createEmptyStatus();

  const cpuObj = asRecord(item.cpu);
  const ramObj = asRecord(item.ram) ?? asRecord(item.memory);
  const swapObj = asRecord(item.swap);
  const diskObj = asRecord(item.disk);
  const loadObj = asRecord(item.load);
  const netObj = asRecord(item.network);
  const connObj = asRecord(item.connections);

  const online =
    typeof item.online === "boolean"
      ? item.online
      : typeof item.status === "string"
        ? item.status.toLowerCase() === "online"
        : Boolean(item.updated_at || item.time);

  const totalConnections = asNumber(item.connections);
  const udp = connObj ? asNumber(connObj.udp) : asNumber(item.connections_udp);
  const tcp = connObj
    ? asNumber(connObj.tcp)
    : asNumber(item.connections_tcp, Math.max(0, totalConnections - udp));

  return {
    online,
    cpuUsage: cpuObj ? asNumber(cpuObj.usage) : asNumber(item.cpu),
    ramUsed: ramObj ? asNumber(ramObj.used) : asNumber(item.ram, asNumber(item.mem_used)),
    ramTotal: ramObj
      ? asNumber(ramObj.total, asNumber(node?.mem_total))
      : asNumber(item.ram_total, asNumber(node?.mem_total)),
    swapUsed: swapObj ? asNumber(swapObj.used) : asNumber(item.swap),
    swapTotal: swapObj
      ? asNumber(swapObj.total, asNumber(node?.swap_total))
      : asNumber(item.swap_total, asNumber(node?.swap_total)),
    diskUsed: diskObj ? asNumber(diskObj.used) : asNumber(item.disk),
    diskTotal: diskObj
      ? asNumber(diskObj.total, asNumber(node?.disk_total))
      : asNumber(item.disk_total, asNumber(node?.disk_total)),
    load1: loadObj ? asNumber(loadObj.load1 ?? loadObj["1m"]) : asNumber(item.load ?? item.load1),
    load5: loadObj ? asNumber(loadObj.load5 ?? loadObj["5m"]) : asNumber(item.load5),
    load15: loadObj ? asNumber(loadObj.load15 ?? loadObj["15m"]) : asNumber(item.load15),
    netIn: netObj ? asNumber(netObj.down) : asNumber(item.net_in),
    netOut: netObj ? asNumber(netObj.up) : asNumber(item.net_out),
    netTotalUp: netObj ? asNumber(netObj.totalUp) : asNumber(item.net_total_up),
    netTotalDown: netObj ? asNumber(netObj.totalDown) : asNumber(item.net_total_down),
    uptime: asNumber(item.uptime),
    process: asNumber(item.process),
    connectionsTcp: tcp,
    connectionsUdp: udp,
    updatedAt:
      typeof item.updated_at === "string"
        ? item.updated_at
        : typeof item.time === "string"
          ? item.time
          : "",
  };
}

export async function fetchNodesLatestStatus(
  nodes: KomariNode[],
): Promise<Record<string, NodeStatus>> {
  const nodeMap = new Map(nodes.map((node) => [node.uuid, node]));
  const rawMap = await rpcCall<Record<string, unknown>>("common:getNodesLatestStatus");
  const result: Record<string, NodeStatus> = {};

  if (rawMap && typeof rawMap === "object") {
    for (const [uuid, value] of Object.entries(rawMap)) {
      result[uuid] = normalizeStatus(value, nodeMap.get(uuid));
    }
  }
  return result;
}

export interface WsStatusMessage {
  statuses: Record<string, NodeStatus>;
}

export function extractWsStatusMap(
  payload: unknown,
  nodes: KomariNode[],
): Record<string, NodeStatus> | null {
  const nodeMap = new Map(nodes.map((node) => [node.uuid, node]));
  const root = asRecord(payload);
  const source = root && "data" in root ? root.data : payload;

  if (Array.isArray(source)) {
    const out: Record<string, NodeStatus> = {};
    for (const item of source) {
      const rec = asRecord(item);
      const uuid = (rec?.uuid ?? rec?.client ?? rec?.id) as string | undefined;
      if (uuid) {
        out[uuid] = normalizeStatus(rec, nodeMap.get(uuid));
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  }

  const sourceRecord = asRecord(source);
  if (!sourceRecord) return null;

  const onlineList = Array.isArray(sourceRecord.online)
    ? new Set(sourceRecord.online.filter((id): id is string => typeof id === "string"))
    : null;
  const nestedData = asRecord(sourceRecord.data);

  if (nestedData) {
    const out: Record<string, NodeStatus> = {};
    for (const [uuid, item] of Object.entries(nestedData)) {
      const normalized = normalizeStatus(item, nodeMap.get(uuid));
      if (onlineList) {
        normalized.online = onlineList.has(uuid);
      }
      out[uuid] = normalized;
    }
    return out;
  }

  const out: Record<string, NodeStatus> = {};
  for (const [uuid, item] of Object.entries(sourceRecord)) {
    if (uuid === "online" || !asRecord(item)) continue;
    const normalized = normalizeStatus(item, nodeMap.get(uuid));
    if (onlineList) {
      normalized.online = onlineList.has(uuid);
    }
    out[uuid] = normalized;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function parseTimestamp(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (typeof raw === "string") {
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? ms : 0;
  }
  return 0;
}

function summarizeSamples(samples: PingSample[]): {
  latest: number;
  avg: number;
  min: number;
  max: number;
  loss: number;
} {
  if (!samples.length) return { latest: -1, avg: 0, min: 0, max: 0, loss: 0 };
  const valid = samples.map((s) => s.value).filter((v) => Number.isFinite(v) && v >= 0);
  const lostCount = samples.length - valid.length;
  const latest = samples[samples.length - 1].value;
  if (!valid.length) return { latest, avg: 0, min: 0, max: 0, loss: 100 };
  const sum = valid.reduce((a, b) => a + b, 0);
  return {
    latest,
    avg: sum / valid.length,
    min: Math.min(...valid),
    max: Math.max(...valid),
    loss: (lostCount / samples.length) * 100,
  };
}

function normalizePingPayload(raw: unknown): NodePingData {
  const root = asRecord(raw);
  const data = asRecord(root?.data) ?? root;
  const rawTasks = Array.isArray(data?.tasks) ? data.tasks : [];
  const rawRecords = Array.isArray(data?.records) ? data.records : [];

  const samplesByTask = new Map<number, PingSample[]>();

  for (const item of rawRecords) {
    if (Array.isArray(item) && item.length >= 2) {
      const ts = parseTimestamp(item[0]);
      const value = asNumber(item[1], -1);
      const list = samplesByTask.get(0) ?? [];
      list.push({ ts, value });
      samplesByTask.set(0, list);
      continue;
    }
    const rec = asRecord(item);
    if (!rec) continue;
    const taskId = asNumber(rec.task_id, 0);
    const ts = parseTimestamp(rec.time ?? rec.created_at ?? rec.ts);
    const value = asNumber(rec.value ?? rec.latency ?? rec.ping, -1);
    const list = samplesByTask.get(taskId) ?? [];
    list.push({ ts, value });
    samplesByTask.set(taskId, list);
  }

  // Sort samples chronologically and keep recent points for crisp card sparklines.
  for (const [taskId, list] of samplesByTask.entries()) {
    list.sort((a, b) => a.ts - b.ts);
    if (list.length > 60) {
      samplesByTask.set(taskId, list.slice(-60));
    }
  }

  const tasks: PingTaskSeries[] = [];

  if (rawTasks.length > 0) {
    for (const item of rawTasks) {
      const t = asRecord(item);
      if (!t) continue;
      const id = asNumber(t.id, tasks.length + 1);
      const name = typeof t.name === "string" && t.name.trim() ? t.name.trim() : `Task ${id}`;
      const samples = samplesByTask.get(id) ?? [];
      const computed = summarizeSamples(samples);
      tasks.push({
        id,
        name,
        interval: typeof t.interval === "number" ? t.interval : undefined,
        latest: typeof t.latest === "number" ? t.latest : computed.latest,
        avg: typeof t.avg === "number" && t.avg > 0 ? t.avg : computed.avg,
        min: typeof t.min === "number" && t.min >= 0 ? t.min : computed.min,
        max: typeof t.max === "number" && t.max >= 0 ? t.max : computed.max,
        loss: typeof t.loss === "number" ? t.loss : computed.loss,
        samples,
      });
    }
  } else {
    // Fallback when API returns records grouped only by task_id without tasks metadata.
    for (const [taskId, samples] of samplesByTask.entries()) {
      const computed = summarizeSamples(samples);
      tasks.push({
        id: taskId,
        name: taskId === 0 ? "Ping" : `Task ${taskId}`,
        ...computed,
        samples,
      });
    }
  }

  return { tasks, updatedAt: Date.now() };
}

export async function fetchNodePingData(uuid: string, hours = 1): Promise<NodePingData> {
  const safeHours = Math.max(1, Math.min(24, Math.round(hours || 1)));
  const url = `/api/records/ping?uuid=${encodeURIComponent(uuid)}&hours=${safeHours}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Ping records HTTP ${res.status}`);
  }
  const json = (await res.json()) as unknown;
  return normalizePingPayload(json);
}

export function createClientsWebSocket(options: {
  onOpen?: () => void;
  onMessage: (data: unknown) => void;
  onClose?: () => void;
  onError?: () => void;
}): { ws: WebSocket; stop: () => void } {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${window.location.host}/api/clients`;
  const ws = new WebSocket(wsUrl);

  let timer: number | undefined;

  ws.addEventListener("open", () => {
    options.onOpen?.();
    ws.send("get");
    timer = window.setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send("get");
      }
    }, 2000);
  });

  ws.addEventListener("message", (event) => {
    try {
      const parsed = JSON.parse(String(event.data)) as unknown;
      options.onMessage(parsed);
    } catch {
      // Ignore malformed frames.
    }
  });

  ws.addEventListener("close", () => {
    if (timer !== undefined) window.clearInterval(timer);
    options.onClose?.();
  });

  ws.addEventListener("error", () => {
    options.onError?.();
  });

  return {
    ws,
    stop: () => {
      if (timer !== undefined) window.clearInterval(timer);
      ws.close();
    },
  };
}
