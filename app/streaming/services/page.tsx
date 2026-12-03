import type { Metadata } from "next";
import Link from "next/link";
import prices from "@/content/service-prices.json";
import { OG_IMAGE } from "@/lib/seo";
import { getPublishedEntries, latestSeasonKeyWithData } from "@/lib/seasonStreamingServer";
import { CATALOG_KEY } from "@/lib/seasonStreaming";
import { seasonInfo } from "@/lib/season";
import { STREAM_SERVICES, serviceNameOf } from "@/lib/streaming";
import PageHeader from "@/components/PageHeader";

// 配信サービスから探す（2026-12 レイアウト改修で、上部メニュー「配信サービス」の行き先として追加）。
// 今期の作品数（確認済みの配信データ）・人気アニメの早見表の作品数・月額（公式で確かめた金額）を並べ、
// それぞれ既存のサービス別一覧（/streaming/{季節}/{サービス}・/streaming/library/{サービス}）へつなぐ
export const revalidate = 3600;

const TITLE = "配信サービスから探す｜今期アニメ・人気アニメの配信作品数と月額｜アニミル！";
const DESC =
  "U-NEXT・dアニメストア・ABEMA・Netflix・Prime Video など、配信サービスごとに今期アニメと人気アニメの配信作品を探せます。月額料金は各社の公式サイトで確かめた金額です。";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/streaming/services" },
  openGraph: { title: TITLE, description: DESC, url: "/streaming/services", images: [OG_IMAGE] },
};

type PriceInfo = { monthly: number; plan: string; url: string; checkedAt: string };
const PRICE = prices as Record<string, PriceInfo>;

export default async function ServicesPage() {
  const seasonKey = await latestSeasonKeyWithData().catch(() => "");
  const [entries, catalog] = await Promise.all([
    seasonKey ? getPublishedEntries(seasonKey).catch(() => []) : Promise.resolve([]),
    getPublishedEntries(CATALOG_KEY).catch(() => []),
  ]);
  const season = seasonInfo(seasonKey);
  const seasonCount = new Map<string, Set<number>>();
  for (const e of entries) {
    if (!seasonCount.has(e.serviceKey)) seasonCount.set(e.serviceKey, new Set());
    seasonCount.get(e.serviceKey)!.add(e.anilistId);
  }
  // 人気アニメの早見表（/streaming/library）と同じ数え方：定番作品の枠のうち、レンタル以外の行
  const libSets = new Map<string, Set<number>>();
  for (const e of catalog) {
    if (e.availability === "rental") continue;
    if (!libSets.has(e.serviceKey)) libSets.set(e.serviceKey, new Set());
    libSets.get(e.serviceKey)!.add(e.anilistId);
  }
  const libCount = new Map([...libSets].map(([k, v]) => [k, v.size]));
  const rows = STREAM_SERVICES.map((s) => ({
    key: s.key,
    name: serviceNameOf(s.key),
    season: seasonCount.get(s.key)?.size ?? 0,
    library: libCount.get(s.key) ?? 0,
    price: PRICE[s.key],
  }))
    .filter((r) => r.season > 0 || r.library > 0)
    .sort((a, b) => b.season - a.season || b.library - a.library);

  return (
    <main className="mx-auto max-w-[1440px] px-4 pb-10 sm:px-6 xl:px-[52px]">
      <PageHeader
        crumbs={[{ href: "/", label: "ホーム" }, { label: "配信サービス" }]}
        title="配信サービスから探す"
        desc={
          <p>
            作品数は、アニミル！が公式サイトや各配信サービスで確かめた配信データから数えています。月額は各社の公式サイトで確かめた金額です（契約前に公式サイトで確認してください）。
          </p>
        }
      />

      <ul className="mt-6 border-t border-line">
        {rows.map((r) => (
          <li key={r.key} className="grid gap-x-6 gap-y-2 border-b border-line-soft py-4 sm:grid-cols-[220px_1fr_auto] sm:items-center">
            <p className="text-[19px] font-bold text-ink">{r.name}</p>
            <p className="flex flex-wrap gap-2 text-[14px]">
              {r.season > 0 && (
                <Link href={`/streaming/${season.key}/${r.key}`} className="rounded border border-[#414d60] px-2.5 py-1 text-ink transition hover:border-bell">
                  {season.label} <span className="num font-bold">{r.season}</span>作品 ›
                </Link>
              )}
              {r.library > 0 && (
                <Link href={`/streaming/library/${r.key}`} className="rounded border border-[#414d60] px-2.5 py-1 text-ink transition hover:border-bell">
                  人気アニメ <span className="num font-bold">{r.library}</span>作品 ›
                </Link>
              )}
            </p>
            <p className="text-[13px] text-ink-2">
              {r.price ? (
                <>
                  月額 <span className="num text-[15px] font-bold text-ink">{r.price.monthly.toLocaleString()}</span>円（{r.price.plan}・
                  <a href={r.price.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
                    {r.price.checkedAt.replaceAll("-", "/")}確認
                  </a>
                  ）
                </>
              ) : (
                "月額は確認中"
              )}
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-wrap gap-2 text-sm font-bold">
        <Link href="/streaming/planner" className="rounded-md border border-line px-4 py-2 text-ink transition hover:border-bell">
          見たい作品からサブスク診断 ›
        </Link>
        <Link href="/streaming/library" className="rounded-md border border-line px-4 py-2 text-ink transition hover:border-bell">
          人気アニメの配信早見表 ›
        </Link>
      </div>
    </main>
  );
}
