import type { PingTaskSeries, ThemeSettings } from "@/types/komari";

export const PING_SERIES_COLORS = ["#1aa7e0", "#0d9488", "#d99200"] as const;

/**
 * Selects up to 3 ping tasks based on admin panel settings (`pingTask1..3`).
 * Each slot matches either an exact numeric task ID or a case-insensitive
 * substring of the task name. Unset/unmatched slots auto-fill with remaining tasks.
 */
export function selectPingTasks(
  tasks: PingTaskSeries[],
  themeSettings?: ThemeSettings,
): PingTaskSeries[] {
  if (!tasks.length) return [];

  const queries = [
    themeSettings?.pingTask1,
    themeSettings?.pingTask2,
    themeSettings?.pingTask3,
  ].map((q) => (typeof q === "string" ? q.trim() : ""));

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

  for (const task of tasks) {
    if (picked.length >= 3) break;
    if (!usedIds.has(task.id)) {
      usedIds.add(task.id);
      picked.push(task);
    }
  }

  return picked.slice(0, 3);
}

export function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "超时";
  return `${Math.round(ms)}ms`;
}

export function formatLoss(loss: number): string {
  if (!Number.isFinite(loss) || loss <= 0) return "0%";
  if (loss >= 10) return `${loss.toFixed(0)}%`;
  return `${loss.toFixed(1)}%`;
}
