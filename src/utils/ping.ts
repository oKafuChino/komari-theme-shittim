import type { NodePingData, PingSample, PingTaskSeries, ThemeSettings } from "@/types/komari";

export const PING_SERIES_COLORS = ["#0284c7", "#0d9488", "#d97706", "#e05a3a"] as const;

export interface PingWindowStats {
  latest: number;
  loss: number;
  lostCount: number;
  totalCount: number;
  avg: number;
}

/**
 * Computes latest latency and loss rate strictly from the exact sample window
 * rendered in sparklines/strips so text stats and visual dots never disagree.
 */
export function summarizePingWindow(
  samples: readonly PingSample[],
  fallback?: { latest: number; loss: number; avg?: number },
): PingWindowStats {
  const totalCount = samples.length;
  if (totalCount === 0) {
    return {
      latest: fallback?.latest ?? NaN,
      loss: fallback?.loss ?? 0,
      lostCount: 0,
      totalCount: 0,
      avg: fallback?.avg ?? 0,
    };
  }
  let lostCount = 0;
  let validSum = 0;
  let validCount = 0;
  for (let i = 0; i < totalCount; i++) {
    const v = samples[i].value;
    if (!Number.isFinite(v) || v < 0) {
      lostCount++;
    } else {
      validSum += v;
      validCount++;
    }
  }
  const latest = samples[totalCount - 1].value;
  return {
    latest,
    loss: (lostCount / totalCount) * 100,
    lostCount,
    totalCount,
    avg: validCount > 0 ? validSum / validCount : 0,
  };
}

export interface PrimaryPingSummary {
  ms: number;
  loss: number;
  severity: "good" | "warn" | "bad";
  label: string;
  compactLabel: string;
  taskName: string;
  timeoutTasks: number;
  totalTasks: number;
}

/**
 * Returns the most severe ping summary across selected tasks (prioritizing timeouts
 * and highest packet loss instead of blindly displaying only the first task).
 */
export function getPrimaryPingSummary(
  ping?: NodePingData,
  themeSettings?: ThemeSettings,
  privacyMode = false,
): PrimaryPingSummary | null {
  const picked = selectPingTasks(ping?.tasks ?? [], themeSettings, privacyMode);
  if (!picked.length) return null;

  const statsList = picked.map((task) => {
    const recent = task.samples.slice(-28);
    const w = summarizePingWindow(recent, task);
    const isTimeout = Number.isFinite(w.latest) && w.latest < 0;
    const isAllTimeout = w.loss >= 99.95;
    const rank = isAllTimeout ? 4 : isTimeout ? 3 : w.loss >= 15 ? 2 : w.loss >= 5 ? 1 : 0;
    return { task, ...w, isTimeout, isAllTimeout, rank };
  });

  const timeoutTasks = statsList.filter((s) => s.isTimeout || s.isAllTimeout).length;
  const totalTasks = statsList.length;

  const worst = [...statsList].sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    if (b.loss !== a.loss) return b.loss - a.loss;
    const av = Number.isFinite(a.latest) && a.latest >= 0 ? a.latest : -1;
    const bv = Number.isFinite(b.latest) && b.latest >= 0 ? b.latest : -1;
    return bv - av;
  })[0];

  const severity: "good" | "warn" | "bad" =
    worst.rank >= 2 ? "bad" : worst.rank === 1 ? "warn" : "good";

  let label: string;
  let compactLabel: string;

  if (timeoutTasks === totalTasks && worst.isAllTimeout) {
    label = "超时 · 100%";
    compactLabel = "超时 100%";
  } else if (timeoutTasks >= 2) {
    label = `${timeoutTasks}/${totalTasks} 超时`;
    compactLabel = `${timeoutTasks}/${totalTasks} 超时`;
  } else if (worst.isTimeout) {
    label = `超时 · ${formatLoss(worst.loss)}`;
    compactLabel = worst.loss > 0 ? `超时 ${formatLoss(worst.loss)}` : "超时";
  } else {
    const lat = formatLatency(worst.latest);
    const lossStr = formatLoss(worst.loss);
    label = `${lat} · ${lossStr}`;
    compactLabel = worst.loss >= 5 ? `${lat} ${lossStr}` : lat;
  }

  return {
    ms: worst.latest,
    loss: worst.loss,
    severity,
    label,
    compactLabel,
    taskName: worst.task.name,
    timeoutTasks,
    totalTasks,
  };
}

function matchPingQueries(tasks: PingTaskSeries[], queries: string[]): PingTaskSeries[] {
  const usedIds = new Set<number>();
  const picked: PingTaskSeries[] = [];

  for (const query of queries) {
    if (!query) continue;
    const lower = query.toLowerCase();
    const match = tasks.find((task) => {
      if (usedIds.has(task.id)) return false;
      return String(task.id) === query || task.name.toLowerCase().includes(lower);
    });
    if (match) {
      usedIds.add(match.id);
      picked.push(match);
    }
  }

  return picked;
}

/**
 * Selects up to 3 ping tasks based on admin panel settings (`pingTask1..3`).
 * In privacy mode, if any `privacyPingTask1..3` slot is configured, strictly
 * returns only matched privacy slots without auto-filling; if all three are
 * empty, falls back to the normal `pingTask1..3` selection.
 */
export function selectPingTasks(
  tasks: PingTaskSeries[],
  themeSettings?: ThemeSettings,
  privacyMode = false,
): PingTaskSeries[] {
  if (!tasks.length) return [];

  if (privacyMode) {
    const privacyQueries = [
      themeSettings?.privacyPingTask1,
      themeSettings?.privacyPingTask2,
      themeSettings?.privacyPingTask3,
    ].map((q) => (typeof q === "string" ? q.trim() : ""));
    if (privacyQueries.some(Boolean)) {
      return matchPingQueries(tasks, privacyQueries).slice(0, 3);
    }
  }

  const queries = [
    themeSettings?.pingTask1,
    themeSettings?.pingTask2,
    themeSettings?.pingTask3,
  ].map((q) => (typeof q === "string" ? q.trim() : ""));

  const picked = matchPingQueries(tasks, queries);
  const usedIds = new Set(picked.map((task) => task.id));

  for (const task of tasks) {
    if (picked.length >= 3) break;
    if (!usedIds.has(task.id)) {
      usedIds.add(task.id);
      picked.push(task);
    }
  }

  return picked.slice(0, 3);
}

/** Formats latency compactly (`<1ms` for sub-millisecond values, `0ms` for exact zero). */
export function formatLatency(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  if (ms < 0) return "超时";
  if (ms > 0 && ms < 1) return "<1ms";
  return `${Math.round(ms)}ms`;
}

/** Formats latency with space for detail chips and tooltips (`<1 ms`, `31 ms`). */
export function formatLatencySpaced(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  if (ms < 0) return "超时";
  if (ms > 0 && ms < 1) return "<1 ms";
  return `${Math.round(ms)} ms`;
}

export function formatLoss(loss: number): string {
  if (!Number.isFinite(loss) || loss <= 0) return "0%";
  if (loss >= 10) return `${loss.toFixed(0)}%`;
  return `${loss.toFixed(1)}%`;
}
