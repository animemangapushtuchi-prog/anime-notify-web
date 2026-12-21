"use client";

// ログイン中は（許可済みなら）静かにトークンを登録し、前面通知をトーストで表示する。
// layout に一度だけ置く。
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { registerPushToken, subscribeForeground } from "@/lib/fcm";
import type { ForegroundNotice } from "@/lib/foregroundNotice";
import Link from "@/components/Link";

export function NotificationBanner({ notice, dismiss }: {
  notice: ForegroundNotice;
  dismiss: () => void;
}) {
  return (
    <aside
      aria-label="新着のお知らせ"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md px-3"
    >
      <Link
        href={notice.href}
        onClick={() => {
          if (window.location.pathname === notice.href) window.scrollTo(0, 0);
          dismiss();
        }}
        className="pointer-events-auto block touch-manipulation select-none rounded-2xl border border-white/20 bg-night-3 px-4 py-3 text-white shadow-xl hover:border-amber-ink focus-visible:outline-2 focus-visible:outline-amber-ink active:bg-[#34425a] [-webkit-touch-callout:none]"
      >
        <span className="block text-base font-bold [overflow-wrap:anywhere]">{notice.title}</span>
        {notice.body && (
          <span className="mt-1 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-white/90 [overflow-wrap:anywhere]">{notice.body}</span>
        )}
        <span className="mt-2 flex items-center gap-2 text-sm font-bold text-amber-ink">
          {notice.href === "/notifications" ? "通知一覧を開く" : "作品ページを開く"}
          <span aria-hidden="true">→</span>
        </span>
      </Link>
    </aside>
  );
}

export default function PushManager() {
  const { user } = useAuth();
  const [toast, setToast] = useState<{ owner: typeof user; notice: ForegroundNotice } | null>(null);

  useEffect(() => {
    if (!user) return;
    registerPushToken(user.uid).catch(() => {});

    let cancelled = false;
    let unsub: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    subscribeForeground((notice) => {
      if (cancelled) return;
      setToast({ owner: user, notice });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 12000);
    }).then((u) => {
      if (cancelled) u();
      else unsub = u;
    });

    return () => {
      cancelled = true;
      if (unsub) unsub();
      if (timer) clearTimeout(timer);
    };
  }, [user]);

  if (!user || !toast || toast.owner !== user) return null;
  return <NotificationBanner notice={toast.notice} dismiss={() => setToast(null)} />;
}
