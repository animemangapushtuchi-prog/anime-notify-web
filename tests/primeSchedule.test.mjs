import { test } from "node:test";
import assert from "node:assert/strict";
import { primeCards, startDates } from "../components/winter/primeSchedule.ts";

const entry = (id, fee, date) => ({
  serviceKey: "prime-video", anilistId: id, availability: fee, title: String(id),
  firstAvailableAt: date ? Date.parse(date + "T00:00:00+09:00") / 1000 : null,
});

test("冬のアマプラだけを重複なく集計し、放送日を配信日に流用しない", () => {
  const one = entry(1, "unknown");
  const rows = [one, one, entry(2, "included"), { ...one, anilistId: 3, serviceKey: "netflix" }];
  const cards = primeCards(rows, [{ id: 1, title: "作品", start: "2027-01-01" }]);
  assert.deepEqual(cards.map(c => c.id), [1, 2]);
  assert.equal(cards[0].fee, "unknown");
  assert.equal(cards[0].title, "作品");
  assert.equal(startDates(cards).length, 0);
  assert.equal(primeCards([{ ...one, availability: "rental" }], [])[0].fee, "rental");
});

test("初回のみの24時と毎週の深夜配信を同じ公表日の順で表示する", () => {
  const rows = [
    { ...entry(205130, "unknown", "2027-01-08"), weeklyTime: "25:53", weeklyDay: 5 },
    entry(208766, "included", "2027-01-08"),
    entry(174427, "unknown", "2027-04-30"),
    entry(4, "included", "2027-01-09"),
  ];
  assert.deepEqual(startDates(primeCards(rows, [])).map(c => [c.id, c.date, c.time, c.weekly]), [
    [208766, "2027-01-08", "24:00", false], [205130, "2027-01-08", "25:53", true],
    [4, "2027-01-09", "", false], [174427, "2027-04-30", "24:00", false],
  ]);
  assert.equal(primeCards([entry(208766, "included", "2027-01-09")], [])[0].time, "");
});
