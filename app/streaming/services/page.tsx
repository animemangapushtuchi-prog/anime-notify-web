import type { Metadata } from "next";
import Link from "@/components/Link";
import prices from "@/content/service-prices.json";
import { OG_IMAGE } from "@/lib/seo";
import { getPublishedEntries, latestSeasonKeyWithData } from "@/lib/seasonStreamingServer";
import { CATALOG_KEY } from "@/lib/seasonStreaming";
import { seasonInfo } from "@/lib/season";
import { STREAM_SERVICES, serviceNameOf } from "@/lib/streaming";
import PageHeader from "@/components/PageHeader";
import ServiceIcon, { serviceAccent } from "@/components/ServiceIcon";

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
  const seasonTotal = new Set(entries.map((e) => e.anilistId)).size;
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
    <main data-screen="services" className="mx-auto max-w-[1440px] px-4 pb-10 sm:px-6 xl:px-[52px]">
      <PageHeader
        crumbs={[{ href: "/", label: "ホーム" }, { label: "配信サービス" }]}
        title="配信サービスから探す"
        desc={
          <p>
            作品数は、アニミル！が公式サイトや各配信サービスで確かめた配信データから数えています。月額は各社の公式サイトで確かめた金額です（契約前に公式サイトで確認してください）。
          </p>
        }
      />

      {/* サービスごとのカード：上にサービスの色の帯、今期の作品数は大きな数字と棒グラフ（今期の確認済み作品のうち何作品か） */}
      <ul className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => {
          const c = serviceAccent(r.key);
          const pct = seasonTotal ? Math.round((r.season / seasonTotal) * 100) : 0;
          return (
            <li
              key={r.key}
              className="relative flex flex-col overflow-hidden rounded-xl border bg-panel p-5"
              style={{ borderColor: `${c}40`, backgroundImage: `radial-gradient(120% 90% at 100% 0%, ${c}26 0%, transparent 55%)` }}
            >
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${c}, ${c}00)` }} />
              <div className="flex items-center gap-3">
                <ServiceIcon name={r.key} size={40} />
                <h2 className="text-[20px] font-black leading-tight text-ink">{r.name}</h2>
              </div>

              {r.season > 0 ? (
                <Link href={`/streaming/${season.key}/${r.key}`} className="group mt-5 block rounded-lg">
                  <span className="text-[13px] text-ink-2">{season.label}</span>
                  <span className="mt-0.5 flex items-baseline gap-1.5">
                    <span className="num text-[40px] font-black leading-none" style={{ color: c }}>{r.season}</span>
                    <span className="text-[14px] text-ink-2">/ {seasonTotal}作品</span>
                    <span className="ml-auto text-[14px] font-bold text-ink group-hover:underline">一覧 ›</span>
                  </span>
                  <span aria-hidden="true" className="mt-2.5 block h-2 overflow-hidden rounded-full bg-[#2a3344]">
                    <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${c}99, ${c})`, boxShadow: `0 0 10px ${c}80` }} />
                  </span>
                </Link>
              ) : (
                <p className="mt-5 text-[13px] text-ink-2">{season.label}の配信は確認できていません</p>
              )}

              <div className="mt-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-t border-line-soft pt-4">
                {r.library > 0 ? (
                  <Link href={`/streaming/library/${r.key}`} className="text-[14px] text-ink hover:underline">
                    人気アニメ <span className="num font-bold">{r.library}</span>作品 ›
                  </Link>
                ) : (
                  <span />
                )}
                <p className="text-right text-[12px] text-ink-2">
                  {r.price ? (
                    <>
                      月額 <span className="num text-[18px] font-black text-ink">{r.price.monthly.toLocaleString()}</span>円
                      <span className="block">
                        {r.price.plan}・
                        <a href={r.price.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
                          {r.price.checkedAt.replaceAll("-", "/")}確認
                        </a>
                      </span>
                    </>
                  ) : (
                    "月額は確認中"
                  )}
                </p>
              </div>
            </li>
          );
        })}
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
