import { cache } from "react";
import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/seo";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { adjacentSeasonKey, currentSeasonKey, servableSeason } from "@/lib/season";
import { STREAM_SERVICES, serviceNameOf } from "@/lib/streaming";
import { getPublishedEntries, getSeasonMeta } from "@/lib/seasonStreamingServer";
import { seasonSchedule, upcomingSeason } from "@/lib/upcoming";
import { latestCheckedLabel } from "@/lib/workMeta";
import prices from "@/content/service-prices.json";
import PrimeWinter from "@/components/winter/PrimeWinter";
import { primeCards } from "@/components/winter/primeSchedule";
import AnimeList from "@/components/AnimeList";
import { getSeasonWorks } from "@/lib/animeListServer";
import Mascot from "@/components/Mascot";
import PageHeader from "@/components/PageHeader";
import ServiceIcon from "@/components/ServiceIcon";
import UpcomingStarts from "@/components/UpcomingStarts";
import AdSlot from "@/components/AdSlot";
import AffiliateLinks from "@/components/AffiliateLinks";

// 全件を事前生成せず、最初のアクセスで公開ページを作り、番組表・配信情報と同じ30分で再検証する。
export function generateStaticParams() {
  return [];
}
export const revalidate = 1800;

type Props = { params: Promise<{ seasonKey: string; serviceKey: string }> };

const isKnownService = (k: string) => STREAM_SERVICES.some((s) => s.key === k);
const PRICE = prices as Record<string, { monthly: number; plan: string; url: string; checkedAt: string } | undefined>;

// generateMetadata と本体で二重に読まないようにまとめる
const loadEntries = cache((key: string) => getPublishedEntries(key));

function showPrimeSchedule(seasonKey: string, serviceKey: string, count: number) {
  return serviceKey === "prime-video" && count > 0 && !!upcomingSeason(seasonKey);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { seasonKey, serviceKey } = await params;
  const info = servableSeason(seasonKey);
  if (!info || !isKnownService(serviceKey)) return { title: "今期アニメ配信一覧｜アニミル！" };
  const name = serviceNameOf(serviceKey);
  // そのサービスの確認済みデータが1件も無いときは、中身が空のページになるので
  // 検索結果には出さない（データを公開すれば自動で戻る）。
  const all = await loadEntries(info.key).catch(() => []);
  const count = all.filter((e) => e.serviceKey === serviceKey).length;
  const primeSchedule = showPrimeSchedule(info.key, serviceKey, count);
  const title = primeSchedule
    ? `${info.label}｜アマプラ配信予定${count}作品・開始日と曜日一覧｜アニミル！`
    : `${info.label} ${name}で配信されるアニメ一覧${count > 0 ? `（${count}作品）` : ""}｜アニミル！`;
  const price = PRICE[serviceKey];
  const description = primeSchedule
    ? `${info.label}のうち、Amazon Prime Video（アマプラ）で配信予定の${count}作品を掲載。配信開始日と更新曜日、プライム会員特典・レンタルの区別を、公式発表で確認できた範囲で紹介します。`
    : `${info.label}に${name}で配信される${count > 0 ? `${count}作品` : "アニメ"}の一覧。開始日・更新曜日・見放題/無料などを掲載。${price ? `${name}の月額は${price.monthly.toLocaleString()}円（${price.plan}）。` : ""}`;
  return {
    title,
    description,
    alternates: { canonical: `/streaming/${info.key}/${serviceKey}` },
    openGraph: { title, description, url: `/streaming/${info.key}/${serviceKey}`, images: [OG_IMAGE] },
    // 作品がほとんど無いページ（このサービスで3作品未満、または季節全体で15作品未満）も検索に出さない
    ...(count < 3 || new Set(all.map((e) => e.anilistId)).size < 15 ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ServiceStreamingPage({ params }: Props) {
  const { seasonKey, serviceKey } = await params;
  const info = servableSeason(seasonKey);
  if (!info || !isKnownService(serviceKey)) notFound();

  const name = serviceNameOf(serviceKey);
  const [all, meta] = await Promise.all([
    loadEntries(info.key),
    getSeasonMeta(info.key),
  ]);
  const entries = all.filter((e) => e.serviceKey === serviceKey);
  const primeSchedule = showPrimeSchedule(info.key, serviceKey, entries.length);
  const checked = primeSchedule || (info.key === "2027-winter" && serviceKey === "prime-video")
    ? latestCheckedLabel(entries) : null;

  if (info.key === "2027-winter" && serviceKey === "prime-video" && entries.length) {
    const cards = primeCards(entries, seasonSchedule(info.key)?.works ?? []);
    return (
      <main className="mx-auto w-[94%] max-w-[1216px] pb-6 max-[700px]:w-[calc(100%-32px)] max-[360px]:w-[calc(100%-20px)]">
        <PrimeWinter cards={cards} label={info.label} />
        <div className="mt-6 text-[15px] leading-relaxed text-ink-2">
          {checked && <p>配信情報の確認日　{checked}</p>}
          <p>出典　各作品の公式発表・Prime Video・AniList</p>
          <Link href="/streaming/planner" className="inline-flex min-h-11 items-center font-bold text-amber-ink">
            見たい作品からサブスク診断 ›
          </Link>
        </div>
        <AffiliateLinks serviceKeys={[serviceKey]} className="mt-8" />
        <AdSlot name="streaming" className="mt-8" />
      </main>
    );
  }

  const current = currentSeasonKey();
  const recent = info.key === current || info.key === adjacentSeasonKey(current, 1);
  const labels = {
    included: recent ? (serviceKey === "prime-video" ? "プライム会員特典" : "会員なら追加料金なし") : "見放題",
    free: "無料", rental: "レンタル", channel: "追加チャンネル", unknown: "料金未確認",
  };
  const breakdown = Object.entries(labels).flatMap(([key, label]) => {
    const count = entries.filter((e) => e.availability === key).length;
    return count ? [{ key, label, count }] : [];
  });
  const price = PRICE[serviceKey];
  const ids = new Set(entries.map((e) => e.anilistId));
  const serviceWorks = entries.length ? (await getSeasonWorks(info.key, all)).filter((w) => ids.has(w.id)) : [];

  return (
    <main className="mx-auto max-w-2xl px-4 pb-6 lg:max-w-[1400px] lg:px-8">
      <PageHeader
        crumbs={[
          { href: "/streaming", label: "今期配信" },
          { href: `/streaming/${info.key}`, label: info.label },
          { label: name },
        ]}
        eyebrow={info.label}
        title={
          <span className="flex items-center gap-3">
            <ServiceIcon name={name} size={40} />
            {primeSchedule ? (
              <span>
                <span className="block text-sm font-bold text-ink-2">{info.label}｜Prime Video</span>
                アマプラ配信予定
                <span className="block text-lg sm:inline sm:ml-2">開始日と曜日一覧</span>
              </span>
            ) : <span>{name}で配信される{info.label}一覧</span>}
          </span>
        }
        desc={primeSchedule ? null : (
          <>
            {price && (
              <p className="mt-1">
                月額 <strong className="text-ink">{price.monthly.toLocaleString()}円</strong>（{price.plan}。
                <a href={price.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{price.checkedAt.replaceAll("-", "/")}確認</a>）
              </p>
            )}
            <p className="mt-1 text-xs">確認済みの情報を掲載しています。配信状況は変更される場合があります。</p>
          </>
        )}
      >
        {primeSchedule && (
          <p className="mt-3 text-sm text-ink-2">
            {checked ? <>配信情報の最終確認日 <strong className="whitespace-nowrap text-ink">{checked}</strong></> : "公式発表で確認できた配信情報を掲載しています。"}
          </p>
        )}
        {entries.length > 0 && (
          <section aria-label="料金の内訳" className="mt-4 rounded-2xl border border-line bg-panel px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <h2 className="text-sm font-bold text-ink">全<span className="num mx-1 text-xl">{entries.length}</span>作品</h2>
              <dl className="grid w-full gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:gap-x-6">
                {breakdown.map(({ key, label, count }) => (
                  <div key={key} className="flex items-center justify-between gap-2 text-sm">
                    <dt className={key === "included" || key === "free" ? "text-[#8FD6A8]" : key === "unknown" ? "text-ink-2" : "text-amber-ink"}>{label}</dt>
                    <dd className="num font-bold text-ink">{count}作品</dd>
                  </div>
                ))}
              </dl>
            </div>
            {serviceKey === "prime-video" && (
              <p className="mt-3 border-t border-line pt-2 text-xs leading-relaxed text-ink-2">
                {primeSchedule && price && (
                  <span data-nosnippet="" className="mb-1 block">
                    {price.plan} <strong className="text-ink">{price.monthly.toLocaleString()}円</strong>
                    <a href={price.url} target="_blank" rel="noopener noreferrer" className="ml-2 inline-block underline underline-offset-2">
                      料金確認日 {price.checkedAt.replaceAll("-", "/")}
                    </a>
                  </span>
                )}
                {recent ? "プライム会員特典は追加料金なしで視聴できます。" : "見放題はプライム会員なら追加料金なしで視聴できます。"}
                料金が未確認の作品は、視聴前にPrime Videoでご確認ください。
              </p>
            )}
          </section>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href={`/streaming/${info.key}`}
            className="inline-flex rounded-full border border-line bg-panel px-3.5 py-1.5 text-xs font-bold text-amber-ink transition hover:border-amber"
          >
            ← {info.label} の全サービス一覧へ
          </Link>
          <Link
            href="/streaming/planner"
            className="inline-flex rounded-full border border-line bg-panel px-3.5 py-1.5 text-xs font-bold text-amber-ink transition hover:border-amber"
          >
            見たい作品からサブスク診断 ›
          </Link>
        </div>
      </PageHeader>

      <UpcomingStarts entries={entries} showService={false} />

      {entries.length === 0 ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-3xl border border-line bg-panel p-10 text-center text-sm text-ink-2">
          <Mascot pose="worried" h={110} />
          <p>現在、{name}で確認できている作品はありません。</p>
        </div>
      ) : (
        // 行にはその作品の全サービスを出し、このサービスを先頭にする（作品はこのサービスがあるものだけ）
        <AnimeList works={serviceWorks} lockedService={serviceKey} dayFilter showWeekly />
      )}

      {/* このサービスの紹介リンク（PR）。content/ads.json に登録が無ければ何も出ない */}
      {entries.length > 0 && <AffiliateLinks serviceKeys={[serviceKey]} className="mt-8" />}
      <AdSlot name="streaming" className="mt-8" />

      <p className="mt-8 text-[11px] text-ink-2">
        出典：各作品の公式サイト・{name}公式・AniList
        {!primeSchedule && meta?.lastPublishedAt ? `（最終確認日 ${jstDate(meta.lastPublishedAt)}）` : ""}
      </p>
    </main>
  );
}

function jstDate(sec: number): string {
  const d = new Date(sec * 1000 + 9 * 3600 * 1000);
  return `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}
