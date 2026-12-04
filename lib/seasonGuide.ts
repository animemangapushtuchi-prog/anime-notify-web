// 来期の「いつから？」「放送順」をデータから作る（content/upcoming の放送予定だけを使う。画面に依存しない計算）。
// Google の検索候補（2026-12-04 確認）：「冬アニメ いつから」「冬アニメ 2027 放送順」「冬アニメ 2027 一覧」「注目」「ランキング」
// 書くのは公式サイトで確かめた日付・放送局と、その数だけ。作品の良し悪しは書かない

export type GuideWork = { id: number; title: string; kind: "tv" | "movie"; start: string; slot: string; tv: string };

export type SeasonGuide = {
  tvCount: number;
  movieCount: number;
  datedCount: number; // テレビで日付まで分かっている作品
  byDate: { date: string; label: string; works: GuideWork[] }[]; // 放送順（テレビ・日付あり）
  monthOnly: GuideWork[]; // 「1月」とだけ発表されたテレビ
  movies: GuideWork[];
  first: { label: string; works: GuideWork[] } | null;
  peak: { label: string; count: number } | null; // いちばん多くの作品が始まる日
  busiestWeek: { from: string; to: string; count: number } | null; // いちばん多くの作品が始まる7日間（月曜から）
};

const WD = ["日", "月", "火", "水", "木", "金", "土"];
// "2027-01-10" → 「2027年1月10日（日）」（lib/upcomingDates.ts の startLabel と同じ。テストから読めるよう、ほかのファイルを読まない）
function startLabel(start: string): string {
  const [y, m, d] = start.split("-").map(Number);
  if (!d) return `${y}年${m}月`;
  return `${y}年${m}月${d}日（${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`;
}
// "2027-01-10" → 「1/10（日）」
export function shortDate(start: string): string {
  const [y, m, d] = start.split("-").map(Number);
  return `${m}/${d}（${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`;
}

export function seasonGuide(works: GuideWork[]): SeasonGuide {
  const tv = works.filter((w) => w.kind === "tv");
  const movies = works.filter((w) => w.kind === "movie");
  const dated = tv.filter((w) => /^\d{4}-\d{2}-\d{2}$/.test(w.start)).sort((a, b) => a.start.localeCompare(b.start) || slotMin(a.slot) - slotMin(b.slot));
  const monthOnly = tv.filter((w) => !/^\d{4}-\d{2}-\d{2}$/.test(w.start));
  const map = new Map<string, GuideWork[]>();
  for (const w of dated) map.set(w.start, [...(map.get(w.start) ?? []), w]);
  const byDate = [...map].map(([date, ws]) => ({ date, label: shortDate(date), works: ws }));
  const peakDay = byDate.reduce<(typeof byDate)[number] | null>((best, d) => (!best || d.works.length > best.works.length ? d : best), null);

  // 月曜始まりの週ごとに数える
  const weeks = new Map<string, number>();
  for (const w of dated) {
    const [y, m, d] = w.start.split("-").map(Number);
    const t = Date.UTC(y, m - 1, d);
    const mon = t - ((new Date(t).getUTCDay() + 6) % 7) * 86400000;
    const k = new Date(mon).toISOString().slice(0, 10);
    weeks.set(k, (weeks.get(k) ?? 0) + 1);
  }
  let busiest: SeasonGuide["busiestWeek"] = null;
  for (const [k, n] of weeks) {
    if (!busiest || n > busiest.count) {
      const to = new Date(Date.parse(k) + 6 * 86400000).toISOString().slice(0, 10);
      busiest = { from: k, to, count: n };
    }
  }

  return {
    tvCount: tv.length,
    movieCount: movies.length,
    datedCount: dated.length,
    byDate,
    monthOnly,
    movies,
    first: byDate[0] ? { label: startLabel(byDate[0].date), works: byDate[0].works } : null,
    peak: peakDay && peakDay.works.length > 1 ? { label: startLabel(peakDay.date), count: peakDay.works.length } : null,
    busiestWeek: busiest && busiest.count > 1 ? busiest : null,
  };
}

// 「毎週土曜 25:00〜」→ 並び順用の分（無ければ最後）
function slotMin(slot: string): number {
  const m = slot.match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 9999;
}

// 「いつから？」の答えの文
export function whenAnswer(label: string, g: SeasonGuide, checkedAt: string): string {
  if (!g.first) return `${label}は、放送開始日がまだ発表されていません。`;
  const firstTitles = g.first.works.slice(0, 2).map((w) => `「${w.title}」`).join("");
  const parts = [
    `${label}（テレビアニメ）は、${g.first.label}の${firstTitles}${g.first.works.length > 2 ? "など" : ""}から放送が始まります。`,
  ];
  if (g.busiestWeek) {
    parts.push(`日付まで発表されている${g.datedCount}作品のうち${g.busiestWeek.count}作品が、${md(g.busiestWeek.from)}〜${md(g.busiestWeek.to)}の1週間に始まります。`);
  }
  if (g.peak) parts.push(`いちばん多いのは${g.peak.label}の${g.peak.count}作品です。`);
  parts.push(`（各作品の公式サイトで${checkedAt.replaceAll("-", "/")}に確認。日付が未発表の作品が${g.monthOnly.length}作品あります）`);
  return parts.join("");
}

const md = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${m}月${d}日`;
};
