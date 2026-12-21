import { test } from "node:test";
import assert from "node:assert/strict";
import { titleQuery, titleFilter } from "../lib/titleSearch.ts";
import { suggestWorks } from "../lib/anilist.ts";

const names = ["SAKAMOTO DAYS", "SAKAMOTO DAYS 第２クール", "SAKAMOTO DAYS 第2期"];
test("作品検索と冬の一覧でカナ・半角・空白・略称を同じように扱う", () => {
  for (const word of ["サカモトデイズ", "さかもとでいず", "ｻｶﾓﾄ ﾃﾞｲｽﾞ", "サカモト・デイズ", "サカデイ", "ＳＡＫＡＭＯＴＯ　ＤＡＹＳ", "sakamotodays"]) {
    assert.equal(titleQuery(word), names[0]);
    assert.deepEqual([...names, "坂本ですが？"].filter(titleFilter(word)), names);
  }
});
test("第2期と第2クールを混同しない", () => {
  for (const [word, i] of [["サカモトデイズ ２期",2], ["さかもとでいず 第2期",2], ["サカデイ 第2クール",1]]) {
    assert.equal(titleQuery(word), names[i]);
    assert.deepEqual(names.filter(titleFilter(word)), [names[i]]);
  }
  assert.deepEqual(names.filter(titleFilter("サカモトデイズ 第1期")), names.slice(0, 2));
});
test("別作品の読みや英字、入力途中と未登録の名前", () => {
  assert.equal(titleQuery("すぱい ふぁみりー"), "SPY×FAMILY");
  assert.equal(titleQuery("ワンピース"), "ONE PIECE");
  assert.equal(titleQuery("ばんどり！"), "BanG Dream!");
  assert.equal(titleQuery("あかねばなし"), "あかね噺");
  assert.equal(titleQuery("サカモトデ", true), "SAKAMOTO DAYS");
  for (const s of ["", "サカモト", "坂本ですが？", "サカモトデイズ外伝", "ONE", "推しの", "ダンダダン"]) assert.equal(titleQuery(s), s);
  assert.ok(titleFilter("ばンドリ")("BanG Dream! MyGO!!!!! // Ave Mujica"));
  assert.ok(titleFilter("マッシュル")("マッシュル-MASHLE- 三魔対争神覚者最終試験編"));
  assert.ok(titleFilter("でいず")("SAKAMOTO DAYS 第2期"));
  assert.ok(titleFilter("さかもと")("SAKAMOTO DAYS 第2期"));
  assert.ok(titleFilter("ひらやすみ")("ひらやすみ"));
});
test("候補はアニメ・漫画を区別し、成人向けを除外する", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    calls.push(JSON.parse(opts.body));
    return Response.json({data:{Page:{media:[{id:1,title:{native:names[0]},format:"TV"}]}}});
  });
  for (const type of ["ANIME", "MANGA"]) {
    const [item] = await suggestWorks(titleQuery("サカモトデイズ"), undefined, type);
    assert.equal(item.label, names[0]);
    const req = calls.at(-1);
    assert.deepEqual(req.variables, {q:names[0], type});
    assert.match(req.query, /isAdult: false/);
    assert.doesNotMatch(req.query, /type_in/);
  }
});
