// 「iPhone・Mac のカレンダーに追加」（/cal/add/作品番号 または /cal/add/番号,番号,…）。
// 作品ごとに毎週の予定1つ（最終話まで、または公式の話数・12回）のファイルを返す。開くと、いつものカレンダーに追加できる（購読ではないので、カレンダーは増えない）。
// まとめて選んだときは複数の作品が1つのファイルに入る（iPhone では「すべてを追加」）。30作品まで
// 料金：Vercel の配信網に6時間置く。作るときに読むのは AniList（作品名・話数）と、30分使い回しの番組表・配信データだけ
import { fetchEpisodes, fetchWorkBriefs } from "@/lib/anilist";
import { buildWorkIcs } from "@/lib/calendarIcs";
import { workEvents } from "@/lib/calendarServer";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const ids = [...new Set(decodeURIComponent(id).split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 30);
  const [briefs, eps] = ids.length ? await Promise.all([fetchWorkBriefs(ids), fetchEpisodes(ids)]) : [{}, {}];
  const list = ids.flatMap((n) => {
    const b = (briefs as Awaited<ReturnType<typeof fetchWorkBriefs>>)[n];
    return b?.title ? [{ id: n, title: b.title, episodes: (eps as Record<number, number | null>)[n] ?? null }] : [];
  });
  const map = list.length ? await workEvents(list) : new Map();
  const evs = ids.map((n) => map.get(n)).filter((e) => e != null);
  if (!evs.length) return new Response("予定が見つかりませんでした", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  return new Response(buildWorkIcs(evs, Date.now()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="animiru-${ids.length === 1 ? ids[0] : "anime"}.ics"`,
      "Cache-Control": "public, max-age=1800, s-maxage=21600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
