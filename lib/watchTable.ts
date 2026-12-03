// 視聴表メーカー（/streaming/shichohyo）のデータの形と、曜日・時刻の扱い。ブラウザでもサーバーでも使う。
//
// - 曜日と時刻は、公式サイトで確かめたテレビ放送の枠（content/upcoming の slot）を優先し、無ければ確認済みの配信の曜日・時刻
// - 推測で曜日を決めない（どちらも無い作品は「曜日未定」）
// - 「24:30」のような深夜の書き方は、放送の慣習どおり前の日の曜日のまま扱う（公式の書き方をそのまま使う）

export type MakerService = {
  key: string;
  fastest?: boolean;
  exclusive?: boolean;
  plan: boolean; // 月額の見放題に含まれる（レンタル・追加チャンネルではない）。いちばん安い組み合わせの計算に使う
};

export type MakerWork = {
  id: number;
  title: string;
  cover: string;
  day: number | null; // 0=日 .. 6=土
  time: string | null; // "24:30"
  via: "tv" | "stream" | null; // 曜日・時刻の出どころ
  start: string | null; // 放送開始 "2027-01-10"／"2027-01"
  where: string; // 放送局（無ければ空）
  services: MakerService[];
};

export const DAY_JA = ["日", "月", "火", "水", "木", "金", "土"];
// 視聴表は月曜はじまり
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

// 「毎週水曜 24:00〜」「金曜 25:00〜」「日曜 23:30〜（AT-X）」→ { day: 3, time: "24:00" }
export function parseSlot(slot: string): { day: number | null; time: string | null } {
  const d = /([月火水木金土日])曜/.exec(slot);
  const t = /(\d{1,2}):(\d{2})/.exec(slot);
  return {
    day: d ? DAY_JA.indexOf(d[1]) : null,
    time: t ? `${Number(t[1])}:${t[2]}` : null,
  };
}

// 並べ替え用。時刻が無いものは後ろ
export function minutesOf(time: string | null): number {
  if (!time) return 99 * 60;
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function sortByTime(a: MakerWork, b: MakerWork): number {
  return minutesOf(a.time) - minutesOf(b.time) || a.title.localeCompare(b.title, "ja");
}

// 曜日ごとに分ける。曜日が分からない作品は null の組
export function groupByDay(works: MakerWork[]): { day: number | null; works: MakerWork[] }[] {
  const groups: { day: number | null; works: MakerWork[] }[] = DAY_ORDER.map((day) => ({
    day,
    works: works.filter((w) => w.day === day).sort(sortByTime),
  }));
  groups.push({ day: null, works: works.filter((w) => w.day == null).sort(sortByTime) });
  return groups;
}

// "2027-01-10" → 「1月10日〜」、"2027-01" → 「1月〜」
export function startShort(start: string | null): string {
  if (!start) return "";
  const [, m, d] = start.split("-").map(Number);
  if (!m) return "";
  return d ? `${m}月${d}日〜` : `${m}月〜`;
}

// 一覧の補足の1行：「1月6日〜 毎週水曜 23:00　TOKYO MXほか」
export function metaLine(w: MakerWork): string {
  const when = w.day != null ? `毎週${DAY_JA[w.day]}曜${w.time ? " " + w.time : ""}` : "曜日未定";
  const via = w.via === "stream" ? "（配信）" : "";
  return [startShort(w.start), when + via, w.where].filter(Boolean).join("　");
}
