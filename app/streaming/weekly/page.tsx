import type { Metadata } from "next";
import Link from "@/components/Link";
import { OG_IMAGE } from "@/lib/seo";
import { fetchEpisodes, fetchSeasonPopular } from "@/lib/anilist";
import { type PublicEntry } from "@/lib/seasonStreaming";
import { latestSeasonKeyWithData, getPublishedEntries } from "@/lib/seasonStreamingServer";
import { seasonInfo } from "@/lib/season";
import { STREAM_SERVICES } from "@/lib/streaming";
import { getWeekly, type WeeklyDay, type WeeklyItem } from "@/lib/weekly";
import { workEvents } from "@/lib/calendarServer";
import { toPlain } from "@/lib/calendarIcs";
import PageHeader from "@/components/PageHeader";
import { GuestCallout } from "@/components/Preview";
import { getPreviewSchedule } from "@/lib/previewSchedule";
import { serviceAccent } from "@/components/ServiceIcon";
import Mascot from "@/components/Mascot";
import MyServicesFilter from "@/components/MyServicesFilter";
import WeekTabs from "@/components/WeekTabs";
import { CalButton, CalendarChooser, CalSelectBar, type CalItem } from "@/components/CalendarButton";

// 今週の放送・配信スケジュール（2026-12-04 作り直し。シンさんの選んだ形）
// - PC（1024px 以上）：7日分を横に並べた番組表。1作品は「時刻・題名・放送局」と右に小さな表紙。左の色の線は最初に並ぶ配信サービス
// - スマホ：1日ずつ（WeekTabs で切り替え）、表紙を大きくした2列のカード。表紙の上に時刻
// - どちらも、作品ごとのカレンダーマークからワンタップで「いつものカレンダー」に毎週の予定を追加できる（components/CalendarButton.tsx）
// - 配信サービスはアイコンのリンクをやめて色の点だけにした（以前は930個のリンクで HTML が約1.8MB あった。リンクは作品ページにある）
// 1時間ごとに作り直す（日付が変わると「今日から7日間」も自動で進む）
export const revalidate = 3600;

const TITLE = "今週のアニメ放送・配信スケジュール（曜日別）｜アニミル！";
const DESC =
  "今日から7日間の今期アニメを、曜日ごとに放送・配信の時刻順で一覧にしました。最初に放送するテレビ局、話数、見られる配信サービス（Prime Video・U-NEXT・dアニメストア・ABEMA など）がひと目で分かります。カレンダーにもワンタップで追加できます。毎日自動で更新。";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/streaming/weekly" },
  openGraph: { title: TITLE, description: DESC, url: "/streaming/weekly", images: [OG_IMAGE] },
};

const ORDER = new Map(STREAM_SERVICES.map((s, i) => [s.key, i]));
const sortServices = (list: PublicEntry[]) =>
  [...list].sort((a, b) => (ORDER.get(a.serviceKey) ?? 99) - (ORDER.get(b.serviceKey) ?? 99));

// 時間帯の区切り（sortKey＝朝5時からの分）
const BANDS = [
  { until: 13 * 60, label: "朝・昼", range: "5:00〜" },
  { until: 19 * 60, label: "夜", range: "18:00〜" },
  { until: Infinity, label: "深夜", range: "24:00〜" },
];
const bandOf = (k: number) => BANDS.findIndex((b) => k < b.until);

// スマホで選んだ日だけを出す（WeekTabs が #weekly-list の data-day を書き換える）
const DAY_CSS =
  "@media (max-width:1023.98px){" +
  Array.from({ length: 7 }, (_, i) => `#weekly-list[data-day="${i}"]>section:not([data-i="${i}"])`).join(",") +
  "{display:none}}";

function Item({ it, cal }: { it: WeeklyItem; cal: CalItem | null }) {
  const services = sortServices(it.services);
  const accent = services[0] ? serviceAccent(services[0].serviceKey) : "#5a6475";
  const meta = it.tv
    ? `${it.tv.ch}${it.tv.chCount > 1 ? ` ほか${it.tv.chCount - 1}局` : ""}`
    : it.weeklyServices.length
      ? `配信：${it.weeklyServices.slice(0, 2).join("・")}${it.weeklyServices.length > 2 ? " ほか" : ""}`
      : "";
  const ep = it.tv?.ep != null ? `第${it.tv.ep}話` : "";
  const body = (
    <>
      <div className="relative aspect-[5/7] overflow-hidden rounded-xl bg-panel-2 lg:order-last lg:aspect-auto lg:h-[52px] lg:w-[37px] lg:flex-none lg:rounded-md">
        {it.cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={it.cover} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
        <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(transparent_55%,rgba(13,18,32,.92))] lg:hidden" />
        <span className="num absolute bottom-1.5 left-2.5 text-[23px] font-extrabold text-bell [text-shadow:0_2px_8px_#000] lg:hidden">
          {it.timeLabel || "—"}
        </span>
        {ep && <span className="absolute bottom-2.5 right-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10.5px] text-white lg:hidden">{ep}</span>}
      </div>
      <div className="min-w-0 lg:flex-1">
        <p className="num hidden text-[13px] font-bold text-bell lg:block">{it.timeLabel || "—"}</p>
        <p className="mt-2 line-clamp-2 text-[14px] font-bold leading-snug text-ink lg:mt-0.5 lg:text-[12px]">{it.title}</p>
        {(meta || ep) && (
          <p className="mt-0.5 truncate text-[11.5px] text-ink-2 lg:text-[10.5px]">
            {meta}
            {ep && <span className="hidden lg:inline">{meta ? "・" : ""}{ep}</span>}
          </p>
        )}
        {services.length > 0 && (
          <p className="mt-1.5 flex flex-wrap gap-1 lg:hidden" aria-label={`配信：${services.map((e) => e.serviceName).join("・")}`}>
            {services.slice(0, 8).map((e) => (
              <span key={e.serviceKey} aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: serviceAccent(e.serviceKey) }} />
            ))}
          </p>
        )}
        {it.startsToday.length > 0 && (
          <p className="mt-1 inline-block rounded-full bg-[#1D3328] px-2 text-[10.5px] font-bold text-[#8FD6A8]">この日から：{it.startsToday.join("・")}</p>
        )}
      </div>
    </>
  );
  return (
    <li
      data-svc={services.map((e) => e.serviceKey).join(" ")}
      className="relative lg:min-h-[86px] lg:rounded-lg lg:border-l-[3px] lg:bg-panel-2 lg:py-2 lg:pl-2 lg:pr-1.5"
      style={{ borderLeftColor: accent }}
    >
      {it.workId ? (
        <Link href={`/work/${it.workId}`} className="group block transition hover:opacity-90 lg:flex lg:gap-1.5">
          {body}
        </Link>
      ) : (
        <div className="lg:flex lg:gap-1.5">{body}</div>
      )}
      {cal && <CalButton item={cal} className="absolute right-2 top-2 lg:bottom-1.5 lg:right-1.5 lg:top-auto lg:h-7 lg:w-7" />}
    </li>
  );
}

export default async function WeeklyPage() {
  const seasonKey = await latestSeasonKeyWithData().catch(() => "");
  const preview = await getPreviewSchedule(1).catch(() => []);
  const [entries, seasonWorks] = await Promise.all([
    seasonKey ? getPublishedEntries(seasonKey).catch(() => []) : Promise.resolve([] as PublicEntry[]),
    fetchSeasonPopular().catch(() => []),
  ]);
  const days: WeeklyDay[] = await getWeekly(entries, seasonWorks).catch(() => []);
  const season = seasonKey ? seasonInfo(seasonKey) : null;
  const total = days.reduce((n, d) => n + d.items.length, 0);
  // 今週の一覧に出てくるサービス（絞り込みの選択肢）。並びはサービス一覧の順
  const present = new Set(days.flatMap((d) => d.items.flatMap((it) => it.services.map((e) => e.serviceKey))));
  const filterServices = STREAM_SERVICES.filter((x) => present.has(x.key));

  // カレンダーに追加する中身（作品ごと。放送中は番組表の次回から最終話まで、放送前は公式の開始日から）
  const works = new Map<number, string>();
  for (const d of days) for (const it of d.items) if (it.workId) works.set(it.workId, it.title);
  const episodes = await fetchEpisodes([...works.keys()]).catch(() => ({}) as Record<number, number | null>);
  const evs = await workEvents([...works].map(([id, title]) => ({ id, title, episodes: episodes[id] ?? null }))).catch(() => new Map());
  // カレンダーマークに渡す中身（日時が分からない作品もマイカレンダーには入れられる）
  const cover = new Map<number, string>();
  for (const d of days) for (const it of d.items) if (it.workId && it.cover && !cover.has(it.workId)) cover.set(it.workId, it.cover);
  const cal = new Map<number, CalItem>(
    [...works].map(([id, title]) => {
      const ev = evs.get(id);
      return [
        id,
        { id, title, cover: cover.get(id) ?? "", meta: season?.label ?? "", status: "RELEASING", episodes: episodes[id] ?? null, ev: ev ? toPlain(ev) : null },
      ];
    })
  );

  return (
    <main className="mx-auto max-w-2xl px-4 pb-6 lg:max-w-[1320px] lg:px-8">
      <style>{DAY_CSS}</style>
      <PageHeader
        crumbs={[{ href: "/", label: "ホーム" }, { href: "/streaming", label: "今期配信" }, { label: "放送スケジュール" }]}
        eyebrow="This week"
        title={<>今週の放送・配信<br className="sm:hidden" />スケジュール</>}
        desc={
          <>
            <p>今日から7日間の今期アニメを、放送・配信の時刻順に並べています。カレンダーマークを押すと、いつものカレンダーに毎週の予定を追加できます。</p>
            <p className="mt-1 text-xs">
              深夜アニメの慣習に合わせ、0〜4時台は前日の「24〜28時」で表しています。放送時刻はしょぼいカレンダー、
              配信サービスは各作品の公式サイトで確認した情報です。放送・配信の予定は変わることがあります。左の色の線・色の点は配信サービスです。
            </p>
          </>
        }
      >
        {days.length > 0 && (
          <WeekTabs target="weekly-list" days={days.map((d) => ({ label: d.date, wd: d.label.match(/（(.)）/)?.[1] ?? "", isToday: d.isToday, count: d.items.length }))} />
        )}
      </PageHeader>

      <GuestCallout entry={preview[0]} />

      {total === 0 ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-3xl border border-line bg-panel p-10 text-center text-sm text-ink-2">
          <Mascot pose="sit" h={120} />
          <p>今週の放送・配信の予定を準備しています。しばらくしてからもう一度ご覧ください。</p>
        </div>
      ) : (
        <>
          {filterServices.length > 0 && <MyServicesFilter services={filterServices} target="weekly-list" />}
          <CalSelectBar />
          <div id="weekly-list" data-day="0" className="mt-6 lg:grid lg:grid-cols-7 lg:items-start lg:gap-2">
            {days.map((d, i) => {
              let band = -1;
              return (
                <section key={d.date} data-i={i} aria-labelledby={`day-${i}-h`} className="lg:overflow-hidden lg:rounded-xl lg:border lg:border-line-soft lg:bg-[#1a212e]">
                  <h2
                    id={`day-${i}-h`}
                    className={`flex items-baseline gap-3 lg:justify-between lg:gap-1 lg:px-2.5 lg:py-2 ${d.isToday ? "lg:bg-bell lg:text-night" : "lg:bg-panel-2"}`}
                  >
                    <span className="num text-[32px] font-black leading-none lg:text-[14px]">
                      <span className="hidden lg:inline">{d.isToday ? "今日 " : ""}</span>
                      {d.date}
                      <span className="hidden lg:inline">（{d.label.match(/（(.)）/)?.[1]}）</span>
                    </span>
                    <span className="text-[14px] text-ink-2 lg:hidden">
                      {d.isToday ? "今日・" : ""}
                      {d.label.match(/（(.)）/)?.[1]}曜日
                      <span data-count>・{d.items.length}作品</span>
                    </span>
                    <span data-count className={`num hidden text-[11px] font-bold lg:inline ${d.isToday ? "text-night/70" : "text-ink-2"}`}>
                      {d.items.length}
                    </span>
                  </h2>
                  {d.items.length === 0 ? (
                    <p className="mt-3 text-sm text-ink-2 lg:m-0 lg:p-3 lg:text-[11.5px]">この日に放送・配信される今期の作品は見つかりませんでした。</p>
                  ) : (
                    <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:mt-0 lg:block lg:space-y-1.5 lg:p-1.5">
                      {d.items.map((it) => {
                        const b = bandOf(it.sortKey);
                        const head =
                          b !== band ? (
                            <li key={`band-${b}`} className="col-span-full -mb-2 mt-2 flex items-center gap-2.5 text-[12px] font-extrabold tracking-[0.14em] text-period after:h-px after:flex-1 after:bg-line-soft lg:mb-0 lg:mt-1 lg:px-1 lg:text-[10px] lg:after:hidden">
                              <span className="num lg:hidden">{BANDS[b].range}</span>
                              {BANDS[b].label}
                            </li>
                          ) : null;
                        band = b;
                        return [head, <Item key={`${d.date}-${it.workId ?? it.title}`} it={it} cal={it.workId ? cal.get(it.workId) ?? null : null} />];
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
          <CalendarChooser />
        </>
      )}

      <div className="mt-8 flex flex-wrap gap-2 text-xs font-bold">
        {season && (
          <Link href={`/streaming/${season.key}`} className="rounded-full border border-line bg-panel px-3.5 py-1.5 text-amber-ink transition hover:border-amber">
            {season.label}の配信サービス別一覧 ›
          </Link>
        )}
        <Link href="/calendar" className="rounded-full border border-line bg-panel px-3.5 py-1.5 text-amber-ink transition hover:border-amber">
          登録した作品だけのマイカレンダー ›
        </Link>
        <Link href="/streaming/planner" className="rounded-full border border-line bg-panel px-3.5 py-1.5 text-amber-ink transition hover:border-amber">
          見たい作品からサブスク診断 ›
        </Link>
      </div>
      <p className="mt-6 text-[11px] text-ink-2">出典：しょぼいカレンダー・各作品の公式サイト・各配信サービス公式・AniList</p>
    </main>
  );
}
