"use client";

// 未ログインの人に「登録するとこうなる」を少し見せるための部品（2026-12）。
// - GuestOnly：ログインしていない人にだけ中身を出す（ゲスト登録した人・会員には出さない）
// - NotifyMock：スマホの通知の形をした見本。中身は呼び出し側が実際のデータ（放送予定・配信先）から作る
// - SampleFrame：点線の枠と「見本」の札。見本だと分かるように必ずこれで囲む
import Link from "@/components/Link";
import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { slotLabel, soonNotice } from "@/lib/animeList";

export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading || user) return null;
  return <>{children}</>;
}

export function NotifyMock({ title, body, time = "今", className = "" }: { title: string; body: string; time?: string; className?: string }) {
  return (
    <div
      className={`w-full max-w-[380px] rounded-[18px] border border-white/10 bg-[linear-gradient(180deg,#2c3546,#232b3a)] p-3 shadow-[0_12px_32px_rgba(0,0,0,0.4)] ${className}`}
    >
      <div className="flex items-center gap-2 text-[12px] text-ink-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mascot/w/face.webp" alt="" className="h-5 w-5 rounded-md bg-[#3a3022] object-cover" />
        <span className="font-bold tracking-wide text-[#dfe3ea]">アニミル！</span>
        <span className="ml-auto">{time}</span>
      </div>
      <p className="mt-1.5 line-clamp-2 text-[14px] font-bold leading-snug text-ink">{title}</p>
      <p className="mt-0.5 line-clamp-3 text-[13px] leading-snug text-[#d4d9e2]">{body}</p>
    </div>
  );
}

export function SampleFrame({ caption, children, className = "" }: { caption: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`relative rounded-2xl border border-dashed border-[#ffca74]/45 bg-[#ffca74]/[0.03] px-4 pb-4 pt-5 ${className}`}>
      <span className="absolute -top-3 left-4 rounded-full bg-bell px-2.5 py-0.5 text-[11px] font-black tracking-wider text-night">見本</span>
      <p className="mb-3 text-[12px] leading-relaxed text-ink-2">{caption}</p>
      {children}
    </div>
  );
}

export function StartButtons({ next }: { next?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link href="/streaming" className="rounded-full bg-bell px-4 py-2 text-[14px] font-black text-night transition hover:brightness-110">
        今期のアニメから選ぶ
      </Link>
      <Link
        href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
        className="rounded-full border border-line px-4 py-2 text-[14px] font-bold text-ink transition hover:border-bell"
      >
        ログイン / 新規登録
      </Link>
    </div>
  );
}

type SampleEntry = { id: number; title: string; cover: string; at: number; ep: number | null; station: string };

// マイリストの見本：登録した作品が、次の放送予定つきで並ぶ様子
export function SampleWorks({ entries, max = 4 }: { entries: SampleEntry[]; max?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
      {entries.slice(0, max).map((e) => (
        <li key={e.id}>
          <Link href={`/work/${e.id}`} className="group block">
            <span className="block aspect-[5/7] overflow-hidden rounded-lg bg-panel-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={e.cover} alt="" loading="lazy" className="h-full w-full object-cover object-[center_17%] transition group-hover:brightness-110" />
            </span>
            <span className="mt-2 line-clamp-2 text-[14px] font-bold leading-snug text-ink group-hover:text-bell">{e.title}</span>
          </Link>
          <p className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-2">
            <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full bg-bell shadow-[0_0_6px_#ffca74]" />
            <span className="num">{slotLabel(e.at)}</span>
          </p>
          <p className="text-[12px] text-ink-2">
            {e.station}
            {e.ep != null && `　第${e.ep}話`}
          </p>
        </li>
      ))}
    </ul>
  );
}

// 一覧ページ用の細い帯：「通知登録するとこうなる」を通知の見本1枚で見せる（未ログインの人だけ）
export function GuestCallout({ entry }: { entry?: SampleEntry }) {
  return (
    <GuestOnly>
      <aside
        aria-label="通知登録の見本"
        className="mt-6 grid items-center gap-4 overflow-hidden rounded-2xl border border-line bg-[radial-gradient(90%_140%_at_100%_0%,rgba(255,202,116,0.12),transparent_60%),linear-gradient(180deg,#1c2432,#19202d)] p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_380px]"
      >
        <div>
          <p className="text-[17px] font-black leading-snug text-ink">気になる作品は「通知登録」</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
            新しい話の放送日と、配信サービスに入った日をお知らせします。登録した作品はマイリストとマイカレンダーにまとまります（メール登録なしで5作品まで）。
          </p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
            <Link href="/calendar" className="font-bold text-bell hover:underline">マイカレンダーの見本 ›</Link>
            <Link href="/me" className="font-bold text-bell hover:underline">マイリストの見本 ›</Link>
          </div>
        </div>
        {entry && (
          <div className="relative">
            <span className="absolute -top-2.5 right-3 z-10 rounded-full bg-bell px-2 py-0.5 text-[10px] font-black tracking-wider text-night">見本</span>
            <NotifyMock {...soonNotice(entry.title, entry.at, entry.ep, entry.station)} />
          </div>
        )}
      </aside>
    </GuestOnly>
  );
}
