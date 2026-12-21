import type { Metadata } from "next";
import Link from "@/components/Link";
import prices from "@/content/service-prices.json";
import { OG_IMAGE } from "@/lib/seo";
import { seasonInfo } from "@/lib/season";
import { SEASON_COLOR } from "@/lib/animeList";
import { makerSeason, makerWorks } from "@/lib/watchTableServer";
import type { Prices } from "@/lib/planner";
import PageHeader from "@/components/PageHeader";
import WatchTableMaker from "@/components/WatchTableMaker";

// 視聴表メーカー（2026-12〜）。季節の始まりに X で「今期なに見る」を載せる習慣に合わせ、
// 見たい作品を選ぶと曜日ごとの視聴表の画像を作る。画像はブラウザの中で描くので、サーバーの費用は増えない。
// データ：公式サイトで確かめた放送予定（content/upcoming）＋確認済みの配信データ（30分使い回し版）だけ
export const revalidate = 3600;

const PATH = "/streaming/shichohyo";
const MONTHLY: Prices = Object.fromEntries(Object.entries(prices as Record<string, { monthly: number }>).map(([k, v]) => [k, v.monthly]));
const SEASON_EN: Record<string, string> = { winter: "WINTER", spring: "SPRING", summer: "SUMMER", fall: "AUTUMN" };

export async function generateMetadata(): Promise<Metadata> {
  const info = seasonInfo(await makerSeason());
  const title = `${info.label} 視聴表メーカー｜今期なに見る？曜日別の視聴予定表を画像に｜アニミル！`;
  const description = `${info.label}の見たい作品を選ぶと、曜日ごとの視聴表の画像ができます。X に「#今期何見る」で投稿できます。放送の曜日・時刻は公式サイトで確認したもの。全部見るのにいちばん安いサブスクの組み合わせも計算します。`;
  return {
    title,
    description,
    alternates: { canonical: PATH },
    openGraph: { title, description, url: PATH, images: [OG_IMAGE] },
  };
}

export default async function ShichohyoPage() {
  const key = await makerSeason();
  const info = seasonInfo(key);
  const works = await makerWorks(key);
  const dated = works.filter((w) => w.day != null).length;
  const name = info.label.replace(/^\d+年/, "");

  return (
    <main data-screen="sheet" className="mx-auto max-w-2xl px-4 pb-6 lg:max-w-[900px] lg:px-8">
      <PageHeader
        crumbs={[{ href: "/", label: "ホーム" }, { href: `/streaming/${key}`, label: info.label }, { label: "視聴表メーカー" }]}
        title="視聴表メーカー"
        desc={
          <p>
            見たい作品を選ぶと、曜日ごとの視聴表の画像ができます。X に「#今期何見る」で投稿したり、保存して見逃し防止に使ったりできます。
            {works.length}作品のうち{dated}作品は、放送の曜日・時刻を公式サイトで確かめてあります（分からない作品は「曜日未定」）。
            全部見るのにいちばん安いサブスクの組み合わせも出ます。ログインは不要で、選んだ作品はどこにも保存しません。
          </p>
        }
      />

      <p className="sc-step">{info.label}から見たい作品を選び、曜日ごとの画像にできます。</p><WatchTableMaker
        seasonKey={key}
        seasonLabel={info.label}
        seasonName={name}
        seasonTag={`${info.year} ${SEASON_EN[info.season] ?? ""}`}
        seasonColor={SEASON_COLOR[info.season] ?? "#FFCA74"}
        works={works}
        prices={MONTHLY}
      />

      <section aria-labelledby="how-h" className="mt-10 rounded-3xl border border-line bg-panel p-5">
        <h2 id="how-h" className="text-[15px] font-black text-ink">視聴表について</h2>
        <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-ink-2">
          <li>曜日・時刻は、各作品の公式サイトで確かめたテレビ放送の枠です。テレビの枠が分からない作品は、確認済みのネット配信の曜日・時刻を使います（「（配信）」と表示）。</li>
          <li>「24:30」は深夜0時30分（翌日の0:30）のことです。放送局や地域によって時刻がずれることがあります。</li>
          <li>画像には作品の絵（表紙）を入れていません。公式の絵を投稿用の画像に載せることになるためです。</li>
          <li>いちばん安い組み合わせは、<Link href="/streaming/planner" className="text-amber-ink underline-offset-2 hover:underline">サブスク診断</Link>と同じ計算です（見放題の配信先と、公式で確かめた月額だけ）。</li>
        </ul>
      </section>

      <div className="mt-8 flex flex-wrap gap-2 text-xs font-bold">
        <Link href={`/streaming/${key}`} className="rounded-full border border-line bg-panel px-3.5 py-1.5 text-amber-ink transition hover:border-amber">
          {info.label}の一覧 ›
        </Link>
        <Link href="/streaming/weekly" className="rounded-full border border-line bg-panel px-3.5 py-1.5 text-amber-ink transition hover:border-amber">
          今週の放送・配信スケジュール ›
        </Link>
      </div>
    </main>
  );
}
