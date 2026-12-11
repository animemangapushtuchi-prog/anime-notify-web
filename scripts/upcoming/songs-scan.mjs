// 冬アニメの公式サイトから「主題歌」に関係する行を集める（書き込むのは一時フォルダだけ。2026-12-10）
//   node scripts/upcoming/songs-scan.mjs            … 全作品（scan.mjs が保存した AniList の一覧を使う）
//   node scripts/upcoming/songs-scan.mjs 214049 ... … 指定した作品だけ
// 読み方の約束は scan.mjs と同じ：robots.txt に従う・AnimiruBot を名乗る（lib/officialSite.ts の CRAWLER_UA）・断られたら読まない。
// 1作品あたりトップ＋「音楽・主題歌」らしいページ最大3つ。歌詞は扱わない（行を取り出すのは曲名と歌手を確かめるためだけ）
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CACHE_DIR, readLedger, readJson, CONTENT } from "./common.mjs";

const { CRAWLER_UA, htmlToText, isSafePublicUrl } = await import(new URL("../../lib/officialSite.ts", import.meta.url).href);

export const SONG_DIR = join(CACHE_DIR, "songs");
mkdirSync(SONG_DIR, { recursive: true });

const onlyIds = process.argv.slice(2).map(Number).filter(Boolean);
const SONG_LINE = /主題歌|オープニング|エンディング|OP\s*テーマ|ED\s*テーマ|OP主題歌|ED主題歌|opening|ending/i;
const MAX_SUB = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- robots.txt（User-agent: * と AnimiruBot の Disallow/Allow だけを見る簡単な読み方） ----
const robotsCache = new Map();
async function robotsAllows(u) {
  if (!robotsCache.has(u.origin)) {
    let rules = null;
    try {
      const res = await fetch(u.origin + "/robots.txt", { headers: { "User-Agent": CRAWLER_UA }, signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        rules = { allow: [], disallow: [] };
        let applies = false;
        for (const raw of (await res.text()).split(/\r?\n/)) {
          const line = raw.replace(/#.*/, "").trim();
          const m = /^([\w-]+)\s*:\s*(.*)$/.exec(line);
          if (!m) continue;
          const k = m[1].toLowerCase();
          if (k === "user-agent") applies = m[2] === "*" || /animirubot/i.test(m[2]);
          else if (applies && k === "disallow" && m[2]) rules.disallow.push(m[2]);
          else if (applies && k === "allow" && m[2]) rules.allow.push(m[2]);
        }
      }
    } catch {
      rules = null;
    }
    robotsCache.set(u.origin, rules);
  }
  const rules = robotsCache.get(u.origin);
  if (!rules) return true;
  const path = u.pathname + u.search;
  const longest = (list) => list.filter((p) => path.startsWith(p.replace(/\*.*$/, ""))).reduce((n, p) => Math.max(n, p.length), -1);
  return longest(rules.allow) >= longest(rules.disallow);
}

async function fetchHtml(url, info = {}) {
  const res = await fetch(url, {
    headers: { "User-Agent": CRAWLER_UA, Accept: "text/html,application/xhtml+xml" },
    signal: AbortSignal.timeout(12000),
    redirect: "follow",
  });
  info.status = res.status;
  if (!res.ok) return null;
  const ctype = res.headers.get("content-type") ?? "";
  if (ctype && !/html|xml/i.test(ctype)) return null;
  const buf = new Uint8Array(await res.arrayBuffer()).slice(0, 2_000_000);
  let charset = (/charset=([\w-]+)/i.exec(ctype)?.[1] ?? "").toLowerCase();
  if (!charset) charset = (/<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder("latin1").decode(buf.slice(0, 4096)))?.[1] ?? "utf-8").toLowerCase();
  if (charset === "x-sjis" || charset === "sjis") charset = "shift_jis";
  let html;
  try {
    html = new TextDecoder(charset).decode(buf);
  } catch {
    html = new TextDecoder("utf-8").decode(buf);
  }
  return { html, finalUrl: res.url || url };
}

function songText(text) {
  const lines = text.split("\n");
  const keep = new Set();
  lines.forEach((l, i) => {
    if (SONG_LINE.test(l)) for (let j = i - 2; j <= i + 3; j++) if (j >= 0 && j < lines.length) keep.add(j);
  });
  return [...keep].sort((a, b) => a - b).map((i) => lines[i]).join("\n").slice(0, 8000);
}

const sameSite = (a, b) => a.hostname.replace(/^www\./, "") === b.hostname.replace(/^www\./, "");
function songLinks(html, base) {
  const scored = [];
  const re = /<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    let u;
    try {
      u = new URL(m[1].replace(/&amp;/g, "&"), base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol) || !sameSite(u, base) || u.href === base.href) continue;
    const label = htmlToText(m[2]);
    let score = 0;
    if (/music|song|theme/i.test(u.pathname)) score += 3;
    if (SONG_LINE.test(label)) score += 4;
    else if (/MUSIC|音楽/i.test(label)) score += 2;
    if (score > 0) scored.push({ url: u.href, score });
  }
  const seen = new Set();
  return scored
    .sort((a, b) => b.score - a.score)
    .map((s) => s.url)
    .filter((u) => (seen.has(u) ? false : (seen.add(u), true)))
    .slice(0, MAX_SUB);
}

async function collect(start) {
  if (!isSafePublicUrl(start)) return { status: "unreachable", pages: [] };
  const top = new URL(start);
  if (!(await robotsAllows(top))) return { status: "blocked", reason: "robots.txt", pages: [] };
  const info = {};
  const first = await fetchHtml(top.href, info).catch(() => null);
  if (!first) return { status: [401, 403, 429].includes(info.status) ? "blocked" : "unreachable", reason: `HTTP ${info.status ?? "-"}`, pages: [] };
  const pages = [];
  const t0 = songText(htmlToText(first.html));
  if (t0) pages.push({ url: first.finalUrl, text: t0 });
  for (const sub of songLinks(first.html, new URL(first.finalUrl))) {
    const u = new URL(sub);
    if (!isSafePublicUrl(u.href) || !(await robotsAllows(u))) continue;
    const r = await fetchHtml(u.href).catch(() => null);
    if (!r) continue;
    const t = songText(htmlToText(r.html));
    if (t) pages.push({ url: r.finalUrl, text: t });
    await sleep(300);
  }
  return { status: pages.length ? "ok" : "empty", pages };
}

// ---- 対象：scan.mjs が保存した AniList の一覧の公式サイト＋台帳の url 欄 ----
const media = readJson(join(CACHE_DIR, "anilist.json"), null);
if (!media) throw new Error("先に node scripts/upcoming/scan.mjs を実行してください（AniList の一覧が無い）");
const ledger = readLedger();
const content = readJson(CONTENT, { works: [] });
function startUrls(m) {
  const sites = (m.externalLinks ?? []).filter((l) => /official\s*site/i.test(l.site) && !/\/en\/?$|global/i.test(l.url));
  sites.sort((a, b) => (a.language === "Japanese" ? 0 : 1) - (b.language === "Japanese" ? 0 : 1));
  const extra = [...ledger.schedule.filter((r) => r.id === m.id).map((r) => r.url), ...content.works.filter((w) => w.id === m.id).map((w) => w.sourceUrl)];
  const songExtra = (readJson(new URL("./2027-winter.evidence.json", import.meta.url), {}).songs ?? []).filter((r) => r.id === m.id).map((r) => r.url);
  return [...new Set([...sites.map((l) => l.url).slice(0, 1), ...extra, ...songExtra].filter((u) => typeof u === "string" && /^https?:\/\//.test(u)))].slice(0, 3);
}

const targets = media.filter((m) => !onlyIds.length || onlyIds.includes(m.id));
let i = 0;
async function worker() {
  while (i < targets.length) {
    const m = targets[i++];
    const results = [];
    for (const u of startUrls(m)) results.push({ start: u, ...(await collect(u).catch((e) => ({ status: "error", reason: String(e), pages: [] }))) });
    writeFileSync(join(SONG_DIR, `${m.id}.json`), JSON.stringify({ id: m.id, title: m.title.native ?? m.title.romaji, fetchedAt: new Date().toISOString(), results }, null, 1));
    const lines = results.flatMap((r) => r.pages).flatMap((p) => p.text.split("\n")).filter((l) => SONG_LINE.test(l) && l.length < 200);
    console.log(`==== ${m.id} ${m.title.native ?? m.title.romaji} [${results.map((r) => r.status).join(",") || "公式サイトなし"}]`);
    for (const l of [...new Set(lines)].slice(0, 12)) console.log("  | " + l);
  }
}
await Promise.all([worker(), worker(), worker()]);
