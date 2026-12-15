// 作品一覧（今期・過去・検索結果・来期）の1行ぶんのデータと、表示・並べ替えの決まり（2026-12 レイアウト改修）。
// ブラウザでも使うので、サーバー専用のもの（next/cache・Firestore）は読み込まない。作るのは lib/animeListServer.ts。
//
// - 放送開始日は AniList の startDate（来期の作品は公式サイトで確かめた content/upcoming の日付を優先）
// - 配信先は確認済みの配信データだけ（推測で足さない）
// - 「作品名の五十音順」は作品名の文字列を日本語の照合順で並べる。データに読みがなが無いため、
//   漢字で始まる題名は読みの順にはならない（かな・カナで始まる題名は五十音順になる）
import type { PublicEntry } from "@/lib/seasonStreaming";
import { STREAM_SERVICES, serviceNameOf } from "@/lib/streaming";

export type ListSeason = "winter" | "spring" | "summer" | "fall";

export type ListService = {
  key: string;
  url: string | null; // 配信サービスの作品ページ（公式サイトに載っていたもの）。無ければ表示側でサービス内の検索へ
  exclusive?: boolean;
  fastest?: boolean;
  included?: boolean; // 見放題
  rental?: boolean;
  weekly?: string;
  release?: string;
  fee?: PublicEntry["availability"];
};

export type ListWork = {
  id: number;
  title: string;
  cover: string;
  year: number | null; // 放送年（AniList の seasonYear。無ければ開始日の年）
  season: ListSeason | null;
  start: string | null; // 放送開始 "2026-10-07"／"2026-10"（月まで）／null（未定）
  movie?: boolean;
  weekly?: string | null; // 「毎週日曜 24:00」（配信の曜日・時刻が分かるとき）
  broadcast?: string | null; // 来期の作品のテレビ放送「毎週日曜 17:00〜 TOKYO MX」（公式サイトで確かめたもの）
  services: ListService[];
};

export type SortKey = "new" | "old" | "name";
export const SORTS: { key: SortKey; label: string }[] = [
  { key: "new", label: "放送開始が新しい順" },
  { key: "old", label: "放送開始が古い順" },
  { key: "name", label: "作品名の五十音順" },
];

const SEASON_JA: Record<ListSeason, string> = { winter: "冬", spring: "春", summer: "夏", fall: "秋" };
export const SEASON_ORDER: ListSeason[] = ["winter", "spring", "summer", "fall"];
export const seasonJa = (s: ListSeason) => SEASON_JA[s];

// 「2026年 秋アニメ」「2016年 劇場版」「2016年」
export function periodLabel(w: Pick<ListWork, "year" | "season" | "movie">): string {
  if (!w.year) return w.movie ? "劇場版" : "";
  if (w.season && !w.movie) return `${w.year}年 ${SEASON_JA[w.season]}アニメ`;
  return w.movie ? `${w.year}年 劇場版` : `${w.year}年`;
}

// "2026-10-07" → 「2026年10月7日」、"2026-10" → 「2026年10月」、null → 「未定」
export function startLabel(start: string | null): string {
  if (!start) return "未定";
  const [y, m, d] = start.split("-").map(Number);
  if (!m) return `${y}年`;
  return d ? `${y}年${m}月${d}日` : `${y}年${m}月`;
}

const collator = typeof Intl !== "undefined" ? new Intl.Collator("ja") : null;

// 並べ替え。日付が未定の作品は、新しい順・古い順のどちらでも末尾にまとめる
export function sortWorks<T extends Pick<ListWork, "start" | "title">>(list: T[], key: SortKey): T[] {
  const out = [...list];
  if (key === "name") return out.sort((a, b) => (collator ? collator.compare(a.title, b.title) : a.title.localeCompare(b.title)));
  const dir = key === "new" ? -1 : 1;
  return out.sort((a, b) => {
    if (!a.start && !b.start) return collator ? collator.compare(a.title, b.title) : 0;
    if (!a.start) return 1;
    if (!b.start) return -1;
    // 「2027-01」（月まで）は、その月の日付つきの作品の後ろに並べる（放送順で「1月」だけの作品が先頭に来ないように）
    const ka = a.start.length === 7 ? `${a.start}-99` : a.start;
    const kb = b.start.length === 7 ? `${b.start}-99` : b.start;
    return ka < kb ? -dir : ka > kb ? dir : 0;
  });
}

const ORDER = new Map(STREAM_SERVICES.map((s, i) => [s.key, i]));

// 配信データの行（PublicEntry）を、作品ごとの配信先の並びにする。並び順はサービス一覧の順で固定
export function servicesOf(entries: PublicEntry[]): ListService[] {
  const map = new Map<string, ListService>();
  for (const e of entries) {
    if (map.has(e.serviceKey)) continue;
    map.set(e.serviceKey, {
      key: e.serviceKey,
      url: e.watchUrl,
      ...(e.isExclusive ? { exclusive: true } : {}),
      ...(e.isFastest ? { fastest: true } : {}),
      ...(e.availability === "included" ? { included: true } : {}),
      ...(e.availability === "rental" ? { rental: true } : {}),
    });
  }
  return [...map.values()].sort((a, b) => (ORDER.get(a.key) ?? 99) - (ORDER.get(b.key) ?? 99));
}

// 一覧の行に先に出す配信先：絞り込み中のサービス → 独占 → 最速 → 見放題 → サービス一覧の順
export function rankServices(list: ListService[], preferred: Set<string> = new Set()): ListService[] {
  const score = (s: ListService) =>
    (preferred.has(s.key) ? 0 : 10) + (s.exclusive ? 0 : 4) + (s.fastest ? 0 : 2) + (s.included ? 0 : 1);
  return [...list].sort((a, b) => score(a) - score(b) || (ORDER.get(a.key) ?? 99) - (ORDER.get(b.key) ?? 99));
}

export { serviceNameOf };

// 季節の色（暗い背景で読める明るさ）。一覧の「2026年 秋アニメ」などに使う
export const SEASON_COLOR: Record<string, string> = {
  winter: "#9CCBFF",
  spring: "#FFA8CB",
  summer: "#74E0AE",
  fall: "#FFB27A",
};

// 絞り込みの札で最初から並べる「よく知られた配信サービス」（残りは「その他」にたたむ）
export const FAMOUS_SERVICES = ["u-next", "d-anime", "abema", "prime-video", "netflix", "dmm-tv"];

const SLOT_WD = ["日", "月", "火", "水", "木", "金", "土"];
// 「12/5（土）23:00」。0〜4時台は前日の「24〜28時」で表す（番組表の慣習）
export function slotLabel(at: number): string {
  const d = new Date((at + 9 * 3600) * 1000);
  let h = d.getUTCHours();
  let dd = d;
  if (h < 5) {
    h += 24;
    dd = new Date(d.getTime() - 86400000);
  }
  return `${dd.getUTCMonth() + 1}/${dd.getUTCDate()}（${SLOT_WD[dd.getUTCDay()]}）${h}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}


// 通知の見本の文面。実際の通知（別リポジトリ functions/index.js の notifyBcSoon・配信開始の通知）と同じ書き方にそろえる
function jstHHMM(at: number): string {
  const d = new Date((at + 9 * 3600) * 1000);
  let h = d.getUTCHours();
  if (h < 5) h += 24;
  return `${h}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
export function soonNotice(title: string, at: number, ep: number | null, ch: string): { title: string; body: string } {
  return { title: "まもなく放送", body: `⏰ まもなく放送：${title} ${ep != null ? `第${ep}話 ` : ""}${jstHHMM(at)}〜 ${ch}` };
}
export function streamNotice(title: string, serviceName: string): { title: string; body: string } {
  return { title: "アニメ新着情報", body: `▶ ${title}:${serviceName}で配信が始まりました` };
}
