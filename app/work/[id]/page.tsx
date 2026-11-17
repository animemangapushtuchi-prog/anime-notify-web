import { cache } from "react";
import Link from "next/link";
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

// ISR：1時間ごとに再生成
export const revalidate = 3600;

const SITE = "https://www.animiru.com";
const CARD = "rounded-3xl border border-line bg-white p-5 lg:p-6";
const CARD_TITLE = "flex items-center gap-2 text-[15px] font-black text-ink";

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

  return (
    <main className="mx-auto max-w-5xl px-3 pb-6 sm:px-4 lg:px-8 xl:max-w-6xl 2xl:max-w-[1280px]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(workJsonLd(d, altNames, faq, season)).replace(/</g, "\\u003c") }}
      />
      <nav aria-label="パンくずリスト" className="px-1 pb-3 pt-3 text-[11px] text-ink-2">
        <ol className="flex flex-wrap items-center gap-1">
          <li><Link href="/" className="transition hover:text-amber-ink">ホーム</Link></li>
          {season && (
            <>
              <li aria-hidden="true" className="text-ink-2/60">/</li>
              <li><Link href={`/streaming/${season.key}`} className="transition hover:text-amber-ink">{season.label}</Link></li>
            </>
          )}
          <li aria-hidden="true" className="text-ink-2/60">/</li>
          <li aria-current="page" className="line-clamp-1 text-ink">{d.title}</li>
        </ol>
      </nav>

      {/* ヒーロー：表紙をぼかして夜空のように敷く。上段＝表紙＋基本情報、下段＝紹介文＋動画 */}
      <section className="relative isolate overflow-hidden rounded-[28px] bg-night text-white shadow-[0_30px_80px_-40px_rgba(21,17,42,0.9)]">
        {d.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.coverUrl} alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full scale-125 object-cover opacity-70 blur-3xl" />
        )}
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-night/20 via-night/70 to-night" />
        <div aria-hidden="true" className="starfield absolute inset-0 -z-10 opacity-60" />

        <div className="p-5 sm:p-8 lg:p-10">
          <div className="flex gap-5 sm:gap-8">
            {d.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={d.coverUrl}
                alt={d.title}
                className="h-44 w-[118px] flex-none rounded-2xl object-cover shadow-[0_20px_40px_-12px_rgba(0,0,0,0.7)] ring-1 ring-white/15 sm:h-64 sm:w-44"
              />
            )}
            <div className="min-w-0 self-end pb-1">
              <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="rounded-full bg-white/12 px-2.5 py-1 ring-1 ring-white/15">{d.type}</span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${d.status === "放送中" ? "bg-[#C0392B]" : "bg-white/12 ring-1 ring-white/15"}`}>
                  {d.status === "放送中" && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  {d.status}
                </span>
              </p>
              <h1 className="mt-3 text-[24px] font-black leading-[1.25] sm:text-[34px] lg:text-[42px]">{d.title}</h1>
              {d.titleRomaji && <p className="mt-1.5 text-xs text-white/60 sm:text-sm">{d.titleRomaji}</p>}
              {altNames.length > 0 && <p className="mt-1 text-xs text-white/70">別名：{altNames.join("、")}</p>}
              <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                {d.seasonLabel && (
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/60">Season</dt>
                    <dd className="font-bold">{d.seasonLabel}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/60">Episodes</dt>
                  <dd className="font-bold">{d.episodes != null ? <><span className="num">{d.episodes}</span>話</> : "未定"}</dd>
                </div>
                {d.score != null && (
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/60">Score</dt>
                    <dd className="num font-bold text-bell">★ {d.score}</dd>
                  </div>
                )}
                {d.sourceJa && (
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/60">Original</dt>
                    <dd className="font-bold">{d.sourceJa}</dd>
                  </div>
                )}
                {d.studios.length > 0 && (
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/60">Studio</dt>
                    <dd className="font-bold">{d.studios.join("、")}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          <div className={`mt-7 gap-8 ${d.trailerVideoId ? "md:grid md:grid-cols-[1fr_0.9fr]" : ""}`}>
            <div className="min-w-0">
              {/* あらすじの本文は載せない（2026-10-26）。Wikipedia・AniList の文章をそのまま載せると、
                  ほかのサイトと同じ文章になり「独自の情報が無いページ」と判断されやすいため（AdSense の審査で「有用性の低いコンテンツ」）。
                  作品の記事だと照合できたときだけ、Wikipedia の記事へのリンクを出す */}
              {wiki?.url && (
                <a
                  href={wiki.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-[12px] font-bold text-white/90 ring-1 ring-white/15 transition hover:bg-white/20"
                >
                  あらすじを Wikipedia で読む <span aria-hidden="true">↗</span>
                </a>
              )}
              {d.genres.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {d.genres.map((g) => (
                    <Link
                      key={g}
                      href={`/search?genre=${encodeURIComponent(g)}`}
                      className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold ring-1 ring-white/15 transition hover:bg-white/20"
                    >
                      #{genreJa(g)}
                    </Link>
                  ))}
                </div>
              )}
            </div>
            {d.trailerVideoId && (
              <div className="mt-6 md:mt-0">
                <Trailer videoId={d.trailerVideoId} thumb={d.trailerThumb} />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 登録ボタン */}
      <div className="mt-5">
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

      {/* 次回のテレビ放送（ネット配信チャンネルは除外） */}
      <NextBroadcast
        title={d.title}
        initialProg={nextProg}
        // 公式サイトで確かめた放送予定があるときは、AniList の予定（日付がずれていることがある）を出さない
        fallbackAt={plan ? null : (d.nextAiringAt ?? null)}
        fallbackEp={plan ? null : (d.nextEpisode ?? null)}
      />

      {/* ネット配信はテレビ放送と混ぜない。
          確認済みデータはサーバーで読んで渡す（HTMLに入る）。番組表(配信枠)の統合だけクライアント側で行う */}
      <section className={`${CARD} mt-4 border-[#F3D9A9] bg-amber-wash`}>
        <h2 className={CARD_TITLE}><span aria-hidden="true" className="h-4 w-1 rounded-full bg-amber" />ネット配信</h2>
        {confirmed.length > 0 && (
          <p className="mt-1 text-sm leading-relaxed text-[#1A1523]">
            「{d.title}」は、{orderServices(confirmed).map((c) => c.serviceName).join("・")}で{upcoming ? "配信予定です" : "配信されています"}。
            {checkedLabel && <span className="text-xs text-ink-2">（{checkedLabel}確認）</span>}
            {/* 定番作品は U-NEXT だけを照合している。そのサービスだけという意味に読まれないように書く */}
            {confirmed.length === 1 && !confirmed[0].isExclusive && (
              <span className="text-xs text-ink-2"> ほかのサービスでも配信されている場合があります。</span>
            )}
          </p>
        )}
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
      </section>

      {/* 2カラム（ワイド）／縦積み（狭幅）。放送が終わった作品にはテレビ放送の欄を出さない */}
      <div className={`mt-4 md:gap-4 ${showTv ? "md:grid md:grid-cols-2 md:items-start" : ""}`}>
        {/* 左列 */}
        {showTv && (
          <div className="mb-4 space-y-4 md:mb-0">
            {/* テレビ放送（地上波・BS・CS） */}
            <section className={CARD}>
              <h2 className={CARD_TITLE}><span aria-hidden="true" className="h-4 w-1 rounded-full bg-night-3" />テレビ放送<span className="text-xs font-bold text-ink-2">地上波・BS・CS</span></h2>
              {plan && slots.length === 0 ? (
                <p className="mt-2 text-sm leading-relaxed text-[#3A3342]">
                  {planLine(d.title, plan)}
                  <a href={plan.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-1 text-xs font-bold text-amber-ink underline-offset-2 hover:underline">公式サイト ↗</a>
                </p>
              ) : (
                <>
                  <BroadcastInfo slots={slots} />
                  <p className="mt-1 text-[10px] text-[#625B6E]">出典：しょぼいカレンダー</p>
                </>
              )}
            </section>
          </div>
        )}

        {/* 右列 */}
        <div className="space-y-4">
          {/* 公式リンク（X） */}
          {d.xHandle && (
            <section className={CARD}>
              <h2 className={CARD_TITLE}><span aria-hidden="true" className="h-4 w-1 rounded-full bg-ink" />公式リンク</h2>
              <a
                href={`https://x.com/${d.xHandle}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex items-center gap-3 py-1"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-black text-lg font-black text-white">
                  X
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-bold text-[#1A1523]">公式X（旧Twitter）</span>
                  <span className="block text-[11px] text-[#625B6E]">最新ポストを見る</span>
                </span>
                <span className="text-xs font-bold text-[#8A5518]">開く ›</span>
              </a>
            </section>
          )}

          {/* 声優 */}
          {d.cast.length > 0 && (
            <Collapsible title="声優">
              <ul className="space-y-2">
                {d.cast.map((c, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="w-40 flex-none text-xs text-[#625B6E]">{c.character}</span>
                    <Link
                      href={`/search?person=${encodeURIComponent(c.actor)}`}
                      className="font-semibold text-[#C2772A] underline-offset-2 hover:underline"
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
                    <span className="w-28 flex-none text-xs text-[#625B6E]">{s.role}</span>
                    <span className="font-semibold text-[#1A1523]">{s.name}</span>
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

      {/* よくある質問：確認済みのデータだけで作る。1問だけだと上の文と同じになるので2問以上のときに出す */}
      {faq.length >= 2 && (
        <section className={`${CARD} mt-4`}>
          <h2 className={CARD_TITLE}><span aria-hidden="true" className="h-4 w-1 rounded-full bg-amber" />よくある質問</h2>
          <dl className="mt-3 divide-y divide-line">
            {faq.map((f) => (
              <div key={f.q} className="py-3 first:pt-0 last:pb-0">
                <dt className="text-sm font-bold text-ink">{f.q}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-[#3A3342]">{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* 同じ季節のほかの作品へ。季節のページが無い古い作品は、人気アニメの早見表へ */}
      {confirmed.length > 0 && (
        <nav aria-label="関連ページ" className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
          {season ? (
            <>
              <Link href={`/streaming/${season.key}`} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-amber-ink transition hover:border-amber">
                {season.label}の配信一覧 ›
              </Link>
              {seasonServices.map((c) => (
                <Link key={c.serviceKey} href={`/streaming/${season.key}/${c.serviceKey}`} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-amber-ink transition hover:border-amber">
                  {c.serviceName}の{season.label} ›
                </Link>
              ))}
            </>
          ) : (
            <>
              <Link href="/streaming/library" className="rounded-full border border-line bg-white px-3.5 py-1.5 text-amber-ink transition hover:border-amber">
                人気アニメの配信早見表 ›
              </Link>
              {orderServices(confirmed).slice(0, 3).map((c) => (
                <Link key={c.serviceKey} href={`/streaming/library/${c.serviceKey}`} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-amber-ink transition hover:border-amber">
                  {c.serviceName}で見られる人気アニメ ›
                </Link>
              ))}
            </>
          )}
        </nav>
      )}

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
