import type { MouseEvent } from "react";
import { Moon, Play, Settings2, Sun } from "lucide-react";

interface TopBarProps {
  sitename: string;
  subtitle: string;
  showAdminLink: boolean;
  showThemeToggle: boolean;
  isDark: boolean;
  onToggleTheme: (e: MouseEvent<HTMLButtonElement>) => void;
  onReplayBoot: () => void;
  onBrandClick: () => void;
}

export function TopBar({
  sitename,
  subtitle,
  showAdminLink,
  showThemeToggle,
  isDark,
  onToggleTheme,
  onReplayBoot,
  onBrandClick,
}: TopBarProps) {
  return (
    <header className="ba-topbar sh-topbar">
      <div className="sh-brand">
        {/* Unique top-level brand logo generated via nulla2011/bluearchive-logo */}
        <h1 className="sh-brand-logo-wrap" data-ba-brand-logo="true">
          <a
            href="#/"
            className="sh-brand-link"
            onClick={(e) => {
              e.preventDefault();
              onBrandClick();
            }}
            aria-label="返回节点总览"
          >
            <span className="sh-brand-logo-stack">
              <img
                src="./ba/brand-logo/brand-logo.png"
                alt="Shittim Monitor"
                decoding="sync"
                loading="eager"
                className={`sh-brand-logo ${isDark ? "is-hidden" : "is-active"}`}
              />
              <img
                src="./ba/brand-logo/brand-logo-dark.png"
                alt=""
                aria-hidden="true"
                decoding="sync"
                loading="eager"
                className={`sh-brand-logo ${isDark ? "is-active" : "is-hidden"}`}
              />
            </span>
          </a>
        </h1>
        <span className="sh-brand-divider" aria-hidden="true" />
        <div className="sh-brand-meta">
          <span className="sh-brand-site">{sitename}</span>
          <span className="sh-brand-sub">{subtitle}</span>
        </div>
      </div>

      <div className="sh-topbar-actions">
        <button
          type="button"
          className="ba-button ba-button--white ba-button--sm"
          onClick={onReplayBoot}
          aria-label="重放入场动画"
          title="调试：重放当前明暗模式对应的入场动画"
        >
          <Play className="sh-icon-inline" aria-hidden="true" />
          重放动画
        </button>
        {showThemeToggle ? (
          <button
            type="button"
            className="ba-button ba-button--white ba-button--sm ba-button--icon sh-theme-toggle"
            onClick={onToggleTheme}
            aria-label={isDark ? "切换为阿罗娜亮色模式" : "切换为普拉娜暗色模式"}
            title={isDark ? "当前：普拉娜暗色（点击切换阿罗娜亮色）" : "当前：阿罗娜亮色（点击切换普拉娜暗色）"}
          >
            {isDark ? (
              <Sun className="sh-icon-inline" aria-hidden="true" />
            ) : (
              <Moon className="sh-icon-inline" aria-hidden="true" />
            )}
          </button>
        ) : null}
        {showAdminLink ? (
          <a
            href="/admin"
            className="ba-button ba-button--secondary ba-button--sm sh-admin-link"
            title="前往 Komari 管理面板调整主题设置"
          >
            <Settings2 className="sh-icon-inline" aria-hidden="true" />
            管理面板
          </a>
        ) : null}
      </div>
    </header>
  );
}
