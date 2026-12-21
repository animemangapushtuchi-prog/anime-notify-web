import { cache, type CSSProperties } from "react";
import { Icon } from "@/components/winter/icons";
import { calendar, toOffer } from "@/components/winter/model";
import { ShareWork, WorkPopup } from "./WorkPopup";
import Logo from "@/components/Logo";
import "./work.css";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { seasonKeyFromLabel, weeklyLabel, CATALOG_KEY, type PublicEntry } from "@/lib/seasonStreaming";
import { getWorkEntries } from "@/lib/seasonStreamingServer";
import { currentSeasonKey, adjacentSeasonKey, servableSeason } from "@/lib/season";
import { isUpcoming, latestCheckedLabel, orderServices, pickAltNames, whereLine, workFaq, type Faq } from "@/lib/workMeta";
import { broadcastSlots, nextBroadcast, type BroadcastSlot } from "@/lib/home";
import { matchPrograms } from "@/lib/streaming";
import { getTvProgramsServer, getStreamScheduleServer } from "@/lib/tvServer";
import { scheduledWork, startLabel } from "@/lib/upcoming";
import { fetchAnimeDetail, genreJa, type AnimeDetail } from "@/lib/anilist";
import { fetchWikipediaJa } from "@/lib/wikipedia";
import Trailer from "@/components/Trailer";
import Collapsible from "@/components/Collapsible";
import RegisterButton from "@/components/RegisterButton";
import RelatedWorks from "@/components/RelatedWorks";
import BroadcastInfo from "@/components/BroadcastInfo";
import StreamingLinks from "@/components/StreamingLinks";
import NextBroadcast from "@/components/NextBroadcast";
import AdSlot from "@/components/AdSlot";
import AffiliateLinks from "@/components/AffiliateLinks";
import { GuestOnly, NotifyMock, SampleFrame } from "@/components/Preview";
import { soonNotice, streamNotice } from "@/lib/animeList";
import { serviceNameOf } from "@/lib/streaming";
import { CalButton, CalendarChooser } from "@/components/CalendarButton";
import { songsOfWork, ROLE_LONG } from "@/lib/songs";
import { workEvent } from "@/lib/calendarServer";
import { toPlain } from "@/lib/calendarIcs";

// 全件を事前生成せず、最初のアクセスで公開ページを作り、番組表・配信情報と同じ30分で再検証する。
export function generateStaticParams() {
  return [];
}
export const revalidate = 1800;

const SITE = "https://www.animiru.com";

const load = cache(
  async (
    idStr: string
  ): Promise<{ d: AnimeDetail; wiki: Awaited<ReturnType<typeof fetchWikipediaJa>> } | null> => {
    const id = Number(idStr);
    if (!Number.isFinite(id)) return null;
    const d = await fetchAnimeDetail(id);
    if (!d) return null;
    const wiki = await fetchWikipediaJa(d.title);
    return { d, wiki };
  }
);

// 管理画面で確認済みの配信情報（この作品ぶん）。サーバー側で読んでHTMLに含める。
// 作品自身のシーズン＋今期の前後を見るので、公開直後の来期作品や、季節が変わった後の前期作品も表示される。
// 各シーズンの公開データは1文書にまとまっているので、読み取りはシーズンごとに1回（最大4回）。
const loadConfirmed = cache(async (id: number, seasonLabelJa: string): Promise<PublicEntry[]> => {
  const now = currentSeasonKey();
  return getWorkEntries(id, [
    seasonKeyFromLabel(seasonLabelJa) ?? "",
    now,
    adjacentSeasonKey(now, -1),
    adjacentSeasonKey(now, 1),
    // 季節に属さない定番作品（ONE PIECE・DEATH NOTE など）の配信情報（2026-10-26〜）
    CATALOG_KEY,
  ]).catch(() => []);
});

// テレビ放送の枠。放送が終わった作品は出さない：題名の一致だけで見ているので、
// 第1期のページに第3期の放送枠が出てしまうため
const loadSlots = cache(async (title: string, status: string): Promise<BroadcastSlot[]> => {
  if (status === "放送終了" || status === "中止") return [];
  return broadcastSlots(title, await getTvProgramsServer());
});

// 検索に出す作品ページの条件（2026-10-27）：確認済みの配信情報がある、または今期・前後の季節の作品。
// それ以外（配信情報の無い古い作品）は noindex にする。Google が「シリーズ・関連作品」や声優ページのリンクをたどって
// 1,300件以上の古い作品ページを読み、875件を登録していた。中身が AniList の基本情報だけの薄いページが大量に登録され、
// AdSense の「有用性の低いコンテンツ」の主因と考えられるため。ページ自体は残す（登録・通知は今までどおり使える）
function isIndexableWork(d: AnimeDetail, confirmed: PublicEntry[]): boolean {
  if (confirmed.length > 0) return true;
  const key = seasonKeyFromLabel(d.seasonLabel);
  if (!key) return false;
  const now = currentSeasonKey();
  return [now, adjacentSeasonKey(now, -1), adjacentSeasonKey(now, 1)].includes(key);
}

// 公式サイトで確かめた放送予定を1文にする
function planLine(title: string, p: NonNullable<ReturnType<typeof scheduledWork>>): string {
  const when = `${startLabel(p.start)}${p.start.length === 10 ? "から" : "に"}`;
  if (p.kind === "movie") return `「${title}」は${when}${p.tv || "公開"}の予定です。`;
  return `「${title}」は${when}${p.tv ? `${p.tv}で` : ""}放送開始の予定です。${p.slot ? `放送枠は${p.slot}です。` : ""}`;
}

// 検索結果に出る説明文を作る。サイトが持っている情報（季節・形式・制作・配信サービス）だけで組み立てる。
function buildDescription(d: AnimeDetail, confirmed: PublicEntry[]): string {
  const facts: string[] = [];
  if (d.seasonLabel) facts.push(d.seasonLabel);
  if (d.type) facts.push(d.type);
  if (d.studios?.length) facts.push(`${d.studios.slice(0, 2).join("・")}制作`);
  const factLine = facts.length ? `${facts.join("／")}。` : "";

  if (confirmed.length > 0) {
    // 確認済みの配信先を先頭に書く（検索結果だけで答えが分かるように）
    const checked = latestCheckedLabel(confirmed);
    const fastest = confirmed.find((e) => e.isFastest);
    const weekly = fastest ?? confirmed.find((e) => e.weeklyDay != null);
    const when = weekly ? weeklyLabel(weekly.weeklyDay, weekly.weeklyTime) : null;
    const extra = fastest
      ? `最速は${fastest.serviceName}${when ? `（${when}）` : ""}。`
      : weekly && when
        ? `${weekly.serviceName}は${when}更新。`
        : "";
    const head = `「${d.title}」は${orderServices(confirmed).slice(0, 4).map((e) => e.serviceName).join("・")}${confirmed.length > 4 ? `など${confirmed.length}社` : ""}で${isUpcoming(confirmed, d.status) ? "配信予定" : "配信"}${checked ? `（${checked}確認）` : ""}。`;
    return (head + extra + factLine + (d.status === "放送終了" ? "" : "放送予定もまとめています。")).slice(0, 160);
  }

  // 確認済みの情報が無い作品。AniList の配信先は海外向けが中心なので、サービス名は確認済みのものだけ書く
  return (`「${d.title}」の配信・放送情報。` + factLine + "配信サービスの対応状況と、最新話の放送予定をまとめています。").slice(0, 160);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const r = await load(id);
  if (!r) return { title: "作品が見つかりません｜アニミル！" };
  const { d } = r;
  const confirmed = await loadConfirmed(d.id, d.seasonLabel);
  const plan = scheduledWork(d.id);
  // 説明文はアニミル！が持っている情報だけで作る（Wikipedia の文章は足さない）
  const desc = plan
    ? (planLine(d.title, plan) + (confirmed.length > 0 ? buildDescription(d, confirmed) : "配信サービスは発表され次第掲載します。")).slice(0, 160)
    : buildDescription(d, confirmed);
  // 「作品名 配信」「作品名 どこで見れる」で探している人に届く形にする。確認済みの配信先があれば題名に答えを入れる
  // 放送前で配信先の発表が無い作品は「いつから」が知りたいことなので、題名に開始時期を入れる
  const pageTitle =
    confirmed.length === 0 && plan
      ? `${d.title}はいつから？${startLabel(plan.start)}${plan.kind === "movie" ? "公開" : "放送開始"}｜アニミル！`
      : `${d.title}はどこで見れる？${confirmed.length > 0 ? whereLine(confirmed, d.status) : "配信・放送情報"}｜アニミル！`;
  return {
    title: pageTitle,
    description: desc,
    alternates: { canonical: `https://www.animiru.com/work/${d.id}` },
    openGraph: {
      title: pageTitle,
      description: desc,
      url: `https://www.animiru.com/work/${d.id}`,
      images: d.coverUrl ? [d.coverUrl] : [],
      type: "article",
    },
    ...(isIndexableWork(d, confirmed) ? {} : { robots: { index: false, follow: true } }),
  };
}

const WD_CAL = ["日", "月", "火", "水", "木", "金", "土"];
// 「毎週水曜 23:00（TOKYO MX）から、最終話（第12話）まで12回分を、いつものカレンダーに追加します。」
function calNote(ev: NonNullable<Awaited<ReturnType<typeof workEvent>>>): string {
  const e = ev.first;
  // 深夜0〜4時台は、サイトのほかの場所と同じく前日の「24〜28時」で書く
  const late = e.minutes < 300;
  const day = new Date(e.date.getTime() - (late ? 86400000 : 0));
  const min = e.minutes + (late ? 1440 : 0);
  const md = `${day.getUTCMonth() + 1}/${day.getUTCDate()}（${WD_CAL[day.getUTCDay()]}）`;
  const time = `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
  const where = e.where ? `・${e.via === "stream" ? "配信：" : ""}${e.where}` : "";
  const from = ev.fromEp != null ? `第${ev.fromEp}話 ` : "";
  const span = ev.count > 1 ? `から毎週${ev.count}回分` : "の1回分";
  return `${from}${md} ${time}${where} ${span}を、いつものカレンダーに追加できます（新しいカレンダーは増えません）。`;
}


function premiere(plan: NonNullable<ReturnType<typeof scheduledWork>>) {
  const [year, month, day] = plan.start.split("-").map(Number);
  const label = plan.kind === "movie" ? "映画公開" : "初回放送";
  const dow = day ? WD_CAL[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] : "";
  const clock = day && plan.slot.includes(dow + "曜") ? plan.slot.match(/\d{1,2}:\d\d/)?.[0] : undefined;
  const [hour, minutes] = clock?.split(":").map(Number) ?? [];
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const late = hour >= 24
    ? "翌 " + (next.getUTCMonth() + 1) + "月" + next.getUTCDate() + "日（" + WD_CAL[next.getUTCDay()] +
      "）午前" + (hour - 24) + "時" + (minutes ? minutes + "分" : "")
    : "";
  const monthDays = calendar(plan.start.slice(0, 7));
  const blanks = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const monthView = day ? <div className="calbox">
    <div className="calhead"><b>{year}年 {month}月</b><span>{label}</span></div>
    <div className="cal">
      {Array.from("月火水木金土日", d => <small key={d}>{d}</small>)}
      {Array.from({ length: blanks }, (_, i) => <i key={i} />)}
      {monthDays.map((iso, i) => iso === plan.start
        ? <b key={iso} aria-label={label + " " + startLabel(iso)}>{i + 1}</b>
        : <i key={iso}>{i + 1}</i>)}
    </div>
    {plan.slot && <p>{plan.slot}</p>}
  </div> : null;
  const when = <div className="day">
    <div className="eyebrow"><Icon name="tv" />{label}{plan.tv && <><i />{plan.tv}</>}</div>
    <div className="time">{month}<span>月</span>{day ? <>{day}<span>日</span><em>（{dow}）</em></> : <span>予定</span>}
      {clock && <b>{clock}</b>}</div>
    <p className="midnight">{late || plan.slot}</p>
  </div>;
  return { when, monthView };
}

export default async function WorkPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const r = await load(id);
  if (!r) notFound();
  const { d, wiki } = r;
  const confirmed = await loadConfirmed(d.id, d.seasonLabel);
  const upcoming = isUpcoming(confirmed, d.status);
  const slots = await loadSlots(d.title, d.status);
  // 「次回のテレビ放送」と「ネット配信」の番組表もサーバーで用意する（ブラウザから Firestore を読まない。2026-11-17）
  const [tvProgs, streamSched] = await Promise.all([getTvProgramsServer(), getStreamScheduleServer()]);
  const nextProg = nextBroadcast(d.title, tvProgs);
  const streamProgs = matchPrograms(d.title, streamSched.programs);
  const altNames = pickAltNames(d.title, d.synonyms);
  const plan = scheduledWork(d.id);
  // カレンダーに追加：放送中ならしょぼいカレンダーの次回の放送、放送前なら公式サイトで確かめた開始日と枠から（lib/calendarServer.ts）
  const calEv = d.type === "映画" ? null : await workEvent(d.id, d.title, d.episodes ?? null).catch(() => null);
  const faq = [
    ...(plan ? [{ q: `「${d.title}」はいつから${plan.kind === "movie" ? "公開" : "放送"}されますか？`, a: `${planLine(d.title, plan)}（公式サイトで${plan.checkedAt.replaceAll("-", "/")}に確認）` }] : []),
    ...workFaq(
      { title: d.title, status: d.status, episodes: d.episodes, isSeries: !["映画", "MV"].includes(d.type) },
      confirmed.map(c => ({ ...c, availability: toOffer(c).fee })),
      slots
    ),
  ];
  // 作品の季節の配信一覧へのリンク。2026年以降の季節にだけページがある
  const season = servableSeason(seasonKeyFromLabel(d.seasonLabel) ?? "");
  const seasonServices = season ? orderServices(confirmed).slice(0, 3) : [];
  const showTv = d.status !== "放送終了" && d.status !== "中止";
  // 未ログインの人に見せる「通知の見本」。この作品の実際の次回放送か、確認済みの配信先から作る（推測の日付は入れない）
  const firstSvc = orderServices(confirmed)[0];
  const mock = nextProg
    ? soonNotice(d.title, nextProg.st, nextProg.count, nextProg.ch)
    : firstSvc
      ? streamNotice(d.title, serviceNameOf(firstSvc.serviceKey))
      : null;

  const { when, monthView } = plan ? premiere(plan) : { when: null, monthView: null };
  const title = d.title.replace(/\s*(第\d+期|2nd Season)$/, "").trim() || d.title;
  const part = d.title.slice(title.length).trim().replace(/^2nd Season$/, "第2期");
  const long = title.length > 16 || (plan?.tv.length ?? 0) > 16;
  const series = d.id === 204363;
  const poster = d.coverUrl || plan?.cover;
  const comparison = season?.key === "2027-winter";
  const seasonPath = season ? "/streaming/" + season.key : "/streaming/library";
  const showSpecial = series && plan?.start === "2027-01-18";

  return (
    <main className={"work-detail" + (long ? " long" : "")}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(workJsonLd(d, altNames, faq, season)).replace(/</g, "\\u003c") }}
      />
      <header>
        <nav className="wrap nav" aria-label="作品ページ">
          <Logo />
          <Link className="back flex bold" href={seasonPath}><Icon name="prev" />
            {season ? season.label.replace(/^\d+年/, "") + "一覧" : "配信一覧"}
          </Link>
          <div className="flex tail">
            <Link href="/me">マイリスト</Link>
            {comparison && <Link href={seasonPath + "?view=compare"}>配信先を比較</Link>}
            <ShareWork url={SITE + "/work/" + d.id} />
          </div>
        </nav>
      </header>
      <div className="hero" style={poster ? { "--poster": "url(" + JSON.stringify(poster) + ")" } as CSSProperties : undefined}>
        <div className={"wrap intro" + (monthView ? "" : " no-calendar")}>
          <div className="art">
            {poster ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={poster} alt={d.title} fetchPriority="high" />
            ) : <span>画像なし</span>}
          </div>
          <div className="info">
            <div className="meta"><span className="season">{part || d.type || d.status}</span>{season?.label || d.seasonLabel}</div>
            <h1>{title}{part && <span className="sr-only"> {part}</span>}</h1>
            {series && <p className="jp">サカモトデイズ</p>}
            {!long && when}
            {!plan && <div className="current-air">
              <p>{d.status}</p>
              {showTv && <NextBroadcast title={d.title} initialProg={nextProg}
                fallbackAt={d.nextAiringAt ?? null} fallbackEp={d.nextEpisode ?? null} />}
            </div>}
          </div>
          {long && when}
          <div className="tools">
            <WorkPopup className="btn primary" title="放送・配信のお知らせ" openOnRegistration label={<>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 10a6 6 0 1 1 12 0v3l2 4H4l2-4ZM10 20q2 3 4 0M12 2v2" />
              </svg>通知を受け取る
            </>}>
              <p>{d.title}</p>
              <RegisterButton
                work={{
                  id: d.id,
                  title: d.title,
                  meta: [d.type, d.seasonLabel].filter(Boolean).join("・"),
                  status: d.status === "放送中" ? "RELEASING" : "FINISHED",
                  cover: d.coverUrl,
                  episodes: d.episodes ?? undefined,
                }}
              />
              {mock && (
              <GuestOnly>
                <SampleFrame className="mt-5 max-w-md" caption="登録すると、こんな通知が届きます（スマホ・パソコンのブラウザ）">
                  <NotifyMock title={mock.title} body={mock.body} />
                </SampleFrame>
              </GuestOnly>
              )}
            </WorkPopup>
            {(calEv || monthView) && <WorkPopup className="btn" title={plan?.kind === "movie" ? "映画の公開日" : "放送・配信カレンダー"}
              label={<><Icon name="cal" />カレンダー</>}>
              {monthView}
              {plan && !calEv && <p>{planLine(d.title, plan)}</p>}
              {calEv && <>
                <p>{calNote(calEv)}</p>
                <CalButton
                  variant="labeled" className="calendar-add"
                  item={{
                    id: d.id,
                    title: d.title,
                    cover: d.coverUrl,
                    meta: [d.type, d.seasonLabel].filter(Boolean).join("・"),
                    status: d.status === "放送中" ? "RELEASING" : "FINISHED",
                    episodes: d.episodes ?? null,
                    ev: toPlain(calEv),
                  }}
                />
                <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
                  {calEv.source === "syobocal"
                    ? "日時はしょぼいカレンダーの番組表（全局のうち最初の放送）から。休止・特番・放送局による違いは反映されません。"
                    : calEv.guessedCount
                      ? `日時は公式サイトで確かめた枠です。話数がまだ発表されていないので、${calEv.count}回分（1クール）入れます。`
                      : "日時は公式サイトで確かめた枠です。休止・特番・放送局による違いは反映されません。"}
                </p>
              </>}
            </WorkPopup>}
          </div>
          {monthView}
        </div>
      </div>
      {calEv && <CalendarChooser />}
      <div className="wrap layout">
        <div className="listing">
          <StreamingLinks key={d.id}
            items={d.streaming.map(s => ({ name: s.name, url: s.url }))}
            title={d.title} workId={d.id} confirmed={confirmed} upcoming={upcoming}
            source={plan?.sourceUrl}
            seasonKey={seasonKeyFromLabel(d.seasonLabel) ?? undefined}
            streamPrograms={streamProgs} streamUpdatedAt={streamSched.updatedAt} />
          <AffiliateLinks serviceKeys={confirmed.map(c => c.serviceKey)} className="mt-3" />
          {showTv && (!plan || slots.length > 0) && <section className="about broadcast">
            <h2>テレビ放送</h2>
            <BroadcastInfo slots={slots} />
            <p className="work-note">出典　しょぼいカレンダー</p>
          </section>}
          {/* 主題歌（公式サイトで曲名と歌手を確かめたものだけ。2026-12-10） */}
          {(() => {
            const sw = songsOfWork(d.id);
            if (!sw) return null;
            return (
              <section aria-labelledby="songs-h" className="mt-6 border-t border-line pt-5">
                <h2 id="songs-h" className="text-[21px] font-black text-ink">主題歌</h2>
                <ul className="mt-3 space-y-2">
                  {sw.songs.map((s) => (
                    <li key={`${s.role}-${s.title}`} className="text-[18px] leading-snug text-ink">
                      <span className="mr-2 text-[15px] font-bold text-[#FF8FB8]">{ROLE_LONG[s.role]}</span>
                      <span className="font-bold">「{s.title}」</span>
                      <span className="ml-1.5 text-[15px] text-ink-2">{s.artist}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[15px] text-ink-2">
                  <a href={sw.songs[0].sourceUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">出典：公式サイト ↗</a>
                  <Link href={`/streaming/${sw.season}/songs`} className="ml-3 font-bold text-bell hover:underline">ほかの作品の主題歌 ›</Link>
                </p>
              </section>
            );
          })()}
          {faq.length >= 2 && <section className="about" aria-labelledby="faq-h">
            <h2 id="faq-h">よくある質問</h2>
            {faq.map(f => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </section>}
          {/* 同じ季節のほかの作品へ。季節のページが無い古い作品は、人気アニメの早見表へ */}
          {confirmed.length > 0 && (
            <nav aria-label="関連ページ" className="mt-6 flex flex-wrap gap-2 text-[15px] font-bold">
              {season ? (
                <>
                  <Link href={`/streaming/${season.key}`} className="rounded border border-[#414d60] px-3 py-2.5 text-ink transition hover:border-bell">
                    {season.label}の配信一覧 ›
                  </Link>
                  {seasonServices.map((c) => (
                    <Link key={c.serviceKey} href={`/streaming/${season.key}/${c.serviceKey}`} className="rounded border border-[#414d60] px-3 py-2.5 text-ink transition hover:border-bell">
                      {c.serviceName}の{season.label} ›
                    </Link>
                  ))}
                </>
              ) : (
                <>
                  <Link href="/streaming/library" className="rounded border border-[#414d60] px-3 py-2.5 text-ink transition hover:border-bell">
                    人気アニメの配信早見表 ›
                  </Link>
                  {orderServices(confirmed).slice(0, 3).map((c) => (
                    <Link key={c.serviceKey} href={`/streaming/library/${c.serviceKey}`} className="rounded border border-[#414d60] px-3 py-2.5 text-ink transition hover:border-bell">
                      {c.serviceName}で見られる人気アニメ ›
                    </Link>
                  ))}
                </>
              )}
            </nav>
          )}
        </div>
        <aside className="aside">
          {d.trailerVideoId && <div>
            <h2>公式予告</h2>
            <Trailer videoId={d.trailerVideoId} thumb={d.trailerThumb} />
            <a className="miniLink" href={"https://www.youtube.com/watch?v=" + d.trailerVideoId}
              target="_blank" rel="noopener noreferrer">YouTubeで見る <Icon name="arrow" /></a>
          </div>}
          <div>
            {showSpecial && <Link href="/osusume/sakamoto-days-abema-netflix" className="special">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx177709-e5Qx6RlsBgD5.png" alt="" loading="lazy" />
              <div><small>第1期を振り返る</small><b>ABEMAで全22話無料</b>
                <span>12/22（火）午前0:30 から<br />1/19（火）午前0:30 まで</span>
              </div>
            </Link>}
            <h2>作品情報</h2>
            <dl className="work-facts">
              <div><dt>形式</dt><dd>{d.type}　{d.status}</dd></div>
              {d.sourceJa && <div><dt>原作</dt><dd>{d.sourceJa}</dd></div>}
              {d.studios.length > 0 && <div><dt>制作</dt><dd>{d.studios.join("、")}</dd></div>}
              <div><dt>話数</dt><dd>{d.episodes != null ? d.episodes + "話" : "未発表"}</dd></div>
              {altNames.length > 0 && <div><dt>別名</dt><dd>{altNames.join("、")}</dd></div>}
            </dl>
            {d.xHandle && <a href={"https://x.com/" + d.xHandle} target="_blank" rel="noopener noreferrer" className="miniLink">公式X <Icon name="arrow" /></a>}
            {wiki?.url && <a href={wiki.url} target="_blank" rel="noopener noreferrer" className="miniLink">あらすじを Wikipedia で読む <Icon name="arrow" /></a>}
            <div className="work-genres">
              {d.genres.map(g => <Link key={g} href={"/search?genre=" + encodeURIComponent(g)}>#{genreJa(g)}</Link>)}
            </div>
          </div>
        </aside>
        <div className="work-people">
          {/* 声優 */}
          {d.cast.length > 0 && (
            <Collapsible title="声優">
              <ul className="space-y-2">
                {d.cast.map((c, i) => (
                  <li key={i} className="flex gap-3 text-base">
                    <span className="w-2/5 flex-none text-base text-ink-2">{c.character}</span>
                    <Link
                      href={`/search?person=${encodeURIComponent(c.actor)}`}
                      className="font-semibold text-amber-ink underline-offset-2 hover:underline"
                    >
                      {c.actor}
                    </Link>
                  </li>
                ))}
              </ul>
            </Collapsible>
          )}
          {/* スタッフ */}
          {d.staff.length > 0 && (
            <Collapsible title="スタッフ">
              <ul className="space-y-2">
                {d.staff.map((s, i) => (
                  <li key={i} className="flex gap-3 text-base">
                    <span className="w-28 flex-none text-base text-ink-2">{s.role}</span>
                    <span className="font-semibold text-ink">{s.name}</span>
                  </li>
                ))}
              </ul>
            </Collapsible>
          )}
          {/* シリーズ・関連作品（公開順の目安＋まとめて登録） */}
          {d.relations.length > 0 && (
            <Collapsible title="シリーズ・関連作品">
              <RelatedWorks id={d.id} fallback={d.relations} />
            </Collapsible>
          )}
        </div>
      </div>
      <AdSlot name="work" className="mt-6" />
    </main>
  );
}

// 検索エンジン向けの構造化データ。画面に出している内容だけを書く
function workJsonLd(d: AnimeDetail, altNames: string[], faq: Faq[], season: ReturnType<typeof servableSeason>) {
  const url = `${SITE}/work/${d.id}`;
  const alternateName = [...altNames, d.titleRomaji].filter((x, i, a) => x && x !== d.title && a.indexOf(x) === i);
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: "ホーム", item: SITE },
        ...(season ? [{ name: season.label, item: `${SITE}/streaming/${season.key}` }] : []),
        { name: d.title, item: url },
      ].map((x, i) => ({ "@type": "ListItem", position: i + 1, ...x })),
    },
    {
      "@context": "https://schema.org",
      "@type": d.type === "映画" ? "Movie" : "TVSeries",
      name: d.title,
      url,
      inLanguage: "ja",
      ...(alternateName.length ? { alternateName } : {}),
      ...(d.coverUrl ? { image: d.coverUrl } : {}),
      ...(d.genres.length ? { genre: d.genres.map(genreJa) } : {}),
      ...(d.type !== "映画" && d.episodes != null ? { numberOfEpisodes: d.episodes } : {}),
      ...(d.studios.length ? { productionCompany: d.studios.map((name) => ({ "@type": "Organization", name })) } : {}),
    },
    ...(faq.length >= 2
      ? [
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faq.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          },
        ]
      : []),
  ];
}
