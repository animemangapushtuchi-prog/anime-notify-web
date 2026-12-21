import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../public/firebase-messaging-sw.js", import.meta.url), "utf8");
const origin = "https://www.animiru.com";
const inbox = origin + "/notifications";

function worker(windows = async () => []) {
  const events = {};
  const opened = [];
  const shown = [];
  let activated = false;
  const self = {
    location: { origin },
    addEventListener: (name, handler) => { events[name] = handler; },
    skipWaiting: async () => { activated = true; },
    clients: {
      matchAll: windows,
      openWindow: async (url) => { opened.push(url); },
    },
    registration: { showNotification: async (...args) => { shown.push(args); } },
  };
  runInNewContext(source, {
    self, URL,
    importScripts() { assert.equal(typeof events.notificationclick, "function"); },
    firebase: {
      initializeApp() {},
      messaging: () => ({ onBackgroundMessage: (fn) => { events.message = fn; } }),
    },
  });
  return {
    opened, shown, events,
    async install() {
      let waiting;
      events.install({ waitUntil(p) { waiting = p; } });
      await waiting;
      assert.equal(activated, true);
    },
    async tap(data) {
      let closes = 0, stopped = 0, waiting;
      events.notificationclick({
        notification: { data, close() { closes++; } },
        stopImmediatePropagation() { stopped++; },
        waitUntil(p) { waiting = p; },
      });
      assert.equal(typeof waiting?.then, "function");
      await waiting;
      assert.equal(stopped, 1);
      assert.equal(closes, 1);
    },
  };
}

const push = (url) => ({ FCM_MSG: { data: { url } } });

test("更新した通知処理を待機させずに有効化する", async () => {
  await worker().install();
});

test("タブを探せないときは通知一覧を開く", async () => {
  const w = worker(async () => { throw new Error("unavailable"); });
  await w.tap(push(inbox));
  assert.deepEqual(w.opened, [inbox]);
});

for (const [name, focus] of [
  ["タブが閉じられた", async () => { throw new Error("closed"); }],
  ["画面が背面に残る", async () => ({ visibilityState: "hidden", focused: false })],
]) {
  test(name + "場合も通知先を一度だけ新しく開く", async () => {
    const url = origin + "/work/204363";
    const w = worker(async () => [{ url, focus }]);
    await w.tap(push(url));
    assert.deepEqual(w.opened, [url]);
  });
}

test("前面に出せたら同じページをもう一つ開かない", async () => {
  let count = 0;
  const w = worker(async () => [{
    url: inbox,
    async focus() { count++; return { visibilityState: "visible", focused: true }; },
  }]);
  await w.tap(push(inbox));
  assert.equal(count, 1);
  assert.deepEqual(w.opened, []);
});

test("作品への移動、端末内テスト、リンクなし、サイト外のリンク", async () => {
  for (const [data, dest] of [
    [push("/work/123"), origin + "/work/123"],
    [push(origin + "/work/123"), origin + "/work/123"],
    [push(inbox), inbox],
    [{ url: "/notifications" }, inbox],
    [undefined, inbox],
    [push("https://example.org/work/123"), inbox],
    [push("/admin"), inbox],
  ]) {
    const w = worker();
    await w.tap(data);
    assert.deepEqual(w.opened, [dest]);
  }
});

test("自動表示される通知は重複させず、データだけの通知は作品を開く", async () => {
  const w = worker();
  await w.events.message({ notification: { title: "test" } });
  assert.equal(w.shown.length, 0);
  await w.events.message({ data: { title: "test", url: "/work/123" } });
  assert.equal(w.shown.length, 1);
  await w.tap(w.shown[0][1].data);
  assert.deepEqual(w.opened, [origin + "/work/123"]);
});
