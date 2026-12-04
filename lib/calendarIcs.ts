// 選んだ作品の放送・配信の予定を、カレンダーの形式（iCalendar / .ics）にする。画面に依存しない計算だけ。
//
// - 日時は公式サイトで確かめたテレビの枠、または確認済みの配信の曜日・時刻だけ（lib/watchTableServer.ts の MakerWork）
// - 放送開始日が日付まで分かっている作品だけ入れる（「1月」のように月しか分からない作品は、日付が決まって配信データが更新されたら自動で入る）
// - 最終回の日付は分からないので、予定は「今日から8週間先まで」だけ作り、カレンダーアプリが読み直すたびに先へ延ばす。
//   1クール（13週）を過ぎた分は作らない（2クール目の放送日を推測しないため）
// - 「24:30」は放送の慣習どおり、その曜日の深夜（翌日の0:30）として時刻を直す
import type { MakerWork } from "@/lib/watchTable";

const SITE = "https://www.animiru.com";
const DAY = 86400000;
const JST = 9 * 3600000;
const HORIZON_DAYS = 56;
const MAX_WEEKS = 13;
const PAST_DAYS = 7;

const two = (n: number) => String(n).padStart(2, "0");

// JST の暦の日付（UTC の 0時に置いた Date）
function jstDate(ms: number): Date {
  const d = new Date(ms + JST);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function stamp(d: Date, minutes: number): string {
  const t = new Date(d.getTime() + minutes * 60000);
  return `${t.getUTCFullYear()}${two(t.getUTCMonth() + 1)}${two(t.getUTCDate())}T${two(t.getUTCHours())}${two(t.getUTCMinutes())}00`;
}

function utcStamp(ms: number): string {
  const t = new Date(ms);
  return `${t.getUTCFullYear()}${two(t.getUTCMonth() + 1)}${two(t.getUTCDate())}T${two(t.getUTCHours())}${two(t.getUTCMinutes())}${two(t.getUTCSeconds())}Z`;
}

function esc(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// 1行75バイトまで（それより長い行は折り返す。日本語の文字の途中では切らない）
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export type CalEvent = { id: number; date: Date; minutes: number; title: string; where: string; via: MakerWork["via"] };

// 作品ごとの、これからの回（と直近1週間の回）
export function occurrences(w: MakerWork, nowMs: number): CalEvent[] {
  if (w.day == null || !w.time || !w.start || !/^\d{4}-\d{2}-\d{2}$/.test(w.start)) return [];
  const [h, m] = w.time.split(":").map(Number);
  const minutes = h * 60 + m;
  const [y, mo, d] = w.start.split("-").map(Number);
  const start = new Date(Date.UTC(y, mo - 1, d));
  // 開始日以降で、最初にその曜日になる日
  const first = new Date(start.getTime() + (((w.day - start.getUTCDay()) + 7) % 7) * DAY);
  const today = jstDate(nowMs);
  const from = today.getTime() - PAST_DAYS * DAY;
  const until = Math.min(today.getTime() + HORIZON_DAYS * DAY, first.getTime() + MAX_WEEKS * 7 * DAY);
  const out: CalEvent[] = [];
  for (let t = first.getTime(); t < until; t += 7 * DAY) {
    if (t < from) continue;
    out.push({ id: w.id, date: new Date(t), minutes, title: w.title, where: w.where, via: w.via });
  }
  return out;
}

const TIMEZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:Asia/Tokyo",
  "BEGIN:STANDARD",
  "DTSTART:19700101T000000",
  "TZOFFSETFROM:+0900",
  "TZOFFSETTO:+0900",
  "TZNAME:JST",
  "END:STANDARD",
  "END:VTIMEZONE",
];

const SOURCE_NOTE = {
  official: "日時は公式サイトで確かめたものです。放送局・地域・特番などで変わることがあります。",
  syobocal: "日時はしょぼいカレンダーの番組表（全局のうち最初の放送）です。休止・特番で変わることがあります。",
};

function eventLines(e: CalEvent, now: string, source: keyof typeof SOURCE_NOTE, rrule?: string): string[] {
  const where = e.where ? `${e.via === "stream" ? "配信：" : ""}${e.where}` : "";
  const desc = [
    `${e.title}${where ? `（${where}）` : ""}`,
    `${SITE}/work/${e.id}`,
    SOURCE_NOTE[source],
    "アニミル！で作った予定です。",
  ].join("\n");
  return [
    "BEGIN:VEVENT",
    `UID:${e.id}-${stamp(e.date, 0).slice(0, 8)}${rrule ? "-weekly" : ""}@animiru.com`,
    `DTSTAMP:${now}`,
    `DTSTART;TZID=Asia/Tokyo:${stamp(e.date, e.minutes)}`,
    ...(rrule ? [rrule] : []),
    "DURATION:PT30M",
    `SUMMARY:${esc(e.title)}`,
    ...(where ? [`LOCATION:${esc(where)}`] : []),
    `DESCRIPTION:${esc(desc)}`,
    `URL:${SITE}/work/${e.id}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

// 購読用（マイリスト・視聴表）。works＝公式の枠から毎週分を作る作品、programs＝番組表の実際の放送（放送中の作品）
export function buildIcs(
  works: MakerWork[],
  nowMs: number,
  opts: { name?: string; programs?: CalEvent[] } = {}
): string {
  const now = utcStamp(nowMs);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Animiru//Watch schedule//JA",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(opts.name ?? "アニミル！ 視聴予定")}`,
    "X-WR-TIMEZONE:Asia/Tokyo",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
    ...TIMEZONE,
  ];
  for (const w of works) for (const e of occurrences(w, nowMs)) lines.push(...eventLines(e, now, "official"));
  for (const e of opts.programs ?? []) lines.push(...eventLines(e, now, "syobocal"));
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

// ---- 作品ページの「カレンダーに追加」（購読ではなく、いつものカレンダーに毎週の予定を1つ足す） ----
// 購読にすると作品ごとに新しいカレンダーが増えてしまう（2026-12-04 シンさんの指摘）ため、作品ページは1回きりの追加にした。
// 日時の元は2つだけ：
//   1. 放送中の作品：しょぼいカレンダーの次回の放送（全局のうち最初）。話数が分かれば最終話まで毎週、分からなければ次回の1回だけ
//   2. 放送前の作品：公式サイトで確かめた開始日と枠。話数が未発表なら12回（1クール）と画面に書いて入れる
export type WorkEvent = {
  first: CalEvent; // 最初の回
  count: number; // 何回分（毎週）
  source: keyof typeof SOURCE_NOTE;
  fromEp: number | null; // 最初の回の話数（分かるとき）
  guessedCount: boolean; // 話数が未発表で12回にしたか
};

export const DEFAULT_COUNT = 12;

// UNIX 秒 → JST の暦の日付と、その日の分
export function eventAt(id: number, title: string, sec: number, where: string, via: MakerWork["via"]): CalEvent {
  const ms = sec * 1000;
  const d = new Date(ms + JST);
  return { id, title, date: jstDate(ms), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), where, via };
}

export function planWorkEvent(args: {
  id: number;
  title: string;
  episodes: number | null;
  next: { st: number; ch: string; count: number | null } | null; // しょぼいカレンダーの次回の放送
  official: MakerWork | null; // 公式の開始日と枠
  nowMs: number;
}): WorkEvent | null {
  const { id, title, episodes, next, official, nowMs } = args;
  if (next && next.st * 1000 > nowMs) {
    const known = episodes != null && next.count != null;
    const count = known ? Math.max(1, episodes! - next.count! + 1) : 1;
    return { first: eventAt(id, title, next.st, next.ch, "tv"), count, source: "syobocal", fromEp: next.count, guessedCount: false };
  }
  if (official && official.day != null && official.time && /^\d{4}-\d{2}-\d{2}$/.test(official.start ?? "")) {
    const [h, m] = official.time.split(":").map(Number);
    const minutes = h * 60 + m;
    const [y, mo, d] = official.start!.split("-").map(Number);
    const start = Date.UTC(y, mo - 1, d);
    const firstDay = start + (((official.day - new Date(start).getUTCDay()) + 7) % 7) * DAY;
    const total = episodes ?? DEFAULT_COUNT;
    // 過ぎた回は飛ばす（その回の放送時刻を過ぎたら）
    let k = 0;
    while (k < total && firstDay + k * 7 * DAY + minutes * 60000 - JST <= nowMs) k++;
    if (k >= total) return null;
    return {
      first: { id, title, date: new Date(firstDay + k * 7 * DAY), minutes, where: official.where, via: official.via },
      count: total - k,
      source: "official",
      fromEp: k + 1,
      guessedCount: episodes == null,
    };
  }
  return null;
}

// iPhone・Mac 用：作品ごとに毎週の予定1つ（RRULE）のファイル（まとめて選んだときは複数）。開くと「カレンダーに追加」が出る（購読ではない）
export function buildWorkIcs(evs: WorkEvent | WorkEvent[], nowMs: number): string {
  const list = Array.isArray(evs) ? evs : [evs];
  const now = utcStamp(nowMs);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Animiru//Add to calendar//JA",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...TIMEZONE,
    ...list.flatMap((ev) => eventLines(ev.first, now, ev.source, ev.count > 1 ? `RRULE:FREQ=WEEKLY;COUNT=${ev.count}` : undefined)),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

// 画面（ブラウザ）へ渡すための、日付を含まない形。at＝最初の回の UNIX 秒
export type PlainEvent = {
  id: number;
  title: string;
  at: number;
  count: number;
  where: string;
  via: MakerWork["via"];
  source: WorkEvent["source"];
  fromEp: number | null;
  guessedCount: boolean;
};

export function toPlain(ev: WorkEvent): PlainEvent {
  const e = ev.first;
  return {
    id: e.id,
    title: e.title,
    at: Math.round((e.date.getTime() + e.minutes * 60000 - JST) / 1000),
    count: ev.count,
    where: e.where,
    via: e.via,
    source: ev.source,
    fromEp: ev.fromEp,
    guessedCount: ev.guessedCount,
  };
}

export function fromPlain(p: PlainEvent): WorkEvent {
  return { first: eventAt(p.id, p.title, p.at, p.where, p.via), count: p.count, source: p.source, fromEp: p.fromEp, guessedCount: p.guessedCount };
}

// Google カレンダー用：予定の作成画面を開くアドレス（いつものカレンダーに入る）
export function googleAddUrl(ev: WorkEvent): string {
  const e = ev.first;
  const where = e.where ? `${e.via === "stream" ? "配信：" : ""}${e.where}` : "";
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${stamp(e.date, e.minutes)}/${stamp(e.date, e.minutes + 30)}`,
    ctz: "Asia/Tokyo",
    details: `${SITE}/work/${e.id}\n${SOURCE_NOTE[ev.source]}`,
    ...(where ? { location: where } : {}),
    ...(ev.count > 1 ? { recur: `RRULE:FREQ=WEEKLY;COUNT=${ev.count}` } : {}),
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

// カレンダーのアドレス（同じ作品の組なら同じアドレスになるよう、番号順に並べる）
export type CalendarKind = "mylist" | "table";
export const CALENDAR_NAME: Record<CalendarKind, string> = { mylist: "アニミル！ マイリスト", table: "アニミル！ 視聴表" };

export function calendarPath(ids: number[], kind: CalendarKind = "mylist"): string {
  const list = [...new Set(ids)].filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b).slice(0, 60);
  return `/cal/anime.ics?n=${kind}&w=${list.join(",")}`;
}
