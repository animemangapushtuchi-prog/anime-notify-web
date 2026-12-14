"use client";

// ホームのマイリスト部分（ログイン状態に依存するのでクライアント側で描画）。
// ページの枠と <h1> は app/page.tsx（サーバー側）が持つため、ここは <section>/<h2> を使う。
// 放送予定は独立したカレンダーページで表示する。
import { useEffect, useMemo, useState } from "react";
import Link from "@/components/Link";
import { useAuth } from "@/lib/auth";
import {
  getWorks,
  removeWork,
  setWatchedEpisode,
  setWatchStatus,
  WATCH_STATUSES,
  type Work,
  type WatchStatus,
} from "@/lib/works";
import {
  getWatchedMap,
  getTvPrograms,
  nextBroadcast,
  type WatchedInfo,
  type TvProgram,
} from "@/lib/home";
import { svcRank } from "@/lib/anilist";
import { getUserPrefs, isSubscribedService, sortSubscribedFirst } from "@/lib/subscriptions";
import { getStreamSchedule, matchPrograms, toService, type StreamProgram } from "@/lib/streaming";
import ServiceIcon from "@/components/ServiceIcon";
import SurveyCard from "@/components/SurveyCard";
import StatusPicker from "@/components/StatusPicker";
import EpisodeProgress from "@/components/EpisodeProgress";
import AdSlot from "@/components/AdSlot";
import Mascot from "@/components/Mascot";
import { NotifyMock, SampleFrame, SampleWorks } from "@/components/Preview";
import { soonNotice } from "@/lib/animeList";
import type { PreviewEntry } from "@/lib/previewSchedule";

const WD = ["日", "月", "火", "水", "木", "金", "土"];
function fmtNext(nextEp: number | null, nextAt: number | null, station: string): string | null {
  if (nextAt == null) return null;
  const d = new Date((nextAt + 9 * 3600) * 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  const ep = nextEp != null ? `第${nextEp}話　` : "";
  const st = station ? `（${station}）` : "";
  return `次の予定：${ep}${d.getUTCMonth() + 1}/${d.getUTCDate()}（${WD[d.getUTCDay()]}）${two(d.getUTCHours())}:${two(d.getUTCMinutes())}${st}`;
}

type Sort = "air" | "added";
type Filter = WatchStatus | "all";

export default function MyListHome({ preview = [] }: { preview?: PreviewEntry[] }) {
  const { user, loading, slotCap, loginBonusToday, isGuest, accountType, loginDays } = useAuth();
  const [works, setWorks] = useState<Work[] | null>(null);
  const [watched, setWatched] = useState<Map<number, WatchedInfo>>(new Map());
  const [progs, setProgs] = useState<TvProgram[]>([]);
  const [channels, setChannels] = useState<string[]>([]);
  // 契約中の配信サービス（設定でONにしたキー。未設定・未ログイン・取得失敗時は空＝従来表示）
  const [subKeys, setSubKeys] = useState<string[]>([]);
  // しょぼいカレンダー由来のネット配信枠（AniListに無い配信サービスの補完用）
  const [streamProgs, setStreamProgs] = useState<StreamProgram[]>([]);
  const [sort, setSort] = useState<Sort>("air");
  const [filter, setFilter] = useState<Filter>("all");
  const [svc, setSvc] = useState<string>("all");
  const [edit, setEdit] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  // シリーズカードの展開状態（seriesId単位）
  const [openSeries, setOpenSeries] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!user) {
      setWorks(null);
      return;
    }
    getWorks(user.uid).then(setWorks).catch(() => setWorks([]));
    Promise.all([
      getWatchedMap().then(setWatched).catch(() => setWatched(new Map())),
      getTvPrograms().then(setProgs).catch(() => setProgs([])),
      getStreamSchedule().then((r) => setStreamProgs(r.programs)).catch(() => setStreamProgs([])),
      // users/{uid} は1回だけ読み、放送局と契約中サービスを同時に取得する
      getUserPrefs(user.uid)
        .then((p) => {
          setChannels(p.channels);
          setSubKeys(p.services);
        })
        .catch(() => {
          setChannels([]);
          setSubKeys([]);
        }),
    ]);
  }, [user]);

  const sorted = useMemo(() => {
    const list = [...(works ?? [])];
    if (sort === "air") {
      list.sort((a, b) => {
        const aw = watched.get(a.id)?.nextAt ?? Infinity;
        const bw = watched.get(b.id)?.nextAt ?? Infinity;
        return aw - bw;
      });
    } else {
      list.sort((a, b) => (b.added ?? 0) - (a.added ?? 0));
    }
    return list;
  }, [works, watched, sort]);

  // 作品ごとの配信サービス：AniListリンク(watchedWorks)と配信枠(streamSchedule)を正規化キーで統合。
  // YouTubeや海外専用は toService が除外する（既存キャッシュに残っていても表示しない）
  const combinedServices = useMemo(() => {
    const m = new Map<number, string[]>();
    for (const w of works ?? []) {
      const seen = new Set<string>();
      const names: string[] = [];
      for (const raw of watched.get(w.id)?.services ?? []) {
        const s = toService(raw);
        if (!s || seen.has(s.key)) continue;
        seen.add(s.key);
        names.push(s.name);
      }
      for (const p of matchPrograms(w.title, streamProgs)) {
        if (seen.has(p.serviceKey)) continue;
        seen.add(p.serviceKey);
        names.push(p.serviceName);
      }
      m.set(w.id, names.slice(0, 4));
    }
    return m;
  }, [works, watched, streamProgs]);

  const shown = useMemo(
    () =>
      sorted.filter((w) => {
        if (filter !== "all" && w.watchStatus !== filter) return false;
        const services = combinedServices.get(w.id) ?? [];
        if (svc === "all") return true;
        if (svc === "_sub") {
          // 契約中サービス未設定なら絞り込まない（作品が消えないように）
          if (subKeys.length === 0) return true;
          return services.some((s) => isSubscribedService(s, subKeys));
        }
        return services.includes(svc);
      }),
    [sorted, filter, svc, combinedServices, subKeys]
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const w of works ?? []) if (w.watchStatus) c[w.watchStatus] = (c[w.watchStatus] ?? 0) + 1;
    return c;
  }, [works]);

  // 登録作品が実際に持つ配信サービスだけを動的に列挙（主要サービス順・正規化済み）
  const svcList = useMemo(() => {
    const set = new Set<string>();
    for (const w of works ?? [])
      for (const s of combinedServices.get(w.id) ?? []) set.add(s);
    return [...set].sort((a, b) => svcRank(a, "") - svcRank(b, ""));
  }, [works, combinedServices]);

  // 絞り込み後の一覧を表示単位へ変換：同じseriesIdが2件以上あればシリーズとしてまとめる。
  // グループの位置は現在のソート順での先頭作品（＝放送が近い順なら最も近い作品）に合わせる。
  type DisplayItem =
    | { kind: "single"; w: Work }
    | { kind: "series"; seriesId: number; title: string; rep: Work; items: Work[] };
  const display = useMemo<DisplayItem[]>(() => {
    const counts = new Map<number, number>();
    for (const w of shown) if (typeof w.seriesId === "number") counts.set(w.seriesId, (counts.get(w.seriesId) ?? 0) + 1);
    const used = new Set<number>();
    const out: DisplayItem[] = [];
    for (const w of shown) {
      const sid = w.seriesId;
      if (typeof sid === "number" && (counts.get(sid) ?? 0) >= 2) {
        if (used.has(sid)) continue;
        used.add(sid);
        const members = shown.filter((x) => x.seriesId === sid);
        const items = [...members].sort((a, b) => (a.seriesOrder ?? a.id) - (b.seriesOrder ?? b.id));
        out.push({
          kind: "series",
          seriesId: sid,
          title: w.seriesTitle ?? items[0].seriesTitle ?? items[0].title,
          rep: w,
          items,
        });
      } else {
        out.push({ kind: "single", w });
      }
    }
    return out;
  }, [shown]);

  if (loading) {
    // 読み込み中は、下の「はじめ方」とほぼ同じ高さの枠を出しておく（表示が跳ねないように）
    return (
      <section className="mx-auto max-w-2xl px-4 pt-16 lg:max-w-[1400px] lg:px-8 lg:pt-24" aria-busy="true">
        <span className="sr-only">マイリストを読み込み中…</span>
        <div className="h-6 w-40 animate-pulse rounded-full bg-paper-2" />
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-3xl bg-paper-2" />
          ))}
        </div>
      </section>
    );
  }

  if (!user) {
    const steps = [
      { pose: "search" as const, n: "01", t: "作品をさがす", d: "検索や今期の一覧から、気になる作品を見つけます。" },
      { pose: "point" as const, n: "02", t: "「通知登録」を押す", d: "メール登録なしで5作品まで。登録すると10作品（ログインボーナスで最大15作品）になり、端末をまたいで引き継げます。" },
      { pose: "cheer" as const, n: "03", t: "あとは待つだけ", d: "新しい話の放送日と、配信サービスに入った日を、アニミル！がお知らせします。" },
    ];
    return (
      <section className="mx-auto max-w-[1440px] px-4 pt-14 sm:px-6 xl:px-[52px]" aria-labelledby="howto-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="howto-title" className="text-[26px] font-black leading-tight text-ink lg:text-[30px]">
              はじめ方は、3ステップ
            </h2>
          </div>
          <Link
            href="/login"
            className="rounded-full bg-amber-deep px-5 py-2.5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#8A5518]"
          >
            はじめる（ログイン / 新規登録）
          </Link>
        </div>
        <ol className="mt-7 grid gap-3 sm:grid-cols-3 lg:gap-4">
          {steps.map((s) => (
            <li key={s.n} className="reveal relative overflow-hidden rounded-3xl border border-line bg-panel p-6">
              <span aria-hidden="true" className="num absolute -right-2 -top-6 text-[110px] font-black leading-none text-amber-wash">
                {s.n}
              </span>
              <div className="relative flex h-28 items-end">
                <Mascot pose={s.pose} h={104} />
              </div>
              <h3 className="relative mt-4 text-lg font-black text-ink">
                <span className="num mr-2 text-sm text-amber-ink">{s.n}</span>
                {s.t}
              </h3>
              <p className="relative mt-1.5 text-sm leading-relaxed text-ink-2">{s.d}</p>
            </li>
          ))}
        </ol>
        {/* 登録するとこうなる（見本）：今期の人気作品の実際の放送予定で作る */}
        {preview.length > 0 && (
          <SampleFrame
            className="mt-8"
            caption="作品を登録すると、マイリストに次の放送予定つきで並び、放送の前や配信サービスに入ったときに通知が届きます（今期の人気作品・実際の番組表で作った見本）。"
          >
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
              <SampleWorks entries={preview} />
              <div className="grid gap-2.5">
                {preview.slice(0, 2).map((e) => (
                  <NotifyMock key={e.id}
                    {...soonNotice(e.title, e.at, e.ep, e.station)} />
                ))}
                <Link href="/calendar" className="mt-1 text-[14px] text-ink-2 hover:text-ink hover:underline">
                  マイカレンダーの見本を見る ›
                </Link>
              </div>
            </div>
          </SampleFrame>
        )}
      </section>
    );
  }

  const unregister = async (id: number) => {
    if (!user) return;
    setBusyId(id);
    try {
      setWorks(await removeWork(user.uid, id));
    } finally {
      setBusyId(null);
    }
  };

  const changeStatus = async (id: number, s: WatchStatus | null) => {
    if (!user) return;
    setWorks((prev) =>
      prev ? prev.map((w) => (w.id === id ? { ...w, watchStatus: s ?? undefined } : w)) : prev
    );
    try {
      await setWatchStatus(user.uid, id, s);
    } catch {}
  };

  const changeEpisode = async (id: number, episode: number) => {
    if (!user) return;
    setWorks((prev) =>
      prev
        ? prev.map((w) =>
            w.id === id ? { ...w, watchedEpisode: episode || undefined } : w
          )
        : prev
    );
    try {
      await setWatchedEpisode(user.uid, id, episode);
    } catch {
      // 画面上の操作感を優先し、次回の再読み込み時に保存結果と同期する
    }
  };

  return (
    <section className="mx-auto max-w-2xl px-4 py-5 lg:max-w-[1400px] lg:px-8">
      {loginBonusToday && (
        <div className="mb-3 flex items-center gap-2 rounded-2xl bg-amber-soft px-4 py-2 text-xs font-bold text-amber-ink">
          <Mascot pose="cheer" h={40} />
          ログインボーナス！ 登録枠が {slotCap} 枠になりました
        </div>
      )}
      <SurveyCard />

      {/* ゲスト利用の状態カード（メール登録CTA＋端末依存の注意） */}
      {isGuest && works !== null && (
        <div className="mt-3 rounded-2xl border border-amber/40 bg-amber-wash px-4 py-3">
          <p className="text-xs font-bold text-ink">
            👤 ゲスト利用 {works.length}/{slotCap}件
            {works.length >= slotCap
              ? "　メール登録でさらに5件登録できます"
              : works.length === slotCap - 1
                ? "　あと1件登録できます"
                : ""}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-ink-2">
            ゲストデータはこのブラウザの匿名IDと結び付いています。
            <Link href="/login" className="font-bold text-amber underline-offset-2 hover:underline">
              メール登録
            </Link>
            するとデータを引き継いで保護でき、登録枠も10件（最大15件）になります。
          </p>
        </div>
      )}
      {/* 旧仕様で上限を超えて登録済みのユーザーへの案内 */}
      {works !== null && works.length > slotCap && (
        <div className="mt-3 rounded-2xl border border-line bg-panel px-4 py-3 text-[11px] leading-snug text-ink-2">
          既存の登録（{works.length}件）は維持されています。新規登録には作品の整理が必要です（現在の上限：{slotCap}件）。
        </div>
      )}

      <div className="mt-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Mascot pose="stand" h={40} />
          <div>
            <h2 className="text-xl font-extrabold text-ink">マイリスト</h2>
            <p className="text-[10px] text-ink-2">通知登録した作品</p>
          </div>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
            (works?.length ?? 0) >= slotCap
              ? "bg-[#3A1F26] text-[#FF8A8A]"
              : "bg-amber-soft text-amber"
          }`}
        >
          {works?.length ?? 0}/{slotCap}
        </span>
      </div>

      {/* 会員のログインボーナス進捗 */}
      {(accountType === "member" || accountType === "legacy") && slotCap < 15 && (
        <p className="mt-1 text-[11px] text-ink-2">
          ログインボーナス {Math.min(Math.max(loginDays - 1, 0), 5)}/5日・現在{slotCap}件（あと{15 - slotCap}日で最大15件）
        </p>
      )}

      <div className="mt-4">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`flex-none rounded-full px-3 py-1 text-xs font-bold transition ${
                filter === "all" ? "bg-amber-deep text-white" : "bg-panel text-ink-2 border border-line"
              }`}
            >
              すべて {works?.length ?? 0}
            </button>
            {WATCH_STATUSES.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setFilter(s.key)}
                className={`flex-none rounded-full px-3 py-1 text-xs font-bold transition ${
                  filter === s.key ? "bg-amber-deep text-white" : "bg-panel text-ink-2 border border-line"
                }`}
              >
                {s.label} {counts[s.key] ?? 0}
              </button>
            ))}
          </div>

          <div className="mt-2 flex items-center justify-end gap-3 text-xs font-bold">
            {svcList.length > 0 && (
              <select
                value={svc}
                onChange={(e) => setSvc(e.target.value)}
                className="rounded-full border border-line bg-panel px-2 py-1 text-ink"
              >
                <option value="all">全サービス</option>
                <option value="_sub" disabled={subKeys.length === 0}>
                  {subKeys.length === 0 ? "契約中のみ（未設定）" : "契約中のみ"}
                </option>
                {svcList.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="rounded-full border border-line bg-panel px-2 py-1 text-ink"
            >
              <option value="air">放送が近い順</option>
              <option value="added">登録が新しい順</option>
            </select>
            <button type="button" onClick={() => setEdit((v) => !v)} className="text-amber">
              {edit ? "完了" : "編集"}
            </button>
          </div>

          {/* 契約中サービス未設定のときは設定画面への短い導線を出す */}
          {subKeys.length === 0 && svcList.length > 0 && (
            <p className="mt-1 text-right text-[11px] text-ink-2">
              <Link href="/settings" className="font-bold text-amber underline-offset-2 hover:underline">
                設定
              </Link>
              で契約中の配信サービスを選ぶと優先表示できます
            </p>
          )}

          {works === null ? (
            <p className="mt-6 text-sm text-ink-2">読み込み中…</p>
          ) : works.length === 0 ? (
            <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-line bg-panel p-6 text-center text-sm text-ink-2">
              <Mascot pose="point" h={120} />
              <p>まだ登録がありません。「検索」タブから作品を登録すると、新話・配信入りが通知されます。</p>
            </div>
          ) : shown.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-line bg-panel p-6 text-sm text-ink-2">
              該当する作品はありません。
            </div>
          ) : (
            <ul className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
              {display.map((g) => {
                // シリーズカード：見出し＋（閉：代表作品のみ／開：公開順の全作品）
                if (g.kind === "series") {
                  const open = openSeries.has(g.seriesId) || edit;
                  const shownItems = open ? g.items : [g.rep];
                  return (
                    <li key={`s-${g.seriesId}`} className="rounded-2xl border border-line bg-panel p-3">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenSeries((prev) => {
                            const next = new Set(prev);
                            if (next.has(g.seriesId)) next.delete(g.seriesId);
                            else next.add(g.seriesId);
                            return next;
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 border-b border-line pb-2 text-left"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-extrabold text-ink">📚 {g.title}</span>
                          <span className="block text-[10px] text-ink-2">
                            シリーズ {g.items.length}作品を登録中{open ? "（公開順の目安）" : "・次に見る作品を表示中"}
                          </span>
                        </span>
                        <span className="flex-none rounded-full bg-amber-soft px-2 py-1 text-[11px] font-bold text-amber-ink">
                          {open ? (edit ? "編集中" : "閉じる ▴") : "展開 ▾"}
                        </span>
                      </button>
                      <div className="divide-y divide-line">
                        {shownItems.map((w) => (
                          <div key={w.id} className="pt-3 [&:not(:last-child)]:pb-3">
                            {workCard(w)}
                          </div>
                        ))}
                      </div>
                    </li>
                  );
                }
                return (
                  <li key={g.w.id} className="rounded-2xl border border-line bg-panel p-3">
                    {workCard(g.w)}
                  </li>
                );
              })}
            </ul>
          )}
      </div>

      <AdSlot name="mylist" className="mt-8" />
    </section>
  );

  // 1作品ぶんのカード本体（単独カードとシリーズ内の行で共用）
  function workCard(w: Work) {
    const info = watched.get(w.id);
    const tv =
      nextBroadcast(w.title, progs, channels) ??
      nextBroadcast(w.title, progs);
    const next = fmtNext(
      tv?.count ?? info?.nextEp ?? null,
      tv?.st ?? info?.nextAt ?? null,
      tv?.ch ?? ""
    );
    const cover = w.cover || info?.cover || "";
    const airing = w.status === "RELEASING";
    return (
      <div>
                    <div className="flex items-center gap-3">
                      <Link href={`/work/${w.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                        {cover && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={cover} alt={w.title} className="h-16 w-11 flex-none rounded-md object-cover" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-bold text-ink">{w.title}</span>
                            <span
                              className={`flex-none rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                airing ? "bg-[#3A1F26] text-[#FF8A8A]" : "bg-black/5 text-ink-2"
                              }`}
                            >
                              {airing ? "放送中" : "放送終了"}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-ink-2">{next ?? w.meta}</p>
                          {(combinedServices.get(w.id) ?? []).length > 0 && (
                            <div className="mt-1 flex gap-1.5">
                              {/* 契約中サービスを先頭に並べ、✓マーク（色に依存しない印）を付ける */}
                              {sortSubscribedFirst(combinedServices.get(w.id) ?? [], (s) => s, subKeys).map((s) =>
                                subKeys.length > 0 && isSubscribedService(s, subKeys) ? (
                                  <span key={s} className="relative inline-flex" title={`${s}（契約中）`}>
                                    <ServiceIcon name={s} size={18} />
                                    <span
                                      aria-label="契約中"
                                      className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-panel text-[8px] font-black leading-none text-amber ring-1 ring-amber"
                                    >
                                      ✓
                                    </span>
                                  </span>
                                ) : (
                                  <ServiceIcon key={s} name={s} size={18} />
                                )
                              )}
                            </div>
                          )}
                        </div>
                      </Link>
                      {edit ? (
                        <button
                          type="button"
                          onClick={() => unregister(w.id)}
                          disabled={busyId === w.id}
                          className="flex-none rounded-full bg-[#3A1F26] px-3 py-1 text-[11px] font-bold text-[#FF8A8A]"
                        >
                          {busyId === w.id ? "…" : "解除"}
                        </button>
                      ) : (
                        <StatusPicker
                          current={w.watchStatus}
                          onChange={(s) => changeStatus(w.id, s)}
                          size="sm"
                        />
                      )}
                    </div>
                    {!edit && (
                      <EpisodeProgress
                        current={w.watchedEpisode}
                        nextEpisode={tv?.count ?? info?.nextEp ?? null}
                        totalEpisodes={w.episodes ?? info?.episodes ?? null}
                        onChange={(episode) => changeEpisode(w.id, episode)}
                        compact
                      />
                    )}
      </div>
    );
  }
}
