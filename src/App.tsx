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
const MOBILE_BG_MEDIA_QUERY = "(max-width: 768px)";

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
  const { publicInfo, allItems, isLoggedIn, mode, loading, error, lastUpdated, refresh } =
    useKomari();

  // Read theme configuration strictly from Komari admin panel (theme_settings).
  const themeSettings = publicInfo?.theme_settings;
  const privacyMode = Boolean(themeSettings?.privacyMode && !isLoggedIn);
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
  const showAdminLink = !privacyMode && (themeSettings?.showAdminLink ?? true);
  const showThemeToggle = themeSettings?.showThemeToggle ?? true;
  const showNodeTags = !privacyMode && (themeSettings?.showNodeTags ?? true);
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
  const bgMobileType: BgType =
    themeSettings?.bgMobileType === "image" || themeSettings?.bgMobileType === "video"
      ? themeSettings.bgMobileType
      : "auto";
  const bgPosition: BgPosition =
    themeSettings?.bgPosition === "top" ||
    themeSettings?.bgPosition === "bottom" ||
    themeSettings?.bgPosition === "left" ||
    themeSettings?.bgPosition === "right"
      ? themeSettings.bgPosition
      : "center";
  const bgMobilePosition: BgPosition =
    themeSettings?.bgMobilePosition === "top" ||
    themeSettings?.bgMobilePosition === "bottom" ||
    themeSettings?.bgMobilePosition === "left" ||
    themeSettings?.bgMobilePosition === "right" ||
    themeSettings?.bgMobilePosition === "center"
      ? themeSettings.bgMobilePosition
      : bgPosition;
  const bgOverlayOpacity = clampBgNumber(themeSettings?.bgOverlayOpacity, 0, 85, 18);
  const bgBlur = clampBgNumber(themeSettings?.bgBlur, 0, 24, 0);
  const bgCardAlpha = clampBgNumber(themeSettings?.bgCardOpacity, 40, 100, 88) / 100;
  const bgKeepPolygons = themeSettings?.bgKeepPolygons ?? false;

  const lightBgUrl = useMemo(() => sanitizeBgUrl(themeSettings?.bgUrl), [themeSettings?.bgUrl]);
  const darkBgUrl = useMemo(
    () => sanitizeBgUrl(themeSettings?.bgDarkUrl),
    [themeSettings?.bgDarkUrl],
  );
  const mobileBgUrl = useMemo(
    () => sanitizeBgUrl(themeSettings?.bgMobileUrl),
    [themeSettings?.bgMobileUrl],
  );
  const mobileDarkBgUrl = useMemo(
    () => sanitizeBgUrl(themeSettings?.bgMobileDarkUrl),
    [themeSettings?.bgMobileDarkUrl],
  );
  const [failedBgUrls, setFailedBgUrls] = useState<string[]>([]);

  useEffect(() => {
    setFailedBgUrls([]);
  }, [lightBgUrl, darkBgUrl, mobileBgUrl, mobileDarkBgUrl, bgType, bgMobileType]);

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia(MOBILE_BG_MEDIA_QUERY).matches : false,
  );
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
    const mq = window.matchMedia(MOBILE_BG_MEDIA_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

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
    const ordered: { url: string | null; mediaType: BgType }[] = isMobileViewport
      ? isDark
        ? [
            { url: mobileDarkBgUrl, mediaType: bgMobileType },
            { url: mobileBgUrl, mediaType: bgMobileType },
            { url: darkBgUrl, mediaType: bgType },
            { url: lightBgUrl, mediaType: bgType },
          ]
        : [
            { url: mobileBgUrl, mediaType: bgMobileType },
            { url: lightBgUrl, mediaType: bgType },
          ]
      : isDark
        ? [
            { url: darkBgUrl, mediaType: bgType },
            { url: lightBgUrl, mediaType: bgType },
          ]
        : [{ url: lightBgUrl, mediaType: bgType }];

    const unique: { url: string; kind: "image" | "video"; key: string }[] = [];
    const seen = new Set<string>();
    for (const candidate of ordered) {
      if (!candidate.url) continue;
      const kind = detectBgMediaKind(candidate.url, candidate.mediaType);
      const key = `${kind}:${candidate.url}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push({ url: candidate.url, kind, key });
      }
    }
    return unique;
  }, [
    isMobileViewport,
    isDark,
    lightBgUrl,
    darkBgUrl,
    mobileBgUrl,
    mobileDarkBgUrl,
    bgType,
    bgMobileType,
  ]);

  const activeBg = useMemo(
    () => bgCandidates.find((c) => !failedBgUrls.includes(c.key)) ?? null,
    [bgCandidates, failedBgUrls],
  );
  const activeBgUrl = activeBg?.url ?? null;
  const activeBgKind = activeBg?.kind ?? null;
  const activeBgKey = activeBg?.key ?? null;
  const activeBgPosition = isMobileViewport ? bgMobilePosition : bgPosition;
  const hasCustomBg = Boolean(activeBgUrl && activeBgKind);

  const handleBgError = useCallback(() => {
    if (!activeBgKey) return;
    setFailedBgUrls((prev) => (prev.includes(activeBgKey) ? prev : [...prev, activeBgKey]));
  }, [activeBgKey]);

  const activeViewTransitionRef = useRef<{ skipTransition?: () => void } | null>(null);
  const themeFadeTimerRef = useRef<number | undefined>(undefined);
  const flipRectsRef = useRef<Map<string, DOMRect>>(new Map());
  const flipClonesRef = useRef<Map<string, { clone: HTMLElement; rect: DOMRect }>>(new Map());
  const flipExitNodesRef = useRef<HTMLElement[]>([]);
  const flipCleanupTimerRef = useRef<number | undefined>(undefined);
  const flipContainerRef = useRef<HTMLDivElement>(null);
  const flipListRef = useRef<HTMLUListElement>(null);
  const shouldFlipRef = useRef(false);
  const prevGroupsRef = useRef<{ sig: string; list: { name: string; count: number }[] }>({
    sig: "",
    list: [],
  });

  useEffect(() => {
    document.documentElement.dataset.shTheme = isDark ? "dark" : "light";
  }, [isDark]);

  // Pause decorative background CSS animations whenever the tab enters the background.
  useEffect(() => {
    const syncVisibility = () => {
      document.documentElement.classList.toggle("sh-page-hidden", document.hidden);
    };
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      document.documentElement.classList.remove("sh-page-hidden");
    };
  }, []);

  const scrollbarTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    return () => {
      if (scrollbarTimerRef.current !== undefined) {
        window.clearTimeout(scrollbarTimerRef.current);
      }
      if (themeFadeTimerRef.current !== undefined) {
        window.clearTimeout(themeFadeTimerRef.current);
      }
      delete document.documentElement.dataset.shScrollbarScheme;
    };
  }, []);

  const handleToggleTheme = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      const prev: "light" | "dark" = isDark ? "dark" : "light";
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

      if (scrollbarTimerRef.current !== undefined) {
        window.clearTimeout(scrollbarTimerRef.current);
        scrollbarTimerRef.current = undefined;
      }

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
        if (themeFadeTimerRef.current !== undefined) {
          window.clearTimeout(themeFadeTimerRef.current);
          themeFadeTimerRef.current = undefined;
        }
        delete rootEl.dataset.shScrollbarScheme;
        rootEl.classList.add("sh-theme-switching");
        applyThemeSync();
        rootEl.classList.add("sh-theme-fade");
        themeFadeTimerRef.current = window.setTimeout(() => {
          themeFadeTimerRef.current = undefined;
          rootEl.classList.remove("sh-theme-fade");
          rootEl.classList.remove("sh-theme-switching");
        }, prefersReduced ? 190 : 220);
        return;
      }

      // Keep the native viewport scrollbar on the previous color-scheme until the
      // circular clip-path wave physically reaches the right edge (prevents scrollbar racing).
      const durationMs = 340;
      const distToRightEdge = Math.max(0, window.innerWidth - x);
      const edgeFraction = endRadius > 0 ? Math.min(1, distToRightEdge / endRadius) : 1;
      // Approximate inverse easing for cubic-bezier(0.22, 1, 0.36, 1) (fast start).
      const scrollbarFlipMs = Math.max(24, Math.round(durationMs * (1 - (1 - edgeFraction) ** 0.36)));

      rootEl.dataset.shScrollbarScheme = prev;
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
              duration: durationMs,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            },
          );
          scrollbarTimerRef.current = window.setTimeout(() => {
            scrollbarTimerRef.current = undefined;
            if (activeViewTransitionRef.current === vt) {
              rootEl.dataset.shScrollbarScheme = next;
            }
          }, scrollbarFlipMs);
        })
        .catch(() => undefined);

      vt.finished
        .catch(() => undefined)
        .finally(() => {
          if (scrollbarTimerRef.current !== undefined) {
            window.clearTimeout(scrollbarTimerRef.current);
            scrollbarTimerRef.current = undefined;
          }
          if (activeViewTransitionRef.current === vt) {
            activeViewTransitionRef.current = null;
            rootEl.classList.remove("sh-theme-switching");
            delete rootEl.dataset.shScrollbarScheme;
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
  const [returningHome, setReturningHome] = useState(false);
  const [bootMode, setBootMode] = useState<"arona" | "plana" | null>(() => {
    if (typeof document === "undefined") return null;
    const pending = document.documentElement.dataset.shBootPending;
    return pending === "arona" || pending === "plana" ? pending : null;
  });
  const [isInitialBoot, setIsInitialBoot] = useState<boolean>(() => {
    if (typeof document === "undefined") return false;
    const pending = document.documentElement.dataset.shBootPending;
    return pending === "arona" || pending === "plana";
  });

  const handleBootDone = useCallback(() => {
    setBootMode(null);
    setIsInitialBoot(false);
  }, []);

  // Sync subpage state with browser hash & history back/forward navigation.
  useEffect(() => {
    const onPopOrHash = () => {
      const nextUuid = readDetailUuidFromHash();
      setDetailUuid((prev) => {
        if (prev && !nextUuid) setReturningHome(true);
        return nextUuid;
      });
    };
    window.addEventListener("hashchange", onPopOrHash);
    window.addEventListener("popstate", onPopOrHash);
    return () => {
      window.removeEventListener("hashchange", onPopOrHash);
      window.removeEventListener("popstate", onPopOrHash);
    };
  }, []);

  // Block detail route immediately for unauthenticated visitors when privacy mode is active.
  useEffect(() => {
    if (!loading && privacyMode && detailUuid) {
      setDetailUuid(null);
      if (window.location.hash.startsWith("#/node/")) {
        window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
      }
    }
  }, [loading, privacyMode, detailUuid]);

  const activeDetailUuid = privacyMode ? null : detailUuid;

  const openNodeDetail = useCallback(
    (item: NodeWithStatus) => {
      if (privacyMode) return;
      setReturningHome(false);
      // Commit detail UUID synchronously so overview → detail never renders a blank gap frame.
      setDetailUuid(item.node.uuid);
      const nextHash = `#/node/${encodeURIComponent(item.node.uuid)}`;
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, "", nextHash);
      }
      window.scrollTo(0, 0);
    },
    [privacyMode],
  );

  const closeNodeDetail = useCallback(() => {
    if (detailUuid) {
      setReturningHome(true);
    }
    setDetailUuid(null);
    if (window.location.hash.startsWith("#/node/")) {
      window.history.pushState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  }, [detailUuid]);

  const captureFlipRects = useCallback(() => {
    const container = flipContainerRef.current ?? flipListRef.current;
    if (!container) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Remove any in-flight exit ghosts before snapshotting the new layout.
    for (const ghost of flipExitNodesRef.current) {
      ghost.remove();
    }
    flipExitNodesRef.current = [];
    const map = new Map<string, DOMRect>();
    const clones = new Map<string, { clone: HTMLElement; rect: DOMRect }>();
    const nodes = container.querySelectorAll<HTMLElement>("[data-node-uuid]");
    // Skip expensive deep clones when filtering huge node lists.
    const allowClones = nodes.length <= 40;
    nodes.forEach((el) => {
      const id = el.dataset.nodeUuid;
      if (!id) return;
      const rect = el.getBoundingClientRect();
      map.set(id, rect);
      if (allowClones) {
        const clone = el.cloneNode(true) as HTMLElement;
        clone.removeAttribute("data-node-uuid");
        clone.removeAttribute("tabindex");
        clone.setAttribute("aria-hidden", "true");
        clones.set(id, { clone, rect });
      }
    });
    flipRectsRef.current = map;
    flipClonesRef.current = clones;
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
  const rawSortKey: SortKey = sortOverride?.key ?? defaultSort;
  const sortHiddenInPrivacy =
    privacyMode && (rawSortKey === "netIn" || rawSortKey === "netOut" || rawSortKey === "uptime");
  const sortKey: SortKey = sortHiddenInPrivacy ? "weight" : rawSortKey;
  const sortDir: SortDir = sortHiddenInPrivacy
    ? "asc"
    : (sortOverride?.dir ?? (defaultSort === "weight" || defaultSort === "name" ? "asc" : "desc"));

  // Keep upstream ba-click-fx enabled/disabled state and intensity synced with admin config
  // without relying solely on a fixed timeout (avoids loading vendor JS when disabled).
  useEffect(() => {
    const win = window as unknown as {
      __shittimClickFxConfig?: { enabled: boolean; preset: string };
      baEffects?: { setEnabled?: (v: boolean) => void; setPreset?: (p: string) => void };
    };
    win.__shittimClickFxConfig = { enabled: clickFxEnabled, preset: clickFxIntensity };
    const apply = () => {
      win.baEffects?.setPreset?.(clickFxIntensity);
      win.baEffects?.setEnabled?.(clickFxEnabled);
    };
    apply();
    window.addEventListener("ba-effects-ready", apply);
    return () => window.removeEventListener("ba-effects-ready", apply);
  }, [clickFxEnabled, clickFxIntensity]);

  // Record session flag once initial boot runs, and dismiss if admin disabled bootTransition.
  useEffect(() => {
    if (!isInitialBoot) return;
    try {
      window.sessionStorage.setItem(BOOT_SESSION_KEY, "1");
    } catch {
      // Ignore sessionStorage errors.
    }
    if (!loading && bootTransitionSetting === "off") {
      setBootMode(null);
      setIsInitialBoot(false);
    }
  }, [isInitialBoot, loading, bootTransitionSetting]);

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
    const sorted = Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b, "zh-CN"));
    const sig = `${baseItems.length}|${sorted.map(([name, count]) => `${name}:${count}`).join(",")}`;
    if (prevGroupsRef.current.sig === sig && prevGroupsRef.current.list.length > 0) {
      return prevGroupsRef.current.list;
    }
    const list = [
      { name: "__all__", count: baseItems.length },
      ...sorted.map(([name, count]) => ({ name, count })),
    ];
    prevGroupsRef.current = { sig, list };
    return list;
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
        const hay = (
          privacyMode
            ? [item.node.name, item.node.group, item.node.os, item.node.region]
            : [
                item.node.name,
                item.node.group,
                item.node.os,
                item.node.arch,
                item.node.tags,
                item.node.public_remark,
                item.node.region,
              ]
        )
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
  }, [baseItems, selectedGroup, search, sortKey, sortDir, privacyMode]);

  // True GPU-only FLIP when cards/rows change via group filter or sort.
  useLayoutEffect(() => {
    if (!shouldFlipRef.current) return;
    shouldFlipRef.current = false;
    const prevRects = flipRectsRef.current;
    const prevClones = flipClonesRef.current;
    flipRectsRef.current = new Map();
    flipClonesRef.current = new Map();
    const container = flipContainerRef.current ?? flipListRef.current;
    if (!container || prevRects.size === 0) return;

    const containerRect = container.getBoundingClientRect();
    const presentIds = new Set<string>();
    const moved: { el: HTMLElement; dx: number; dy: number }[] = [];
    const entering: HTMLElement[] = [];

    container.querySelectorAll<HTMLElement>("[data-node-uuid]").forEach((el) => {
      const id = el.dataset.nodeUuid;
      if (!id) return;
      presentIds.add(id);
      const prev = prevRects.get(id);
      if (!prev) {
        el.classList.remove("sh-flip-settled");
        el.classList.add("sh-flip-enter");
        entering.push(el);
        return;
      }
      // Surviving card: lock out sh-card-in permanently so it never blinks back to opacity 0.
      el.classList.remove("sh-flip-enter");
      el.classList.add("sh-flip-settled");
      el.style.animation = "none";
      const next = el.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        moved.push({ el, dx, dy });
      }
    });

    // Lightweight scale+fade out for removed items without disturbing surviving DOM layout.
    const exiting: HTMLElement[] = [];
    const MAX_EXIT_GHOSTS = 16;
    prevClones.forEach(({ clone, rect }, id) => {
      if (presentIds.has(id) || exiting.length >= MAX_EXIT_GHOSTS) return;
      clone.classList.remove("sh-flip-enter");
      clone.classList.add("sh-flip-exit");
      clone.style.position = "absolute";
      clone.style.left = `${rect.left - containerRect.left}px`;
      clone.style.top = `${rect.top - containerRect.top}px`;
      clone.style.width = `${rect.width}px`;
      clone.style.height = `${rect.height}px`;
      clone.style.margin = "0";
      clone.style.pointerEvents = "none";
      clone.style.animation = "none";
      clone.style.zIndex = "0";
      container.appendChild(clone);
      exiting.push(clone);
    });
    flipExitNodesRef.current = exiting;

    if (moved.length > 0) {
      for (const { el, dx, dy } of moved) {
        el.style.transition = "none";
        el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
      // Single forced read to flush inverse transforms before playing forward transition.
      void container.getBoundingClientRect();
    }

    if (flipCleanupTimerRef.current !== undefined) {
      window.clearTimeout(flipCleanupTimerRef.current);
      flipCleanupTimerRef.current = undefined;
    }
    const raf = window.requestAnimationFrame(() => {
      for (const { el } of moved) {
        el.style.transition = "transform 240ms var(--ease-ba-snappy)";
        el.style.transform = "";
      }
      for (const ghost of exiting) {
        ghost.style.transition = "opacity 180ms var(--ease-ba-out), transform 180ms var(--ease-ba-out)";
        ghost.style.opacity = "0";
        ghost.style.transform = "scale(0.94)";
      }
    });

    flipCleanupTimerRef.current = window.setTimeout(() => {
      for (const { el } of moved) {
        el.style.transition = "";
        el.style.transform = "";
      }
      for (const el of entering) {
        el.classList.remove("sh-flip-enter");
        el.classList.add("sh-flip-settled");
        el.style.animation = "none";
      }
      for (const ghost of exiting) {
        ghost.remove();
      }
      if (flipExitNodesRef.current === exiting) {
        flipExitNodesRef.current = [];
      }
      flipCleanupTimerRef.current = undefined;
    }, 280);

    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [filteredItems, view]);

  useEffect(() => {
    return () => {
      if (flipCleanupTimerRef.current !== undefined) {
        window.clearTimeout(flipCleanupTimerRef.current);
      }
      for (const ghost of flipExitNodesRef.current) {
        ghost.remove();
      }
    };
  }, []);

  const detailItem: NodeWithStatus | null = useMemo(() => {
    if (!activeDetailUuid) return null;
    return allItems.find((i) => i.node.uuid === activeDetailUuid) ?? null;
  }, [allItems, activeDetailUuid]);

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
          position={activeBgPosition}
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
        onBrandClick={closeNodeDetail}
      />

      <main className={`sh-main ${widthClass}`}>
        {!loading && !error && showSummaryStrip && !activeDetailUuid ? (
          <SummaryStrip
            items={allItems}
            lastUpdated={lastUpdated}
            ready={!bootMode}
            privacyMode={privacyMode}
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
        ) : activeDetailUuid ? (
          detailItem ? (
            <NodeDetailPage
              key={detailItem.node.uuid}
              item={detailItem}
              mode={mode}
              themeSettings={themeSettings}
              onBack={closeNodeDetail}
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
              privacyMode={privacyMode}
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
                    showTags={showNodeTags}
                    privacyMode={privacyMode}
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
                    privacyMode={privacyMode}
                    themeSettings={themeSettings}
                    onSelect={openNodeDetail}
                  />
                ))}
              </ul>
            ) : (
              <NodeTable
                items={filteredItems}
                sortKey={sortKey}
                sortDir={sortDir}
                privacyMode={privacyMode}
                themeSettings={themeSettings}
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

      <BootTransition
        mode={bootMode}
        isInitialBoot={isInitialBoot}
        ready={!loading}
        onDone={handleBootDone}
      />
    </div>
  );
}
