// カレンダー登録の窓口（/cal/anime.ics?w=作品ID,作品ID…）。iPhone・Google カレンダーなどが定期的に読みに来る。
//
// 料金の注意（2026-12〜）：
// - Vercel の配信網に6時間保存する（s-maxage）。同じアドレスなら、読みに来る人が何人いても作り直すのは6時間に1回
// - 作るときに読むのは、30分使い回しの配信データ（lib/seasonStreamingServer.ts）と、リポジトリの放送予定だけ。Firestore の読み取りは増えない
// - 作品の数は60まで。画面側は番号順に並べたアドレスを使う（lib/calendarIcs.ts の calendarPath）ので、同じ組なら同じアドレスになる
// - 公式の開始日と枠がある作品は毎週分を作る。それ以外（放送中の作品など）は、番組表（しょぼいカレンダー、約1週間先まで）の
//   実際の放送だけを入れる。カレンダーが読み直すたびに次の週の分が入る（2026-12-04〜）
// - n=mylist / table でカレンダーの名前を変える（同じ名前のカレンダーが並んで見分けられなかったため）
import { buildIcs, CALENDAR_NAME, type CalEvent, type CalendarKind } from "@/lib/calendarIcs";
import { calendarWorks } from "@/lib/watchTableServer";
import { officialWork, programEvents } from "@/lib/calendarServer";
import { getTvProgramsServer } from "@/lib/tvServer";
import { fetchWorkBriefs } from "@/lib/anilist";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const raw = sp.get("w") ?? "";
  const kind = (sp.get("n") === "table" ? "table" : "mylist") as CalendarKind;
  const ids = [...new Set(raw.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 60);
  const all = ids.length ? await calendarWorks().catch(() => []) : [];
  const works = ids.map((id) => officialWork(all, id)).filter((w) => w != null);
  const rest = ids.filter((id) => !works.some((w) => w.id === id));
  const programs: CalEvent[] = [];
  if (rest.length) {
    const [progs, briefs] = await Promise.all([getTvProgramsServer(), fetchWorkBriefs(rest)]);
    const nowSec = Date.now() / 1000;
    for (const id of rest) {
      const title = briefs[id]?.title || all.find((w) => w.id === id)?.title;
      if (title) programs.push(...programEvents(id, title, progs, nowSec));
    }
  }
  return new Response(buildIcs(works, Date.now(), { name: CALENDAR_NAME[kind], programs }), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="animiru.ics"',
      "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
