const LOG_1024 = Math.log(1024);

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];
  const idx = Math.max(0, Math.min(Math.floor(Math.log(bytes) / LOG_1024 + 1e-9), units.length - 1));
  const value = bytes / 1024 ** idx;
  return `${value.toFixed(idx === 0 ? 0 : decimals)} ${units[idx]}`;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0B";
  const units = ["B", "K", "M", "G", "T", "P"];
  const idx = Math.max(0, Math.min(Math.floor(Math.log(bytes) / LOG_1024 + 1e-9), units.length - 1));
  const value = bytes / 1024 ** idx;
  return `${value.toFixed(value >= 100 || idx === 0 ? 0 : 1)}${units[idx]}`;
}

export function formatSpeed(bytesPerSec: number): string {
  return `${formatBytes(bytesPerSec, 1)}/s`;
}

export function formatSpeedCompact(bytesPerSec: number): string {
  return `${formatBytesCompact(bytesPerSec)}/s`;
}

export function formatPercent(used: number, total: number): number {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, (used / total) * 100));
}

export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "-";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function parseTags(tags?: string): string[] {
  if (!tags) return [];
  return tags
    .split(/[;,]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${formatDateShort(iso)} ${formatClock(date)}`;
}

export function formatRelativeTime(iso?: string | null, nowMs = Date.now()): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 3) return "刚刚";
  if (diffSec < 60) return `${diffSec}s 前`;
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins < 60) return secs > 0 && mins < 10 ? `${mins}m ${secs}s 前` : `${mins}m 前`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) return remMins > 0 ? `${hours}h ${remMins}m 前` : `${hours}h 前`;
  const days = Math.floor(hours / 24);
  return `${days}d 前`;
}

/**
 * Shortens verbose OS labels for compact table columns while preserving full name for tooltips.
 */
export function formatOsShort(os?: string): string {
  if (!os) return "—";
  let s = os.trim();
  s = s.replace(/\s*\([^)]*\)/g, "").trim();
  s = s.replace(/\bGNU\/Linux\b/gi, "");
  s = s.replace(/\bLinux\b/gi, "");
  s = s.replace(/\bServer Edition\b/gi, "");
  s = s.replace(/\bLTS\b/gi, "");
  s = s.replace(/\bv(?=\d)/i, "");
  s = s.replace(/\b(\d+\.\d+)\.\d+\b/, "$1");
  s = s.replace(/\s{2,}/g, " ").trim();
  return s || os.trim();
}

export function formatClock(date: Date): string {
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export function padIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}
