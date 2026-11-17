// 配信サービスの正規化と、しょぼいカレンダー由来のネット配信キャッシュ(cache/streamSchedule)の利用。
// Functions側の functions/lib/streaming.js と同じ正規化ルールを使う。
import { doc, getDoc } from "firebase/firestore/lite";
import { db } from "@/lib/firebase";
import { isHiddenService } from "@/lib/anilist";
import { normTitle } from "@/lib/home";

export type StreamService = { key: string; name: string };

// 表記ゆれ → { key: 比較キー, name: 表示名 }。順序に意味あり（例:「dアニメストア ニコニコ支店」はdアニメ優先）
const SERVICE_DEFS: { key: string; name: string; re: RegExp }[] = [
  { key: "d-anime", name: "dアニメストア", re: /d\s?anime|danime|dアニメ/i },
  { key: "abema", name: "ABEMA", re: /abema|アベマ/i },
  { key: "netflix", name: "Netflix", re: /netflix|ネットフリックス/i },
  { key: "prime-video", name: "Prime Video", re: /prime|amazon|プライム/i },
  { key: "u-next", name: "U-NEXT", re: /u-?next/i },
  { key: "hulu", name: "Hulu", re: /hulu/i },
  { key: "fod", name: "FOD", re: /fod/i },
  { key: "dmm-tv", name: "DMM TV", re: /dmm/i },
  { key: "lemino", name: "Lemino", re: /lemino/i },
  { key: "telasa", name: "TELASA", re: /telasa/i },
  { key: "disney-plus", name: "Disney+", re: /disney|ディズニー/i },
  { key: "niconico", name: "ニコニコ", re: /niconico|ニコニコ/i },
  { key: "bandai-channel", name: "バンダイチャンネル", re: /bandai|バンダイ/i },
  { key: "anime-times", name: "アニメタイムズ", re: /anime\s?times|アニメタイムズ/i },
];

// 公開/管理で共有する既知サービス一覧（表示順は SERVICE_DEFS の順）。同じ serviceKey を使う。
export const STREAM_SERVICES: StreamService[] = SERVICE_DEFS.map((d) => ({
  key: d.key,
  name: d.name,
}));

// serviceKey → 表示名（未知キーはそのまま返す）
export function serviceNameOf(key: string): string {
  return SERVICE_DEFS.find((d) => d.key === key)?.name ?? key;
}

// 各サービスの「公式サイト内検索」URL（作品ページの推測リンクは作らない。
// 確認作業のために公式の検索結果へ作品名を渡すだけの用途）
const SEARCH_URLS: Record<string, (q: string) => string> = {
  // 2026-10-23 確認：dアニメは sch?searchKey=（旧 tp_search はトップへ飛ばされる）、DMM TV は /vod/list/?keyword=（旧 /vod/search/ は404）
  "d-anime": (q) => `https://animestore.docomo.ne.jp/animestore/sch?searchKey=${q}`,
  "u-next": (q) => `https://video.unext.jp/freeword?query=${q}`,
  abema: (q) => `https://abema.tv/search?q=${q}`,
  netflix: (q) => `https://www.netflix.com/search?q=${q}`,
  "prime-video": (q) => `https://www.amazon.co.jp/s?k=${q}&i=instant-video`,
  hulu: (q) => `https://www.hulu.jp/search?q=${q}`,
  "dmm-tv": (q) => `https://tv.dmm.com/vod/list/?keyword=${q}`,
  lemino: (q) => `https://lemino.docomo.ne.jp/search?query=${q}`,
  fod: (q) => `https://fod.fujitv.co.jp/search/?keyword=${q}`,
  "disney-plus": (q) => `https://www.disneyplus.com/ja-jp/search?q=${q}`,
  telasa: (q) => `https://www.telasa.jp/search?q=${q}`,
  // 2026-11-02 確認：/search/?word= は語が効かず全作品が並ぶ。作品名の検索は /search/text/
  "bandai-channel": (q) => `https://www.b-ch.com/search/text/?search_txt=${q}`,
};

export function serviceSearchUrl(serviceKey: string, title: string): string | null {
  const f = SEARCH_URLS[serviceKey];
  return f ? f(encodeURIComponent(title)) : null;
}

// 一般の利用者に見せてよい検索リンク：ログインなしで検索結果が出ることを確かめたサービスだけ（2026-10-23 確認）。
// Netflix・Disney+ はログインしないと検索できない。Lemino・FOD は検索ページのアドレスが確かめられなかったので、
// ここには入れない（作品ページのリンクが無ければ「リンクなし」）。バンダイチャンネルは 2026-11-02 に確認して追加
const PUBLIC_SEARCH_OK = new Set(["d-anime", "u-next", "abema", "hulu", "dmm-tv", "telasa", "prime-video", "bandai-channel"]);

// 検索に使う作品名：「第3期」「Season2」などの期数より後ろを外す（続編も検索結果に並ぶように）
export function searchTitle(title: string): string {
  const t = title
    .normalize("NFKC")
    .replace(/\s*(第\s*\d+\s*期|season\s*\d+|\d+(st|nd|rd|th)\s*season|第\s*\d+\s*クール).*$/i, "")
    .trim();
  return t || title;
}

export function publicSearchUrl(serviceKey: string, title: string): string | null {
  return PUBLIC_SEARCH_OK.has(serviceKey) ? serviceSearchUrl(serviceKey, searchTitle(title)) : null;
}

// 既知サービスへ正規化。YouTube・海外専用・不明サービスは null（勝手に既知へ割り当てない）
export function normalizeService(raw: string): StreamService | null {
  const s = (raw || "").trim();
  if (!s || isHiddenService(s)) return null;
  for (const d of SERVICE_DEFS) if (d.re.test(s)) return { key: d.key, name: d.name };
  return null;
}

// 表示用：既知でないサービスも元の名前のまま許可（キーは小文字化した元名）
export function toService(raw: string): StreamService | null {
  const s = (raw || "").trim();
  if (!s || isHiddenService(s)) return null;
  return normalizeService(s) ?? { key: s.toLowerCase(), name: s };
}

// 設定の契約中サービス名（例:「ABEMA（プレミアム）」）→ 正規化キーの配列
export function subscribedServiceKeys(settingNames: string[]): string[] {
  const keys: string[] = [];
  for (const n of settingNames) {
    const s = normalizeService(n);
    if (s && !keys.includes(s.key)) keys.push(s.key);
  }
  return keys;
}

// ---- cache/streamSchedule（しょぼいカレンダーのネット配信枠。Functionsが更新） ----
export type StreamProgram = {
  pid: number;
  tid: number;
  title: string;
  count: number | null;
  stTime: number; // 配信開始(UNIX秒)
  chName: string;
  serviceKey: string;
  serviceName: string;
};

// cache/streamSchedule を読む。updatedAt は UNIX 秒。失敗したときは例外を投げる。
// ブラウザからは直接呼ばない（利用者が増えると通信料が増えるため。getStreamSchedule は窓口 /api/schedule/stream を読む）
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function fetchStreamSchedule(): Promise<{ programs: StreamProgram[]; updatedAt: number | null }> {
  const snap = await getDoc(doc(db, "cache", "streamSchedule"));
  const list = (snap.data()?.programs ?? []) as any[];
  const at = snap.data()?.updatedAt;
  const programs: StreamProgram[] = [];
  for (const p of list) {
    if (typeof p?.stTime !== "number" || !p?.serviceKey) continue;
    if (isHiddenService(String(p.chName ?? ""))) continue; // 念のためYouTube等を即時除外
    programs.push({
      pid: Number(p.pid ?? 0),
      tid: Number(p.tid ?? 0),
      title: String(p.title ?? ""),
      count: typeof p.count === "number" ? p.count : null,
      stTime: p.stTime as number,
      chName: String(p.chName ?? ""),
      serviceKey: String(p.serviceKey),
      serviceName: String(p.serviceName ?? p.chName ?? ""),
    });
  }
  const sec = typeof at?.seconds === "number" ? at.seconds : at?.toDate ? Math.floor(at.toDate().getTime() / 1000) : null;
  return { programs, updatedAt: sec };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

let schedCache: Promise<{ programs: StreamProgram[]; updatedAt: Date | null }> | null = null;

export function getStreamSchedule(): Promise<{ programs: StreamProgram[]; updatedAt: Date | null }> {
  if (schedCache) return schedCache;
  schedCache = (async () => {
    try {
      let r: { programs: StreamProgram[]; updatedAt: number | null };
      if (typeof window !== "undefined") {
        const res = await fetch("/api/schedule/stream");
        if (!res.ok) throw new Error(String(res.status));
        r = await res.json();
      } else {
        r = await fetchStreamSchedule();
      }
      return { programs: r.programs, updatedAt: r.updatedAt != null ? new Date(r.updatedAt * 1000) : null };
    } catch {
      schedCache = null; // 失敗は保持しない（次回再取得）
      return { programs: [], updatedAt: null };
    }
  })();
  return schedCache;
}

export function matchPrograms(title: string, programs: StreamProgram[]): StreamProgram[] {
  const wt = normTitle(title);
  if (!wt) return [];
  const out: StreamProgram[] = [];
  for (const p of programs) {
    const pt = normTitle(p.title);
    if (!pt) continue;
    // 双方向の包含一致。ただし短い側が4文字未満なら信頼度が低いので表示しない（誤表示防止を優先）
    if (Math.min(pt.length, wt.length) < 4) continue;
    if (pt.includes(wt) || wt.includes(pt)) out.push(p);
  }
  return out;
}

// AniListのリンクと番組表の配信枠を、正規化キーで一つに統合した表示用データ
export type MergedStream = {
  key: string;
  name: string;
  url?: string; // AniListにあるときだけ（推測リンクは作らない）
  nextAt?: number; // 次回配信(UNIX秒)。番組表に根拠があるときだけ
  nextEp?: number | null;
};

export function mergeStreaming(
  anilistLinks: { name: string; url: string }[],
  matched: StreamProgram[]
): MergedStream[] {
  const map = new Map<string, MergedStream>();
  // AniList側（元の並び順を維持）
  for (const l of anilistLinks) {
    const svc = toService(l.name);
    if (!svc) continue;
    if (!map.has(svc.key)) map.set(svc.key, { key: svc.key, name: svc.name, url: l.url || undefined });
  }
  // 番組表側：未来で最も近い配信枠をサービスごとに反映
  const now = Date.now() / 1000;
  for (const p of matched) {
    if (p.stTime < now) continue;
    const cur = map.get(p.serviceKey);
    if (cur) {
      if (cur.nextAt == null || p.stTime < cur.nextAt) {
        cur.nextAt = p.stTime;
        cur.nextEp = p.count;
      }
    } else {
      map.set(p.serviceKey, {
        key: p.serviceKey,
        name: p.serviceName,
        nextAt: p.stTime,
        nextEp: p.count,
      });
    }
  }
  return [...map.values()];
}
