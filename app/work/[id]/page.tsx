import { cache } from "react";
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
  const checkedLabel = latestCheckedLabel(confirmed);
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
      confirmed,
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

  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-6 sm:px-6 xl:px-[52px]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(workJsonLd(d, altNames, faq, season)).replace(/</g, "\\u003c") }}
      />
      <nav aria-label="パンくずリスト" className="pb-4 pt-5 text-[13px] text-ink-2">
        <ol className="flex flex-wrap items-center gap-1">
          <li><Link href="/" className="transition hover:text-ink hover:underline">ホーム</Link></li>
          {season && (
            <>
              <li aria-hidden="true" className="text-ink-2/60">/</li>
              <li><Link href={`/streaming/${season.key}`} className="transition hover:text-ink hover:underline">{season.label}</Link></li>
            </>
          )}
          <li aria-hidden="true" className="text-ink-2/60">/</li>
          <li aria-current="page" className="line-clamp-1 text-ink">{d.title}</li>
        </ol>
      </nav>

      {/* 2026-12 レイアウト改修：縦表紙と作品名のすぐ近くに「どこで見られるか」、その直下に「通知を受け取る」、続けてよくある質問。
          スマホは「表紙｜作品名」の下に各節を縦に並べる。PC は表紙を左に固定し、右の列に各節を並べる */}
      <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-4 gap-y-6 sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-x-7 lg:grid-cols-[240px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-10">
        <div className="lg:sticky lg:top-6 lg:row-span-2 lg:self-start">
          <span className="block aspect-[5/7] overflow-hidden rounded-md bg-panel-2">
            {d.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.coverUrl} alt={d.title} className="h-full w-full object-cover object-[center_17%]" />
            ) : (
              <span className="flex h-full items-center justify-center text-[11px] text-ink-2">画像なし</span>
            )}
          </span>
        </div>

        <header className="min-w-0 self-center lg:self-start">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] tracking-[0.05em] text-period">
            {d.seasonLabel && <span>{d.seasonLabel}</span>}
            <span>{d.type}</span>
            <span className={d.status === "放送中" ? "font-bold text-[#FF9C9C]" : ""}>{d.status}</span>
          </p>
          <h1 className="mt-1.5 text-[22px] font-black leading-[1.3] [overflow-wrap:anywhere] sm:text-[32px] lg:text-[38px]">{d.title}</h1>
          {d.titleRomaji && <p className="mt-1 text-xs text-ink-2 sm:text-sm">{d.titleRomaji}</p>}
          {altNames.length > 0 && <p className="mt-1 text-xs text-ink-2">別名：{altNames.join("、")}</p>}
          <dl className="mt-3 hidden flex-wrap gap-x-6 gap-y-1 text-[14px] sm:flex">
            <div className="flex gap-2"><dt className="text-ink-2">話数</dt><dd>{d.episodes != null ? <><span className="num">{d.episodes}</span>話</> : "未定"}</dd></div>
            {d.sourceJa && <div className="flex gap-2"><dt className="text-ink-2">原作</dt><dd>{d.sourceJa}</dd></div>}
            {d.studios.length > 0 && <div className="flex gap-2"><dt className="text-ink-2">制作</dt><dd>{d.studios.join("、")}</dd></div>}
          </dl>
        </header>

        <div className="col-span-2 min-w-0 lg:col-span-1 lg:col-start-2">
          {/* どこで見られるか：ネット配信（開始日・毎週の配信時刻）とテレビ（局と放送時刻）を分けて出す */}
          <section aria-labelledby="where-h" className="border-t border-line pt-5">
            <h2 id="where-h" className="text-[21px] font-black text-ink">どこで見られるか</h2>
            <div className={`mt-3 gap-x-10 ${showTv ? "md:grid md:grid-cols-2" : ""}`}>
              <div className="min-w-0">
                <h3 className="text-[15px] font-bold text-period">ネット配信</h3>
                {confirmed.length > 0 && (
                  <p className="mt-1 text-sm leading-relaxed text-ink">
                    「{d.title}」は、{orderServices(confirmed).map((c) => c.serviceName).join("・")}で{upcoming ? "配信予定です" : "配信されています"}。
                    {checkedLabel && <span className="text-xs text-ink-2">（{checkedLabel}確認）</span>}
                    {/* 定番作品は U-NEXT だけを照合している。そのサービスだけという意味に読まれないように書く */}
                    {confirmed.length === 1 && !confirmed[0].isExclusive && (
                      <span className="text-xs text-ink-2"> ほかのサービスでも配信されている場合があります。</span>
                    )}
                  </p>
                )}
                {/* 確認済みデータはサーバーで読んで渡す（HTMLに入る）。番組表(配信枠)の統合だけクライアント側で行う */}
                <StreamingLinks
                  items={d.streaming.map((s) => ({ name: s.name, url: s.url }))}
                  title={d.title}
                  workId={d.id}
                  confirmed={confirmed}
                  seasonKey={seasonKeyFromLabel(d.seasonLabel) ?? undefined}
                  streamPrograms={streamProgs}
                  streamUpdatedAt={streamSched.updatedAt}
                />
                {/* 紹介リンク（PR）は、この作品で確認済みのサービスだけ。content/ads.json に登録が無ければ何も出ない */}
                <AffiliateLinks serviceKeys={confirmed.map((c) => c.serviceKey)} className="mt-3" />
              </div>
              {/* 放送が終わった作品にはテレビ放送の欄を出さない */}
              {showTv && (
                <div className="mt-6 min-w-0 md:mt-0">
                  <h3 className="text-[15px] font-bold text-period">テレビ放送<span className="ml-2 text-xs font-normal text-ink-2">地上波・BS・CS</span></h3>
                  {/* 次回のテレビ放送（ネット配信チャンネルは除外） */}
                  <NextBroadcast
                    title={d.title}
                    initialProg={nextProg}
                    // 公式サイトで確かめた放送予定があるときは、AniList の予定（日付がずれていることがある）を出さない
                    fallbackAt={plan ? null : (d.nextAiringAt ?? null)}
                    fallbackEp={plan ? null : (d.nextEpisode ?? null)}
                  />
                  {plan && slots.length === 0 ? (
                    <p className="mt-2 text-sm leading-relaxed text-ink">
                      {planLine(d.title, plan)}
                      <a href={plan.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-1 text-xs font-bold text-amber-ink underline-offset-2 hover:underline">公式サイト ↗</a>
                    </p>
                  ) : (
                    <>
                      <BroadcastInfo slots={slots} />
                      <p className="mt-1 text-[10px] text-ink-2">出典：しょぼいカレンダー</p>
                    </>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 主題歌（公式サイトで曲名と歌手を確かめたものだけ。2026-12-10） */}
          {(() => {
            const sw = songsOfWork(d.id);
            if (!sw) return null;
            return (
              <section aria-labelledby="songs-h" className="mt-6 border-t border-line pt-5">
                <h2 id="songs-h" className="text-[21px] font-black text-ink">主題歌</h2>
                <ul className="mt-3 space-y-2">
                  {sw.songs.map((s) => (
                    <li key={`${s.role}-${s.title}`} className="text-[15px] leading-snug text-ink">
                      <span className="mr-2 text-[12.5px] font-bold text-[#FF8FB8]">{ROLE_LONG[s.role]}</span>
                      <span className="font-bold">「{s.title}」</span>
                      <span className="ml-1.5 text-[13.5px] text-ink-2">{s.artist}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[12px] text-ink-2">
                  <a href={sw.songs[0].sourceUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">出典：公式サイト ↗</a>
                  <Link href={`/streaming/${sw.season}/songs`} className="ml-3 font-bold text-bell hover:underline">ほかの作品の主題歌 ›</Link>
                </p>
              </section>
            );
          })()}

          {/* 通知を受け取る */}
          <section aria-labelledby="notify-h" className="mt-6 border-t border-line pt-5">
            <h2 id="notify-h" className="text-[21px] font-black text-ink">通知を受け取る</h2>
            <p className="mt-1 text-sm text-ink-2">この作品の新しい話をお知らせします（放送日・配信サービスに入った日）。</p>
            <div className="mt-3">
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
            </div>
            {calEv && (
              <div className="mt-4 max-w-2xl rounded-2xl border border-line bg-panel p-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <p className="min-w-0 flex-1 basis-64 text-[13px] leading-relaxed text-ink-2">{calNote(calEv)}</p>
                  <CalButton
                    variant="labeled"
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
                </div>
                <p className="mt-2 text-[11.5px] leading-relaxed text-ink-2">
                  {calEv.source === "syobocal"
                    ? "日時はしょぼいカレンダーの番組表（全局のうち最初の放送）から。休止・特番・放送局による違いは反映されません。"
                    : calEv.guessedCount
                      ? `日時は公式サイトで確かめた枠です。話数がまだ発表されていないので、${calEv.count}回分（1クール）入れます。`
                      : "日時は公式サイトで確かめた枠です。休止・特番・放送局による違いは反映されません。"}
                </p>
                <CalendarChooser />
              </div>
            )}
            {mock && (
            <GuestOnly>
              <SampleFrame className="mt-5 max-w-md" caption="登録すると、こんな通知が届きます（スマホ・パソコンのブラウザ）">
                <NotifyMock title={mock.title} body={mock.body} />
              </SampleFrame>
            </GuestOnly>
            )}
          </section>

          {/* よくある質問：確認済みのデータだけで作る。1問だけだと上の文と同じになるので2問以上のときに出す */}
          {faq.length >= 2 && (
            <section aria-labelledby="faq-h" className="mt-6 border-t border-line pt-5">
              <h2 id="faq-h" className="text-[21px] font-black text-ink">よくある質問</h2>
              <dl className="mt-2 divide-y divide-line-soft">
                {faq.map((f) => (
                  <div key={f.q} className="py-3">
                    <dt className="text-[15px] font-bold text-ink">{f.q}</dt>
                    <dd className="mt-1 text-sm leading-relaxed text-ink-2">{f.a}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* 作品について：あらすじへのリンク・ジャンル・PV・公式X・声優・スタッフ・シリーズ */}
          <section aria-labelledby="about-h" className="mt-6 border-t border-line pt-5">
            <h2 id="about-h" className="text-[21px] font-black text-ink">作品について</h2>
            <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[14px] sm:hidden">
              <div className="flex gap-2"><dt className="text-ink-2">話数</dt><dd>{d.episodes != null ? <><span className="num">{d.episodes}</span>話</> : "未定"}</dd></div>
              {d.sourceJa && <div className="flex gap-2"><dt className="text-ink-2">原作</dt><dd>{d.sourceJa}</dd></div>}
              {d.studios.length > 0 && <div className="flex gap-2"><dt className="text-ink-2">制作</dt><dd>{d.studios.join("、")}</dd></div>}
            </dl>
            <div className={`mt-3 gap-8 ${d.trailerVideoId ? "md:grid md:grid-cols-[1fr_0.9fr]" : ""}`}>
              <div className="min-w-0">
                {/* あらすじの本文は載せない（2026-10-26）。Wikipedia・AniList の文章をそのまま載せると、
                    ほかのサイトと同じ文章になり「独自の情報が無いページ」と判断されやすいため（AdSense の審査で「有用性の低いコンテンツ」）。
                    作品の記事だと照合できたときだけ、Wikipedia の記事へのリンクを出す */}
                {wiki?.url && (
                  <a
                    href={wiki.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded border border-[#414d60] px-3 py-1.5 text-[13px] font-bold text-ink transition hover:border-bell"
                  >
                    あらすじを Wikipedia で読む <span aria-hidden="true">↗</span>
                  </a>
                )}
                {d.genres.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {d.genres.map((g) => (
                      <Link
                        key={g}
                        href={`/search?genre=${encodeURIComponent(g)}`}
                        className="rounded border border-[#414d60] px-2.5 py-1 text-[12px] text-[#e0e5ed] transition hover:border-bell"
                      >
                        #{genreJa(g)}
                      </Link>
                    ))}
                  </div>
                )}
                {d.xHandle && (
                  <a href={`https://x.com/${d.xHandle}`} target="_blank" rel="noopener noreferrer" className="mt-4 flex items-center gap-3 py-1">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-black text-lg font-black text-white ring-1 ring-line">X</span>
                    <span className="flex-1">
                      <span className="block text-sm font-bold text-ink">公式X（旧Twitter）</span>
                      <span className="block text-[11px] text-ink-2">最新ポストを見る</span>
                    </span>
                    <span className="text-xs font-bold text-amber-ink">開く ›</span>
                  </a>
                )}
              </div>
              {d.trailerVideoId && (
                <div className="mt-6 md:mt-0">
                  <Trailer videoId={d.trailerVideoId} thumb={d.trailerThumb} />
                </div>
              )}
            </div>
            <div className="mt-5 space-y-3">
              {/* 声優 */}
              {d.cast.length > 0 && (
                <Collapsible title="声優">
                  <ul className="space-y-2">
                    {d.cast.map((c, i) => (
                      <li key={i} className="flex gap-3 text-sm">
                        <span className="w-40 flex-none text-xs text-ink-2">{c.character}</span>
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
                      <li key={i} className="flex gap-3 text-sm">
                        <span className="w-28 flex-none text-xs text-ink-2">{s.role}</span>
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
          </section>

          {/* 同じ季節のほかの作品へ。季節のページが無い古い作品は、人気アニメの早見表へ */}
          {confirmed.length > 0 && (
            <nav aria-label="関連ページ" className="mt-6 flex flex-wrap gap-2 text-[13px] font-bold">
              {season ? (
                <>
                  <Link href={`/streaming/${season.key}`} className="rounded border border-[#414d60] px-3 py-1.5 text-ink transition hover:border-bell">
                    {season.label}の配信一覧 ›
                  </Link>
                  {seasonServices.map((c) => (
                    <Link key={c.serviceKey} href={`/streaming/${season.key}/${c.serviceKey}`} className="rounded border border-[#414d60] px-3 py-1.5 text-ink transition hover:border-bell">
                      {c.serviceName}の{season.label} ›
                    </Link>
                  ))}
                </>
              ) : (
                <>
                  <Link href="/streaming/library" className="rounded border border-[#414d60] px-3 py-1.5 text-ink transition hover:border-bell">
                    人気アニメの配信早見表 ›
                  </Link>
                  {orderServices(confirmed).slice(0, 3).map((c) => (
                    <Link key={c.serviceKey} href={`/streaming/library/${c.serviceKey}`} className="rounded border border-[#414d60] px-3 py-1.5 text-ink transition hover:border-bell">
                      {c.serviceName}で見られる人気アニメ ›
                    </Link>
                  ))}
                </>
              )}
            </nav>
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
