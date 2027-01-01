import { memo, useEffect, useState } from "react";
import type { NodeWithStatus } from "@/types/komari";
import { formatBytes, formatClock } from "@/utils/format";

interface SummaryStripProps {
  items: NodeWithStatus[];
  lastUpdated: Date | null;
  ready?: boolean;
  privacyMode?: boolean;
}

const WEEKDAYS_ZH = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const GREETING_TEXT = "欢迎连接什亭之匣~";
const GREETING_TYPED_SESSION_KEY = "shittim-greeting-typed-v1";

function shouldSkipInitialTyping(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  try {
    return window.sessionStorage.getItem(GREETING_TYPED_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

function formatFullDateZh(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}年${m}月${d}日 · ${WEEKDAYS_ZH[date.getDay()]}`;
}

/** Isolated 1Hz clock leaf so ticking seconds never re-render the rest of the banner. */
const LiveClockMeta = memo(function LiveClockMeta() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <>
      <div className="sh-greeting-top-meta">
        <svg
          className="ba-motifs sh-greeting-motifs"
          viewBox="0 0 72 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 12 12 4l4 8Z" />
          <path d="M25 5l6 6m0-6-6 6" />
          <path d="M44 4v8m-4-4h8" />
          <circle cx="62" cy="8" r="4" />
        </svg>
        <span className="sh-greeting-date">{formatFullDateZh(now)}</span>
      </div>

      <div className="sh-greeting-clock-plate">
        <time className="sh-greeting-clock" dateTime={now.toISOString()}>
          {formatClock(now)}
        </time>
      </div>
    </>
  );
});

export const SummaryStrip = memo(function SummaryStrip({
  items,
  ready = true,
  privacyMode = false,
}: SummaryStripProps) {
  const [typedLen, setTypedLen] = useState(() =>
    shouldSkipInitialTyping() ? GREETING_TEXT.length : 0,
  );
  const [typingDone, setTypingDone] = useState(() => typedLen >= GREETING_TEXT.length);

  useEffect(() => {
    if (!ready) return;
    if (typedLen >= GREETING_TEXT.length) {
      try {
        window.sessionStorage.setItem(GREETING_TYPED_SESSION_KEY, "1");
      } catch {
        // Ignore sessionStorage errors.
      }
      if (!typingDone) {
        const doneTimer = window.setTimeout(() => setTypingDone(true), 700);
        return () => window.clearTimeout(doneTimer);
      }
      return;
    }
    const stepTimer = window.setTimeout(
      () => setTypedLen((len) => Math.min(GREETING_TEXT.length, len + 1)),
      typedLen === 0 ? 180 : 75,
    );
    return () => window.clearTimeout(stepTimer);
  }, [typedLen, ready, typingDone]);

  const total = items.length;
  const onlineCount = items.filter((item) => item.status.online).length;
  const offlineCount = total - onlineCount;
  const allOnline = total > 0 && offlineCount === 0;

  const totalUp = items.reduce((sum, item) => sum + (item.status.netTotalUp || 0), 0);
  const totalDown = items.reduce((sum, item) => sum + (item.status.netTotalDown || 0), 0);

  const statusLine =
    total === 0
      ? "等待探针节点接入"
      : allOnline
        ? `全节点运行正常 · 在线 ${onlineCount} / ${total}`
        : `当前 ${offlineCount} 个节点离线 · 在线 ${onlineCount} / ${total}`;

  return (
    <section className="sh-greeting-banner" aria-label="欢迎与集群总览">
      <img
        src="./ba/background/Image_AngleBtn_Deco.png"
        alt=""
        aria-hidden="true"
        className="sh-greeting-deco"
      />
      <img
        src="./ba/background/card-foot.svg"
        alt=""
        aria-hidden="true"
        className="sh-greeting-foot"
      />

      <div className="sh-greeting-left">
        <div className="sh-greeting-badge-row">
          <span className="sh-greeting-tag">
            <span>SHITTIM TERMINAL</span>
          </span>
          <span
            className={`sh-greeting-state ${allOnline ? "is-ok" : total === 0 ? "" : "is-warn"}`}
          >
            <i aria-hidden="true" />
            {total === 0 ? "STANDBY" : allOnline ? "OPERATIONAL" : `${offlineCount} OFFLINE`}
          </span>
        </div>

        <h2 className="sh-greeting-title">
          {typedLen < GREETING_TEXT.length ? (
            <span
              className="sh-typing-ghost"
              data-text={GREETING_TEXT}
              aria-hidden="true"
            />
          ) : null}
          <span className="sh-typing-live">
            {GREETING_TEXT.slice(0, typedLen)}
            {!typingDone ? <span className="sh-typing-caret" aria-hidden="true" /> : null}
          </span>
        </h2>

        <p className="sh-greeting-sub">欢迎回来，{statusLine}</p>
      </div>

      <div className="sh-greeting-right">
        <LiveClockMeta />

        {privacyMode ? null : (
          <div className="sh-greeting-traffic">
            <span>
              <b>↑</b> 累计上行 {formatBytes(totalUp, 1)}
            </span>
            <span className="sh-greeting-traffic__sep" aria-hidden="true">
              /
            </span>
            <span>
              <b>↓</b> 累计下行 {formatBytes(totalDown, 1)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
});
