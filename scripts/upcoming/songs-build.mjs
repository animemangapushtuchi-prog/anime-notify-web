// 台帳の songs を公式ページの本文、または手動で確認した記録で確かめてから書き出す。
//   node scripts/upcoming/songs-build.mjs
// 確かめること（1つでも満たさなければ何も書かずに止まる）
//   - 自動確認は同じ公式ページに evidence がすべてあること。手動確認は作品の公式URLと確認日を検査する
//   - 曲名（title）と歌手（artist）が、どちらも evidence の中に書かれている
//   - role は op / ed / theme（主題歌としか書かれていないとき）／ 曲名・歌手・evidence は短い（歌詞を写さない）
// 書き出すもの：content/upcoming/2027-winter.songs.json
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { SEASON, CACHE_DIR, LEDGER, ROOT, readJson, norm, pagesOf, todayJst } from "./common.mjs";

const ROLES = new Set(["op", "ed", "theme"]);
const OUT = join(ROOT, "content", "upcoming", `${SEASON}.songs.json`);
const ledger = readJson(LEDGER, null);
const songs = ledger?.songs ?? [];
const media = readJson(join(CACHE_DIR, "anilist.json"), []);
const known = new Set(media.map((m) => m.id));
const mediaOf = new Map(media.map((m) => [m.id, m]));
const today = todayJst();
const schedule = readJson(join(ROOT, "content", "upcoming", SEASON + ".json"), {});

function manualSource(id, manual, problems) {
  const sites = (mediaOf.get(id)?.externalLinks ?? [])
    .filter((link) => /^official\s*site$/i.test(link.site))
    .map((link) => link.url);
  sites.push(schedule.works?.find((work) => work.id === id)?.sourceUrl);
  const url = typeof manual?.url === "string" && URL.canParse(manual.url) ? new URL(manual.url) : null;
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password ||
      !sites.some((site) => site && URL.canParse(site) && new URL(site).host === url.host)) {
    problems.push("manual.url にこの作品の公式サイトで確認したページを指定してください");
  }
  const date = manual?.checkedAt;
  const time = Date.parse(date);
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== date || date > today) {
    problems.push("manual.checkedAt に今日までの正しい確認日を指定してください");
  } else if (Date.parse(today) - time > 30 * 86400000) {
    problems.push("手動確認から30日を過ぎました。公式ページを再確認して確認日を更新してください");
  }
  return url?.href;
}

const errors = [];
const out = [];
const seen = new Set();
for (const r of songs) {
  const where = `id=${r.id} ${r.role ?? "?"} 「${r.title ?? ""}」`;
  const p = [];
  if (!known.has(r.id)) p.push("AniList の冬の作品に無い id");
  if (!ROLES.has(r.role)) p.push("role は op / ed / theme");
  if (!r.title || String(r.title).length > 60) p.push("title が空か長すぎる");
  if (!r.artist || String(r.artist).length > 80) p.push("artist が空か長すぎる");
  const ev = Array.isArray(r.evidence) ? r.evidence : [r.evidence];
  if (!ev.length || ev.length > 2 || ev.some((e) => !e || String(e).length > 120)) p.push("evidence は1〜2行、1行120文字まで");
  const joined = norm(ev.join(""));
  if (r.title && !joined.includes(norm(r.title))) p.push("title が evidence に書かれていない");
  if (r.artist && !joined.includes(norm(r.artist))) p.push("artist が evidence に書かれていない");
  let sourceUrl;
  if (Object.hasOwn(r, "manual")) {
    sourceUrl = manualSource(r.id, r.manual, p);
  } else {
    const pages = pagesOf(readJson(join(CACHE_DIR, "songs", `${r.id}.json`), null));
    sourceUrl = pages.find((pg) => ev.every((e) => norm(pg.text).includes(norm(e))))?.url;
    if (!sourceUrl) p.push("evidence がすべて含まれる公式ページが見つからない（songs-scan.mjs をやり直すか、文を直す）");
  }
  const key = `${r.id}_${r.role}_${norm(r.title)}`;
  if (seen.has(key)) p.push("同じ曲が2回ある");
  seen.add(key);
  if (p.length) errors.push(`${where}：${p.join("／")}`);
  else out.push({ id: r.id, role: r.role, title: String(r.title).trim(), artist: String(r.artist).trim(), sourceUrl });
}

if (errors.length) {
  console.error(`確かめられない曲が ${errors.length} 件あります。何も書き出していません。`);
  for (const e of errors) console.error("  × " + e);
  process.exit(1);
}
const order = { op: 0, ed: 1, theme: 2 };
out.sort((a, b) => a.id - b.id || order[a.role] - order[b.role]);
const skip = (ledger?.songsSkip ?? []).map((s) => s.id);
// 作品の題名と表紙（AniList）も入れておく（ページ側で AniList に問い合わせなくて済むように）
const works = [...new Set(out.map((s) => s.id))].map((id) => {
  const m = mediaOf.get(id);
  return { id, title: m?.title?.native ?? m?.title?.romaji ?? "", cover: m?.coverImage?.extraLarge ?? "", format: m?.format ?? "" };
});
writeFileSync(OUT, JSON.stringify({ season: SEASON, checkedAt: today, works, songs: out }, null, 1) + "\n");
console.log(`OK：主題歌 ${out.length}曲・${new Set(out.map((s) => s.id)).size}作品 → ${OUT}`);
if (skip.length) console.log(`（記載はあるが曲名・歌手が確かめられない作品：${skip.length}）`);
