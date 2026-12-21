"use client";

// マイカレンダー（登録作品のテレビ放送予定）。app/calendar/page.tsx（サーバー）から見本の予定を受け取る。
// ログインしていない人・まだ作品を登録していない人には、今期の人気作品の実際の放送予定で作った「見本」を出す（2026-12）
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { getWorks, type Work } from "@/lib/works";
import {
  getTvPrograms,
  getUserChannels,
  getWatchedMap,
  nextBroadcast,
  type TvProgram,
  type WatchedInfo,
} from "@/lib/home";
import ScheduleCalendar, { type AiringEntry } from "@/components/ScheduleCalendar";
import TodayAnime from "@/components/TodayAnime";
import Mascot from "@/components/Mascot";
import { SampleFrame, StartButtons } from "@/components/Preview";

export default function CalendarView({ preview }: { preview: AiringEntry[] }) {
  const { user, loading } = useAuth();
  const [works, setWorks] = useState<Work[] | null>(null);
  const [watched, setWatched] = useState<Map<number, WatchedInfo>>(new Map());
  const [programs, setPrograms] = useState<TvProgram[]>([]);
  const [channels, setChannels] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!user) {
      setWorks(null);
      setReady(false);
      return;
    }

    let alive = true;
    setReady(false);
    Promise.all([
      getWorks(user.uid),
      getWatchedMap(),
      getTvPrograms(),
      getUserChannels(user.uid),
    ])
      .then(([nextWorks, nextWatched, nextPrograms, nextChannels]) => {
        if (!alive) return;
        setWorks(nextWorks);
        setWatched(nextWatched);
        setPrograms(nextPrograms);
        setChannels(nextChannels);
      })
      .catch(() => {
        if (alive) setWorks([]);
      })
      .finally(() => {
        if (alive) setReady(true);
      });

    return () => {
      alive = false;
    };
  }, [user]);

  const entries = useMemo<AiringEntry[]>(() => {
    const out: AiringEntry[] = [];
    for (const work of works ?? []) {
      const info = watched.get(work.id);
      // 視聴できる放送局の実番組を優先し、見つからなければAniList予定を使う。
      const tv =
        nextBroadcast(work.title, programs, channels) ??
        nextBroadcast(work.title, programs);
      const at = tv?.st ?? info?.nextAt ?? null;
      if (at == null) continue;
      out.push({
        id: work.id,
        title: work.title,
        cover: work.cover || info?.cover || "",
        at,
        ep: tv?.count ?? info?.nextEp ?? null,
        station: tv?.ch ?? "",
      });
    }
    return out.sort((a, b) => a.at - b.at);
  }, [channels, programs, watched, works]);

  if (loading) {
    return <main data-screen="cal" className="mx-auto max-w-4xl px-4 py-10 text-sm text-ink-2">読み込み中…</main>;
  }

  const sample = (
    <SampleFrame
      className="mt-6"
      caption={<>今期の人気作品を登録した場合のマイカレンダーです（放送予定は実際の番組表から）。あなたが登録した作品だけが、曜日ごとにまとまります。</>}
    >
      <ScheduleCalendar entries={preview} />
      <div className="mt-4">
        <StartButtons next="/calendar" />
      </div>
    </SampleFrame>
  );

  if (!user) {
    return (
      <main data-screen="cal" className="mx-auto max-w-4xl px-4 py-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Mascot pose="device" h={60} />
          <div>
            <h1 className="text-[28px] font-black leading-tight text-ink lg:text-[34px]">マイカレンダー</h1>
            <p className="text-[13px] text-ink-2">通知登録した作品のテレビ放送予定が、ここにまとまります</p>
          </div>
        </div>
        {preview.length > 0 ? sample : <div className="mt-6"><StartButtons next="/calendar" /></div>}
      </main>
    );
  }

  return (
    <main data-screen="cal" className="mx-auto max-w-4xl px-4 py-5 lg:px-8">
      <div className="flex items-center gap-3">
        <Mascot pose="device" h={60} />
        <div>
          <h1 className="text-[28px] font-black leading-tight text-ink lg:text-[34px]">マイカレンダー</h1>
          <p className="text-xs text-ink-2">マイリストのテレビ放送予定</p>
        </div>
      </div>

      <TodayAnime entries={entries} loading={!ready || works === null} />

      <section className="mt-4 rounded-2xl border border-line bg-panel p-3 sm:p-4">
        <ScheduleCalendar entries={entries} />
      </section>
      {/* まだ1作品も登録していない（または放送予定がある作品が無い）ときは、見本も添える */}
      {ready && works !== null && entries.length === 0 && preview.length > 0 && sample}
    </main>
  );
}
