import { test } from "node:test";
import assert from "node:assert/strict";
import { foregroundNotice } from "../lib/foregroundNotice.ts";

const origin = "https://www.animiru.com";

test("表示用の通知とデータだけの通知で、同じ件名・本文・リンクを表示する", () => {
  const text = { title: "配信入り", body: "配信が始まります" };
  for (const url of ["/work/204363", origin + "/work/204363"]) {
    for (const payload of [{ notification: text, data: { url } }, { data: { ...text, url } }]) {
      assert.deepEqual(foregroundNotice(payload, origin), { ...text, href: "/work/204363" });
    }
  }
});

test("移動先なし・一覧・不正なリンクは通知一覧へ", () => {
  for (const url of [undefined, "/notifications", origin + "/notifications", "https://[", "javascript:alert(1)", "//outside.invalid/work/3", "/admin", "/work/a"]) {
    assert.equal(foregroundNotice({ data: { url } }, origin).href, "/notifications");
  }
});

test("欠けた本文はデータ側から補い、空の通知にも開く先がある", () => {
  const notice = foregroundNotice({ notification: { title: "放送" }, data: { body: "第1話" } }, origin);
  assert.deepEqual(notice, { title: "放送", body: "第1話", href: "/notifications" });
  assert.equal(foregroundNotice({}, origin).href, "/notifications");
});
