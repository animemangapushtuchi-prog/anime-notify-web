// 来期の「いつから？」「放送順」（lib/seasonGuide.ts）の確認テスト
import { test } from "node:test";
import assert from "node:assert/strict";
import { seasonGuide, whenAnswer } from "../lib/seasonGuide.ts";

const w = (id, start, slot = "", kind = "tv") => ({ id, title: `作品${id}`, kind, start, slot, tv: "" });

test("放送順・いちばん多い日・いちばん多い週", () => {
  const g = seasonGuide([
    w(1, "2027-01-09", "毎週土曜 25:00〜"),
    w(2, "2027-01-01"),
    w(3, "2027-01-09", "毎週土曜 23:00〜"),
    w(4, "2027-01-07"),
    w(5, "2027-01"),
    w(6, "2027-02-19", "", "movie"),
  ]);
  assert.equal(g.tvCount, 5);
  assert.equal(g.movieCount, 1);
  assert.equal(g.datedCount, 4);
  assert.deepEqual(g.byDate.map((d) => d.date), ["2027-01-01", "2027-01-07", "2027-01-09"]);
  assert.deepEqual(g.byDate[2].works.map((x) => x.id), [3, 1]); // 同じ日は時刻順
  assert.equal(g.first.label, "2027年1月1日（金）");
  assert.equal(g.peak.count, 2);
  assert.deepEqual(g.busiestWeek, { from: "2027-01-04", to: "2027-01-10", count: 3 });
  assert.equal(g.monthOnly.length, 1);
  const a = whenAnswer("2027年冬アニメ", g, "2026-12-04");
  assert.match(a, /2027年1月1日（金）の「作品2」から放送が始まります/);
  assert.match(a, /1月4日〜1月10日の1週間に始まります/);
});
