// カレンダー登録の窓口（/cal/anime.ics?w=作品ID,作品ID…）。iPhone・Google カレンダーなどが定期的に読みに来る。
//
// 料金の注意（2026-12〜）：
// - Vercel の配信網に6時間保存する（s-maxage）。同じアドレスなら、読みに来る人が何人いても作り直すのは6時間に1回
// - 作るときに読むのは、30分使い回しの配信データ（lib/seasonStreamingServer.ts）と、リポジトリの放送予定だけ。Firestore の読み取りは増えない
// - 作品の数は60まで。画面側は番号順に並べたアドレスを使う（lib/calendarIcs.ts の calendarPath）ので、同じ組なら同じアドレスになる
import { buildIcs } from "@/lib/calendarIcs";
import { calendarWorks } from "@/lib/watchTableServer";

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("w") ?? "";
  const ids = [...new Set(raw.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 60);
  const want = new Set(ids);
  const works = ids.length ? (await calendarWorks()).filter((w) => want.has(w.id)) : [];
  return new Response(buildIcs(works, Date.now()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="animiru.ics"',
      "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
