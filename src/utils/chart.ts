import type { HistoryRangeOption, PingSample } from "@/types/komari";

export const HISTORY_RANGES: readonly HistoryRangeOption[] = [
  { key: "live", label: "实时", hours: 0, xFormat: "second" },
  { key: "1h", label: "1h", hours: 1, xFormat: "time" },
  { key: "4h", label: "4h", hours: 4, xFormat: "time" },
  { key: "24h", label: "24h", hours: 24, xFormat: "time" },
  { key: "7d", label: "7d", hours: 168, xFormat: "date" },
];

export function getRangeOption(hours: number): HistoryRangeOption {
  return HISTORY_RANGES.find((r) => r.hours === hours) ?? HISTORY_RANGES[0];
}

/**
 * Largest-Triangle-Three-Buckets (LTTB) downsampling for continuous time-series.
 * Preserves first/last points and visual peaks while keeping SVG paths light.
 */
export function downsampleLTTB<T extends { ts: number }>(
  data: readonly T[],
  getY: (point: T) => number,
  threshold: number,
): T[] {
  const len = data.length;
  if (threshold >= len || threshold <= 2 || len <= 2) {
    return data.slice();
  }

  const sampled: T[] = new Array<T>(threshold);
  const bucketSize = (len - 2) / (threshold - 2);

  let a = 0;
  sampled[0] = data[0];

  for (let i = 0; i < threshold - 2; i++) {
    const avgRangeStart = Math.floor((i + 1) * bucketSize) + 1;
    const avgRangeEnd = Math.min(Math.floor((i + 2) * bucketSize) + 1, len);
    const avgRangeLen = Math.max(1, avgRangeEnd - avgRangeStart);

    let avgX = 0;
    let avgY = 0;
    for (let j = avgRangeStart; j < avgRangeEnd; j++) {
      avgX += data[j].ts;
      avgY += getY(data[j]);
    }
    avgX /= avgRangeLen;
    avgY /= avgRangeLen;

    const rangeStart = Math.floor(i * bucketSize) + 1;
    const rangeEnd = Math.min(Math.floor((i + 1) * bucketSize) + 1, len - 1);

    const pointAX = data[a].ts;
    const pointAY = getY(data[a]);

    let maxArea = -1;
    let nextA = rangeStart;
    for (let j = rangeStart; j < rangeEnd; j++) {
      const yj = getY(data[j]);
      if (!Number.isFinite(yj)) continue;
      const area = Math.abs(
        (pointAX - avgX) * (yj - pointAY) -
          (pointAX - data[j].ts) * (avgY - pointAY),
      );
      if (area > maxArea) {
        maxArea = area;
        nextA = j;
      }
    }

    sampled[i + 1] = data[nextA];
    a = nextA;
  }

  sampled[threshold - 1] = data[len - 1];
  return sampled;
}

/**
 * Bucketed downsampler for ping latency samples that preserves packet-loss
 * timeouts (value < 0) and high latency spikes.
 */
export function downsamplePingSamples(
  samples: readonly PingSample[],
  threshold: number,
): PingSample[] {
  const len = samples.length;
  if (threshold >= len || threshold <= 2 || len <= 2) {
    return samples.slice();
  }

  const out: PingSample[] = [samples[0]];
  const bucketCount = threshold - 2;
  const bucketSize = (len - 2) / bucketCount;

  for (let i = 0; i < bucketCount; i++) {
    const start = 1 + Math.floor(i * bucketSize);
    const end = Math.min(len - 1, 1 + Math.floor((i + 1) * bucketSize));
    if (start >= end) continue;

    let firstLoss: PingSample | null = null;
    let maxSample = samples[start];
    let minVal = Infinity;
    let maxVal = -Infinity;
    let sum = 0;
    let validCount = 0;

    for (let j = start; j < end; j++) {
      const s = samples[j];
      if (!Number.isFinite(s.value) || s.value < 0) {
        if (!firstLoss) firstLoss = s;
      } else {
        sum += s.value;
        validCount++;
        if (s.value > maxVal) {
          maxVal = s.value;
          maxSample = s;
        }
        if (s.value < minVal) minVal = s.value;
      }
    }

    if (firstLoss) {
      out.push(firstLoss);
    } else if (validCount > 0) {
      const avg = sum / validCount;
      // Preserve sharp peaks when a bucket jumps noticeably above its average.
      if (maxVal - avg > Math.max(8, avg * 0.15)) {
        out.push(maxSample);
      } else {
        out.push(samples[Math.floor((start + end - 1) / 2)]);
      }
    } else {
      out.push(samples[start]);
    }
  }

  out.push(samples[len - 1]);
  return out;
}

/**
 * Generates clean human-friendly Y-axis tick values starting at 0.
 */
export function computeNiceTicks(
  rawMax: number,
  targetSteps = 4,
  options?: { fixedMax?: number; minMax?: number; binaryBytes?: boolean },
): { ticks: number[]; max: number } {
  if (options?.fixedMax !== undefined) {
    const max = options.fixedMax;
    const step = max / targetSteps;
    return {
      max,
      ticks: Array.from({ length: targetSteps + 1 }, (_, i) => i * step),
    };
  }

  const safeRaw = Math.max(options?.minMax ?? 0, Number.isFinite(rawMax) ? rawMax : 0);
  if (safeRaw <= 0) {
    const fallback = options?.binaryBytes ? 1024 : 1;
    const step = fallback / targetSteps;
    return {
      max: fallback,
      ticks: Array.from({ length: targetSteps + 1 }, (_, i) => i * step),
    };
  }

  if (options?.binaryBytes) {
    const base = 1024;
    const exp = Math.floor(Math.log(safeRaw) / Math.log(base) + 1e-9);
    const unit = base ** Math.max(0, exp);
    const normalized = safeRaw / unit;
    const rawStep = normalized / targetSteps;
    const niceSteps = [0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 250, 500, 1024];
    const stepNorm = niceSteps.find((s) => s >= rawStep) ?? Math.ceil(rawStep);
    const step = stepNorm * unit;
    const max = Math.max(step * targetSteps, Math.ceil(safeRaw / step) * step);
    const actualSteps = Math.max(1, Math.round(max / step));
    return {
      max,
      ticks: Array.from({ length: actualSteps + 1 }, (_, i) => i * step),
    };
  }

  const rawStep = safeRaw / targetSteps;
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(rawStep, 1e-6)));
  const fraction = rawStep / magnitude;
  let niceFraction = 10;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 2.5) niceFraction = 2.5;
  else if (fraction <= 5) niceFraction = 5;

  const step = niceFraction * magnitude;
  const max = Math.max(step * targetSteps, Math.ceil(safeRaw / step) * step);
  const actualSteps = Math.max(1, Math.round(max / step));
  return {
    max,
    ticks: Array.from({ length: actualSteps + 1 }, (_, i) => Number((i * step).toFixed(6))),
  };
}

export function formatAxisTime(ts: number, mode: "second" | "time" | "date"): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  if (mode === "date") {
    return `${mm}-${dd}`;
  }
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  if (mode === "second") {
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${hh}:${min}:${ss}`;
  }
  return `${hh}:${min}`;
}

export function formatTooltipTime(ts: number, mode: "second" | "time" | "date"): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  if (mode === "date") {
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  }
  return `${mm}-${dd} ${hh}:${min}:${ss}`;
}

export function findNearestIndex(points: readonly { ts: number }[], targetTs: number): number {
  const n = points.length;
  if (n <= 1) return 0;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].ts < targetTs) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(points[lo - 1].ts - targetTs) < Math.abs(points[lo].ts - targetTs)) {
    return lo - 1;
  }
  return lo;
}
