// カレンダー登録（lib/calendarIcs.ts）の確認テスト。日時の直し方（24時以降）・期間の区切り・形式の決まりを確かめる。
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIcs, buildWorkIcs, calendarPath, googleAddUrl, occurrences, planWorkEvent } from "../lib/calendarIcs.ts";
import { parseSlot } from "../lib/watchTable.ts";

const base = { id: 1, title: "テスト作品", cover: "", via: "tv", where: "TOKYO MX", services: [] };
const at = (s) => Date.parse(s); // JST の時刻を "+09:00" 付きで書く

test("放送の枠の読み方", () => {
  assert.deepEqual(parseSlot("毎週水曜 24:00〜"), { day: 3, time: "24:00" });
  assert.deepEqual(parseSlot("日曜 23:30〜（AT-X）"), { day: 0, time: "23:30" });
  assert.deepEqual(parseSlot(""), { day: null, time: null });
});

test("開始日の前は、開始日から毎週。24:30 は翌日の 0:30 として書く", () => {
  const w = { ...base, day: 3, time: "24:30", start: "2027-01-06" }; // 水曜
  const ev = occurrences(w, at("2026-12-20T12:00:00+09:00"));
  assert.equal(ev.length > 0, true);
  const ics = buildIcs([w], at("2026-12-20T12:00:00+09:00"));
  assert.match(ics, /DTSTART;TZID=Asia\/Tokyo:20270107T003000/); // 1/6（水）24:30 → 1/7 0:30
  assert.equal(ics.includes("DTSTART;TZID=Asia/Tokyo:20270114T003000"), true);
});

test("開始日の曜日が枠の曜日と違うときは、開始日以降の最初のその曜日から", () => {
  const w = { ...base, day: 6, time: "22:00", start: "2027-01-05" }; // 火曜開始・土曜の枠
  const ev = occurrences(w, at("2027-01-01T00:00:00+09:00"));
  assert.equal(ev[0].date.toISOString().slice(0, 10), "2027-01-09");
});

test("予定は8週間先まで、1クール（13週）を超えない", () => {
  const w = { ...base, day: 5, time: "23:00", start: "2027-01-08" };
  const early = occurrences(w, at("2027-01-01T00:00:00+09:00"));
  assert.equal(early.length, 7); // 1/8〜2/19 の7回（56日後の2/26は含まない）
  const late = occurrences(w, at("2027-03-20T00:00:00+09:00"));
  assert.equal(late.every((e) => e.date.getTime() < Date.UTC(2027, 0, 8) + 13 * 7 * 86400000), true);
});

test("月しか分からない作品・曜日の無い作品は入れない", () => {
  assert.equal(occurrences({ ...base, day: 3, time: "23:00", start: "2027-01" }, Date.now()).length, 0);
  assert.equal(occurrences({ ...base, day: null, time: null, start: "2027-01-06" }, Date.now()).length, 0);
});

test("形式：改行は CRLF、1行75バイトまで、記号は逃がす", () => {
  const w = { ...base, title: "長い題名、セミコロン;もある" + "あ".repeat(40), day: 3, time: "23:00", start: "2027-01-06" };
  const ics = buildIcs([w], at("2027-01-01T00:00:00+09:00"));
  assert.equal(ics.startsWith("BEGIN:VCALENDAR\r\n"), true);
  for (const line of ics.split("\r\n")) assert.equal(new TextEncoder().encode(line).length <= 75, true);
  assert.match(ics, /SUMMARY:長い題名\、|SUMMARY:長い題名、セミコロン\;/);
});

test("アドレスは番号順・重複なし", () => {
  assert.equal(calendarPath([30, 5, 30, 12]), "/cal/anime.ics?n=mylist&w=5,12,30");
  assert.equal(calendarPath([2, 1], "table"), "/cal/anime.ics?n=table&w=1,2");
});

test("作品ページの追加：放送中は番組表の次回から最終話まで", () => {
  const now = at("2026-12-04T12:00:00+09:00");
  const st = at("2026-12-09T00:30:00+09:00") / 1000; // 12/8（火）24:30
  const ev = planWorkEvent({ id: 9, title: "放送中", episodes: 12, next: { st, ch: "TOKYO MX", count: 10 }, official: null, nowMs: now });
  assert.equal(ev.count, 3);
  assert.equal(ev.fromEp, 10);
  const ics = buildWorkIcs(ev, now);
  assert.match(ics, /DTSTART;TZID=Asia\/Tokyo:20261209T003000/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;COUNT=3/);
  assert.equal(ics.includes("X-WR-CALNAME"), false); // 購読ではない
  const g = new URL(googleAddUrl(ev));
  assert.equal(g.searchParams.get("dates"), "20261209T003000/20261209T010000");
  assert.equal(g.searchParams.get("recur"), "RRULE:FREQ=WEEKLY;COUNT=3");
  assert.equal(g.searchParams.get("ctz"), "Asia/Tokyo");
});

test("作品ページの追加：話数が分からない放送中の作品は次回の1回だけ", () => {
  const now = at("2026-12-04T12:00:00+09:00");
  const ev = planWorkEvent({ id: 9, title: "x", episodes: null, next: { st: now / 1000 + 3600, ch: "A", count: 3 }, official: null, nowMs: now });
  assert.equal(ev.count, 1);
  assert.equal(buildWorkIcs(ev, now).includes("RRULE"), false);
});

test("作品ページの追加：放送前は公式の開始日から。話数が未発表なら12回", () => {
  const official = { ...base, id: 2, day: 6, time: "25:00", start: "2027-01-09" };
  const ev = planWorkEvent({ id: 2, title: "x", episodes: null, next: null, official, nowMs: at("2026-12-04T00:00:00+09:00") });
  assert.equal(ev.count, 12);
  assert.equal(ev.guessedCount, true);
  assert.match(buildWorkIcs(ev, 0), /DTSTART;TZID=Asia\/Tokyo:20270110T010000/);
  // 3回放送したあとは、残りの回数だけ
  const later = planWorkEvent({ id: 2, title: "x", episodes: 12, next: null, official, nowMs: at("2027-01-27T00:00:00+09:00") });
  assert.equal(later.fromEp, 4);
  assert.equal(later.count, 9);
});

test("購読のカレンダー名", () => {
  assert.match(buildIcs([], 0, { name: "アニミル！ マイリスト" }), /X-WR-CALNAME:アニミル！ マイリスト/);
});
