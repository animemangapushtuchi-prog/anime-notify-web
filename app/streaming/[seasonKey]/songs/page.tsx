import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { OG_IMAGE } from "@/lib/seo";
import { servableSeason } from "@/lib/season";
import { seasonSchedule, startLabel } from "@/lib/upcoming";
import { seasonSongs, songSeasonKeys, ROLE_LABEL, type Song, type SongRole } from "@/lib/songs";
import { Cover } from "@/components/AnimeList";

// 季節の主題歌一覧（OP・ED。2026-12-10）。曲名と歌手は各作品の公式サイトの文で確かめたものだけ（scripts/upcoming/songs-build.mjs）。
// 歌詞は載せない。放送予定（content/upcoming）がある作品で、まだ主題歌が発表されていないものは「未発表」に並べる
// 主題歌・放送予定は公開時に更新されるファイルだけを使う。
export function generateStaticParams() {
  return songSeasonKeys().filter(servableSeason).map((seasonKey) => ({ seasonKey }));
}

type Props = { params: Promise<{ seasonKey: string }> };

const ROLE_COLOR: Record<SongRole, string> = { op: "#FFCA74", ed: "#8C9CFF", theme: "#FF8FB8" };

function load(seasonKey: string) {
  const info = servableSeason(seasonKey);
  if (!info) return null;
  const data = seasonSongs(info.key);
  if (!data) return null;
  const schedule = seasonSchedule(info.key);
  const sched = new Map((schedule?.works ?? []).map((w) => [w.id, w]));
  const byWork = new Map<number, Song[]>();
  for (const s of data.songs) byWork.set(s.id, [...(byWork.get(s.id) ?? []), s]);
  const announced = data.works
    .filter((w) => byWork.has(w.id))
    .map((w) => ({ ...w, ...(sched.get(w.id) ? { title: sched.get(w.id)!.title || w.title, cover: sched.get(w.id)!.cover || w.cover } : {}), plan: sched.get(w.id) ?? null, songs: byWork.get(w.id)! }))
    // 放送開始日の順（月だけ・未定の作品は後ろ）
    .sort((a, b) => (a.plan?.start ?? "9999").padEnd(10, "9").localeCompare((b.plan?.start ?? "9999").padEnd(10, "9")) || a.id - b.id);
  const pending = (schedule?.works ?? [])
    .filter((w) => !byWork.has(w.id) && w.kind === "tv")
    .sort((a, b) => a.start.padEnd(10, "9").localeCompare(b.start.padEnd(10, "9")) || a.id - b.id);
  return { info, data, announced, pending };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { seasonKey } = await params;
  const d = load(seasonKey);
  if (!d) return { title: "主題歌一覧｜アニミル！" };
  const title = `${d.info.label} 主題歌一覧（OP・ED）｜曲名・歌手まとめ｜アニミル！`;
  const description = `${d.info.label}の主題歌（オープニング・エンディング）を、各作品の公式サイトで確かめて一覧にしました。発表済み${d.announced.length}作品・${d.data.songs.length}曲。放送開始日の順で、まだ発表されていない作品も分かります。`;
  const url = `/streaming/${d.info.key}/songs`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images: [OG_IMAGE] },
    ...(d.announced.length < 8 ? { robots: { index: false, follow: true } } : {}),
  };
}

function shortStart(start?: string): string {
  if (!start) return "";
  return startLabel(start).replace(/^\d+年/, "");
}

export default async function SongsPage({ params }: Props) {
  const { seasonKey } = await params;
  const d = load(seasonKey);
  if (!d) notFound();
  const { info, data, announced, pending } = d;
  const seasonUrl = `/streaming/${info.key}`;
  const checked = data.checkedAt.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, "$1年$2月$3日");

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-6">
      <nav aria-label="パンくずリスト" className="pt-5 text-[13px] text-ink-2">
        <ol className="flex flex-wrap items-center gap-1">
          <li><Link href="/" className="hover:text-ink hover:underline">ホーム</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href={seasonUrl} className="hover:text-ink hover:underline">{info.label}</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ink">主題歌一覧</li>
        </ol>
      </nav>

      <header className="mt-5 lg:mt-8">
        <p className="text-[13px] font-bold tracking-[0.12em] text-[#FF8FB8]">OPENING &amp; ENDING THEMES</p>
        <h1 className="font-display mt-2 text-[30px] leading-tight text-ink sm:text-[42px] lg:text-[54px]">
          {info.label}
          <span className="block text-[18px] sm:text-[24px] lg:text-[30px]">主題歌一覧（OP・ED）</span>
        </h1>
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2">
          <div className="flex items-baseline gap-1.5">
            <dt className="sr-only">発表済みの作品</dt>
            <dd className="num text-[40px] font-black leading-none text-bell lg:text-[52px]">{announced.length}</dd>
            <span className="text-[14px] font-bold text-ink">作品</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="sr-only">曲数</dt>
            <dd className="num text-[40px] font-black leading-none text-bell lg:text-[52px]">{data.songs.length}</dd>
            <span className="text-[14px] font-bold text-ink">曲が発表済み</span>
          </div>
          {pending.length > 0 && (
            <div className="flex items-baseline gap-1.5">
              <dt className="sr-only">未発表</dt>
              <dd className="num text-[40px] font-black leading-none text-ink-2 lg:text-[52px]">{pending.length}</dd>
              <span className="text-[14px] font-bold text-ink-2">作品は未発表</span>
            </div>
          )}
        </dl>
        <p className="mt-3 text-[12px] text-[#8f98ab]">各作品の公式サイトで確認（{checked}）。放送開始日の順</p>
      </header>

      <ol className="mt-8 grid gap-3 md:grid-cols-2">
        {announced.map((w) => (
          <li key={w.id} className="flex gap-3.5 rounded-2xl border border-line bg-panel p-3 sm:gap-4 sm:p-4">
            <Link href={`/work/${w.id}`} className="block w-[72px] flex-none sm:w-[88px]" aria-hidden="true" tabIndex={-1}>
              <Cover src={w.cover} className="rounded-lg!" />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/work/${w.id}`} className="text-[15.5px] font-black leading-snug text-ink hover:underline sm:text-[17px]">
                {w.title}
              </Link>
              {w.plan && (
                <p className="mt-0.5 text-[12px] text-[#8f98ab]">
                  {w.plan.kind === "movie" ? "劇場公開 " : ""}
                  {shortStart(w.plan.start)}
                  {w.plan.kind === "movie" ? "" : "〜"}
                  {w.plan.tv ? `　${w.plan.tv}` : ""}
                </p>
              )}
              <ul className="mt-2.5 space-y-2">
                {w.songs.map((s) => (
                  <li key={`${s.role}-${s.title}`} className="flex items-start gap-2.5">
                    <span
                      className="mt-0.5 inline-flex h-[22px] min-w-[44px] flex-none items-center justify-center rounded-md px-1.5 text-[11.5px] font-black"
                      style={{ background: `${ROLE_COLOR[s.role]}22`, color: ROLE_COLOR[s.role] }}
                    >
                      {ROLE_LABEL[s.role]}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold leading-snug text-ink">「{s.title}」</span>
                      <span className="block text-[13px] leading-snug text-ink-2">{s.artist}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <a
                href={w.songs[0].sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 inline-block text-[12px] text-[#8f98ab] underline-offset-2 hover:text-ink hover:underline"
              >
                出典：公式サイト ↗
              </a>
            </div>
          </li>
        ))}
      </ol>

      {pending.length > 0 && (
        <section aria-labelledby="pending-h" className="mt-12">
          <h2 id="pending-h" className="text-[20px] font-black text-ink sm:text-[24px]">まだ主題歌が発表されていない作品</h2>
          <p className="mt-1 text-[12.5px] text-[#8f98ab]">
            公式サイトに曲名と歌手の両方が載ったら追加します。発表は放送の少し前に増えます（{pending.length}作品）
          </p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {pending.map((w) => (
              <li key={w.id}>
                <Link
                  href={`/work/${w.id}`}
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3.5 py-1.5 text-[13px] text-ink transition hover:border-bell"
                >
                  <span className="max-w-[16em] truncate">{w.title}</span>
                  <span className="text-[11.5px] text-[#8f98ab]">{shortStart(w.start)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="about-h" className="mt-12 border-t border-line pt-6 text-[12.5px] leading-relaxed text-ink-2">
        <h2 id="about-h" className="text-[14px] font-bold text-ink">このページについて</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>曲名と歌手は、各作品の公式サイトに書かれているものだけを載せています。歌手だけが発表されて曲名が未発表のものは載せていません。</li>
          <li>歌詞は載せていません。曲を聴くときは、公式サイトや各配信サービスをご覧ください。</li>
          <li>続編は、この期の曲として発表されたものだけです（前の期の曲は含みません）。</li>
        </ul>
        <p className="mt-4">
          <Link href={seasonUrl} className="font-bold text-bell hover:underline">← {info.label}の一覧（放送日・配信）へ</Link>
        </p>
      </section>
    </main>
  );
}
