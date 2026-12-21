import { cache } from "react";
import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/seo";
import { notFound } from "next/navigation";
import {
  parseSeasonKey,
  servableSeason,
  adjacentSeasonKey,
  currentSeasonKey,
} from "@/lib/season";
import { getPublishedEntries, getSeasonMeta } from "@/lib/seasonStreamingServer";
import { seasonSchedule, upcomingSeason } from "@/lib/upcoming";
import { seasonSongs } from "@/lib/songs";
import Link from "@/components/Link";
import WinterList from "@/components/winter/WinterList";
import { lineup as winterLineup } from "@/components/winter/model";
import AnimeList from "@/components/AnimeList";
import { getSeasonWorks, getUpcomingWorks } from "@/lib/animeListServer";
import Mascot from "@/components/Mascot";
import SeasonHero, { type HeroTool } from "@/components/SeasonHero";
import { fetchPopularity } from "@/lib/anilist";
import { GuestCallout } from "@/components/Preview";
import { getPreviewSchedule } from "@/lib/previewSchedule";
import UpcomingStarts from "@/components/UpcomingStarts";
import AdSlot from "@/components/AdSlot";
import SeasonGuide from "@/components/SeasonGuide";
import { seasonGuide, type GuideWork } from "@/lib/seasonGuide";

// 全件を事前生成せず、最初のアクセスで公開ページを作り、番組表・配信情報と同じ30分で再検証する。
export function generateStaticParams() {
  return [];
}
export const revalidate = 1800;

const SEASON_EN = { winter: "WINTER", spring: "SPRING", summer: "SUMMER", fall: "AUTUMN" } as const;
const SEASON_MONTHS = { winter: "1月〜3月", spring: "4月〜6月", summer: "7月〜9月", fall: "10月〜12月" } as const;

function lineup(works: GuideWork[]) {
  const tv = works.filter((w) => w.kind === "tv");
  const movies = works.length - tv.length;
  const months = new Set(tv.map((w) => Number(w.start.slice(5, 7))));
  const prefix = months.size === 1 ? `${[...months][0]}月放送開始の` : "";
  return [tv.length && `${prefix}テレビアニメ${tv.length}作品`, movies && `映画${movies}作品`].filter(Boolean).join("と");
}

type Props = { params: Promise<{ seasonKey: string }> };

// generateMetadata と本体で二重に読まないようにまとめる
const loadEntries = cache((key: string) => getPublishedEntries(key));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { seasonKey } = await params;
  const info = servableSeason(seasonKey);
  if (!info) return { title: "今期アニメ配信一覧｜アニミル！" };
  // 来期は配信先の発表前の作品が多いので、放送日の一覧として見せる
  const upcoming = (info.key === "2027-winter" || upcomingSeason(info.key)) && seasonSchedule(info.key);
  const first = upcoming ? seasonGuide(upcoming.works as GuideWork[]).first : null;
  const entries = await loadEntries(info.key).catch(() => []);
  const total = new Set([...entries.map(e => e.anilistId), ...(upcoming?.works.map(w => w.id) ?? [])]).size;
  const winter = info.key === "2027-winter" && upcoming;
  const title = upcoming
    ? `${info.label}一覧｜放送日順・放送局・配信先まとめ【${winter ? total : upcoming.works.length}作品】｜アニミル！`
    : `${info.label}の配信一覧｜Prime Video・Netflix・ABEMA・dアニメ｜アニミル！`;
  const description = winter
    ? `${info.label}一覧。テレビ・映画・配信の${total}作品を表紙や開始日から探せます。初回の放送日時と放送局、配信先ごとの見放題作品を比較できます。`
    : upcoming
    ? `${info.label}一覧。${lineup(upcoming.works)}を放送日・公開日順に掲載。初回の放送日時、放送局、配信先を確認できます。${first ? `テレビ放送は${first.label.replace(/^\d+年/, "")}から。` : ""}`
    : `${info.label}を配信サービス別に比較。Prime Video、Netflix、ABEMA、dアニメストアなどの確認済み配信作品、開始日、更新曜日を掲載。`;
  // まだデータを入れていないシーズンは、中身が空のまま200を返してしまう。
  // 薄いページとして扱われないよう検索結果には出さない（公開すれば自動で戻る）。
  return {
    title,
    description,
    alternates: { canonical: `/streaming/${info.key}` },
    openGraph: { title, description, url: `/streaming/${info.key}`, images: [OG_IMAGE] },
    // 作品が少ない季節（来期の発表が出始めたばかりなど）も、中身の薄いページになるので検索に出さない（15作品未満）
    ...(total < 15
      ? { robots: { index: false, follow: true } }
      : {}),
  };
}

function jstDate(sec: number): string {
  const d = new Date(sec * 1000 + 9 * 3600 * 1000);
  return `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

export default async function SeasonStreamingPage({ params }: Props) {
  const { seasonKey } = await params;
  const info = servableSeason(seasonKey);
  if (!info) notFound();
  const preview = await getPreviewSchedule(1).catch(() => []);

  const [entries, meta] = await Promise.all([
    loadEntries(info.key),
    getSeasonMeta(info.key),
  ]);
  // 「← 前」「次 →」は、公開データがある季節にだけ出す。
  // 以前は無条件に出していたため、Google が 1967年冬 まで季節ページをたどり続けていた（空のページが144件）
  const prev = parseSeasonKey(adjacentSeasonKey(info.key, -1))!;
  const next = parseSeasonKey(adjacentSeasonKey(info.key, 1))!;
  const [prevMeta, nextMeta] = await Promise.all([getSeasonMeta(prev.key), getSeasonMeta(next.key)]);
  const hasPrev = (prevMeta?.confirmedCount ?? 0) > 0;
  const hasNext = (nextMeta?.confirmedCount ?? 0) > 0;

  const upcoming = (info.key === "2027-winter" || upcomingSeason(info.key)) && seasonSchedule(info.key);
  // 一覧の行（作品ごとに、放送開始日・配信先をまとめたもの）
  const winter = info.key === "2027-winter" && upcoming;
  const listWorks = winter ? [] : upcoming ? await getUpcomingWorks(upcoming, entries) : await getSeasonWorks(info.key, entries);
  const works = new Set(entries.map((e) => e.anilistId)).size;
  const services = new Set(entries.map((e) => e.serviceKey)).size;

  // 表紙の壁・スマホの順位は AniList の登録数の順（6時間使い回し。取れなければ一覧の順のまま・順位は出さない）
  const ids = winter
    ? [...new Set([...winter.works.map(w => w.id), ...entries.map(e => e.anilistId)])]
    : listWorks.map(w => w.id);
  const pop = await fetchPopularity(ids).catch(() => ({}) as Record<number, number>);
  const ranked = Object.keys(pop).length > 0;
  const byPop = ranked ? [...listWorks].sort((a, b) => (pop[b.id] ?? 0) - (pop[a.id] ?? 0)) : listWorks;
  const guide = upcoming ? seasonGuide(upcoming.works as GuideWork[]) : null;
  const firstDay = guide?.byDate[0]?.date.split("-").map(Number);
  const checked = upcoming ? upcoming.checkedAt.replaceAll("-", "/") : meta?.lastPublishedAt ? jstDate(meta.lastPublishedAt) : "";
  const hasMaker = !!(seasonSchedule(info.key) || info.key === currentSeasonKey());
  const tools: HeroTool[] = [
    ...(hasMaker ? [{ href: "/streaming/shichohyo", title: "視聴表をつくる", sub: "曜日ごとの表を画像に。Xに投稿できる", color: "#FFCA74", icon: "table" as const }] : []),
    { href: "/streaming/planner", title: "いちばん安いサブスク", sub: "見たい作品が全部見られる最安の組み合わせ", color: "#5CF0B0", icon: "yen" },
    { href: "/streaming/weekly", title: "今週の放送スケジュール", sub: "今日・明日の放送と配信", color: "#8C9CFF", icon: "clock" },
    ...(seasonSongs(info.key)
      ? [{ href: `/streaming/${info.key}/songs`, title: "主題歌一覧（OP・ED）", sub: "曲名と歌手を公式サイトで確認", color: "#C9A2FF", icon: "music" as const }]
      : []),
  ];

  return (
    <main data-screen={winter?undefined:"season"} className={winter ? "mx-auto max-w-[1280px] px-4 pb-6 lg:px-8" : "mx-auto max-w-2xl px-4 pb-6 lg:max-w-[1400px] lg:px-8"}>
      {winter ? <>
        <WinterList works={winterLineup(winter.works, entries, pop)} label={info.label} checked={checked} />
        <nav aria-label="冬アニメの関連ページ" className="flex flex-wrap gap-2 border-t border-line pt-4">
          {hasPrev && <Link className="p-3 text-ink-2" href={'/streaming/' + prev.key}>← {prev.label}</Link>}
          {tools.map(t => <Link className="rounded-xl bg-panel-2 p-3 font-bold" key={t.href} href={t.href}>{t.title}</Link>)}
          {hasNext && <Link className="p-3 text-ink-2" href={'/streaming/' + next.key}>{next.label} →</Link>}
        </nav>
      </> : <>
      <SeasonHero
        crumbs={[{ href: "/", label: "ホーム" }, { href: "/streaming", label: "今期配信" }, { label: info.label }]}
        eyebrow={`${info.year} ${SEASON_EN[info.season]} ・ ${SEASON_MONTHS[info.season]}`}
        title={info.label}
        sub={guide ? "一覧｜放送日順・放送局・配信先" : "どこで見られる？ 配信サービス別一覧"}
        stats={
          upcoming
            ? [
                { n: upcoming.works.length, unit: "作品" },
                ...(firstDay ? [{ n: `${firstDay[1]}/${firstDay[2]}`, unit: `（${"日月火水木金土"[new Date(Date.UTC(firstDay[0], firstDay[1] - 1, firstDay[2])).getUTCDay()]}）から放送開始` }] : []),
                { n: works, unit: "作品の配信先を確認" },
              ]
            : entries.length > 0
              ? [
                  { n: works, unit: "作品" },
                  { n: services, unit: "サービス" },
                ]
              : []
        }
        note={upcoming ? (
          <>放送・公開日の確認日 <time dateTime={upcoming.checkedAt} className="font-bold text-ink">{checked}</time><span className="inline-block">（各作品の公式サイト）</span></>
        ) : (
          <span className="hidden lg:inline">{checked ? `公式サイトで確かめた情報だけ ・ ${checked} 確認` : "公式サイトで確かめた情報だけ"}</span>
        )}
        prev={hasPrev ? { href: `/streaming/${prev.key}`, label: prev.label } : null}
        next={hasNext ? { href: `/streaming/${next.key}`, label: next.label } : null}
        works={byPop}
        ranked={ranked}
        tools={tools}
      />

      {!upcoming && entries.length === 0 ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-md border border-line bg-panel p-10 text-center text-sm text-ink-2">
          <Mascot pose="sit" h={120} />
          <p>このシーズンの配信情報は現在確認中です。確認でき次第、順次掲載します。</p>
        </div>
      ) : (
        <>
          {upcoming && <h2 className="mt-8 text-[20px] font-black text-ink sm:text-[22px]">{info.label} 一覧<span className="ml-2 text-[14px] font-bold text-ink-2">放送開始日の順</span></h2>}
          <AnimeList works={listWorks} serviceFilter dayFilter={!upcoming} showWeekly={!upcoming} defaultSort={upcoming ? "old" : "new"} view="posters" />
        </>
      )}

      </>}
      {upcoming && <SeasonGuide label={info.label} works={upcoming.works} checkedAt={upcoming.checkedAt} />}

      {!upcoming && <UpcomingStarts entries={entries} />}

      <GuestCallout entry={preview[0]} />

      <AdSlot name="streaming" className="mt-8" />

      <section aria-labelledby="about-h" className="mt-10 border-t border-line pt-5 text-[12.5px] leading-relaxed text-ink-2">
        <h2 id="about-h" className="text-[14px] font-bold text-ink">このページについて</h2>
        {upcoming ? (
          <>
            <p className="mt-2">{info.label}の放送開始日と放送局を、各作品の公式サイトで確かめて並べました。配信サービスは、発表された作品にだけ載せています。続編の公式サイトに残っている前のシーズンの配信案内は使っていません。（確認日 {checked}）</p>
            <p className="mt-1">気になる作品は、作品ページで通知登録しておくと、放送が始まったときや新しい話が出たときにお知らせします。</p>
          </>
        ) : (
          <p className="mt-2">
            {info.label}を、Prime Video・Netflix・ABEMA・dアニメストアなどの配信サービスごとに比べられます。各作品の公式サイトで確認できた情報だけを載せています。配信状況は変わることがあります。
            {checked ? `（最終確認日 ${checked}）` : ""}
          </p>
        )}
        <p className="mt-2 text-[11px]">出典：各作品の公式サイト・各配信サービス公式・AniList</p>
      </section>
    </main>
  );
}
