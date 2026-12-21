import type { Metadata } from "next";
import Link from "@/components/Link";
import { OG_IMAGE } from "@/lib/seo";
import { getArchiveWorks } from "@/lib/animeListServer";
import AnimeList from "@/components/AnimeList";
import PageHeader from "@/components/PageHeader";

// 過去のアニメ一覧（2026-12 レイアウト改修で追加）。
// 中身は、いま今期として出している季節より前の季節の確認済み配信データと、定番作品の枠（catalog）。
// 放送年・季節で絞り込み、放送開始の新しい順・古い順・作品名順に並べ替えられる（components/AnimeList.tsx）。
// 過去の作品の配信データはあまり変わらないので、作り直しは1日1回（Firestore の読み取りを増やさない）
export const revalidate = 86400;

const TITLE = "過去のアニメ一覧｜放送年・季節から配信サービスを探す｜アニミル！";
const DESC =
  "過去に放送されたアニメを、放送年と季節で絞り込んで、どの配信サービスで見られるかを確認できます。配信先はアニミル！が公式サイト・各配信サービスで確かめた情報だけを掲載しています。";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/streaming/archive" },
  openGraph: { title: TITLE, description: DESC, url: "/streaming/archive", images: [OG_IMAGE] },
};

export default async function ArchivePage() {
  const works = await getArchiveWorks().catch(() => []);
  return (
    <main data-screen="archive" className="mx-auto max-w-[1440px] px-4 pb-10 sm:px-6 xl:px-[52px]">
      <PageHeader
        crumbs={[{ href: "/", label: "ホーム" }, { label: "過去のアニメ" }]}
        title="過去のアニメ一覧"
        desc={
          <p>
            放送年と季節で絞り込めます。配信先は、アニミル！が各作品の公式サイトや配信サービスで確かめた情報だけを載せています
            （調べたサービスにだけ載せているので、ほかのサービスでも配信されている場合があります）。
          </p>
        }
      />
      {works.length === 0 ? (
        <p className="mt-8 text-sm text-ink-2">一覧を読み込めませんでした。時間をおいて開き直してください。</p>
      ) : (
        <AnimeList works={works} yearSeason serviceFilter />
      )}
      <p className="mt-8 text-[12px] text-ink-2">
        出典：各作品の公式サイト・各配信サービス公式・AniList（放送開始日）。今期の作品は
        <Link href="/streaming" className="underline underline-offset-2 hover:text-ink">今期のアニメ</Link>へ。
      </p>
    </main>
  );
}
