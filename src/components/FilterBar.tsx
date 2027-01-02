import { ArrowUpDown, LayoutGrid, List, Rows3, Search, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { SortDir, SortKey, ViewMode } from "@/types/komari";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "weight", label: "默认权重" },
  { key: "name", label: "节点名称" },
  { key: "cpu", label: "CPU 使用率" },
  { key: "ram", label: "内存使用率" },
  { key: "disk", label: "磁盘使用率" },
  { key: "netIn", label: "下行速率" },
  { key: "netOut", label: "上行速率" },
  { key: "uptime", label: "运行时长" },
];

const PRIVACY_HIDDEN_SORT_KEYS = new Set<SortKey>(["netIn", "netOut", "uptime"]);

interface FilterBarProps {
  groups: { name: string; count: number }[];
  selectedGroup: string;
  onSelectGroup: (group: string) => void;
  search: string;
  onSearch: (val: string) => void;
  sortKey: SortKey;
  sortDir: SortDir;
  onChangeSort: (key: SortKey) => void;
  view: ViewMode;
  onChangeView: (view: ViewMode) => void;
  privacyMode?: boolean;
}

export function FilterBar({
  groups,
  selectedGroup,
  onSelectGroup,
  search,
  onSearch,
  sortKey,
  sortDir,
  onChangeSort,
  view,
  onChangeView,
  privacyMode = false,
}: FilterBarProps) {
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);
  const groupsRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef<Map<string, HTMLLabelElement>>(new Map());
  const chipMountRef = useRef(false);
  const [scrollFade, setScrollFade] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const [chipPill, setChipPill] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
    ready: boolean;
    animate: boolean;
  }>({ x: 0, y: 0, w: 0, h: 0, ready: false, animate: false });

  const measureChipPill = useCallback(
    (animate: boolean) => {
      const container = groupsRef.current;
      const target = chipRefs.current.get(selectedGroup);
      if (!container || !target) return;
      const x = target.offsetLeft;
      const y = target.offsetTop;
      const w = target.offsetWidth;
      const h = target.offsetHeight;
      const nextReady = w > 0 && h > 0;
      setChipPill((prev) => {
        const nextAnimate = animate && prev.ready;
        if (
          prev.x === x &&
          prev.y === y &&
          prev.w === w &&
          prev.h === h &&
          prev.ready === nextReady &&
          prev.animate === nextAnimate
        ) {
          return prev;
        }
        return { x, y, w, h, ready: nextReady, animate: nextAnimate };
      });
    },
    [selectedGroup],
  );

  const updateScrollFade = useCallback(() => {
    const container = groupsRef.current;
    if (!container) return;
    const maxScroll = container.scrollWidth - container.clientWidth;
    const left = maxScroll > 2 && container.scrollLeft > 4;
    const right = maxScroll > 2 && container.scrollLeft < maxScroll - 4;
    setScrollFade((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, []);

  useLayoutEffect(() => {
    measureChipPill(true);
    updateScrollFade();
  }, [measureChipPill, updateScrollFade, groups]);

  useEffect(() => {
    if (!chipMountRef.current) {
      chipMountRef.current = true;
      return;
    }
    const container = groupsRef.current;
    const target = chipRefs.current.get(selectedGroup);
    if (!container || !target || container.scrollWidth <= container.clientWidth + 2) return;
    const targetLeft = target.offsetLeft;
    const targetRight = targetLeft + target.offsetWidth;
    const viewLeft = container.scrollLeft;
    const viewRight = viewLeft + container.clientWidth;
    if (targetLeft < viewLeft + 16) {
      container.scrollTo({ left: Math.max(0, targetLeft - 16), behavior: "smooth" });
    } else if (targetRight > viewRight - 16) {
      container.scrollTo({
        left: targetRight - container.clientWidth + 16,
        behavior: "smooth",
      });
    }
  }, [selectedGroup]);

  useEffect(() => {
    const container = groupsRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      measureChipPill(false);
      updateScrollFade();
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [measureChipPill, updateScrollFade]);

  useEffect(() => {
    if (!sortOpen) return;
    const onDocPointerDown = (e: PointerEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSortOpen(false);
    };
    document.addEventListener("pointerdown", onDocPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDocPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [sortOpen]);

  const sortOptions = privacyMode
    ? SORT_OPTIONS.filter((o) => !PRIVACY_HIDDEN_SORT_KEYS.has(o.key))
    : SORT_OPTIONS;
  const currentSortLabel = sortOptions.find((o) => o.key === sortKey)?.label ?? "默认权重";
  const sortTooltip = `排序方式：${currentSortLabel}（${sortDir === "asc" ? "升序 ↑" : "降序 ↓"}）`;
  const viewIdx = view === "grid" ? 0 : view === "list" ? 1 : 2;

  return (
    <div className="sh-toolbar" role="region" aria-label="筛选与视图工具栏">
      <div
        ref={groupsRef}
        className={`sh-chip-row sh-toolbar__groups ${scrollFade.left ? "is-scroll-left" : ""} ${
          scrollFade.right ? "is-scroll-right" : ""
        }`}
        role="group"
        aria-label="按分组筛选"
        onScroll={updateScrollFade}
      >
        <span
          aria-hidden="true"
          className={`sh-chip-slider ${chipPill.ready ? "is-ready" : ""} ${
            chipPill.animate ? "is-animated" : ""
          }`}
          style={{
            width: `${chipPill.w}px`,
            height: `${chipPill.h}px`,
            transform: `translate3d(${chipPill.x}px, ${chipPill.y}px, 0)`,
          }}
        />
        {groups.map((g) => {
          const active = selectedGroup === g.name;
          return (
            <label
              key={g.name}
              ref={(el) => {
                if (el) chipRefs.current.set(g.name, el);
                else chipRefs.current.delete(g.name);
              }}
              className={`ba-check ba-check--chip sh-filter-chip ${
                chipPill.ready ? "has-slider" : ""
              } ${active ? "is-active" : ""}`}
            >
              <input
                type="radio"
                name="group-filter"
                checked={active}
                onChange={() => onSelectGroup(g.name)}
              />
              <span>{g.name === "__all__" ? "全部分组" : g.name}</span>
              <span className="sh-chip-count">{g.count}</span>
            </label>
          );
        })}
      </div>

      <div className="sh-toolbar__controls">
        <div className="sh-controls-top">
          <div className="sh-sort-wrap" ref={sortRef}>
            <button
              type="button"
              className="ba-button ba-button--white ba-button--flat sh-sort-square"
              onClick={() => setSortOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={sortOpen}
              aria-label={sortTooltip}
              title={sortTooltip}
            >
              <ArrowUpDown size={16} aria-hidden="true" />
            </button>
            {sortOpen ? (
              <div className="ba-menu sh-sort-menu" role="menu" aria-label="排序方式">
                {sortOptions.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    role="menuitem"
                    className="ba-menu__item"
                    aria-current={sortKey === opt.key ? "true" : undefined}
                    onClick={() => {
                      onChangeSort(opt.key);
                      setSortOpen(false);
                    }}
                  >
                    <span>{opt.label}</span>
                    {sortKey === opt.key ? <span>{sortDir === "asc" ? "↑" : "↓"}</span> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="sh-search-wrap">
            <Search className="sh-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="ba-input sh-search-input"
              placeholder={privacyMode ? "搜索节点/分组/系统" : "搜索节点/标签/系统"}
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              aria-label="搜索节点"
            />
            {search ? (
              <button
                type="button"
                className="sh-search-clear"
                onClick={() => onSearch("")}
                aria-label="清空搜索"
              >
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div
          className="ba-radio-group--segment sh-seg-group sh-view-bar has-slider"
          role="radiogroup"
          aria-label="切换视图模式"
        >
          <span
            aria-hidden="true"
            className="sh-seg-slider"
            style={{ transform: `translate3d(calc(${viewIdx} * (100% + 2px)), 0, 0)` }}
          />
          {(
            [
              { id: "grid", label: "卡片", Icon: LayoutGrid },
              { id: "list", label: "列表", Icon: Rows3 },
              { id: "table", label: "表格", Icon: List },
            ] as const
          ).map(({ id, label, Icon }) => (
            <label
              key={id}
              className={`ba-radio--segment sh-seg-item ${view === id ? "is-active" : ""}`}
            >
              <input
                type="radio"
                name="view-mode"
                checked={view === id}
                onChange={() => onChangeView(id)}
              />
              <Icon size={14} aria-hidden="true" />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
