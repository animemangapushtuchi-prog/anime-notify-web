"use client";

// 全ページ共通の上部（2026-12 改修。以前の左サイドバーの代わり）。
// 並びは「ロゴとマスコット → 作品名で検索 → メニュー → マイリスト・アカウント」。
// - 通常は開閉式。冬一覧と作品詳細では従来のナビを使う。
// - メニューを増やすときは、ここの buildNav と、スマホの下タブ（BottomTabs.tsx。マイリストなど個人の画面）の両方を見直す
// - 検索は /search?q=… へ移動する。作品の検索結果は今期・過去の両方から探す（app/search/page.tsx）
import { useEffect, useRef, useState } from "react";
import Link from "@/components/Link";
import { usePathname, useRouter } from "next/navigation";
import Logo from "./Logo";
import ProfileMenu from "./ProfileMenu";

export type NavSeason = { key: string; name: string }; // { key: "2026-fall", name: "秋アニメ" }

// 今期・来期は季節名を添える（2026-12-09。来期の冬アニメへの入口がメニューに無かったため）。来期は放送予定があるときだけ（app/layout.tsx が渡す）
// 主題歌（2026-12-12）：songsKey の季節の /songs へ。季節のメニューは /songs では光らせない
export function buildNav(now: NavSeason, next: NavSeason | null, songsKey: string | null = null) {
  const isSongs = (p: string) => /^\/streaming\/[^/]+\/songs(\/|$)/.test(p);
  const seasonPage = (key: string) => (p: string) => !isSongs(p) && (p === `/streaming/${key}` || p.startsWith(`/streaming/${key}/`));
  return [
    { href: "/streaming/weekly", label: "放送スケジュール", match: (p: string) => p.startsWith("/streaming/weekly") },
    {
      href: `/streaming/${now.key}`,
      label: `今期・${now.name}`,
      match: (p: string) =>
        p === "/streaming" || (/^\/streaming\/\d{4}-(winter|spring|summer|fall)(\/|$)/.test(p) && !isSongs(p) && !(next && seasonPage(next.key)(p))),
    },
    ...(next ? [{ href: `/streaming/${next.key}`, label: `来期・${next.name}`, match: seasonPage(next.key) }] : []),
    ...(songsKey ? [{ href: `/streaming/${songsKey}/songs`, label: "主題歌", match: isSongs }] : []),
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

export default function SiteHeader({ now, next, songsKey }: { now: NavSeason; next: NavSeason | null; songsKey: string | null }) {
  const path = usePathname();
  const compact = path === "/streaming/2027-winter";
  const [openPath, setOpenPath] = useState<string | null>(null);
  const expanded = openPath === path;
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!expanded || !trigger.current) return;
    const dismiss = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && !trigger.current?.contains(target) &&
          !document.getElementById("screen-nav")?.contains(target)) setOpenPath(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenPath(null);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [expanded]);
  const NAV = buildNav(now, next, songsKey);
  const navRef = useRef<HTMLDivElement>(null);
  // スマホ（横にずらすメニュー）：今いるページの項目が画面に入るように寄せる
  useEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    const box = el?.parentElement;
    if (!el || !box || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = Math.max(0, el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2);
  }, [path, expanded]);

  // トップには放送予定・検索・メニューを一列に収めた専用ヘッダーがある。
  if (path === "/") return null;

  if (path === "/streaming/2027-winter/prime-video") {
    return (
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex min-h-[73px] w-[94%] max-w-[1216px] items-center gap-8 max-[700px]:min-h-[61px] max-[700px]:w-[calc(100%-32px)] max-[700px]:gap-2">
          <Logo />
          <Link href="/streaming/2027-winter" className="hidden min-h-11 items-center font-bold text-ink-2 min-[701px]:flex">
            ‹　冬アニメ一覧
          </Link>
          <Link href="/streaming/2027-winter?view=compare&svc=prime-video&other=netflix"
            className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-bold text-ink-2 min-[701px]:rounded-xl min-[701px]:border min-[701px]:border-line min-[701px]:bg-panel min-[701px]:px-4 min-[701px]:text-base">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 7h17l-4-4M21 17H4l4 4" />
            </svg>
            他社と比較
          </Link>
        </div>
      </header>
    );
  }

  const nav = (
    <nav aria-label="メインメニュー" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto whitespace-nowrap lg:-mx-3">
      {NAV.map((n) => {
        const on = n.match(path);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-12 items-center rounded-md px-3 text-[16px] font-bold transition sm:text-[18px] ${
              on ? "bg-night-3 text-ink" : "text-[#d8dce4] hover:bg-night-3 hover:text-ink"
            }`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );

  if (!compact && !path.startsWith("/work/")) {
    return <header className="screen-top">
      <div className="screen-bar">
        <Logo />
        {path !== "/search" && <SearchBox className="screen-find" />}
        <Link href="/streaming/weekly" className="screen-primary">放送予定</Link>
        <Link href="/me" className="screen-primary">マイリスト</Link>
        <ProfileMenu />
        <button type="button" ref={trigger} className="screen-menu" aria-label={expanded ? "メニューを閉じる" : "メニューを開く"} aria-expanded={expanded} aria-controls="screen-nav" onClick={()=>setOpenPath(expanded ? null : path)}>
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={expanded?"M5 5l14 14M19 5 5 19":"M3 5h18M3 12h18M3 19h18"}/></svg>
          <span>メニュー</span>
        </button>
      </div>
      {expanded && <div id="screen-nav" onClick={e=>{if((e.target as Element).closest("a"))setOpenPath(null)}}>
        <div>{nav}<Link href="/calendar">マイカレンダー</Link><Link href="/settings">設定</Link><Link href="/me">マイリスト</Link><Link href="/search">作品検索</Link><Link href="/streaming/shichohyo">視聴表づくり</Link><Link href="/guide">使い方</Link></div>
      </div>}
    </header>;
  }

  return (
    <header className="relative z-40 border-b border-line-soft bg-paper lg:sticky lg:top-0 lg:bg-paper/85 lg:backdrop-blur-md">
      {/* ヘッダーの下に細い色の線（琥珀 → 桃 → 青 → 緑） */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 -bottom-px h-[2px] bg-[linear-gradient(90deg,#FFCA74,#FF8FB8_35%,#8C9CFF_65%,#5CF0B0)] opacity-80" />
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 xl:px-[52px]">
        <div className="flex min-h-[64px] items-center gap-4 py-2 xl:min-h-[72px] xl:gap-6">
          <Logo />
          <SearchBox className="hidden min-w-[190px] max-w-[420px] flex-1 sm:block" />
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
                <span>{m.label}</span>
              </Link>
            ))}
            {compact && <button type="button" aria-controls="winter-site-menu" aria-expanded={expanded}
              className="flex min-h-11 min-w-11 items-center justify-center gap-1 px-1 text-sm font-bold text-ink-2 sm:hidden"
              onClick={() => setOpenPath(expanded ? null : path)}>
              <svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d={expanded ? "M5 5l14 14M19 5 5 19" : "M3 5h18M3 12h18M3 19h18"}/>
              </svg>
              <span className="max-[360px]:sr-only">{expanded ? "閉じる" : "メニュー"}</span>
            </button>}
            <ProfileMenu />
          </div>
        </div>
        <div id={compact ? "winter-site-menu" : undefined} className={compact && !expanded ? "hidden sm:block" : undefined}>
        <SearchBox className="pb-2 sm:hidden" />
        {/* メニューは全画面で2行目（2026-12-12。1行に並べると右のマイリスト・アカウントが画面の外に押し出されていた）。
            スマホは横にずらして全部見られる。右端をぼかして「続きがある」と分かるように */}
        <div ref={navRef} className="relative pb-1.5">
          {nav}
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 -right-4 w-12 bg-gradient-to-l from-paper to-transparent sm:-right-6 lg:hidden" />
        </div>
        </div>
      </div>
    </header>
  );
}
