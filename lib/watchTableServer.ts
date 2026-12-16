// 視聴表メーカー・カレンダー登録（サーバー専用）：季節の作品と、曜日・時刻・配信先をまとめる。
// 料金の注意：配信データは lib/seasonStreamingServer.ts の使い回し版だけを読む（まとめ1つにつき30分に1回）
import type { PublicEntry } from "@/lib/seasonStreaming";
import { getPublishedEntries, latestSeasonKeyWithData } from "@/lib/seasonStreamingServer";
import { adjacentSeasonKey, currentSeasonKey } from "@/lib/season";
import { seasonSchedule } from "@/lib/upcoming";
import { STREAM_SERVICES, serviceNameOf } from "@/lib/streaming";
import { parseSlot, type MakerService, type MakerWork } from "@/lib/watchTable";

const ORDER = new Map(STREAM_SERVICES.map((s, i) => [s.key, i]));

// 来期の放送予定があれば来期、無ければ配信データがある最新の季節
export async function makerSeason(workId?: number): Promise<string> {
  const next = adjacentSeasonKey(currentSeasonKey(), 1);
  if (seasonSchedule(next)) return next;
  return latestSeasonKeyWithData(undefined, workId).catch(() => currentSeasonKey());
}

function jstDay(sec: number): string {
  const d = new Date(sec * 1000 + 9 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function buildWorks(key: string, entries: PublicEntry[], workId?: number): MakerWork[] {
  const byId = new Map<number, MakerWork>();
  for (const s of seasonSchedule(key)?.works ?? []) {
    if (workId !== undefined && s.id !== workId) continue;
    if (s.kind === "movie") continue; // 劇場版は毎週の視聴表に入れない
    const p = parseSlot(s.slot);
    byId.set(s.id, {
      id: s.id,
      title: s.title,
      cover: s.cover,
      day: p.day,
      time: p.day != null ? p.time : null,
      via: p.day != null ? "tv" : null,
      start: s.start,
      where: s.tv,
      services: [],
    });
  }
  const groups = new Map<number, PublicEntry[]>();
  for (const e of entries) groups.set(e.anilistId, [...(groups.get(e.anilistId) ?? []), e]);
  for (const [id, list] of groups) {
    const first = list[0];
    const w: MakerWork = byId.get(id) ?? {
      id,
      title: first.title,
      cover: first.coverImage,
      day: null,
      time: null,
      via: null,
      start: null,
      where: "",
      services: [],
    };
    if (!w.cover) w.cover = list.find((e) => e.coverImage)?.coverImage ?? "";
    const seen = new Set<string>();
    const services: MakerService[] = [];
    for (const e of list) {
      if (seen.has(e.serviceKey)) continue;
      seen.add(e.serviceKey);
      services.push({
        key: e.serviceKey,
        ...(e.isFastest ? { fastest: true } : {}),
        ...(e.isExclusive ? { exclusive: true } : {}),
        plan: e.availability !== "rental" && e.availability !== "channel",
      });
    }
    const score = (s: MakerService) => (s.exclusive ? 0 : 2) + (s.fastest ? 0 : 1);
    w.services = services.sort((a, b) => score(a) - score(b) || (ORDER.get(a.key) ?? 99) - (ORDER.get(b.key) ?? 99));
    // テレビの枠が分からない作品は、確認済みの配信の曜日・時刻（最速のものを優先）
    if (w.day == null) {
      const row = list.find((e) => e.isFastest && e.weeklyDay != null) ?? list.find((e) => e.weeklyDay != null);
      if (row) {
        w.day = row.weeklyDay;
        w.time = row.weeklyTime;
        w.via = "stream";
        if (!w.where) w.where = serviceNameOf(row.serviceKey);
      }
    }
    if (!w.start) {
      const firsts = list.map((e) => e.firstAvailableAt).filter((n): n is number => n != null);
      if (firsts.length) w.start = jstDay(Math.min(...firsts));
    }
    byId.set(id, w);
  }
  return [...byId.values()];
}


// 季節の作品一覧（視聴表メーカーの季節）
export async function makerWorks(key: string, workId?: number): Promise<MakerWork[]> {
  const entries = await getPublishedEntries(key, workId).catch(() => [] as PublicEntry[]);
  return buildWorks(key, entries, workId);
}

// カレンダー用：視聴表メーカーの季節と、いま配信データを出している季節の両方から探す
export async function calendarWorks(workId?: number): Promise<MakerWork[]> {
  const keys = [...new Set([await makerSeason(workId), await latestSeasonKeyWithData(undefined, workId).catch(() => currentSeasonKey())])];
  const out = new Map<number, MakerWork>();
  for (const k of keys) for (const w of await makerWorks(k, workId)) if (!out.has(w.id)) out.set(w.id, w);
  return [...out.values()];
}
