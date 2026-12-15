// サーバーのページ専用：作品一覧（lib/animeList.ts の ListWork）を作る。
//
// 料金の注意：配信データは lib/seasonStreamingServer.ts の使い回し版だけを読む（まとめ1つにつき30分に1回）。
// AniList（無料）の放送開始日は1日1回だけ問い合わせ、Next.js のデータキャッシュに保存する。
import { unstable_cache } from "next/cache";
import { anilistFetch } from "@/lib/anilist";
import { CATALOG_KEY, weeklyLabel, type PublicEntry } from "@/lib/seasonStreaming";
import { getPublishedEntries, latestSeasonKeyWithData } from "@/lib/seasonStreamingServer";
import { adjacentSeasonKey, currentSeasonKey, parseSeasonKey } from "@/lib/season";
import { scheduledWork, type UpcomingSeason } from "@/lib/upcoming";
import { servicesOf, type ListSeason, type ListService, type ListWork } from "@/lib/animeList";
import savedDates from "@/content/work-dates.json";
import { releaseLabel } from "@/lib/serviceDetails";

type WorkDate = { year: number | null; season: ListSeason | null; start: string | null; movie: boolean; cover?: string };

const two = (n: number) => String(n).padStart(2, "0");

async function fetchDates(ids: number[]): Promise<Record<number, WorkDate>> {
  const query = `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { id season seasonYear format startDate { year month day } } } }`;
  const out: Record<number, WorkDate> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const res = await anilistFetch(JSON.stringify({ query, variables: { ids: ids.slice(i, i + 50) } }));
    // 1つでも失敗したら例外にする＝キャッシュに残さない（「未定」だらけの一覧を1日覚えてしまわないように）
    if (!res.ok) throw new Error(`AniList ${res.status}`);
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const media = ((await res.json())?.data?.Page?.media ?? []) as any[];
    for (const m of media) {
      const sd = m.startDate ?? {};
      const start = sd.year ? (sd.month ? (sd.day ? `${sd.year}-${two(sd.month)}-${two(sd.day)}` : `${sd.year}-${two(sd.month)}`) : `${sd.year}`) : null;
      out[m.id] = {
        year: typeof m.seasonYear === "number" ? m.seasonYear : typeof sd.year === "number" ? sd.year : null,
        season: m.season ? (String(m.season).toLowerCase() as ListSeason) : null,
        start,
        movie: m.format === "MOVIE",
      };
    }
    /* eslint-enable @typescript-eslint/no-explicit-any */
  }
  return out;
}

const datesCached = unstable_cache((key: string) => fetchDates(key.split(",").map(Number).filter(Boolean)), ["work-dates-v1"], {
  revalidate: 86400,
});

// 保存済みの放送年・季節・開始日（scripts/gen-work-dates.mjs が AniList から作る。作品を足したらときどき作り直す）
const SAVED = savedDates as Record<string, { y: number | null; s: string | null; d: string | null; m?: 1; c?: string }>;

// 作品ごとの放送年・季節・開始日。まず保存済みのファイルを使い、無い作品（新しく足した作品）だけ AniList に問い合わせる。
// 取れなかったときは空（呼び出し側で季節のキーから補う）
export async function workDates(ids: number[]): Promise<Record<number, WorkDate>> {
  const uniq = [...new Set(ids)].filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  const out: Record<number, WorkDate> = {};
  const missing: number[] = [];
  for (const id of uniq) {
    const v = SAVED[id];
    if (v) out[id] = { year: v.y, season: (v.s as ListSeason | null) ?? null, start: v.d, movie: v.m === 1, ...(v.c ? { cover: v.c } : {}) };
    else missing.push(id);
  }
  if (missing.length) {
    Object.assign(
      out,
      await datesCached(missing.join(",")).catch((err) => {
        console.error("[animeList] AniList の放送開始日を取れませんでした", err);
        return {};
      })
    );
  }
  return out;
}

// 配信データの行から、作品ごとの一覧の行を作る。seasonKey は行の属する季節（catalog は季節なし）
export function toListWorks(groups: { seasonKey: string; entries: PublicEntry[] }[], dates: Record<number, WorkDate>): ListWork[] {
  const byId = new Map<number, { entries: PublicEntry[]; seasonKey: string }>();
  for (const g of groups) {
    for (const e of g.entries) {
      const cur = byId.get(e.anilistId);
      if (cur) {
        // 同じサービスが複数の枠にあれば、先に来た枠（新しい季節）を優先する
        if (!cur.entries.some((x) => x.serviceKey === e.serviceKey)) cur.entries.push(e);
      } else byId.set(e.anilistId, { entries: [e], seasonKey: g.seasonKey });
    }
  }
  const out: ListWork[] = [];
  for (const [id, { entries, seasonKey }] of byId) {
    const first = entries[0];
    const d = dates[id];
    const sk = parseSeasonKey(seasonKey);
    const official = scheduledWork(id); // 来期の作品は公式サイトで確かめた開始日を使う
    const weeklyRow =
      entries.find((e) => e.isFastest && e.weeklyDay != null) ?? entries.find((e) => e.weeklyDay != null) ?? null;
    out.push({
      id,
      title: first.title,
      cover: entries.find((e) => e.coverImage)?.coverImage ?? d?.cover ?? "",
      year: d?.year ?? sk?.year ?? null,
      season: d?.season ?? sk?.season ?? null,
      start: official?.start ?? d?.start ?? null,
      ...(d?.movie || official?.kind === "movie" ? { movie: true } : {}),
      weekly: weeklyRow ? weeklyLabel(weeklyRow.weeklyDay, weeklyRow.weeklyTime) : null,
      services: servicesOf(entries),
    });
  }
  return out;
}

// 1つの季節の一覧（今期・来期のページ用）
export async function getSeasonWorks(seasonKey: string, entries?: PublicEntry[]): Promise<ListWork[]> {
  const list = entries ?? (await getPublishedEntries(seasonKey).catch(() => []));
  const dates = await workDates(list.map((e) => e.anilistId));
  const works = toListWorks([{ seasonKey, entries: list }], dates);
  const current = currentSeasonKey();
  const showFee = seasonKey === current || seasonKey === adjacentSeasonKey(current, 1);
  const byKey = new Map(list.map((e) => [`${e.anilistId}:${e.serviceKey}`, e]));
  for (const w of works) {
    for (const s of w.services) {
      const e = byKey.get(`${w.id}:${s.key}`);
      if (!e) continue;
      s.weekly = weeklyLabel(e.weeklyDay, e.weeklyTime) ?? undefined;
      s.release = releaseLabel(e) ?? undefined;
      if (showFee) s.fee = e.availability;
    }
  }
  return works;
}

// 来期の一覧：公式サイトで確かめた放送予定（content/upcoming）＋配信先が発表された作品
export async function getUpcomingWorks(data: UpcomingSeason, entries: PublicEntry[]): Promise<ListWork[]> {
  const fromEntries = await getSeasonWorks(data.season, entries);
  const byId = new Map(fromEntries.map((w) => [w.id, w]));
  const sk = parseSeasonKey(data.season);
  for (const u of data.works) {
    const cur = byId.get(u.id);
    const broadcast = [u.slot, u.tv].filter(Boolean).join(" ") || null;
    if (cur) {
      cur.start = u.start;
      cur.broadcast = broadcast;
      if (!cur.cover) cur.cover = u.cover;
      if (u.kind === "movie") cur.movie = true;
    } else {
      byId.set(u.id, {
        id: u.id,
        title: u.title,
        cover: u.cover,
        year: sk?.year ?? null,
        season: sk?.season ?? null,
        start: u.start,
        ...(u.kind === "movie" ? { movie: true } : {}),
        broadcast,
        services: [],
      });
    }
  }
  return [...byId.values()];
}

// データを持っている季節（2026年冬〜来期）。新しい順
function knownSeasons(): string[] {
  const keys: string[] = [];
  let k = adjacentSeasonKey(currentSeasonKey(), 1);
  while (parseSeasonKey(k)!.year >= 2026) {
    keys.push(k);
    k = adjacentSeasonKey(k, -1);
  }
  return keys;
}

const SEASON_RANK = (k: string) => {
  const s = parseSeasonKey(k);
  return s ? s.year * 10 + ["winter", "spring", "summer", "fall"].indexOf(s.season) : 0;
};

// 過去のアニメ：いま「今期」として出している季節より前の季節＋定番作品の枠（catalog）。
// 季節を持たない定番作品は、AniList の放送年・季節で年と季節を決める
export async function getArchiveWorks(): Promise<ListWork[]> {
  const current = await latestSeasonKeyWithData().catch(() => currentSeasonKey());
  const past = knownSeasons().filter((k) => SEASON_RANK(k) < SEASON_RANK(current));
  const groups = await Promise.all(
    [...past, CATALOG_KEY].map(async (seasonKey) => ({ seasonKey, entries: await getPublishedEntries(seasonKey).catch(() => []) }))
  );
  const dates = await workDates(groups.flatMap((g) => g.entries.map((e) => e.anilistId)));
  const currentIds = new Set(
    (await getPublishedEntries(current).catch(() => [] as PublicEntry[])).map((e) => e.anilistId)
  );
  const cs = parseSeasonKey(current)!;
  const curRank = SEASON_RANK(cs.key);
  return toListWorks(groups, dates).filter((w) => {
    // 放送開始が今期より後の作品（定番作品の枠に入っている来期の続編など）は過去に入れない
    if (w.year && w.season && SEASON_RANK(`${w.year}-${w.season}`) > curRank) return false;
    // 今期の一覧に出ている作品のうち、放送開始も今期のもの（AniList の季節が今期）は過去に入れない
    if (!currentIds.has(w.id)) return true;
    return !(w.year === cs.year && w.season === cs.season);
  });
}

// 検索結果に配信先を添えるための索引：作品ID → 配信先。全季節＋定番作品
export async function getServiceIndex(): Promise<Record<number, ListService[]>> {
  const keys = [...knownSeasons(), CATALOG_KEY];
  const groups = await Promise.all(keys.map(async (seasonKey) => ({ seasonKey, entries: await getPublishedEntries(seasonKey).catch(() => []) })));
  const byId = new Map<number, PublicEntry[]>();
  for (const g of groups) {
    for (const e of g.entries) {
      const l = byId.get(e.anilistId) ?? [];
      if (!l.some((x) => x.serviceKey === e.serviceKey)) l.push(e);
      byId.set(e.anilistId, l);
    }
  }
  const out: Record<number, ListService[]> = {};
  for (const [id, l] of byId) out[id] = servicesOf(l);
  return out;
}
