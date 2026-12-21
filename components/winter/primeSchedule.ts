import type { Availability, PublicEntry } from "@/lib/seasonStreaming";

// テスト版で確認した注目順だけを保存し、表示のたびに外部のランキングを取得しない。
// 掲載する作品・料金・配信日は公開中の Prime Video の行から決める。
const picks = [
  177704, 189323, 204363, 169579, 213752, 209980, 188892, 186741, 208766, 213360,
  205130, 197619, 200578, 213877, 209661, 202503, 189121, 213052, 207782, 197095,
  187303, 174427, 194030, 206798, 198728, 199590, 217011, 199337, 211258, 214049,
  188546, 209224, 185697, 214969, 219621, 217433, 219618, 185699, 213498, 203141,
  214537, 173334, 216858,
];
const order = new Map(picks.map((id, index) => [id, index]));

// 毎週の時刻を持たない初回配信。公式発表の24時表記を残す（冬の配信台帳）。
const premieres = new Map([
  ["208766:2027-01-08", "24:00"],
  ["174427:2027-04-30", "24:00"],
]);

export type PrimeCard = {
  id: number;
  title: string;
  cover: string;
  fee: Availability;
  date: string;
  time: string;
  weekly: boolean;
};

export function primeCards(entries: PublicEntry[], works: {id: number; title: string; cover: string}[]) {
  const catalog = new Map(works.map(w => [w.id, w]));
  const cards = new Map<number, PrimeCard>();
  for (const entry of entries) {
    const id = entry.anilistId;
    if (entry.serviceKey !== "prime-video" || cards.has(id)) continue;
    const work = catalog.get(id);
    // 日付の格納値は日本時間の午前0時。時刻は別に表示し、深夜でも日付を繰り上げない。
    const date = entry.firstAvailableAt
      ? new Date((entry.firstAvailableAt + 32400) * 1000).toISOString().slice(0, 10)
      : "";
    cards.set(id, {
      id, title: work?.title || entry.title, cover: work?.cover || entry.coverImage,
      fee: entry.availability, date,
      time: entry.weeklyTime || premieres.get(id + ":" + date) || "",
      weekly: entry.weeklyDay != null,
    });
  }
  return [...cards.values()].sort((a, b) => (order.get(a.id) ?? picks.length) - (order.get(b.id) ?? picks.length));
}

export function startDates(cards: PrimeCard[]) {
  return cards.filter(c => c.date).sort((a, b) =>
    a.date.localeCompare(b.date) || (a.time || "99:99").padStart(5, "0").localeCompare((b.time || "99:99").padStart(5, "0"))
  );
}
