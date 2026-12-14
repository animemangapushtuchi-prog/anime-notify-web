"use client";

// モバイル用の下タブ（2026-12 改修）。作品を探すメニュー（今夜の放送・今期・過去・配信サービス・記事）は
// 上部のヘッダー（SiteHeader.tsx の NAV）にあるので、ここは自分の画面（マイリスト・カレンダー・通知・設定）とホームだけ。
import Link from "@/components/Link";
import { usePathname } from "next/navigation";

function Icon({ name, active }: { name: string; active: boolean }) {
  const c = active ? "#FFCA74" : "#C0C7D4";
  const common = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "home")
    return (
      <svg {...common}>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V21h14V9.5" />
      </svg>
    );
  if (name === "calendar")
    return (
      <svg {...common}>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
        <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
      </svg>
    );
  if (name === "list")
    return (
      <svg {...common}>
        <path d="M6 3h12v18l-6-4-6 4z" />
      </svg>
    );
  if (name === "gear")
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </svg>
  );
}

const TABS = [
  { href: "/", label: "ホーム", icon: "home" },
  { href: "/me", label: "マイリスト", icon: "list" },
  { href: "/calendar", label: "マイカレンダー", icon: "calendar" },
  { href: "/notifications", label: "通知", icon: "bell" },
  { href: "/settings", label: "設定", icon: "gear" },
];

export default function BottomTabs() {
  const path = usePathname();
  const isActive = (href: string) =>
    href === "/" ? path === "/" : path.startsWith(href);
  return (
    <nav aria-label="メインメニュー" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl">
        {TABS.map((t) => {
          const on = isActive(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={on ? "page" : undefined}
              className="flex min-w-0 flex-1 flex-col items-center gap-0.5 py-1.5"
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full ${
                  on ? "bg-night-3" : ""
                }`}
              >
                <Icon name={t.icon} active={on} />
              </span>
              <span
                className={`whitespace-nowrap text-[10px] ${
                  on ? "font-bold text-amber-ink" : "text-ink-2"
                }`}
              >
                {t.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
