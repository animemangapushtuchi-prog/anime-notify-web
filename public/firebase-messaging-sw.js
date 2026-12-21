/* FCM サービスワーカー：アプリを開いていない/別タブのとき、届いた通知をブラウザ通知として表示する。
   （compat SDKをCDNから読み込む定石。アプリ本体のFirebase v12とは独立） */
// 通知専用。タブを閉じ直さなくても更新したタップ処理を使えるようにする。
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

// Firebase より先に受け付け、1回のタップで開く画面を1つにする。
self.addEventListener("notificationclick", (event) => {
  event.stopImmediatePropagation();
  const data = event.notification.data;
  event.notification.close();
  // Firebase 10.13.2 が自動で付けるデータと、端末内テスト・旧版のデータに対応。
  const raw = data?.FCM_MSG?.data?.url || data?.url;
  const fallback = new URL("/notifications", self.location.origin);
  let target = fallback;
  if (typeof raw === "string") {
    try {
      const dest = new URL(raw, self.location.origin);
      if (dest.origin === self.location.origin && /^\/work\/\d+$/.test(dest.pathname)) {
        target = new URL(dest.pathname, self.location.origin);
      }
    } catch { /* 移動先が不明なら通知一覧へ */ }
  }
  event.waitUntil((async () => {
    // タブを探せない、選択中に閉じた、前面に出ない場合は新しく開く。
    try {
      const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const same = list.find(c => c.url === target.href && typeof c.focus === "function");
      if (same) {
        const focused = await same.focus();
        if (focused && focused.visibilityState !== "hidden") return;
      }
    } catch { /* 一覧取得・既存タブの選択に失敗したら、下の処理へ */ }
    return self.clients.openWindow(target.href);
  })());
});

importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBG0jHsv1_JH2sbkwZSHOMDt7zoWPu6_iQ",
  authDomain: "anime-notify-app-86ccc.firebaseapp.com",
  projectId: "anime-notify-app-86ccc",
  storageBucket: "anime-notify-app-86ccc.firebasestorage.app",
  messagingSenderId: "60964475196",
  appId: "1:60964475196:web:f6fe2150fae6b0339f4e39",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  // 通知付きのメッセージは Firebase が既に表示している。
  if (payload.notification) return;
  const { title, body, url } = payload.data || {};
  return self.registration.showNotification(title || "アニメ新着情報", {
    body: body || "", data: url ? { url } : {},
  });
});
