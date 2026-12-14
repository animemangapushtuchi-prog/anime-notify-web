// トップページ（サーバー側で描画）。
// 2026-12 レイアウト改修（設計書「アニミル_レイアウト設計書」）：
// - 左上「今夜の放送」：時刻（琥珀色の番組時計）・局名・作品名を同じ位置に揃える。日付は見出しの横。24:00・25:00 も番組表の表記
// - その下「サービス別に探す」：今期の確認済み配信データがあるサービスへ
// - 右上「今期の注目作品」：縦表紙（横5：縦7）4枚。下に作品名、次の行に「毎週○曜 ○○:○○ 配信」
// - 下段「記事」：左右の幅を通して、記事名と短い説明
// - その下はマイリスト（ログイン状態に依存するのでクライアント側の <MyListHome />）
// 外部データはどれも「取れなければその節を出さない」。トップが落ちないようにする。
import Link from "@/components/Link";
import type { Metadata } from "next";
import MyListHome from "@/components/MyListHome";
import DotClock from "@/components/DotClock";
import { Cover } from "@/components/AnimeList";
import { fetchSeasonPopular } from "@/lib/anilist";
import { listOsusume } from "@/lib/osusume";
import { latestSeasonKeyWithData, getPublishedEntries } from "@/lib/seasonStreamingServer";
import { adjacentSeasonKey, currentSeasonKey, seasonInfo } from "@/lib/season";
import { seasonSchedule } from "@/lib/upcoming";
import { seasonSongs } from "@/lib/songs";
import ToolCards from "@/components/ToolCards";
import { TopGamePromo } from "@/components/GamePromo";
import { serviceNameOf, STREAM_SERVICES } from "@/lib/streaming";
import { getTonight, lateNightTime, type Tonight } from "@/lib/tonight";
import { getSeasonWorks } from "@/lib/animeListServer";
import { startLabel } from "@/lib/animeList";
import { OG_IMAGE } from "@/lib/seo";
import { serviceAccent } from "@/components/ServiceIcon";
import { getPreviewSchedule } from "@/lib/previewSchedule";

// 節の見出しの前に付ける色の印（節ごとに色を変えて、画面に色の変化をつける）
function Mark({ color }: { color: string }) {
  return <span aria-hidden="true" className="mr-2.5 inline-block h-[0.9em] w-[5px] translate-y-[0.08em] rounded-full" style={{ backgroundColor: color, boxShadow: `0 0 10px ${color}99` }} />;
}

// ISR：1時間ごとに再生成
export const revalidate = 3600;

const TITLE = "アニミル！（Animiru）｜アニメの放送・配信を自動で新着通知";
const DESC =
  "登録した作品の新話放送・配信入りを自動でお知らせ。今夜の放送・今期アニメの配信サービス一覧・過去のアニメも。アニメ好きのための新着通知サービス「アニミル！」。";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/" },
  openGraph: { title: TITLE, description: DESC, url: "/", type: "website", images: [OG_IMAGE] },
};

const WRAP = "mx-auto max-w-[1440px] px-4 sm:px-6 xl:px-[52px]";
const TONIGHT_ROWS = 6;
const SERVICE_CHIPS = 8;

// 「12/3（水）」→「12月3日（水）」
const jaDate = (s: string) => s.replace(/^(\d+)\/(\d+)/, "$1月$2日");

// 主題歌一覧の入口：来期に主題歌のデータがあれば来期、無ければ今期
function homeSongs() {
  for (const key of [adjacentSeasonKey(currentSeasonKey(), 1), currentSeasonKey()]) {
    const s = seasonSongs(key);
    if (s) return { href: `/streaming/${key}/songs`, label: seasonInfo(key).label, count: s.songs.length };
  }
  return null;
}

export default async function HomePage() {
  const [popular, seasonKey] = await Promise.all([
    fetchSeasonPopular().catch((err) => {
      // 黙って消すと「今期の注目作品が出ない理由」が分からなくなるので記録する
      console.error("[home] 今期人気作の取得に失敗しました", err);
      return [];
    }),
    latestSeasonKeyWithData().catch(() => ""),
  ]);
  const [entries, tonight, preview] = await Promise.all([
    seasonKey ? getPublishedEntries(seasonKey).catch(() => []) : Promise.resolve([]),
    getTonight(popular).catch((): Tonight => ({ label: "今夜", dateLabel: "", items: [] })),
    getPreviewSchedule().catch(() => []),
  ]);
  const season = seasonKey ? seasonInfo(seasonKey) : null;
  const seasonWorks = season ? await getSeasonWorks(season.key, entries).catch(() => []) : [];
  const byId = new Map(seasonWorks.map((w) => [w.id, w]));

  // サービスごとの作品数（確認済みの配信データから数える）
  const countBy = new Map<string, Set<number>>();
  for (const e of entries) {
    if (!countBy.has(e.serviceKey)) countBy.set(e.serviceKey, new Set());
    countBy.get(e.serviceKey)!.add(e.anilistId);
  }
  const services = STREAM_SERVICES.filter((s) => countBy.has(s.key))
    .map((s) => ({ key: s.key, name: serviceNameOf(s.key), count: countBy.get(s.key)!.size }))
    .sort((a, b) => b.count - a.count);

  const featured = popular.slice(0, 4);
  const articles = listOsusume().slice(0, 3);
  const rows = tonight.items.slice(0, TONIGHT_ROWS);

  return (
    <main className="pb-6">
      <h1 className="sr-only">アニミル！ アニメの放送・配信を、見逃さない。今夜の放送と今期のアニメの配信先</h1>

      <div className={`${WRAP} pt-7 lg:pt-10`}>
        {/* 便利な道具（放送スケジュール・視聴表メーカー・サブスク診断）。見つけにくいという指摘で最上段に（2026-12-04） */}
        <ToolCards
          seasonLabel={seasonSchedule(adjacentSeasonKey(currentSeasonKey(), 1)) ? seasonInfo(adjacentSeasonKey(currentSeasonKey(), 1)).label : season?.label ?? "今期アニメ"}
          songs={homeSongs()}
          className="mb-5"
        />
        <TopGamePromo className="mb-9" />
        <div className="grid gap-10 lg:grid-cols-[352px_minmax(0,1fr)] lg:gap-[52px]">
          {/* 左：今夜の放送＋サービス別に探す */}
          <aside aria-labelledby="tonight-h">
            <div className="mb-5 flex items-baseline justify-between gap-2">
              <h2 id="tonight-h" className="text-[24px] font-black tracking-[0.035em] text-ink">
                <Mark color="#FFCA74" />
                {tonight.label === "今夜" ? "今夜の放送" : "今日これからの放送"}
              </h2>
              {tonight.dateLabel && <span className="num text-[14px] text-ink-2">{jaDate(tonight.dateLabel)}</span>}
            </div>
            {rows.length > 0 ? (
              <ol className="border-t border-line">
                {rows.map((it) => (
                  <li key={`${it.title}-${it.st}`} className="grid min-h-16 grid-cols-[84px_76px_minmax(0,1fr)] items-center gap-2 border-b border-line-soft py-2">
                    <DotClock time={lateNightTime(it.st)} />
                    <span className="text-[13px] leading-tight text-[#c6cdda] [overflow-wrap:anywhere]">
                      {it.ch}
                      {it.chCount > 1 && <span className="block text-[11px] text-ink-2">ほか{it.chCount - 1}局</span>}
                    </span>
                    <strong className="text-[16px] font-bold leading-snug [overflow-wrap:anywhere]">
                      {it.workId ? (
                        <Link href={`/work/${it.workId}`} className="hover:text-bell hover:underline">
                          {it.title}
                        </Link>
                      ) : (
                        it.title
                      )}
                      {it.ep != null && <span className="ml-1.5 text-[12px] font-normal text-ink-2">第{it.ep}話</span>}
                    </strong>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="border-y border-line py-5 text-sm text-ink-2">これから翌朝までのテレビ放送は見つかりませんでした。</p>
            )}
            <p className="mt-3 text-right text-[14px]">
              <Link href="/streaming/weekly" className="text-ink-2 hover:text-ink hover:underline">
                {tonight.items.length > rows.length ? `ほか${tonight.items.length - rows.length}作品・` : ""}今週のスケジュール ›
              </Link>
            </p>

            {season && services.length > 0 && (
              <section aria-labelledby="svc-h" className="mt-8">
                <h2 id="svc-h" className="mb-1 text-[21px] font-black text-ink">
                  <Mark color="#5CF0B0" />
                  サービス別に探す
                </h2>
                <p className="mb-3 text-[12px] text-ink-2">{season.label}の配信作品数（アニミル！が確認した分）</p>
                <ul className="grid gap-1">
                  {services.slice(0, SERVICE_CHIPS).map((s) => {
                    const c = serviceAccent(s.key);
                    const max = services[0].count;
                    return (
                      <li key={s.key}>
                        <Link
                          href={`/streaming/${season.key}/${s.key}`}
                          className="group grid grid-cols-[132px_minmax(0,1fr)_30px] items-center gap-2.5 rounded-md px-1.5 py-1.5 transition hover:bg-panel"
                        >
                          <span className="truncate text-[14px] text-[#e0e3ea] group-hover:text-ink">{s.name}</span>
                          <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-[#252e3d]">
                            <span
                              className="block h-full rounded-full transition-[filter] group-hover:brightness-125"
                              style={{ width: `${Math.max(6, Math.round((s.count / max) * 100))}%`, background: `linear-gradient(90deg, ${c}88, ${c})` }}
                            />
                          </span>
                          <span className="num text-right text-[13px] text-ink-2">{s.count}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-right text-[14px]">
                  <Link href="/streaming/services" className="text-ink-2 hover:text-ink hover:underline">すべてのサービス ›</Link>
                </p>
              </section>
            )}
          </aside>

          {/* 右：今期の注目作品（縦表紙4枚） */}
          {featured.length > 0 && (
            <section aria-labelledby="featured-h">
              <div className="mb-5 flex items-baseline justify-between gap-2">
                <h2 id="featured-h" className="text-[24px] font-black tracking-[0.035em] text-ink">
                  <Mark color="#FF8FB8" />
                  今期の注目作品
                </h2>
                <Link href="/streaming" className="whitespace-nowrap text-[14px] text-ink-2 hover:text-ink hover:underline">
                  {season ? `${season.label.replace(/^\d+年/, "")}一覧へ` : "今期のアニメ一覧へ"}　›
                </Link>
              </div>
              <ul className="grid grid-cols-2 gap-x-[15px] gap-y-6 sm:grid-cols-4">
                {featured.map((a, i) => {
                  const w = byId.get(a.id);
                  return (
                    <li key={a.id}>
                      <Link href={`/work/${a.id}`} className="group relative block">
                        <Cover src={a.coverUrl} className="transition group-hover:brightness-110" />
                        {/* 人気の順位（AniList の今期の人気順） */}
                        <span
                          aria-label={`人気${i + 1}位`}
                          className="num absolute left-0 top-0 flex h-9 w-9 items-center justify-center rounded-br-lg text-[18px] font-black text-night"
                          style={{ background: ["#FFCA74", "#FF8FB8", "#8C9CFF", "#5CF0B0"][i] }}
                        >
                          {i + 1}
                        </span>
                        <h3 className="mt-3 text-[17px] font-bold leading-snug tracking-[0.01em] [overflow-wrap:anywhere] group-hover:text-bell sm:text-[20px]">
                          {a.title}
                        </h3>
                      </Link>
                      {w?.weekly ? (
                        <p className="mt-1 text-[14px] text-[#bdc6d3]">
                          {w.weekly.split(" ")[0]}
                          {w.weekly.split(" ")[1] && <>　<span className="num text-[15px] text-[#d2d7e1]">{w.weekly.split(" ")[1]}</span></>} 配信
                        </p>
                      ) : w?.start ? (
                        <p className="mt-1 text-[14px] text-[#bdc6d3]">放送開始 {startLabel(w.start)}</p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>


        {/* 下段：記事 */}
        {articles.length > 0 && (
          <section aria-labelledby="articles-h" className="mt-10 border-t border-line pt-5">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 id="articles-h" className="text-[21px] font-black text-ink">
                <Mark color="#8C9CFF" />
                記事
              </h2>
              <Link href="/osusume" className="text-[14px] text-ink-2 hover:text-ink hover:underline">すべての記事 ›</Link>
            </div>
            <ul className="grid gap-2.5">
              {articles.map((o) => (
                <li key={o.slug}>
                  <Link href={`/osusume/${o.slug}`} className="group flex items-center gap-[19px] rounded-[5px] bg-panel py-3.5 pl-3.5 pr-5 transition hover:bg-panel-2">
                    <span
                      aria-hidden="true"
                      className="hidden h-[76px] w-[100px] flex-none flex-col justify-center gap-1 rounded px-[22px] sm:flex"
                      style={{ background: `linear-gradient(135deg, ${o.thumb?.color ?? "#3a4a5e"}, #1c2432)` }}
                    >
                      {[32, 43, 25, 32].map((n, i) => (
                        <span key={i} className="flex items-center gap-1">
                          <span className="h-1 w-2.5 bg-white/90" />
                          <span className="h-1 bg-white/45" style={{ width: n }} />
                        </span>
                      ))}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[17px] font-bold leading-snug group-hover:text-bell sm:text-[20px]">{o.title}</span>
                      {o.description && <span className="mt-1 line-clamp-2 text-[14px] text-[#c2cbd7] sm:text-[15px]">{o.description}</span>}
                    </span>
                    <span aria-hidden="true" className="ml-auto text-[22px] text-[#e0e4ec]">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* ログイン状態に応じたマイリスト／はじめ方（クライアント側） */}
      <MyListHome preview={preview} />
    </main>
  );
}
