// サーバー専用：カレンダーの予定を作るためのデータ集め（作品ページ・/cal/* の窓口で使う）。
// 読むのは、30分使い回しの番組表（lib/tvServer.ts）と配信データ（lib/watchTableServer.ts）、AniList（作品名・話数）だけ。
// Firestore の読み取りは、どれだけ使われても増えない。
import { isTvBroadcastChannel, normTitle, type TvProgram } from "@/lib/home";
import { eventAt, planWorkEvent, type CalEvent, type WorkEvent } from "@/lib/calendarIcs";
import { calendarWorks } from "@/lib/watchTableServer";
import { getTvProgramsServer } from "@/lib/tvServer";
import type { MakerWork } from "@/lib/watchTable";

// 作品名と番組表の題名が同じ作品か（短い題名は完全一致だけ。lib/home.ts の broadcastSlots と同じ考え方）
function sameWork(workTitle: string, progTitle: string): boolean {
  const w = normTitle(workTitle);
  const t = normTitle(progTitle);
  if (!w || !t) return false;
  return t === w || (Math.min(t.length, w.length) >= 4 && (t.includes(w) || w.includes(t)));
}

// 番組表の、この作品のこれからの放送（テレビ局だけ）。同じ話は全局のうち最初の放送だけ残し、再放送を除く。
// 再放送の見分け方：話数が分かる放送があるときは、
//   - 話数の無い番組（再放送・特番のことが多い）は入れない
//   - 新しい話より後に流れる古い話・番組表の中の最新話より2話以上古い話は入れない（1週間の番組表に新しい話は多くて2回）
export function programsOf(title: string, progs: TvProgram[], nowSec: number): TvProgram[] {
  const list = progs
    .filter((p) => p.st > nowSec && isTvBroadcastChannel(p.ch) && sameWork(title, p.title))
    .sort((a, b) => a.st - b.st);
  const counted = list.filter((p) => p.count != null);
  if (counted.length === 0) {
    // 話数が分からない作品：日付（5時区切り）ごとに最初の放送
    const seen = new Set<number>();
    return list.filter((p) => {
      const day = Math.floor((p.st + 9 * 3600 - 5 * 3600) / 86400);
      if (seen.has(day)) return false;
      seen.add(day);
      return true;
    });
  }
  const first = new Map<number, TvProgram>();
  for (const p of counted) if (!first.has(p.count!)) first.set(p.count!, p);
  const maxEp = Math.max(...first.keys());
  const out: TvProgram[] = [];
  let laterStart = Infinity; // すでに残した、より新しい話の放送時刻
  for (const ep of [...first.keys()].sort((a, b) => b - a)) {
    const p = first.get(ep)!;
    if (ep < maxEp - 1 || p.st >= laterStart) continue;
    out.push(p);
    laterStart = p.st;
  }
  return out.sort((a, b) => a.st - b.st);
}

export function programEvents(id: number, title: string, progs: TvProgram[], nowSec: number): CalEvent[] {
  return programsOf(title, progs, nowSec).map((p) => ({
    ...eventAt(id, title, p.st, p.ch, "tv"),
    title: p.count != null ? `${title} 第${p.count}話` : title,
  }));
}

// 公式の開始日と枠がそろっている作品（毎週分を作れる）
export function officialWork(works: MakerWork[], id: number): MakerWork | null {
  return works.find((w) => w.id === id && w.day != null && !!w.time && /^\d{4}-\d{2}-\d{2}$/.test(w.start ?? "")) ?? null;
}

// 何作品分もまとめて（今週のスケジュール用）。番組表と配信データは1回だけ読む
export async function workEvents(list: { id: number; title: string; episodes: number | null }[]): Promise<Map<number, WorkEvent>> {
  const [progs, works] = await Promise.all([getTvProgramsServer(), calendarWorks().catch(() => [] as MakerWork[])]);
  const nowMs = Date.now();
  const out = new Map<number, WorkEvent>();
  for (const w of list) {
    const next = programsOf(w.title, progs, nowMs / 1000)[0] ?? null;
    const ev = planWorkEvent({ id: w.id, title: w.title, episodes: w.episodes, next, official: officialWork(works, w.id), nowMs });
    if (ev) out.set(w.id, ev);
  }
  return out;
}

// 作品ページの「カレンダーに追加」の中身
export async function workEvent(id: number, title: string, episodes: number | null): Promise<WorkEvent | null> {
  const [progs, works] = await Promise.all([getTvProgramsServer(), calendarWorks(id).catch(() => [] as MakerWork[])]);
  const nowMs = Date.now();
  const next = programsOf(title, progs, nowMs / 1000)[0] ?? null;
  return planWorkEvent({ id, title, episodes, next, official: officialWork(works, id), nowMs });
}
