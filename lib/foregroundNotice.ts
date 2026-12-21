type IncomingNotice = {
  notification?: { title?: string; body?: string };
  data?: Record<string, string>;
};

// 端末の通知と同じく、このサイトの作品詳細か通知一覧だけを開く。
export function foregroundNotice(payload: IncomingNotice, origin: string) {
  const { notification, data } = payload;
  let href = "/notifications";
  if (data?.url) {
    try {
      const dest = new URL(data.url, origin);
      if (dest.origin === origin && /^\/work\/\d+$/.test(dest.pathname)) {
        href = dest.pathname;
      }
    } catch { /* 不明な移動先は通知一覧へ */ }
  }
  return {
    title: notification?.title?.trim() || data?.title?.trim() || "アニメ新着情報",
    body: notification?.body?.trim() || data?.body?.trim() || "",
    href,
  };
}

export type ForegroundNotice = ReturnType<typeof foregroundNotice>;
