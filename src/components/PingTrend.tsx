import { Activity, WifiOff } from "lucide-react";
import type { NodePingData, PingSample, ThemeSettings } from "@/types/komari";
import { selectPingTasks } from "@/utils/ping";

interface PingTrendProps {
  ping?: NodePingData;
  online: boolean;
  themeSettings?: ThemeSettings;
  bars?: number;
}

type BarTone = "good" | "mid" | "warn" | "bad" | "empty";

function latencyTone(ms: number): BarTone {
  if (!Number.isFinite(ms) || ms < 0) return "bad";
  if (ms < 80) return "good";
  if (ms < 160) return "mid";
  if (ms < 260) return "warn";
  return "bad";
}

function lossValueTone(loss: number): BarTone {
  if (!Number.isFinite(loss) || loss <= 0) return "good";
  if (loss < 5) return "mid";
  if (loss < 15) return "warn";
  return "bad";
}

function formatBarTime(ts: number): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function buildSlots(samples: PingSample[], count: number): (PingSample | null)[] {
  const recent = samples.slice(-count);
  const padCount = Math.max(0, count - recent.length);
  return [...Array<null>(padCount).fill(null), ...recent];
}

function formatLossNumber(loss: number): string {
  if (!Number.isFinite(loss) || loss <= 0) return "0.0";
  return loss.toFixed(1);
}

export function PingTrend({ ping, online, themeSettings, bars = 20 }: PingTrendProps) {
  const hours = Math.max(1, Math.min(24, Math.round(Number(themeSettings?.pingHours ?? 1))));
  const selected = selectPingTasks(ping?.tasks ?? [], themeSettings);

  if (!online) {
    return (
      <div className="sh-ping-box sh-ping-box--empty">
        <div className="sh-ping-box__head">
          <span className="sh-card-spark__label">延迟与丢包监测</span>
          <span className="sh-ping-window">近 {hours}h</span>
        </div>
        <div className="sh-ping-empty-state">
          <WifiOff size={18} className="sh-ping-empty-icon" aria-hidden="true" />
          <p className="sh-ping-empty-text">节点离线，暂无探测数据</p>
        </div>
      </div>
    );
  }

  if (selected.length === 0) {
    return (
      <div className="sh-ping-box sh-ping-box--empty">
        <div className="sh-ping-box__head">
          <span className="sh-card-spark__label">延迟与丢包监测</span>
          <span className="sh-ping-window">近 {hours}h</span>
        </div>
        <div className="sh-ping-empty-state">
          <Activity size={18} className="sh-ping-empty-icon" aria-hidden="true" />
          <p className="sh-ping-empty-text">暂无 Ping 探测任务数据</p>
        </div>
      </div>
    );
  }

  return (
    <div className="sh-ping-box">
      <div className="sh-ping-list">
        {selected.map((task) => {
          const slots = buildSlots(task.samples, bars);
          const latTone = latencyTone(task.latest);
          const losTone = lossValueTone(task.loss);

          return (
            <div key={task.id} className="sh-ping-item">
              <div className="sh-ping-item__head">
                <div className="sh-ping-col-head">
                  <span className="sh-ping-task-name" title={task.name}>
                    {task.name}
                  </span>
                  <span className="sh-ping-stat">
                    {task.latest < 0 ? (
                      <strong className="sh-ping-tone--bad">超时</strong>
                    ) : (
                      <>
                        <strong className={`sh-ping-tone--${latTone}`}>
                          {Math.round(task.latest)}
                        </strong>
                        <small>ms</small>
                      </>
                    )}
                  </span>
                </div>

                <div className="sh-ping-col-head sh-ping-col-head--end">
                  <span className="sh-ping-stat">
                    <strong className={`sh-ping-tone--${losTone}`}>
                      {formatLossNumber(task.loss)}
                    </strong>
                    <small>%</small>
                  </span>
                </div>
              </div>

              <div className="sh-ping-bars-grid">
                <div className="sh-ping-strip" aria-label={`${task.name} 延迟趋势`}>
                  {slots.map((sample, i) => {
                    if (!sample) {
                      return <span key={i} className="sh-ping-pill sh-ping-pill--empty" />;
                    }
                    const tone = latencyTone(sample.value);
                    const timeLabel = formatBarTime(sample.ts);
                    const tip = `${timeLabel ? `${timeLabel} · ` : ""}${
                      sample.value < 0 ? "超时" : `${Math.round(sample.value)} ms`
                    }`;
                    return (
                      <span
                        key={i}
                        className={`sh-ping-pill sh-ping-pill--${tone}`}
                        title={tip}
                      />
                    );
                  })}
                </div>

                <div className="sh-ping-strip" aria-label={`${task.name} 丢包状态`}>
                  {slots.map((sample, i) => {
                    if (!sample) {
                      return <span key={i} className="sh-ping-pill sh-ping-pill--empty" />;
                    }
                    const isLost = !Number.isFinite(sample.value) || sample.value < 0;
                    const timeLabel = formatBarTime(sample.ts);
                    const tip = `${timeLabel ? `${timeLabel} · ` : ""}${isLost ? "丢包/超时" : "正常"}`;
                    return (
                      <span
                        key={i}
                        className={`sh-ping-pill sh-ping-pill--${isLost ? "bad" : "good"}`}
                        title={tip}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
