import { test } from "node:test";
import assert from "node:assert/strict";
import { feeLabel, releaseLabel, selectedSchedule } from "../lib/serviceDetails.ts";

test("サービスを指定すると他社の曜日は表示・曜日絞り込みに使わない", () => {
  const work = { weekly: "毎週月曜 24:00", services: [
    { key: "abema", weekly: "毎週月曜 24:00" },
    { key: "d-anime", weekly: "毎週金曜 25:00" },
    { key: "prime-video" },
  ] };
  assert.equal(selectedSchedule(work, "prime-video").weekly, null);
  assert.equal(selectedSchedule(work, "d-anime").weekly, "毎週金曜 25:00");
  assert.equal(selectedSchedule(work, "").weekly, "毎週月曜 24:00");
});

test("一挙配信は該当する作品・配信先・日付だけ", () => {
  const row = { anilistId: 174427, serviceKey: "prime-video", firstAvailableAt: 1809010800, weeklyDay: null };
  assert.equal(releaseLabel(row), "4月30日 24:00 全話一挙配信");
  assert.equal(releaseLabel({ ...row, serviceKey: "abema" }), "4月30日から");
  assert.equal(releaseLabel({ ...row, firstAvailableAt: null }), null);
  assert.equal(releaseLabel({ ...row, firstAvailableAt: 1809097200 }), "5月1日から");
});

test("料金の未確認・特典・追加契約は別々に案内する", () => {
  assert.match(feeLabel("prime-video", "included"), /プライム会員特典/);
  assert.match(feeLabel("prime-video", "unknown"), /未確認/);
  assert.match(feeLabel("prime-video", "channel"), /別途/);
  assert.match(feeLabel("prime-video", "rental"), /有料/);
});
