import type {
  KomariNode,
  KomariPublicInfo,
  LoadHistoryPoint,
  NodeLoadHistoryData,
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
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isSafeKey(key: string): boolean {
  return Boolean(key) && !UNSAFE_KEYS.has(key);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => {
    controller.abort(new DOMException(`Request timed out after ${timeoutMs}ms`, "TimeoutError"));
  }, timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function rpcCall<T>(
  method: string,
  params?: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetchWithTimeout("/api/rpc2", {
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
    signal,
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

export async function fetchMe(signal?: AbortSignal): Promise<boolean> {
  try {
    const res = await fetchWithTimeout("/api/me", {
      credentials: "same-origin",
      cache: "no-store",
      signal,
    });
    if (!res.ok) return false;
    const json = (await res.json()) as unknown;
    const root = asRecord(json);
    const data = asRecord(root?.data) ?? root;
    return data?.logged_in === true;
  } catch {
    return false;
  }
}

export async function fetchPublicInfo(): Promise<KomariPublicInfo> {
  try {
    const res = await fetchWithTimeout("/api/public");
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
    return raw.filter(
      (item): item is KomariNode =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as Partial<KomariNode>).uuid === "string" &&
        isSafeKey((item as Partial<KomariNode>).uuid as string),
    );
  }
  if (raw && typeof raw === "object") {
    return Object.entries(raw as Record<string, Partial<KomariNode>>)
      .filter(([key, item]) => isSafeKey(key) && Boolean(item) && typeof item === "object")
      .map(([uuid, item]) => ({
        ...item,
        uuid: typeof item.uuid === "string" && isSafeKey(item.uuid) ? item.uuid : uuid,
        name: typeof item.name === "string" && item.name ? item.name : uuid,
      }));
  }
  return [];
}

export async function fetchNodes(): Promise<KomariNode[]> {
  try {
    const result = await rpcCall<unknown>("common:getNodes");
    return normalizeNodeList(result);
  } catch {
    const res = await fetchWithTimeout("/api/nodes");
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
      if (!isSafeKey(uuid)) continue;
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
      const uuid = rec?.uuid ?? rec?.client ?? rec?.id;
      if (typeof uuid === "string" && isSafeKey(uuid)) {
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
      if (!isSafeKey(uuid)) continue;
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
    if (uuid === "online" || !isSafeKey(uuid) || !asRecord(item)) continue;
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
  if (!samples.length) return { latest: NaN, avg: 0, min: 0, max: 0, loss: 0 };
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  let validCount = 0;

  for (let i = 0; i < samples.length; i++) {
    const v = samples[i].value;
    if (Number.isFinite(v) && v >= 0) {
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
      validCount++;
    }
  }

  const lostCount = samples.length - validCount;
  const latest = samples[samples.length - 1].value;
  if (validCount === 0) return { latest, avg: 0, min: 0, max: 0, loss: 100 };
  return {
    latest,
    avg: sum / validCount,
    min,
    max,
    loss: (lostCount / samples.length) * 100,
  };
}

function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function normalizePingPayload(raw: unknown, maxSamplesPerTask?: number): NodePingData {
  const root = asRecord(raw);
  const data = asRecord(root?.data) ?? root;
  const rawTasks = Array.isArray(data?.tasks) ? data.tasks : [];
  const rawRecords = Array.isArray(data?.records) ? data.records : [];

  const samplesByTask = new Map<number, PingSample[]>();

  for (const item of rawRecords) {
    if (Array.isArray(item) && item.length >= 2) {
      const ts = parseTimestamp(item[0]);
      const value = asNumber(item[1], -1);
      let list = samplesByTask.get(0);
      if (!list) {
        list = [];
        samplesByTask.set(0, list);
      }
      list.push({ ts, value });
      continue;
    }
    const rec = asRecord(item);
    if (!rec) continue;
    const taskId = asNumber(rec.task_id, 0);
    const ts = parseTimestamp(rec.time ?? rec.created_at ?? rec.ts);
    const value = asNumber(rec.value ?? rec.latency ?? rec.ping, -1);
    let list = samplesByTask.get(taskId);
    if (!list) {
      list = [];
      samplesByTask.set(taskId, list);
    }
    list.push({ ts, value });
  }

  // Sort samples chronologically ascending and optionally trim for card sparklines.
  for (const [taskId, list] of samplesByTask.entries()) {
    list.sort((a, b) => a.ts - b.ts);
    if (maxSamplesPerTask && list.length > maxSamplesPerTask) {
      samplesByTask.set(taskId, list.slice(-maxSamplesPerTask));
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
      const rawLatest = asFiniteNumber(t.latest);
      const rawAvg = asFiniteNumber(t.avg);
      const rawMin = asFiniteNumber(t.min);
      const rawMax = asFiniteNumber(t.max);
      const rawLoss = asFiniteNumber(t.loss);
      tasks.push({
        id,
        name,
        interval: asFiniteNumber(t.interval),
        latest: rawLatest !== undefined ? rawLatest : computed.latest,
        avg: rawAvg !== undefined && rawAvg > 0 ? rawAvg : computed.avg,
        min: rawMin !== undefined && rawMin >= 0 ? rawMin : computed.min,
        max: rawMax !== undefined && rawMax >= 0 ? rawMax : computed.max,
        loss: rawLoss !== undefined ? Math.min(100, Math.max(0, rawLoss)) : computed.loss,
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

export async function fetchNodePingData(
  uuid: string,
  hours = 1,
  signal?: AbortSignal,
): Promise<NodePingData> {
  const safeHours = Math.max(1, Math.min(24, Math.round(hours || 1)));
  const url = `/api/records/ping?uuid=${encodeURIComponent(uuid)}&hours=${safeHours}`;
  const res = await fetchWithTimeout(url, { signal });
  if (!res.ok) {
    throw new Error(`Ping records HTTP ${res.status}`);
  }
  const json = (await res.json()) as unknown;
  return normalizePingPayload(json, 60);
}

/**
 * Fetches full ping latency history (up to 720h / 30d) for the node detail charts
 * without truncating to 60 points. Downsampling happens inside the chart layer.
 */
export async function fetchNodePingHistory(
  uuid: string,
  hours = 1,
  signal?: AbortSignal,
): Promise<NodePingData> {
  const safeHours = Math.max(1, Math.min(720, Math.round(hours || 1)));
  const url = `/api/records/ping?uuid=${encodeURIComponent(uuid)}&hours=${safeHours}`;
  const res = await fetchWithTimeout(url, { signal }, 25_000);
  if (!res.ok) {
    throw new Error(`Ping history HTTP ${res.status}`);
  }
  const json = (await res.json()) as unknown;
  return normalizePingPayload(json);
}

export interface LoadHistoryFallbacks {
  ramTotal?: number;
  swapTotal?: number;
  diskTotal?: number;
}

function normalizeLoadRecords(
  rawRecords: unknown[],
  node?: KomariNode,
  fallbacks?: LoadHistoryFallbacks,
): LoadHistoryPoint[] {
  const points: LoadHistoryPoint[] = [];
  for (const item of rawRecords) {
    const rec = asRecord(item);
    if (!rec) continue;
    const ts = parseTimestamp(rec.time ?? rec.created_at ?? rec.ts);
    if (!ts) continue;

    const ramUsed = asNumber(rec.ram ?? rec.mem_used);
    const rawRamTotal = asNumber(rec.ram_total, 0);
    const ramTotal =
      rawRamTotal > 0 ? rawRamTotal : fallbacks?.ramTotal || asNumber(node?.mem_total);
    const ramPct =
      ramTotal > 0 ? Math.min(100, Math.max(0, (ramUsed / ramTotal) * 100)) : 0;

    const swapUsed = asNumber(rec.swap ?? rec.swap_used);
    const rawSwapTotal = asNumber(rec.swap_total, 0);
    const swapTotal =
      rawSwapTotal > 0 ? rawSwapTotal : fallbacks?.swapTotal || asNumber(node?.swap_total);
    const swapPct =
      swapTotal > 0 ? Math.min(100, Math.max(0, (swapUsed / swapTotal) * 100)) : 0;

    const diskUsed = asNumber(rec.disk ?? rec.disk_used);
    const rawDiskTotal = asNumber(rec.disk_total, 0);
    const diskTotal =
      rawDiskTotal > 0 ? rawDiskTotal : fallbacks?.diskTotal || asNumber(node?.disk_total);
    const diskPct =
      diskTotal > 0 ? Math.min(100, Math.max(0, (diskUsed / diskTotal) * 100)) : 0;

    points.push({
      ts,
      cpu: Math.min(100, Math.max(0, asNumber(rec.cpu))),
      ramPct,
      ramUsed,
      ramTotal,
      swapPct,
      swapUsed,
      swapTotal,
      diskPct,
      diskUsed,
      diskTotal,
      load1: Math.max(0, asNumber(rec.load ?? rec.load1)),
      netIn: Math.max(0, asNumber(rec.net_in)),
      netOut: Math.max(0, asNumber(rec.net_out)),
    });
  }
  points.sort((a, b) => a.ts - b.ts);
  // Deduplicate identical timestamps while keeping the latest entry.
  const deduped: LoadHistoryPoint[] = [];
  for (const pt of points) {
    if (deduped.length > 0 && deduped[deduped.length - 1].ts === pt.ts) {
      deduped[deduped.length - 1] = pt;
    } else {
      deduped.push(pt);
    }
  }
  return deduped;
}

/**
 * Fetches real historical load metrics (CPU, RAM, Load, Net In/Out) from Komari
 * `/api/records/load` with RPC2 `common:getRecords` fallback.
 */
export async function fetchNodeLoadHistory(
  uuid: string,
  hours = 1,
  node?: KomariNode,
  fallbacks?: LoadHistoryFallbacks,
  signal?: AbortSignal,
): Promise<NodeLoadHistoryData> {
  const safeHours = Math.max(1, Math.min(720, Math.round(hours || 1)));
  try {
    const url = `/api/records/load?uuid=${encodeURIComponent(uuid)}&hours=${safeHours}`;
    const res = await fetchWithTimeout(url, { signal }, 25_000);
    if (!res.ok) {
      throw new Error(`Load history HTTP ${res.status}`);
    }
    const json = (await res.json()) as unknown;
    const root = asRecord(json);
    const data = asRecord(root?.data) ?? root;
    const rawRecords = Array.isArray(data?.records) ? data.records : [];
    const points = normalizeLoadRecords(rawRecords, node, fallbacks);
    return {
      points,
      hours: safeHours,
      count: typeof data?.count === "number" ? data.count : points.length,
      updatedAt: Date.now(),
    };
  } catch (err) {
    if (signal?.aborted) throw err;
    const rpc = await rpcCall<Record<string, unknown>>(
      "common:getRecords",
      {
        type: "load",
        uuid,
        hours: safeHours,
      },
      signal,
    );
    const recordsObj = asRecord(rpc?.records);
    const rawList = Array.isArray(recordsObj?.[uuid])
      ? (recordsObj?.[uuid] as unknown[])
      : Array.isArray(rpc?.records)
        ? (rpc.records as unknown[])
        : [];
    const points = normalizeLoadRecords(rawList, node, fallbacks);
    return {
      points,
      hours: safeHours,
      count: points.length,
      updatedAt: Date.now(),
    };
  }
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
  let closedByCaller = false;

  ws.addEventListener("open", () => {
    if (closedByCaller) return;
    options.onOpen?.();
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send("get");
      } catch {
        // Ignore send errors on closing sockets.
      }
    }
    timer = window.setInterval(() => {
      if (closedByCaller || document.hidden) return;
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send("get");
        } catch {
          // Ignore send errors on closing sockets.
        }
      }
    }, 2000);
  });

  ws.addEventListener("message", (event) => {
    if (closedByCaller) return;
    try {
      const parsed = JSON.parse(String(event.data)) as unknown;
      options.onMessage(parsed);
    } catch {
      // Ignore malformed frames.
    }
  });

  ws.addEventListener("close", () => {
    if (timer !== undefined) window.clearInterval(timer);
    if (!closedByCaller) {
      options.onClose?.();
    }
  });

  ws.addEventListener("error", () => {
    if (!closedByCaller) {
      options.onError?.();
    }
  });

  return {
    ws,
    stop: () => {
      closedByCaller = true;
      if (timer !== undefined) window.clearInterval(timer);
      ws.close();
    },
  };
}
