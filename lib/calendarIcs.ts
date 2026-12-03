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

export function buildIcs(works: MakerWork[], nowMs: number): string {
  const now = utcStamp(nowMs);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Animiru//Watch schedule//JA",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:アニミル！ 視聴予定",
    "X-WR-TIMEZONE:Asia/Tokyo",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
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
  for (const w of works) {
    for (const e of occurrences(w, nowMs)) {
      const where = e.where ? `${e.via === "stream" ? "配信：" : ""}${e.where}` : "";
      const desc = [
        `${e.title}${where ? `（${where}）` : ""}`,
        `${SITE}/work/${e.id}`,
        "日時は公式サイトで確かめたものです。放送局・地域・特番などで変わることがあります。",
        "アニミル！で作った予定です。",
      ].join("\n");
      lines.push(
        "BEGIN:VEVENT",
        `UID:${e.id}-${stamp(e.date, 0).slice(0, 8)}@animiru.com`,
        `DTSTAMP:${now}`,
        `DTSTART;TZID=Asia/Tokyo:${stamp(e.date, e.minutes)}`,
        "DURATION:PT30M",
        `SUMMARY:${esc(e.title)}`,
        ...(where ? [`LOCATION:${esc(where)}`] : []),
        `DESCRIPTION:${esc(desc)}`,
        `URL:${SITE}/work/${e.id}`,
        "TRANSP:TRANSPARENT",
        "END:VEVENT"
      );
    }
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

// カレンダーのアドレス（同じ作品の組なら同じアドレスになるよう、番号順に並べる）
export function calendarPath(ids: number[]): string {
  const list = [...new Set(ids)].filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b).slice(0, 60);
  return `/cal/anime.ics?w=${list.join(",")}`;
}
