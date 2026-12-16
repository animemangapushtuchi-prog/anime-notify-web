import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorkSeasonIndex, SEASON_TTL_SECONDS } from "../lib/workSeasonIndex.ts";

test("同じ季節を使い回し、作品ごとの行を元の順序で返す。季節の件数は変えない", async () => {
  const entries = [
    { anilistId: 1, serviceKey: "A" },
    { anilistId: 2, serviceKey: "B" },
    { anilistId: 1, serviceKey: "C" },
  ];
  const calls = [];
  const read = createWorkSeasonIndex(async (key) => {
    calls.push(key);
    return { loadedAt: Date.now(), meta: { seasonKey: key, confirmedCount: 3 }, entries };
  });
  assert.deepEqual((await read("fall", 1)).entries, [entries[0], entries[2]]);
  assert.deepEqual((await read("fall", 2)).entries, [entries[1]]);
  assert.deepEqual(await read("fall", 3), { meta: { seasonKey: "fall", confirmedCount: 3 }, entries: [] });
  assert.equal((await read("winter", 1)).meta.seasonKey, "winter");
  assert.deepEqual(calls, ["fall", "winter"]);
});

test("残り1秒の共有データは1秒で期限切れになり、更新待ちの古い内容を保存しない", async (t) => {
  const start = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now: start });
  const old = start - SEASON_TTL_SECONDS * 1000 + 1000;
  let calls = 0;
  const read = createWorkSeasonIndex(async () => {
    calls++;
    return { loadedAt: calls < 3 ? old : Date.now(), meta: null, entries: [{ anilistId: 1, version: calls }] };
  });
  const version = async () => (await read("catalog", 1)).entries[0].version;
  assert.equal(await version(), 1);
  t.mock.timers.tick(999);
  assert.equal(await version(), 1);
  t.mock.timers.tick(1);
  assert.equal(await version(), 2);
  assert.equal(await version(), 3);
  assert.equal(await version(), 3);
});

test("通信に失敗したら次の読み取りで再試行する", async () => {
  let calls = 0;
  const read = createWorkSeasonIndex(async () => {
    if (++calls === 1) throw new Error("offline");
    return { loadedAt: Date.now(), meta: null, entries: [{ anilistId: 1 }] };
  });
  await assert.rejects(read("catalog", 1), /offline/);
  assert.deepEqual((await read("catalog", 1)).entries, [{ anilistId: 1 }]);
});
