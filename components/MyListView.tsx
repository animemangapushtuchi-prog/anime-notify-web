"use client";

// マイリスト（登録した作品）。app/me/page.tsx（サーバー）から見本の予定を受け取り、
// ログインしていない人・まだ作品を登録していない人には「登録するとこう並ぶ」見本を出す（2026-12）

import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { useAuth } from "@/lib/auth";
import { getWorks, removeWork, type Work } from "@/lib/works";
import CalendarSubscribe from "@/components/CalendarSubscribe";
import Mascot from "@/components/Mascot";
import { NotifyMock, SampleFrame, SampleWorks, StartButtons } from "@/components/Preview";
import { soonNotice } from "@/lib/animeList";
import type { PreviewEntry } from "@/lib/previewSchedule";

export default function MyListView({ preview }: { preview: PreviewEntry[] }) {
  const { user, loading, idLabel, slotCap, accountType, isGuest } = useAuth();
  const [works, setWorks] = useState<Work[] | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    if (!user) {
      setWorks(null);
      return;
    }
    getWorks(user.uid)
      .then(setWorks)
      .catch(() => setWorks([]));
  }, [user]);

  if (loading) {
    return (
      <main data-screen="my" className="mx-auto max-w-2xl px-4 py-10 text-sm text-ink-2">
        読み込み中…
      </main>
    );
  }

  const first = preview[0];
  const sample = preview.length > 0 && (
    <SampleFrame
      className="mt-6"
      caption={<>今期の人気作品を登録した場合のマイリストです（放送予定は実際の番組表から）。新しい話の放送日と、配信サービスに入った日を通知でお知らせします。</>}
    >
      <SampleWorks entries={preview} />
      {first && (
        <NotifyMock className="mt-5" {...soonNotice(first.title, first.at, first.ep, first.station)} />
      )}
      <div className="mt-4">
        <StartButtons next="/me" />
      </div>
    </SampleFrame>
  );

  if (!user) {
    return (
      <main data-screen="my" className="mx-auto max-w-3xl px-4 py-8">
        <div className="flex items-center gap-2">
          <Mascot pose="stand" h={60} />
          <div>
            <h1 className="text-[28px] font-black leading-tight text-ink lg:text-[34px]">マイリスト</h1>
            <p className="text-[13px] text-ink-2">通知登録した作品が、ここに並びます</p>
          </div>
        </div>
        {sample || (
          <div className="mt-6">
            <StartButtons next="/me" />
          </div>
        )}
      </main>
    );
  }

  async function unregister(id: number) {
    if (!user) return;
    setBusyId(id);
    try {
      setWorks(await removeWork(user.uid, id));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main data-screen="my" className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex items-baseline justify-between">
        <div className="flex items-center gap-2">
          <Mascot pose="stand" h={60} />
          <h1 className="text-[28px] font-black leading-tight text-ink lg:text-[34px]">マイリスト</h1>
        </div>
        <span className="text-xs font-bold text-ink-2">
          {works?.length ?? 0}/{slotCap}
        </span>
      </div>
      <p className="mt-1 text-sm text-ink-2">
        {isGuest ? idLabel : `ID: ${idLabel}`}
        <span className="ml-2 text-xs text-ink-2">
          {accountType === "guest" ? "（ゲスト）" : accountType === "pending" ? "（メール確認待ち）" : "（登録済み）"}
        </span>
      </p>
      {isGuest && (
        <p className="mt-2 rounded-2xl bg-amber-wash px-4 py-3 text-[11px] leading-relaxed text-ink-2">
          ゲストデータはこのブラウザの匿名IDと結び付いています。
          <Link href="/login" className="font-bold text-amber underline-offset-2 hover:underline">メール登録</Link>
          するとデータを引き継いで保護でき、登録枠も10件（最大15件）になります。
        </p>
      )}

      {works === null ? (
        <p className="mt-6 text-sm text-ink-2">読み込み中…</p>
      ) : works.length === 0 ? (
        <>
          <div className="mt-6 rounded-2xl border border-line bg-panel p-6 text-sm text-ink-2">
            まだ登録がありません。
            <Link href="/streaming" className="ml-1 font-bold text-amber">
              今期のアニメから探す →
            </Link>
          </div>
          {sample}
        </>
      ) : (
        <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4">
          {works.map((w) => (
            <li key={w.id} className="my-work">
              <Link href={`/work/${w.id}`} className="group block">
                <div className="aspect-[2/3] overflow-hidden rounded-xl bg-black/5">
                  {w.cover && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={w.cover}
                      alt={w.title}
                      className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                    />
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-xs font-semibold text-ink">
                  {w.title}
                </p>
              </Link>
              <button
                type="button"
                onClick={() => unregister(w.id)}
                disabled={busyId === w.id}
                aria-label={w.title + "の登録を解除"}
                aria-busy={busyId === w.id}
                className="my-remove disabled:opacity-50"
              >
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <circle cx="10" cy="10" r="8" />
                  <path d="M6 10h8" />
                </svg>
                {busyId === w.id ? "解除中" : "解除"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {works && works.length > 0 && (
        <CalendarSubscribe
          ids={works.map((w) => w.id)}
          title="マイリストの作品をカレンダーに入れる"
          note="放送・配信の曜日と時刻が分かっている作品だけが、毎週の予定としてスマホのカレンダーに入ります。登録したあとにマイリストへ作品を足したときは、もう一度このボタンから登録してください。"
          className="mt-8"
        />
      )}
    </main>
  );
}
