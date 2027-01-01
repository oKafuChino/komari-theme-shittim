import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { flushSync } from "react-dom";
import { BootTransition } from "@/components/BootTransition";
import {
  CustomBackground,
  clampBgNumber,
  detectBgMediaKind,
  sanitizeBgUrl,
} from "@/components/CustomBackground";
import { FilterBar } from "@/components/FilterBar";
import { NodeCard } from "@/components/NodeCard";
import { NodeDetailPage } from "@/components/NodeDetailPage";
import { NodeListRow } from "@/components/NodeListRow";
import { NodeTable } from "@/components/NodeTable";
import { SakuraPetals } from "@/components/SakuraPetals";
import { SummaryStrip } from "@/components/SummaryStrip";
import { TopBar } from "@/components/TopBar";
import { useKomari } from "@/hooks/useKomari";
import type {
  BgPosition,
  BgType,
  BootTransitionMode,
  ClickFxIntensity,
  ColorMode,
  ContentWidthMode,
  DensityMode,
  NodeWithStatus,
  SakuraDensity,
  SortDir,
  SortKey,
  ViewMode,
} from "@/types/komari";
import { formatPercent } from "@/utils/format";

const BOOT_SESSION_KEY = "shittim-boot-seen-v1";
const THEME_STORAGE_KEY = "shittim-color-mode-v1";

function readDetailUuidFromHash(): string | null {
  if (typeof window === "undefined") return null;
  const match = window.location.hash.match(/^#\/node\/(.+)$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

const VALID_SORT_KEYS = new Set<SortKey>([
  "weight",
  "name",
  "cpu",
  "ram",
  "disk",
  "netIn",
  "netOut",
  "uptime",
]);

export default function App() {
  const { publicInfo, allItems, loading, error, lastUpdated, refresh } = useKomari();

  // Read theme configuration strictly from Komari admin panel (theme_settings).
  const themeSettings = publicInfo?.theme_settings;
  const defaultView: ViewMode =
    themeSettings?.defaultView === "list" || themeSettings?.defaultView === "table"
      ? themeSettings.defaultView
      : "grid";
  const density: DensityMode =
    themeSettings?.defaultDensity === "compact" ? "compact" : "comfortable";
  const contentWidth: ContentWidthMode =
    themeSettings?.contentWidth === "normal" || themeSettings?.contentWidth === "full"
      ? themeSettings.contentWidth
      : "wide";
  const showSummaryStrip = themeSettings?.showSummaryStrip ?? true;
  const showAdminLink = themeSettings?.showAdminLink ?? true;
  const showThemeToggle = themeSettings?.showThemeToggle ?? true;
  const showNodeTags = themeSettings?.showNodeTags ?? true;
  const footerText = themeSettings?.footerText?.trim() || "";
  const adminColorMode: ColorMode =
    themeSettings?.colorMode === "dark" || themeSettings?.colorMode === "auto"
      ? themeSettings.colorMode
      : "light";
  const defaultSort: SortKey =
    themeSettings?.defaultSort && VALID_SORT_KEYS.has(themeSettings.defaultSort)
      ? themeSettings.defaultSort
      : "weight";
  const showOffline = themeSettings?.showOfflineNodes ?? true;
  const clickFxEnabled = themeSettings?.enableClickFx ?? true;
  const clickFxIntensity: ClickFxIntensity =
    themeSettings?.clickFxIntensity === "whisper" ||
    themeSettings?.clickFxIntensity === "standard"
      ? themeSettings.clickFxIntensity
      : "subtle";
  const bgMotionEnabled = themeSettings?.enableBgMotion ?? true;
  const sakuraEnabled = themeSettings?.enableSakura ?? true;
  const sakuraDensity: SakuraDensity =
    themeSettings?.sakuraDensity === "light" || themeSettings?.sakuraDensity === "dense"
      ? themeSettings.sakuraDensity
      : "medium";
  const cursorsEnabled = themeSettings?.enableCursors ?? true;
  const bootTransitionSetting: BootTransitionMode =
    themeSettings?.bootTransition === "arona" ||
    themeSettings?.bootTransition === "plana" ||
    themeSettings?.bootTransition === "off"
      ? themeSettings.bootTransition
      : "auto";
  const bgType: BgType =
    themeSettings?.bgType === "image" || themeSettings?.bgType === "video"
      ? themeSettings.bgType
      : "auto";
  const bgPosition: BgPosition =
    themeSettings?.bgPosition === "top" ||
    themeSettings?.bgPosition === "bottom" ||
    themeSettings?.bgPosition === "left" ||
    themeSettings?.bgPosition === "right"
      ? themeSettings.bgPosition
      : "center";
  const bgOverlayOpacity = clampBgNumber(themeSettings?.bgOverlayOpacity, 0, 85, 18);
  const bgBlur = clampBgNumber(themeSettings?.bgBlur, 0, 24, 0);
  const bgCardAlpha = clampBgNumber(themeSettings?.bgCardOpacity, 40, 100, 88) / 100;
  const bgKeepPolygons = themeSettings?.bgKeepPolygons ?? false;

  const lightBgUrl = useMemo(() => sanitizeBgUrl(themeSettings?.bgUrl), [themeSettings?.bgUrl]);
  const darkBgUrl = useMemo(
    () => sanitizeBgUrl(themeSettings?.bgDarkUrl),
    [themeSettings?.bgDarkUrl],
  );
  const [failedBgUrls, setFailedBgUrls] = useState<string[]>([]);

  useEffect(() => {
    setFailedBgUrls([]);
  }, [lightBgUrl, darkBgUrl, bgType]);

  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false,
  );
  const [themeOverride, setThemeOverride] = useState<"light" | "dark" | null>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      return saved === "light" || saved === "dark" ? saved : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const isDark =
    themeOverride !== null
      ? themeOverride === "dark"
      : adminColorMode === "dark"
        ? true
        : adminColorMode === "auto"
          ? systemDark
          : false;

  const bgCandidates = useMemo(() => {
    const ordered = isDark ? [darkBgUrl, lightBgUrl] : [lightBgUrl];
    const unique: string[] = [];
    for (const candidate of ordered) {
      if (candidate && !unique.includes(candidate)) unique.push(candidate);
    }
    return unique;
  }, [isDark, lightBgUrl, darkBgUrl]);

  const activeBgUrl = useMemo(
    () => bgCandidates.find((u) => !failedBgUrls.includes(u)) ?? null,
    [bgCandidates, failedBgUrls],
  );
  const activeBgKind = useMemo(
    () => (activeBgUrl ? detectBgMediaKind(activeBgUrl, bgType) : null),
    [activeBgUrl, bgType],
  );
  const hasCustomBg = Boolean(activeBgUrl && activeBgKind);

  const handleBgError = useCallback(() => {
    if (!activeBgUrl) return;
    setFailedBgUrls((prev) => (prev.includes(activeBgUrl) ? prev : [...prev, activeBgUrl]));
  }, [activeBgUrl]);

  const activeViewTransitionRef = useRef<{ skipTransition?: () => void } | null>(null);
  const flipRectsRef = useRef<Map<string, DOMRect>>(new Map());
  const flipContainerRef = useRef<HTMLDivElement>(null);
  const flipListRef = useRef<HTMLUListElement>(null);
  const shouldFlipRef = useRef(false);

  // Preload dual-mode brand logos immediately to eliminate any first-toggle decode lag.
  useEffect(() => {
    ["./ba/brand-logo/brand-logo.png", "./ba/brand-logo/brand-logo-dark.png"].forEach((src) => {
      const img = new Image();
      img.decoding = "sync";
      img.src = src;
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.shTheme = isDark ? "dark" : "light";
  }, [isDark]);

  const handleToggleTheme = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      const next: "light" | "dark" = isDark ? "light" : "dark";
      const rect = e.currentTarget.getBoundingClientRect();
      const x =
        e.detail === 0 || (e.clientX === 0 && e.clientY === 0)
          ? rect.left + rect.width / 2
          : e.clientX;
      const y =
        e.detail === 0 || (e.clientX === 0 && e.clientY === 0)
          ? rect.top + rect.height / 2
          : e.clientY;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

      const applyThemeSync = () => {
        flushSync(() => {
          setThemeOverride(next);
        });
        document.documentElement.dataset.shTheme = next;
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // Ignore storage quota errors.
        }
      };

      const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const docWithVT = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
          skipTransition?: () => void;
        };
      };

      // Cancel any in-flight transition cleanly so rapid consecutive toggles never tear or lag.
      if (activeViewTransitionRef.current?.skipTransition) {
        try {
          activeViewTransitionRef.current.skipTransition();
        } catch {
          // Ignore if already finished.
        }
        activeViewTransitionRef.current = null;
      }

      const rootEl = document.documentElement;
      if (!docWithVT.startViewTransition || prefersReduced) {
        rootEl.classList.add("sh-theme-switching");
        applyThemeSync();
        if (prefersReduced) {
          rootEl.classList.add("sh-theme-fade");
          window.setTimeout(() => {
            rootEl.classList.remove("sh-theme-fade");
            rootEl.classList.remove("sh-theme-switching");
          }, 190);
        } else {
          rootEl.classList.add("sh-theme-fade");
          window.setTimeout(() => {
            rootEl.classList.remove("sh-theme-fade");
            rootEl.classList.remove("sh-theme-switching");
          }, 220);
        }
        return;
      }

      rootEl.classList.add("sh-theme-switching");
      const vt = docWithVT.startViewTransition(() => {
        applyThemeSync();
      });
      activeViewTransitionRef.current = vt;

      vt.ready
        .then(() => {
          if (activeViewTransitionRef.current !== vt) return;
          rootEl.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 340,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            },
          );
        })
        .catch(() => undefined);

      vt.finished
        .catch(() => undefined)
        .finally(() => {
          if (activeViewTransitionRef.current === vt) {
            activeViewTransitionRef.current = null;
            rootEl.classList.remove("sh-theme-switching");
          }
        });
    },
    [isDark],
  );

  const [viewOverride, setViewOverride] = useState<ViewMode | null>(null);
  const [sortOverride, setSortOverride] = useState<{ key: SortKey; dir: SortDir } | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<string>("__all__");
  const [search, setSearch] = useState("");
  const [detailUuid, setDetailUuid] = useState<string | null>(() => readDetailUuidFromHash());
  const [detailSlideDir, setDetailSlideDir] = useState<"prev" | "next" | null>(null);
  const [returningHome, setReturningHome] = useState(false);
  const [bootMode, setBootMode] = useState<"arona" | "plana" | null>(null);
  const [bootChecked, setBootChecked] = useState(false);
  const [greetingCycle, setGreetingCycle] = useState(0);
  const [forceGreetingReplay, setForceGreetingReplay] = useState(false);

  const handleBootDone = useCallback(() => {
    setBootMode(null);
  }, []);

  const handleReplayBoot = useCallback(() => {
    const nextMode: "arona" | "plana" =
      bootTransitionSetting === "arona" || bootTransitionSetting === "plana"
        ? bootTransitionSetting
        : isDark
          ? "plana"
          : "arona";
    setForceGreetingReplay(true);
    setGreetingCycle((c) => c + 1);
    setBootMode(nextMode);
  }, [bootTransitionSetting, isDark]);

  // Sync subpage state with browser hash navigation (back/forward & direct links).
  useEffect(() => {
    const onHashChange = () => {
      const nextUuid = readDetailUuidFromHash();
      setDetailUuid((prev) => {
        if (prev && !nextUuid) setReturningHome(true);
        if (!prev && nextUuid) setDetailSlideDir(null);
        return nextUuid;
      });
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const openNodeDetail = useCallback(
    (item: NodeWithStatus, direction?: "prev" | "next") => {
      setDetailSlideDir(direction ?? null);
      setReturningHome(false);
      const nextHash = `#/node/${encodeURIComponent(item.node.uuid)}`;
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      } else {
        setDetailUuid(item.node.uuid);
      }
      if (!direction) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [],
  );

  const closeNodeDetail = useCallback(() => {
    if (detailUuid) {
      setReturningHome(true);
      setDetailSlideDir(null);
    }
    if (window.location.hash.startsWith("#/node/")) {
      window.location.hash = "";
    }
    setDetailUuid(null);
  }, [detailUuid]);

  const captureFlipRects = useCallback(() => {
    const container = flipContainerRef.current ?? flipListRef.current;
    if (!container) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const map = new Map<string, DOMRect>();
    container.querySelectorAll<HTMLElement>("[data-node-uuid]").forEach((el) => {
      const id = el.dataset.nodeUuid;
      if (id) map.set(id, el.getBoundingClientRect());
    });
    flipRectsRef.current = map;
    shouldFlipRef.current = map.size > 0;
  }, []);

  const handleSelectGroup = useCallback(
    (group: string) => {
      captureFlipRects();
      setSelectedGroup(group);
    },
    [captureFlipRects],
  );

  const view: ViewMode = viewOverride ?? defaultView;
  const sortKey: SortKey = sortOverride?.key ?? defaultSort;
  const sortDir: SortDir =
    sortOverride?.dir ?? (defaultSort === "weight" || defaultSort === "name" ? "asc" : "desc");

  // Keep upstream ba-click-fx enabled/disabled state and intensity synced with admin config.
  useEffect(() => {
    const apply = () => {
      const api = (
        window as unknown as {
          baEffects?: { setEnabled?: (v: boolean) => void; setPreset?: (p: string) => void };
        }
      ).baEffects;
      api?.setPreset?.(clickFxIntensity);
      api?.setEnabled?.(clickFxEnabled);
    };
    apply();
    const timer = window.setTimeout(apply, 350);
    return () => window.clearTimeout(timer);
  }, [clickFxEnabled, clickFxIntensity]);

  // Trigger optional boot transition once per session after theme settings load.
  useEffect(() => {
    if (bootChecked || loading) return;
    setBootChecked(true);
    if (bootTransitionSetting === "off") return;
    try {
      if (window.sessionStorage.getItem(BOOT_SESSION_KEY) === "1") return;
      window.sessionStorage.setItem(BOOT_SESSION_KEY, "1");
    } catch {
      // Ignore sessionStorage errors.
    }
    setBootMode(bootTransitionSetting === "auto" ? (isDark ? "plana" : "arona") : bootTransitionSetting);
  }, [bootChecked, loading, bootTransitionSetting, isDark]);

  const handleSort = useCallback(
    (key: SortKey) => {
      captureFlipRects();
      if (key === sortKey) {
        setSortOverride({ key, dir: sortDir === "asc" ? "desc" : "asc" });
      } else {
        setSortOverride({ key, dir: key === "weight" || key === "name" ? "asc" : "desc" });
      }
    },
    [sortKey, sortDir, captureFlipRects],
  );

  // Base visible nodes honoring showOffline admin setting
  const baseItems = useMemo(() => {
    return showOffline ? allItems : allItems.filter((item) => item.status.online);
  }, [allItems, showOffline]);

  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of baseItems) {
      const g = item.node.group?.trim() || "未分组";
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    const list = Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b, "zh-CN"))
      .map(([name, count]) => ({ name, count }));
    return [{ name: "__all__", count: baseItems.length }, ...list];
  }, [baseItems]);

  useEffect(() => {
    if (selectedGroup !== "__all__" && !groups.some((g) => g.name === selectedGroup)) {
      setSelectedGroup("__all__");
    }
  }, [groups, selectedGroup]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = baseItems.filter((item) => {
      const g = item.node.group?.trim() || "未分组";
      if (selectedGroup !== "__all__" && g !== selectedGroup) return false;
      if (q) {
        const hay = [
          item.node.name,
          item.node.group,
          item.node.os,
          item.node.arch,
          item.node.tags,
          item.node.public_remark,
          item.node.region,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const factor = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case "name":
          return a.node.name.localeCompare(b.node.name) * factor;
        case "cpu":
          return (a.status.cpuUsage - b.status.cpuUsage) * factor;
        case "ram": {
          const ar = formatPercent(a.status.ramUsed, a.status.ramTotal || a.node.mem_total || 0);
          const br = formatPercent(b.status.ramUsed, b.status.ramTotal || b.node.mem_total || 0);
          return (ar - br) * factor;
        }
        case "disk": {
          const ad = formatPercent(a.status.diskUsed, a.status.diskTotal || a.node.disk_total || 0);
          const bd = formatPercent(b.status.diskUsed, b.status.diskTotal || b.node.disk_total || 0);
          return (ad - bd) * factor;
        }
        case "netIn":
          return (a.status.netIn - b.status.netIn) * factor;
        case "netOut":
          return (a.status.netOut - b.status.netOut) * factor;
        case "uptime":
          return (a.status.uptime - b.status.uptime) * factor;
        case "weight":
        default:
          return ((a.node.weight ?? 0) - (b.node.weight ?? 0)) * factor;
      }
    });
  }, [baseItems, selectedGroup, search, sortKey, sortDir]);

  // Apply lightweight GPU-only FLIP transform when cards/rows reorder via group or sort.
  useLayoutEffect(() => {
    if (!shouldFlipRef.current) return;
    shouldFlipRef.current = false;
    const prevRects = flipRectsRef.current;
    const container = flipContainerRef.current ?? flipListRef.current;
    if (!container || prevRects.size === 0) return;

    const moved: { el: HTMLElement; dx: number; dy: number }[] = [];
    container.querySelectorAll<HTMLElement>("[data-node-uuid]").forEach((el) => {
      const id = el.dataset.nodeUuid;
      if (!id) return;
      const prev = prevRects.get(id);
      if (!prev) return;
      const next = el.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        moved.push({ el, dx, dy });
      }
    });

    if (moved.length === 0) return;
    for (const { el, dx, dy } of moved) {
      el.style.animation = "none";
      el.style.transition = "none";
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }
    // Single forced read to flush inverse transforms before playing forward transition.
    void container.getBoundingClientRect();

    const raf = window.requestAnimationFrame(() => {
      for (const { el } of moved) {
        el.style.transition = "transform 260ms var(--ease-ba-snappy)";
        el.style.transform = "";
      }
    });

    const cleanup = window.setTimeout(() => {
      for (const { el } of moved) {
        el.style.transition = "";
        el.style.transform = "";
        el.style.animation = "";
      }
    }, 320);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(cleanup);
    };
  }, [filteredItems, view]);

  const detailItem: NodeWithStatus | null = useMemo(() => {
    if (!detailUuid) return null;
    return allItems.find((i) => i.node.uuid === detailUuid) ?? null;
  }, [allItems, detailUuid]);

  const detailNeighbors = useMemo(() => {
    if (!detailUuid) return { prev: undefined, next: undefined };
    const idx = allItems.findIndex((i) => i.node.uuid === detailUuid);
    if (idx < 0) return { prev: undefined, next: undefined };
    return {
      prev: idx > 0 ? allItems[idx - 1] : undefined,
      next: idx < allItems.length - 1 ? allItems[idx + 1] : undefined,
    };
  }, [allItems, detailUuid]);

  const sitename = publicInfo?.sitename || "Komari Monitor";
  const subtitle =
    themeSettings?.customTitle?.trim() || publicInfo?.description || "Shittim Chest Terminal";

  const widthClass =
    contentWidth === "normal"
      ? "sh-main--normal"
      : contentWidth === "full"
        ? "sh-main--full"
        : "";

  return (
    <div
      className={[
        "ba-theme",
        "ba-shell",
        "sh-shell",
        bgMotionEnabled ? "" : "ba-motion-paused",
        hasCustomBg ? "sh-shell--custom-bg" : "",
        hasCustomBg && bgKeepPolygons ? "sh-shell--keep-polygons" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={
        hasCustomBg
          ? ({ "--sh-custom-card-alpha": String(bgCardAlpha) } as CSSProperties)
          : undefined
      }
      data-sh-theme={isDark ? "dark" : "light"}
      data-ba-effects="3"
      data-ba-cursors={cursorsEnabled ? undefined : "off"}
    >
      {hasCustomBg && activeBgUrl && activeBgKind ? (
        <CustomBackground
          url={activeBgUrl}
          kind={activeBgKind}
          overlayOpacity={bgOverlayOpacity}
          blur={bgBlur}
          position={bgPosition}
          onError={handleBgError}
        />
      ) : null}

      <SakuraPetals enabled={sakuraEnabled} density={sakuraDensity} dark={isDark} />

      <TopBar
        sitename={sitename}
        subtitle={subtitle}
        showAdminLink={showAdminLink}
        showThemeToggle={showThemeToggle}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        onReplayBoot={handleReplayBoot}
        onBrandClick={closeNodeDetail}
      />

      <main className={`sh-main ${widthClass}`}>
        {!loading && !error && showSummaryStrip && !detailUuid ? (
          <SummaryStrip
            key={greetingCycle}
            items={allItems}
            lastUpdated={lastUpdated}
            ready={!bootMode}
            forceReplay={forceGreetingReplay}
          />
        ) : null}

        {loading ? (
          <div className="sh-state-box">
            <span className="ba-spinner" style={{ width: 28, height: 28 }} aria-hidden="true" />
            <h2 className="sh-state-title">正在连接什亭之匣监控终端...</h2>
            <p className="sh-state-desc">正在拉取 Komari 节点列表与实时指标。</p>
          </div>
        ) : error ? (
          <div className="sh-state-box sh-state-box--error" role="alert">
            <h2 className="sh-state-title">连接 Komari 后端失败</h2>
            <p className="sh-state-desc">{error}</p>
            <button
              type="button"
              className="ba-button"
              onClick={() => void refresh()}
            >
              重新连接
            </button>
          </div>
        ) : detailUuid ? (
          detailItem ? (
            <NodeDetailPage
              item={detailItem}
              themeSettings={themeSettings}
              onBack={closeNodeDetail}
              prevNode={detailNeighbors.prev}
              nextNode={detailNeighbors.next}
              onSelectNode={openNodeDetail}
              slideDirection={detailSlideDir}
            />
          ) : (
            <div className="sh-state-box">
              <h2 className="sh-state-title">未找到指定节点</h2>
              <p className="sh-state-desc">该节点可能已下线、被隐藏或 UUID 不存在。</p>
              <button type="button" className="ba-button" onClick={closeNodeDetail}>
                返回节点列表
              </button>
            </div>
          )
        ) : (
          <section
            aria-label="服务器节点列表"
            className={returningHome ? "sh-home-stage is-returning" : "sh-home-stage"}
          >
            <div className="sh-section-head">
              <h2 className="ba-section-title sh-section-title-sm">服务器节点</h2>
              <span className="sh-section-count">
                显示 {filteredItems.length} / {baseItems.length}
              </span>
            </div>

            <FilterBar
              groups={groups}
              selectedGroup={selectedGroup}
              onSelectGroup={handleSelectGroup}
              search={search}
              onSearch={setSearch}
              sortKey={sortKey}
              sortDir={sortDir}
              onChangeSort={handleSort}
              view={view}
              onChangeView={setViewOverride}
            />

            {filteredItems.length === 0 ? (
              <div className="sh-state-box">
                <h3 className="sh-state-title">没有匹配的节点</h3>
                <p className="sh-state-desc">
                  当前筛选条件下无结果，可以清空搜索词或切换分组。
                </p>
                {search || selectedGroup !== "__all__" ? (
                  <button
                    type="button"
                    className="ba-button ba-button--secondary ba-button--sm"
                    onClick={() => {
                      setSearch("");
                      handleSelectGroup("__all__");
                    }}
                  >
                    重置筛选条件
                  </button>
                ) : null}
              </div>
            ) : view === "grid" ? (
              <div
                ref={flipContainerRef}
                className={`sh-grid ${density === "compact" ? "sh-grid--compact" : ""}`}
              >
                {filteredItems.map((item, idx) => (
                  <NodeCard
                    key={item.node.uuid}
                    index={idx}
                    item={item}
                    density={density}
                    themeSettings={themeSettings}
                    onSelect={openNodeDetail}
                  />
                ))}
              </div>
            ) : view === "list" ? (
              <ul ref={flipListRef} className="ba-content-list sh-list">
                {filteredItems.map((item, idx) => (
                  <NodeListRow
                    key={item.node.uuid}
                    item={item}
                    index={idx}
                    density={density}
                    showTags={showNodeTags}
                    onSelect={openNodeDetail}
                  />
                ))}
              </ul>
            ) : (
              <NodeTable
                items={filteredItems}
                sortKey={sortKey}
                sortDir={sortDir}
                onChangeSort={handleSort}
                onSelect={openNodeDetail}
              />
            )}
          </section>
        )}

        <footer className="sh-footer">
          {footerText ? (
            <div style={{ marginBottom: "0.25rem", fontWeight: 700, color: "var(--sh-navy)" }}>
              {footerText}
            </div>
          ) : null}
          Powered by{" "}
          <a href="https://github.com/komari-monitor/komari" target="_blank" rel="noreferrer">
            Komari Monitor
          </a>{" "}
          · Shittim Theme (Blue Archive Style)
        </footer>
      </main>

      <BootTransition mode={bootMode} onDone={handleBootDone} />
    </div>
  );
}
