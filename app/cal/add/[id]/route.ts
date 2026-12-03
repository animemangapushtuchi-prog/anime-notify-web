// 作品ページの「iPhone・Mac のカレンダーに追加」（/cal/add/作品番号）。
// 毎週の予定1つ（最終話まで、または公式の話数・12回）だけのファイルを返す。開くと、いつものカレンダーに追加できる（購読ではないので、カレンダーは増えない）。
// 料金：Vercel の配信網に6時間置く。作るときに読むのは AniList（作品名・話数）と、30分使い回しの番組表・配信データだけ
import { fetchAnimeDetail } from "@/lib/anilist";
import { buildWorkIcs } from "@/lib/calendarIcs";
import { workEvent } from "@/lib/calendarServer";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const n = Number(id);
  const d = Number.isInteger(n) && n > 0 ? await fetchAnimeDetail(n).catch(() => null) : null;
  const ev = d ? await workEvent(d.id, d.title, d.episodes ?? null) : null;
  if (!ev) return new Response("予定が見つかりませんでした", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  return new Response(buildWorkIcs(ev, Date.now()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="animiru-${d!.id}.ics"`,
      "Cache-Control": "public, max-age=1800, s-maxage=21600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
