"use client";

// 全ページ共通の上部（2026-12 改修。以前の左サイドバーの代わり）。
// 並びは「ロゴとマスコット → 作品名で検索 → メニュー → マイリスト・アカウント」。
// - PC（1280px 以上）は1行。それより狭い画面では、メニューを次の行へ、スマホでは検索欄も次の行へ送る
// - メニューを増やすときは、ここの buildNav と、スマホの下タブ（BottomTabs.tsx。マイリストなど個人の画面）の両方を見直す
// - 検索は /search?q=… へ移動する。作品の検索結果は今期・過去の両方から探す（app/search/page.tsx）
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Logo from "./Logo";
import ProfileMenu from "./ProfileMenu";

export type NavSeason = { key: string; name: string }; // { key: "2026-fall", name: "秋アニメ" }

// 今期・来期は季節名を添える（2026-12-09。来期の冬アニメへの入口がメニューに無かったため）。来期は放送予定があるときだけ（app/layout.tsx が渡す）
export function buildNav(now: NavSeason, next: NavSeason | null) {
  const seasonPage = (key: string) => (p: string) => p === `/streaming/${key}` || p.startsWith(`/streaming/${key}/`);
  return [
    { href: "/streaming/weekly", label: "放送スケジュール", match: (p: string) => p.startsWith("/streaming/weekly") },
    {
      href: `/streaming/${now.key}`,
      label: `今期・${now.name}`,
      match: (p: string) =>
        p === "/streaming" || (/^\/streaming\/\d{4}-(winter|spring|summer|fall)(\/|$)/.test(p) && !(next && seasonPage(next.key)(p))),
    },
    ...(next ? [{ href: `/streaming/${next.key}`, label: `来期・${next.name}`, match: seasonPage(next.key) }] : []),
    { href: "/streaming/archive", label: "過去のアニメ", match: (p: string) => p.startsWith("/streaming/archive") },
    {
      href: "/streaming/services",
      label: "配信サービス",
      match: (p: string) => /^\/streaming\/(services|library)(\/|$)/.test(p),
    },
    { href: "/streaming/planner", label: "サブスク診断", match: (p: string) => p.startsWith("/streaming/planner") },
    { href: "/osusume", label: "記事", match: (p: string) => p.startsWith("/osusume") },
  ];
}

function SearchBox({ className = "" }: { className?: string }) {
  const router = useRouter();
  const path = usePathname();
  const ref = useRef<HTMLInputElement>(null);
  // 検索ページを開き直したときは、検索語を入力欄に戻す（戻る操作で条件が消えないように）
  useEffect(() => {
    if (!ref.current) return;
    if (path === "/search") ref.current.value = new URLSearchParams(window.location.search).get("q") ?? ref.current.value;
    else ref.current.value = "";
  }, [path]);
  return (
    <form
      role="search"
      action="/search"
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const q = ref.current?.value.trim() ?? "";
        router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
      }}
    >
      <label className="flex h-11 items-center gap-2.5 rounded-[7px] border border-[#647184] bg-panel-2 px-3.5 text-ink-2 transition focus-within:border-bell">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10" cy="10" r="6.5" />
          <path d="m15 15 6 6" />
        </svg>
        <span className="sr-only">作品名で検索</span>
        <input
          ref={ref}
          type="search"
          name="q"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="作品名で検索"
          className="h-full w-full min-w-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-[#c4ccd8]"
        />
      </label>
    </form>
  );
}

export default function SiteHeader({ now, next }: { now: NavSeason; next: NavSeason | null }) {
  const path = usePathname();
  const NAV = buildNav(now, next);

  const nav = (
    <nav aria-label="メインメニュー" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto whitespace-nowrap xl:mx-0 xl:ml-auto xl:overflow-visible">
      {NAV.map((n) => {
        const on = n.match(path);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-12 items-center rounded-md px-3 text-[16px] font-bold transition sm:text-[18px] 2xl:text-[21px] ${
              on ? "bg-night-3 text-ink" : "text-[#d8dce4] hover:bg-night-3 hover:text-ink"
            }`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <header className="relative z-40 border-b border-line-soft bg-paper lg:sticky lg:top-0 lg:bg-paper/85 lg:backdrop-blur-md">
      {/* ヘッダーの下に細い色の線（琥珀 → 桃 → 青 → 緑） */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 -bottom-px h-[2px] bg-[linear-gradient(90deg,#FFCA74,#FF8FB8_35%,#8C9CFF_65%,#5CF0B0)] opacity-80" />
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 xl:px-[52px]">
        <div className="flex min-h-[64px] items-center gap-4 py-2 xl:min-h-[82px] xl:gap-6">
          <Logo />
          <SearchBox className="hidden min-w-[190px] max-w-[420px] flex-1 sm:block" />
          <div className="hidden min-w-0 xl:contents">{nav}</div>
          <div className="ml-auto flex flex-none items-center gap-1.5 xl:ml-2">
            {[
              { href: "/me", label: "マイリスト", d: "M6 3h12v18l-6-4-6 4z" },
              { href: "/calendar", label: "マイカレンダー", d: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" },
            ].map((m) => (
              <Link
                key={m.href}
                href={m.href}
                aria-label={m.label}
                title={m.label}
                className={`hidden h-10 items-center gap-1.5 rounded-full border px-3 text-[13px] font-bold transition lg:flex ${
                  path.startsWith(m.href) ? "border-bell text-bell" : "border-line text-ink-2 hover:border-bell hover:text-ink"
                }`}
              >
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                  <path d={m.d} />
                </svg>
                <span className="xl:hidden 2xl:inline">{m.label}</span>
              </Link>
            ))}
            <ProfileMenu />
          </div>
        </div>
        <SearchBox className="pb-2 sm:hidden" />
        <div className="pb-1.5 xl:hidden">{nav}</div>
      </div>
    </header>
  );
}
