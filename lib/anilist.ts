// AniList データ層。作品詳細・検索・今期人気を取得し、日本語化＆日本向けフィルタを行う。
// 旧Flutter版のロジック（配信の海外専用除外・Xハンドル抽出・trailer・役職/種別の日本語化）を踏襲。

const ANILIST = "https://graphql.anilist.co";

// ---- 型 ----
export type StreamLink = { name: string; url: string; language: string };
export type CastEntry = { character: string; actor: string };
export type StaffEntry = { role: string; name: string };
export type RelatedWork = {
  id: number;
  title: string;
  relation: string;
  format: string;
  mediaType: string;
};

export type AnimeDetail = {
  id: number;
  title: string;
  titleRomaji: string;
  titleEnglish: string;
  synonyms: string[]; // AniList の別名（各国語が混ざる。表示は lib/workMeta.ts の pickAltNames を通す）
  type: string; // 日本語化した種別
  episodes: number | null;
  status: string; // 日本語化
  score: number | null;
  synopsis: string; // AniList原文（日本語紹介はWikipedia側で補完）
  genres: string[];
  studios: string[];
  coverUrl: string;
  bannerUrl: string;
  seasonLabel: string;
  sourceJa: string;
  nextEpisode: number | null;
  nextAiringAt: number | null; // UNIX秒
  trailerVideoId: string | null;
  trailerThumb: string | null;
  xHandle: string | null;
  streaming: StreamLink[];
  cast: CastEntry[];
  staff: StaffEntry[];
  relations: RelatedWork[];
};

// AniListは短時間に多くのリクエストを送ると 429（レート制限）を返す。
// ビルド時は多数のページが並行して取りにいくため、これで失敗すると
// サイトマップの作品URLが丸ごと消えるなどの実害が出ていた。
// 429/503 のときだけ Retry-After に従って少し待ち、数回だけやり直す。
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 同時に投げる数の上限。ビルド時は多数のページが一斉に取りにいくため、
// ここで絞らないと一気に制限へ当たる。
const MAX_INFLIGHT = 2;
let inflight = 0;
const waiting: (() => void)[] = [];
// 429を受けたら、この時刻まで全員が待つ（1回詰まっても全体が復帰できる）
let cooldownUntil = 0;

async function acquire(): Promise<void> {
  if (inflight >= MAX_INFLIGHT) await new Promise<void>((r) => waiting.push(r));
  inflight++;
  const wait = cooldownUntil - Date.now();
  if (wait > 0) await sleep(wait);
}
function release(): void {
  inflight--;
  waiting.shift()?.();
}

export async function anilistFetch(
  body: string,
  init: RequestInit & { next?: { revalidate: number } } = {},
  retries = 4
): Promise<Response> {
  let wait = 2000;
  for (let i = 0; ; i++) {
    await acquire();
    let res: Response;
    try {
      res = await fetch(ANILIST, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body,
        ...init,
      });
    } finally {
      release();
    }
    if (res.status !== 429 && res.status !== 503) return res;
    if (i >= retries) return res;
    // Retry-After（秒）があればそれに従う（ページ生成の60秒制限に収まるよう最大25秒）。無ければ倍々で待つ。
    const after = Number(res.headers.get("retry-after"));
    const ms = Number.isFinite(after) && after > 0 ? Math.min(after * 1000 + 500, 25000) : wait;
    cooldownUntil = Math.max(cooldownUntil, Date.now() + ms);
    await sleep(ms);
    wait = Math.min(wait * 2, 20000);
  }
}

// ---- GraphQL 実行（ISR: revalidateで定期再取得） ----
async function gql<T>(
  query: string,
  variables: Record<string, unknown>,
  revalidate = 3600
): Promise<T> {
  const res = await anilistFetch(JSON.stringify({ query, variables }), {
    next: { revalidate },
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(json.errors[0]?.message ?? "AniList error");
  return json.data as T;
}

// ---- 日本語化ヘルパー ----
export function formatJa(f: string): string {
  switch (f) {
    case "TV": return "TVアニメ";
    case "TV_SHORT": return "TVアニメ(短編)";
    case "MOVIE": return "映画";
    case "OVA": return "OVA";
    case "ONA": return "ネット配信アニメ";
    case "SPECIAL": return "スペシャル";
    case "MUSIC": return "MV";
    case "MANGA": return "漫画";
    case "NOVEL": return "小説";
    case "ONE_SHOT": return "読み切り";
    default: return f || "作品";
  }
}
function statusJa(s: string): string {
  switch (s) {
    case "RELEASING": return "放送中";
    case "FINISHED": return "放送終了";
    case "NOT_YET_RELEASED": return "放送前";
    case "CANCELLED": return "中止";
    case "HIATUS": return "休止中";
    default: return s;
  }
}
function sourceJa(s: string): string {
  switch (s) {
    case "MANGA": return "漫画";
    case "LIGHT_NOVEL": return "ライトノベル";
    case "NOVEL": return "小説";
    case "ORIGINAL": return "オリジナル";
    case "VISUAL_NOVEL": return "ビジュアルノベル";
    case "VIDEO_GAME": return "ゲーム";
    case "GAME": return "ゲーム";
    case "WEB_NOVEL": return "Web小説";
    case "OTHER": return "その他";
    default: return "";
  }
}
function relationJa(r: string): string {
  switch (r) {
    case "SEQUEL": return "続編";
    case "PREQUEL": return "前作";
    case "SIDE_STORY": return "外伝";
    case "SPIN_OFF": return "スピンオフ";
    case "ADAPTATION": return "原作";
    case "ALTERNATIVE": return "別バージョン";
    case "PARENT": return "本編";
    case "SUMMARY": return "総集編";
    case "CHARACTER": return "共通キャラ";
    default: return r;
  }
}
export function seasonLabel(season: string | null, year: number | null): string {
  if (!season || !year) return "";
  const s: Record<string, string> = {
    WINTER: "冬", SPRING: "春", SUMMER: "夏", FALL: "秋",
  };
  return `${year}年${s[season] ?? ""}`;
}
function staffRoleJa(role: string): string {
  const r = role.replace(/\s*\(.*\)/, "").trim();
  const map: Record<string, string> = {
    Director: "監督",
    "Original Creator": "原作",
    "Series Composition": "シリーズ構成",
    "Character Design": "キャラクターデザイン",
    Music: "音楽",
    "Sound Director": "音響監督",
    "Art Director": "美術監督",
    Producer: "プロデューサー",
    Screenplay: "脚本",
    Storyboard: "絵コンテ",
    Animation: "アニメーション",
  };
  return map[r] ?? r;
}
function stripHtml(s: string): string {
  return (s || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .trim();
}

// ---- 配信サービス：日本向け優先度・海外専用の除外 ----
export function svcRank(site: string, language: string): number {
  const s = site.toLowerCase();
  if (s.includes("prime video") || s === "amazon") return 0;
  if (s.includes("netflix")) return 1;
  if (s.includes("u-next") || s.includes("unext")) return 2;
  if (s.includes("d anime") || s.includes("danime") || s.includes("dアニメ")) return 3;
  if (s.includes("abema")) return 5;
  if (s.includes("niconico")) return 6;
  if (s.includes("hulu")) return 7;
  if (s.includes("disney")) return 8;
  if (s.includes("fod") || s.includes("lemino") || s.includes("telasa")) return 9;
  return language.toLowerCase() === "japanese" ? 20 : 40;
}
export function isOverseasOnlyService(site: string): boolean {
  const s = site.toLowerCase();
  // iQIYI国際版はサービス名が「iQ」だけで来ることがあり、部分一致では拾えないため完全一致で除外
  if (s.trim() === "iq") return true;
  const blocked = [
    "bilibili", "crunchyroll", "iqiyi", "iq.com", "viki", "wetv", "viu",
    "youku", "tving", "laftel", "hidive", "funimation", "bahamut", "巴哈",
    "muse", "vrv", "catchplay", "aniplus", "anime onegai",
  ];
  return blocked.some((b) => s.includes(b));
}

// YouTubeは海外向け配信のみのため、アニミルでは全経路（表示・絞り込み・通知）で扱わない
export function isYouTubeService(site: string): boolean {
  const s = (site || "").trim().toLowerCase();
  if (!s) return false;
  return s.includes("youtube") || s.includes("youtu.be");
}

// 「アニミルで表示しない配信サービス」の共通入口（海外専用＋YouTube）
export function isHiddenService(site: string): boolean {
  return isYouTubeService(site) || isOverseasOnlyService(site);
}

// ---- 詳細取得 ----
const DETAIL_QUERY = `
query ($id: Int) {
  Media(id: $id, type: ANIME) {
    id
    title { native romaji english }
    synonyms
    format episodes status averageScore
    description(asHtml: false)
    genres season seasonYear source
    coverImage { extraLarge large }
    bannerImage
    trailer { id site thumbnail }
    nextAiringEpisode { airingAt episode }
    studios(isMain: true) { nodes { name } }
    externalLinks { site url type language }
    characters(sort: ROLE, perPage: 10) {
      edges { node { name { native full } } voiceActors(language: JAPANESE) { name { native full } } }
    }
    staff(sort: RELEVANCE, perPage: 12) { edges { role node { name { native full } } } }
    relations { edges { relationType node { id type format status title { native romaji } } } }
    isAdult
  }
}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function fetchAnimeDetail(id: number): Promise<AnimeDetail | null> {
  let data: { Media: any };
  try {
    data = await gql<{ Media: any }>(DETAIL_QUERY, { id });
  } catch (err) {
    // アニメ以外の ID（漫画・小説）や存在しない ID は AniList が 404 を返す → 「作品が見つからない」として扱う。
    // 以前はここで例外になり、ページ全体が 500 エラーになっていた（2026-10-26 に Search Console で発覚）
    if (err instanceof Error && /AniList 404|Not Found/i.test(err.message)) return null;
    throw err;
  }
  const m = data.Media;
  if (!m || m.isAdult) return null; // 18禁は全経路で除外

  // 配信サービス（重複除去・海外専用除外・日本向け優先ソート）
  const seen = new Set<string>();
  const streaming: StreamLink[] = [];
  for (const l of m.externalLinks ?? []) {
    if ((l.type ?? "") !== "STREAMING") continue;
    const name = String(l.site ?? "");
    if (!name || seen.has(name)) continue;
    seen.add(name);
    if (isHiddenService(name)) continue; // 海外専用＋YouTubeを除外
    streaming.push({ name, url: String(l.url ?? ""), language: String(l.language ?? "") });
  }
  streaming.sort((a, b) => {
    const ra = svcRank(a.name, a.language), rb = svcRank(b.name, b.language);
    return ra !== rb ? ra - rb : a.name.localeCompare(b.name);
  });

  // Xハンドル（externalLinks の SOCIAL / twitter・x.com から）
  let xHandle: string | null = null;
  for (const l of m.externalLinks ?? []) {
    const site = String(l.site ?? "").toLowerCase();
    const url = String(l.url ?? "");
    if (!(site.includes("twitter") || site === "x" || url.includes("twitter.com/") || url.includes("x.com/"))) continue;
    const mt = url.match(/(?:twitter\.com|x\.com)\/@?([A-Za-z0-9_]{1,15})/);
    if (mt) {
      const h = mt[1];
      if (!["intent", "share", "home", "i", "hashtag", "search"].includes(h.toLowerCase())) {
        xHandle = h;
        break;
      }
    }
  }

  // PV（AniList trailer・youtubeのみ）
  const tr = m.trailer;
  const trailerVideoId =
    tr && String(tr.site ?? "").toLowerCase() === "youtube" && tr.id ? String(tr.id) : null;

  // キャスト（日本語声優がいる役だけ）
  const cast: CastEntry[] = [];
  for (const e of m.characters?.edges ?? []) {
    const cn = e.node?.name ?? {};
    const character = String(cn.native ?? cn.full ?? "");
    const vas = e.voiceActors ?? [];
    if (!character || vas.length === 0) continue;
    const vn = vas[0]?.name ?? {};
    const actor = String(vn.native ?? vn.full ?? "");
    if (!actor) continue;
    cast.push({ character, actor });
    if (cast.length >= 8) break;
  }

  // スタッフ（役職を日本語化・重複除去）
  const staff: StaffEntry[] = [];
  const seenStaff = new Set<string>();
  for (const e of m.staff?.edges ?? []) {
    const sn = e.node?.name ?? {};
    const name = String(sn.native ?? sn.full ?? "");
    const role = staffRoleJa(String(e.role ?? ""));
    if (!name || !role) continue;
    const key = `${role}|${name}`;
    if (seenStaff.has(key)) continue;
    seenStaff.add(key);
    staff.push({ role, name });
    if (staff.length >= 8) break;
  }

  // 関連作品
  const relations: RelatedWork[] = [];
  for (const e of m.relations?.edges ?? []) {
    const node = e.node ?? {};
    const nt = node.title ?? {};
    const title = String(nt.native ?? nt.romaji ?? "");
    if (!title || node.id == null) continue;
    relations.push({
      id: node.id,
      title,
      relation: relationJa(String(e.relationType ?? "")),
      format: String(node.format ?? ""),
      mediaType: String(node.type ?? ""),
    });
  }

  const t = m.title ?? {};
  const cover = m.coverImage ?? {};
  const next = m.nextAiringEpisode;
  return {
    id: m.id,
    title: String(t.native ?? t.romaji ?? t.english ?? "（無題）"),
    titleRomaji: String(t.romaji ?? t.english ?? ""),
    titleEnglish: String(t.english ?? ""),
    synonyms: (m.synonyms ?? []).map((s: any) => String(s ?? "")).filter(Boolean),
    type: formatJa(String(m.format ?? "")),
    episodes: typeof m.episodes === "number" ? m.episodes : null,
    status: statusJa(String(m.status ?? "")),
    score: typeof m.averageScore === "number" ? m.averageScore / 10 : null,
    synopsis: stripHtml(String(m.description ?? "")),
    genres: (m.genres ?? []).map((g: any) => String(g)),
    studios: (m.studios?.nodes ?? []).map((s: any) => String(s.name ?? "")).filter(Boolean),
    coverUrl: String(cover.extraLarge ?? cover.large ?? ""),
    bannerUrl: String(m.bannerImage ?? ""),
    seasonLabel: seasonLabel(m.season ?? null, m.seasonYear ?? null),
    sourceJa: sourceJa(String(m.source ?? "")),
    nextEpisode: next?.episode ?? null,
    nextAiringAt: next?.airingAt ?? null,
    trailerVideoId,
    trailerThumb: tr?.thumbnail ? String(tr.thumbnail) : null,
    xHandle,
    streaming,
    cast,
    staff,
    relations,
  };
}

// ---- 今期人気（トップ一覧用） ----
export type SeasonAnime = {
  id: number;
  title: string;
  coverUrl: string;
  format: string;
  status: string;
  // 放送年・季節・開始日（検索結果の一覧に出す。取っていない問い合わせでは無い）
  seasonYear?: number | null;
  season?: "winter" | "spring" | "summer" | "fall" | null;
  start?: string | null; // "2026-10-07"／"2026-10"／"2026"
  // 検索レスポンスに含まれる前作・続編（PREQUEL/SEQUEL）のアニメID。
  // 検索結果のシリーズまとめ表示にだけ使う（追加APIは呼ばない）
  relatedIds?: number[];
};
function currentSeason(): { season: string; seasonYear: number } {
  const jst = new Date(Date.now() + 9 * 3600 * 1000);
  const m = jst.getUTCMonth() + 1;
  const y = jst.getUTCFullYear();
  if (m <= 3) return { season: "WINTER", seasonYear: y };
  if (m <= 6) return { season: "SPRING", seasonYear: y };
  if (m <= 9) return { season: "SUMMER", seasonYear: y };
  return { season: "FALL", seasonYear: y };
}
function nextSeason(): { season: string; seasonYear: number } {
  const c = currentSeason();
  const order = ["WINTER", "SPRING", "SUMMER", "FALL"];
  const i = order.indexOf(c.season);
  return i === 3
    ? { season: "WINTER", seasonYear: c.seasonYear + 1 }
    : { season: order[i + 1], seasonYear: c.seasonYear };
}
const SEASON_QUERY = `
query ($season: MediaSeason, $seasonYear: Int) {
  Page(page: 1, perPage: 40) {
    media(season: $season, seasonYear: $seasonYear, type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
      id title { native romaji } format status coverImage { large }
    }
  }
}`;
async function fetchPopularOf(season: string, seasonYear: number): Promise<SeasonAnime[]> {
  const data = await gql<{ Page: { media: any[] } }>(SEASON_QUERY, { season, seasonYear });
  return (data.Page.media ?? []).map((m) => ({
    id: m.id,
    title: String(m.title?.native ?? m.title?.romaji ?? ""),
    coverUrl: String(m.coverImage?.large ?? ""),
    format: formatJa(String(m.format ?? "")),
    status: statusJa(String(m.status ?? "")),
  }));
}

export async function fetchSeasonPopular(): Promise<SeasonAnime[]> {
  const { season, seasonYear } = currentSeason();
  return fetchPopularOf(season, seasonYear);
}

// 今期・来期・前期の人気作をまとめて取得（サイトマップ用）。
// 1シーズンでも取れれば結果を返し、全滅したときだけ throw する。
export async function fetchPopularAroundNow(): Promise<SeasonAnime[]> {
  const c = currentSeason();
  const n = nextSeason();
  const order = ["WINTER", "SPRING", "SUMMER", "FALL"];
  const ci = order.indexOf(c.season);
  const p =
    ci === 0
      ? { season: "FALL", seasonYear: c.seasonYear - 1 }
      : { season: order[ci - 1], seasonYear: c.seasonYear };

  const results = await Promise.allSettled([
    fetchPopularOf(c.season, c.seasonYear),
    fetchPopularOf(n.season, n.seasonYear),
    fetchPopularOf(p.season, p.seasonYear),
  ]);
  const ok = results.filter((r) => r.status === "fulfilled");
  if (ok.length === 0) {
    const first = results[0];
    throw first.status === "rejected" ? first.reason : new Error("AniList season fetch failed");
  }
  const seen = new Set<number>();
  const out: SeasonAnime[] = [];
  for (const r of ok) {
    for (const a of (r as PromiseFulfilledResult<SeasonAnime[]>).value) {
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      out.push(a);
    }
  }
  return out;
}
// ---- 検索（クライアントから呼ぶ・18禁除外） ----
// typeがnull（すべて）のときは type 条件をクエリから外す（type:null だと0件になるため）
export async function searchAnime(
  query: string,
  type: "ANIME" | "MANGA" | null,
  signal?: AbortSignal
): Promise<SeasonAnime[]> {
  if (!query.trim()) return [];
  const typeVar = type ? "$type: MediaType, " : "";
  const typeArg = type ? ", type: $type" : "";
  const gqlQuery = `
query (${typeVar}$search: String) {
  Page(page: 1, perPage: 24) {
    media(search: $search, isAdult: false, sort: SEARCH_MATCH${typeArg}) {
      id title { native romaji } format status coverImage { large }
    }
  }
}`;
  const variables: Record<string, unknown> = { search: query };
  if (type) variables.type = type;
  const res = await fetch(ANILIST, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: gqlQuery, variables }),
    signal,
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const json = await res.json();
  const media = json?.data?.Page?.media ?? [];
  return media.map((m: any) => ({
    id: m.id,
    title: String(m.title?.native ?? m.title?.romaji ?? ""),
    coverUrl: String(m.coverImage?.large ?? ""),
    format: formatJa(String(m.format ?? "")),
    status: statusJa(String(m.status ?? "")),
  }));
}
// 検索結果の放送年・季節・開始日（AniList の season / seasonYear / startDate から）
function datesOf(m: any): Pick<SeasonAnime, "seasonYear" | "season" | "start"> {
  const sd = m?.startDate ?? {};
  const p2 = (n: number) => String(n).padStart(2, "0");
  return {
    seasonYear: typeof m?.seasonYear === "number" ? m.seasonYear : typeof sd.year === "number" ? sd.year : null,
    season: m?.season ? (String(m.season).toLowerCase() as SeasonAnime["season"]) : null,
    start: sd.year ? (sd.month ? (sd.day ? `${sd.year}-${p2(sd.month)}-${p2(sd.day)}` : `${sd.year}-${p2(sd.month)}`) : `${sd.year}`) : null,
  };
}
const DATE_FIELDS = "season seasonYear startDate { year month day }";

// ---- 汎用検索（フリーワード＋種別＋状態＋#ジャンルタグ＋ソート・18禁除外） ----
export type SearchOpts = {
  search: string;
  type: "ANIME" | "MANGA" | null;
  status: string | null; // RELEASING / FINISHED / NOT_YET_RELEASED
  genres: string[];
  sort: string; // match / trending / popular / score / new
  season?: "current" | "next" | boolean; // current/true=今期, next=来期
  format?: string | null; // MOVIE など
};
const SORT_MAP: Record<string, string> = {
  match: "SEARCH_MATCH",
  trending: "TRENDING_DESC",
  popular: "POPULARITY_DESC",
  score: "SCORE_DESC",
  new: "START_DATE_DESC",
  old: "START_DATE",
  name: "TITLE_NATIVE",
};
export const SEARCH_PER_PAGE = 30;

// ページ指定つき検索。hasNextPageも返すので無限スクロールに使える。
export async function searchMediaPage(
  opts: SearchOpts,
  page: number,
  signal?: AbortSignal
): Promise<{ items: SeasonAnime[]; hasNextPage: boolean; lastPage: number }> {
  const { search, type, status, genres, sort } = opts;
  const sortVal =
    sort === "match" && !search ? "POPULARITY_DESC" : SORT_MAP[sort] ?? "SEARCH_MATCH";
  const vars: Record<string, unknown> = { sort: [sortVal], isAdult: false, page };
  const args = ["sort: $sort", "isAdult: $isAdult"];
  const defs = ["$sort: [MediaSort]", "$isAdult: Boolean", "$page: Int"];
  if (search) {
    vars.search = search;
    args.push("search: $search");
    defs.push("$search: String");
  }
  if (type) {
    vars.type = type;
    args.push("type: $type");
    defs.push("$type: MediaType");
  }
  if (status) {
    vars.status = status;
    args.push("status: $status");
    defs.push("$status: MediaStatus");
  }
  if (genres.length > 0) {
    vars.genres = genres;
    args.push("genre_in: $genres");
    defs.push("$genres: [String]");
  }
  if (opts.season) {
    const cs = opts.season === "next" ? nextSeason() : currentSeason();
    vars.season = cs.season;
    vars.seasonYear = cs.seasonYear;
    args.push("season: $season", "seasonYear: $seasonYear");
    defs.push("$season: MediaSeason", "$seasonYear: Int");
  }
  if (opts.format) {
    vars.format = opts.format;
    args.push("format: $format");
    defs.push("$format: MediaFormat");
  }
  const q = `query (${defs.join(", ")}) {
  Page(page: $page, perPage: ${SEARCH_PER_PAGE}) {
    pageInfo { hasNextPage lastPage }
    media(${args.join(", ")}) {
      id title { native romaji } format status coverImage { large } ${DATE_FIELDS}
      relations { edges { relationType node { id type } } }
    }
  }
}`;
  const res = await fetch(ANILIST, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: q, variables: vars }),
    signal,
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const json = await res.json();
  const media = json?.data?.Page?.media ?? [];
  const hasNextPage = !!json?.data?.Page?.pageInfo?.hasNextPage;
  const lastPage = Number(json?.data?.Page?.pageInfo?.lastPage ?? 1) || 1;
  return {
    items: media.map((m: any) => {
      // 同一レスポンス内の前作・続編IDだけを控える（推測グループ化はしない）
      const relatedIds: number[] = [];
      for (const e of m.relations?.edges ?? []) {
        const rel = String(e?.relationType ?? "");
        if ((rel === "SEQUEL" || rel === "PREQUEL") && e?.node?.type === "ANIME" && typeof e.node.id === "number") {
          relatedIds.push(e.node.id);
        }
      }
      return {
        id: m.id,
        title: String(m.title?.native ?? m.title?.romaji ?? ""),
        coverUrl: String(m.coverImage?.large ?? ""),
        format: formatJa(String(m.format ?? "")),
        status: statusJa(String(m.status ?? "")),
        ...datesOf(m),
        relatedIds,
      };
    }),
    hasNextPage,
    lastPage,
  };
}

// 後方互換：1ページ目のみ返す薄いラッパー。
export async function searchMedia(
  opts: SearchOpts,
  signal?: AbortSignal
): Promise<SeasonAnime[]> {
  return (await searchMediaPage(opts, 1, signal)).items;
}

// 複数作品の表紙画像を一括取得（特集ページの画像自動補完用）。id → coverURL
export async function fetchCovers(ids: number[]): Promise<Record<number, string>> {
  const uniq = [...new Set(ids)].filter((n) => Number.isFinite(n));
  if (uniq.length === 0) return {};
  const query = `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { id coverImage { large } } } }`;
  try {
    const res = await anilistFetch(JSON.stringify({ query, variables: { ids: uniq } }));
    if (!res.ok) return {};
    const media = (await res.json())?.data?.Page?.media ?? [];
    const map: Record<number, string> = {};
    for (const m of media) map[m.id] = String(m.coverImage?.large ?? "");
    return map;
  } catch {
    return {};
  }
}

// 記事内の作品カード用：表紙＋日本語タイトル＋形式をまとめて取得
export type WorkBrief = { id: number; title: string; cover: string; format: string };

export async function fetchWorkBriefs(ids: number[]): Promise<Record<number, WorkBrief>> {
  const uniq = [...new Set(ids)].filter((n) => Number.isFinite(n));
  if (uniq.length === 0) return {};
  const query = `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) {
    id title { native romaji } coverImage { large } format
  } } }`;
  try {
    const res = await anilistFetch(JSON.stringify({ query, variables: { ids: uniq } }));
    if (!res.ok) return {};
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const media = (await res.json())?.data?.Page?.media ?? [];
    const map: Record<number, WorkBrief> = {};
    for (const m of media as any[]) {
      map[m.id] = {
        id: m.id,
        title: String(m.title?.native ?? m.title?.romaji ?? ""),
        cover: String(m.coverImage?.large ?? ""),
        format: formatJa(String(m.format ?? "")),
      };
    }
    /* eslint-enable @typescript-eslint/no-explicit-any */
    return map;
  } catch {
    return {};
  }
}

// 作品ごとの話数（カレンダーの回数に使う）。50件ずつまとめて問い合わせる
export async function fetchEpisodes(ids: number[]): Promise<Record<number, number | null>> {
  const uniq = [...new Set(ids)].filter((n) => Number.isInteger(n) && n > 0);
  const map: Record<number, number | null> = {};
  const query = `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { id episodes } } }`;
  for (let i = 0; i < uniq.length; i += 50) {
    try {
      const res = await anilistFetch(JSON.stringify({ query, variables: { ids: uniq.slice(i, i + 50) } }), { next: { revalidate: 21600 } });
      if (!res.ok) continue;
      /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
      for (const m of ((await res.json())?.data?.Page?.media ?? []) as any[]) map[m.id] = typeof m.episodes === "number" ? m.episodes : null;
    } catch {
      /* 話数が分からなければ、カレンダーは次回の1回だけになる */
    }
  }
  return map;
}

// 検索語ごとに AniList を検索した結果（題名の一致は呼び出し側で確かめる）。
// 1回の問い合わせに複数の検索をまとめる（別名を付けて並べる）ので、何作品あっても1回で済む
export type TitleCandidate = { id: number; cover: string; native: string; status: string };
export async function searchAnimeTitles(titles: string[]): Promise<TitleCandidate[][]> {
  if (titles.length === 0) return [];
  const parts = titles.map(
    (t, i) =>
      `q${i}: Page(perPage: 8) { media(search: ${JSON.stringify(t)}, type: ANIME, isAdult: false) { id status title { native } coverImage { large } } }`
  );
  const res = await anilistFetch(JSON.stringify({ query: `query {\n${parts.join("\n")}\n}` }));
  if (!res.ok) return titles.map(() => []);
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const data = ((await res.json())?.data ?? {}) as Record<string, any>;
  return titles.map((_, i) =>
    ((data[`q${i}`]?.media ?? []) as any[]).map((m) => ({
      id: Number(m.id),
      cover: String(m.coverImage?.large ?? ""),
      native: String(m.title?.native ?? ""),
      status: String(m.status ?? ""),
    }))
  );
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

// 作品の人気（AniList の登録者数）。一覧を人気順に並べるのに使う。50件ずつ順に問い合わせる
export async function fetchPopularity(ids: number[]): Promise<Record<number, number>> {
  const uniq = [...new Set(ids)].filter((n) => Number.isFinite(n));
  const query = `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { id popularity } } }`;
  const map: Record<number, number> = {};
  for (let i = 0; i < uniq.length; i += 50) {
    const res = await anilistFetch(JSON.stringify({ query, variables: { ids: uniq.slice(i, i + 50) } }), { next: { revalidate: 21600 } });
    if (!res.ok) continue;
    const media = ((await res.json())?.data?.Page?.media ?? []) as { id: number; popularity?: number }[];
    for (const m of media) map[m.id] = m.popularity ?? 0;
  }
  return map;
}

// ---- スタジオ / 人物（声優・スタッフ）検索＋入力補完 ----
type MediaNode = {
  id: number;
  title?: { native?: string; romaji?: string };
  coverImage?: { large?: string };
  format?: string;
  status?: string;
  isAdult?: boolean;
};
function mapMediaNode(m: MediaNode): SeasonAnime {
  return {
    id: m.id,
    title: String(m.title?.native ?? m.title?.romaji ?? ""),
    coverUrl: String(m.coverImage?.large ?? ""),
    format: formatJa(String(m.format ?? "")),
    status: statusJa(String(m.status ?? "")),
    ...datesOf(m),
  };
}

export type Suggestion = {
  kind: "work" | "studio" | "person";
  id: number;
  label: string;
  sub: string;
  cover: string;
};

// 日本語の通称 → AniList のスタジオ名（英語）別名辞書
const STUDIO_ALIASES: Record<string, string> = {
  "京アニ": "Kyoto Animation", "京都アニメーション": "Kyoto Animation",
  "ジブリ": "Studio Ghibli", "スタジオジブリ": "Studio Ghibli",
  "まっぱ": "MAPPA", "マッパ": "MAPPA",
  "ぼんず": "Bones", "ボンズ": "Bones",
  "シャフト": "Shaft",
  "サンライズ": "Sunrise",
  "ぴえろ": "Pierrot", "ピエロ": "Pierrot",
  "アイジー": "Production I.G", "プロダクションアイジー": "Production I.G",
  "トリガー": "Trigger",
  "ウィット": "Wit Studio", "ウィットスタジオ": "Wit Studio",
  "動画工房": "Doga Kobo",
  "クローバーワークス": "CloverWorks",
  "デイヴィッドプロダクション": "David Production",
  "サイエンスサル": "Science SARU",
  "ポリゴンピクチュアズ": "Polygon Pictures",
  "ユーフォーテーブル": "ufotable", "ゆーふぉーてーぶる": "ufotable",
  "エイトビット": "8bit",
  "オレンジ": "Orange",
  "ピーエーワークス": "P.A. Works", "ぴーえーワークス": "P.A. Works",
  "ジェーシースタッフ": "J.C.Staff",
  "マッドハウス": "Madhouse",
};
function studioTerm(q: string): string {
  const t = q.trim();
  if (STUDIO_ALIASES[t]) return STUDIO_ALIASES[t];
  for (const k of Object.keys(STUDIO_ALIASES)) if (k.startsWith(t)) return STUDIO_ALIASES[k];
  return t;
}

// ここから下は AniList の生の応答（形が決まっていないJSON）を扱うので any を許可する
/* eslint-disable @typescript-eslint/no-explicit-any */
async function anilistData(
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<any> {
  const res = await fetch(ANILIST, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  return (await res.json())?.data ?? {};
}

// 作品サジェスト（タイトル）
export async function suggestWorks(q: string, signal?: AbortSignal, type?: "ANIME" | "MANGA" | null): Promise<Suggestion[]> {
  const s = q.trim();
  if (!s) return [];
  const d = await anilistData(
    `query ($q: String, $type: MediaType) { Page(perPage: 8) { media(search: $q, isAdult: false, sort: SEARCH_MATCH, type: $type) { id title { native romaji } coverImage { medium } format } } }`,
    { q: s, type: type ?? "ANIME" },
    signal
  );
  return (d?.Page?.media ?? []).map((m: any) => ({
    kind: "work" as const,
    id: m.id,
    label: String(m.title?.native ?? m.title?.romaji ?? ""),
    sub: formatJa(String(m.format ?? "")),
    cover: String(m.coverImage?.medium ?? ""),
  }));
}

// スタジオ（制作会社）サジェスト。日本語通称は別名辞書で英語名に変換して照会。
export async function suggestStudios(q: string, signal?: AbortSignal): Promise<Suggestion[]> {
  const s = q.trim();
  if (!s) return [];
  const d = await anilistData(
    `query ($q: String) { Page(perPage: 8) { studios(search: $q) { id name isAnimationStudio } } }`,
    { q: studioTerm(s) },
    signal
  );
  return (d?.Page?.studios ?? []).map((st: any) => ({
    kind: "studio" as const,
    id: st.id,
    label: String(st.name ?? ""),
    sub: st.isAnimationStudio ? "アニメ制作" : "制作会社",
    cover: "",
  }));
}

// 声優・スタッフサジェスト（日本語名でも当たる）
export async function suggestStaff(q: string, signal?: AbortSignal): Promise<Suggestion[]> {
  const s = q.trim();
  if (!s) return [];
  const d = await anilistData(
    `query ($q: String) { Page(perPage: 8) { staff(search: $q) { id name { native full } primaryOccupations } } }`,
    { q: s },
    signal
  );
  return (d?.Page?.staff ?? []).map((p: any) => ({
    kind: "person" as const,
    id: p.id,
    label: String(p.name?.native ?? p.name?.full ?? ""),
    sub: String(p.primaryOccupations?.[0] ?? "人物"),
    cover: "",
  }));
}

// スタジオ（制作会社）の作品をページングで
export async function studioWorksPage(
  id: number,
  page: number,
  signal?: AbortSignal
): Promise<{ items: SeasonAnime[]; hasNextPage: boolean; lastPage: number; name: string }> {
  const query = `query ($id: Int, $page: Int) {
  Studio(id: $id) {
    name
    media(sort: POPULARITY_DESC, page: $page, perPage: ${SEARCH_PER_PAGE}) {
      pageInfo { hasNextPage lastPage }
      nodes { id title { native romaji } format status coverImage { large } isAdult ${DATE_FIELDS} }
    }
  }
}`;
  const res = await fetch(ANILIST, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables: { id, page } }),
    signal,
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const st = (await res.json())?.data?.Studio ?? {};
  const conn = st.media ?? {};
  const items = ((conn.nodes ?? []) as MediaNode[]).filter((m) => !m.isAdult).map(mapMediaNode);
  return {
    items,
    hasNextPage: !!conn.pageInfo?.hasNextPage,
    lastPage: Number(conn.pageInfo?.lastPage ?? 1) || 1,
    name: String(st.name ?? ""),
  };
}

// 人物（声優・スタッフ）の関連作品をページングで（声優=characterMedia＋スタッフ=staffMediaを統合）
export async function personWorksPage(
  id: number,
  page: number,
  signal?: AbortSignal
): Promise<{ items: SeasonAnime[]; hasNextPage: boolean; lastPage: number; name: string }> {
  const query = `query ($id: Int, $page: Int) {
  Staff(id: $id) {
    name { native full }
    characterMedia(sort: POPULARITY_DESC, page: $page, perPage: ${SEARCH_PER_PAGE}) {
      pageInfo { hasNextPage lastPage }
      nodes { id title { native romaji } format status coverImage { large } isAdult ${DATE_FIELDS} }
    }
    staffMedia(sort: POPULARITY_DESC, page: $page, perPage: ${SEARCH_PER_PAGE}) {
      pageInfo { hasNextPage lastPage }
      nodes { id title { native romaji } format status coverImage { large } isAdult ${DATE_FIELDS} }
    }
  }
}`;
  const res = await fetch(ANILIST, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables: { id, page } }),
    signal,
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const s = (await res.json())?.data?.Staff ?? {};
  const cm = s.characterMedia ?? {};
  const sm = s.staffMedia ?? {};
  const seen = new Set<number>();
  const items: SeasonAnime[] = [];
  for (const m of [...(cm.nodes ?? []), ...(sm.nodes ?? [])] as MediaNode[]) {
    if (m.isAdult || seen.has(m.id)) continue;
    seen.add(m.id);
    items.push(mapMediaNode(m));
  }
  const hasNextPage = !!(cm.pageInfo?.hasNextPage || sm.pageInfo?.hasNextPage);
  const lastPage = Math.max(
    Number(cm.pageInfo?.lastPage ?? 1) || 1,
    Number(sm.pageInfo?.lastPage ?? 1) || 1
  );
  return { items, hasNextPage, lastPage, name: String(s.name?.native ?? s.name?.full ?? "") };
}

// ---- シリーズ関連作品（前作・続編チェーンをたどって全期・全クールを復元） ----
export type SeriesEntry = {
  id: number;
  title: string;
  format: string;
  episodes: number | null;
  isCurrent: boolean;
  cover: string; // カバー画像URL（一括登録時のWork.cover用）
  status: string; // AniList生値（RELEASING等）
  season: string | null;
  seasonYear: number | null;
  startYear: number | null;
  startMonth: number | null;
  startDay: number | null;
};
const RELATIONS_QUERY = `
query ($id: Int) {
  Media(id: $id) {
    id type format episodes status title { native romaji }
    coverImage { large } startDate { year month day } season seasonYear
    relations { edges { relationType node { id type format status episodes title { native romaji } } } }
  }
}`;

// 公開順の目安キー：開始日 → シーズン年・シーズン → AniList ID の順で安定フォールバック
const SEASON_MONTH: Record<string, number> = { WINTER: 1, SPRING: 4, SUMMER: 7, FALL: 10 };
function seriesSortKey(e: SeriesEntry): number {
  if (e.startYear) {
    return e.startYear * 10000 + (e.startMonth ?? 1) * 100 + (e.startDay ?? 1);
  }
  if (e.seasonYear) {
    return e.seasonYear * 10000 + (SEASON_MONTH[e.season ?? ""] ?? 1) * 100 + 1;
  }
  return Number.MAX_SAFE_INTEGER; // 日付不明は末尾（ID順で安定）
}

export type SeriesInfo = { chain: SeriesEntry[]; related: RelatedWork[]; complete: boolean };

// 同一セッション内の再取得・同時呼び出しを防ぐPromiseキャッシュ
// （失敗・不完全な結果は保持せず、次回開いたときに再取得する）
const seriesCache = new Map<number, Promise<SeriesInfo>>();

export function fetchSeriesInfo(startId: number): Promise<SeriesInfo> {
  const hit = seriesCache.get(startId);
  if (hit) return hit;
  const p = fetchSeriesInfoRaw(startId)
    .then((r) => {
      if (!r.complete) seriesCache.delete(startId);
      return r;
    })
    .catch((err) => {
      seriesCache.delete(startId);
      throw err;
    });
  seriesCache.set(startId, p);
  return p;
}

async function fetchSeriesInfoRaw(startId: number): Promise<SeriesInfo> {
  const visited = new Set<number>();
  const chain = new Map<number, SeriesEntry>();
  const related = new Map<number, RelatedWork>();
  const queue: number[] = [startId];
  const TV = new Set(["TV", "TV_SHORT", "ONA"]);
  let complete = true;
  let reqs = 0;
  const MAX_REQ = 14;
  while (queue.length > 0 && reqs < MAX_REQ) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    reqs++;
    let data: { Media?: any } | null = null;
    try {
      const res = await fetch(ANILIST, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: RELATIONS_QUERY, variables: { id } }),
      });
      if (!res.ok) throw new Error(String(res.status));
      data = (await res.json())?.data ?? null;
    } catch {
      complete = false;
      continue;
    }
    const m = data?.Media;
    if (!m) continue;
    if (m.type === "ANIME" && TV.has(m.format)) {
      chain.set(m.id, {
        id: m.id,
        title: String(m.title?.native ?? m.title?.romaji ?? ""),
        format: String(m.format ?? ""),
        episodes: typeof m.episodes === "number" ? m.episodes : null,
        isCurrent: m.id === startId,
        cover: String(m.coverImage?.large ?? ""),
        status: String(m.status ?? ""),
        season: m.season ? String(m.season) : null,
        seasonYear: typeof m.seasonYear === "number" ? m.seasonYear : null,
        startYear: typeof m.startDate?.year === "number" ? m.startDate.year : null,
        startMonth: typeof m.startDate?.month === "number" ? m.startDate.month : null,
        startDay: typeof m.startDate?.day === "number" ? m.startDate.day : null,
      });
    }
    for (const e of m.relations?.edges ?? []) {
      const rel = String(e.relationType ?? "");
      const node = e.node;
      if (!node?.id) continue;
      const isChainEdge =
        (rel === "SEQUEL" || rel === "PREQUEL") && node.type === "ANIME";
      if (isChainEdge) {
        if (!visited.has(node.id)) queue.push(node.id);
      } else if (node.id !== startId) {
        const t = String(node.title?.native ?? node.title?.romaji ?? "");
        if (t && !related.has(node.id)) {
          related.set(node.id, {
            id: node.id,
            title: t,
            relation: relationJa(rel),
            format: String(node.format ?? ""),
            mediaType: String(node.type ?? ""),
          });
        }
      }
    }
  }
  if (queue.length > 0) complete = false;
  return {
    // 公開順の目安（開始日→シーズン→ID）で安定ソート
    chain: [...chain.values()].sort((a, b) => {
      const ka = seriesSortKey(a), kb = seriesSortKey(b);
      return ka !== kb ? ka - kb : a.id - b.id;
    }),
    related: [...related.values()],
    complete,
  };
}

// AniListのジャンル英名 → 日本語表示（タグ検索用。フィルタは英名で行う）
export const GENRE_JA: Record<string, string> = {
  Action: "アクション",
  Adventure: "冒険",
  Comedy: "コメディ",
  Drama: "ドラマ",
  Ecchi: "エッチ",
  Fantasy: "ファンタジー",
  Horror: "ホラー",
  "Mahou Shoujo": "魔法少女",
  Mecha: "メカ",
  Music: "音楽",
  Mystery: "ミステリー",
  Psychological: "サイコロジカル",
  Romance: "恋愛",
  "Sci-Fi": "SF",
  "Slice of Life": "日常",
  Sports: "スポーツ",
  Supernatural: "超常",
  Thriller: "スリラー",
};
export const genreJa = (g: string) => GENRE_JA[g] ?? g;
/* eslint-enable @typescript-eslint/no-explicit-any */
