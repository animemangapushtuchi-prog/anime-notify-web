// 作品一覧の「放送年・季節・放送開始日」（配信データに表紙が無い作品は表紙も）を AniList（無料）から取り、content/work-dates.json に書き出す（2026-12）。
// 一覧のページ（過去のアニメ・今期など）は、まずこのファイルを読む。ページを作るたびに AniList へ数百作品ぶん
// 問い合わせると、ビルドが AniList の回数制限で止まるため。ここに無い作品（新しく足した作品）だけページ側で問い合わせる。
//
// 対象：公開中の配信データ（2026年以降の各季節＋定番作品の枠 catalog）にある作品すべて。公開データは誰でも読める文書なので、ログイン不要。
// 使い方: node scripts/gen-work-dates.mjs   （作品を足したあと、ときどき実行して commit する）
import fs from "node:fs";

const BASE = "https://firestore.googleapis.com/v1/projects/anime-notify-app-86ccc/databases/(default)/documents/seasonStreamingPublic";
const OUT = new URL("../content/work-dates.json", import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function seasonKeys() {
  const now = new Date(Date.now() + 9 * 3600 * 1000);
  const keys = ["catalog"];
  for (let y = 2026; y <= now.getUTCFullYear() + 1; y++) for (const s of ["winter", "spring", "summer", "fall"]) keys.push(`${y}-${s}`);
  return keys;
}

// 表紙が配信データに入っていない作品（どの行にも coverImage が無い）を覚えておき、AniList の表紙を足す
const hasCover = new Set();
async function idsOf(key) {
  const r = await fetch(`${BASE}/${key}`);
  if (r.status === 404) return [];
  if (!r.ok) throw new Error(`${key}: ${r.status}`);
  const j = await r.json();
  const list = j.fields?.entries?.arrayValue?.values ?? [];
  return list
    .map((v) => {
      const id = Number(v.mapValue?.fields?.anilistId?.integerValue);
      if (id && v.mapValue?.fields?.coverImage?.stringValue) hasCover.add(id);
      return id;
    })
    .filter(Boolean);
}

const p2 = (n) => String(n).padStart(2, "0");
async function dates(ids) {
  const query = `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { id season seasonYear format startDate { year month day } coverImage { large } } } }`;
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    for (let tries = 0; ; tries++) {
      const r = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, variables: { ids: ids.slice(i, i + 50) } }),
      });
      if (r.status === 429 && tries < 5) {
        await sleep((Number(r.headers.get("retry-after")) || 30) * 1000 + 500);
        continue;
      }
      if (!r.ok) throw new Error(`AniList ${r.status}`);
      for (const m of (await r.json()).data.Page.media) {
        const sd = m.startDate ?? {};
        out[m.id] = {
          y: m.seasonYear ?? sd.year ?? null,
          s: m.season ? m.season.toLowerCase() : null,
          d: sd.year ? (sd.month ? (sd.day ? `${sd.year}-${p2(sd.month)}-${p2(sd.day)}` : `${sd.year}-${p2(sd.month)}`) : `${sd.year}`) : null,
          ...(m.format === "MOVIE" ? { m: 1 } : {}),
          ...(!hasCover.has(m.id) && m.coverImage?.large ? { c: m.coverImage.large } : {}),
        };
      }
      break;
    }
    process.stdout.write(`\r${Math.min(i + 50, ids.length)}/${ids.length}`);
    await sleep(2500); // AniList の回数制限（1分あたり）に余裕を持たせる
  }
  return out;
}

const all = new Set();
for (const k of seasonKeys()) for (const id of await idsOf(k)) all.add(id);
const ids = [...all].sort((a, b) => a - b);
console.log(`作品 ${ids.length}`);
const map = await dates(ids);
const sorted = Object.fromEntries(Object.keys(map).sort((a, b) => a - b).map((k) => [k, map[k]]));
fs.writeFileSync(OUT, JSON.stringify(sorted) + "\n");
console.log(`\n書き出し: content/work-dates.json（${Object.keys(sorted).length}作品）`);
