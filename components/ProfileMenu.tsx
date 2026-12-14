"use client";

// 右上プロフィールメニュー（Flutter版のドロップダウン相当）。
import { useState } from "react";
import Link from "@/components/Link";
import { useAuth, logout } from "@/lib/auth";
import { auth } from "@/lib/firebase";

export default function ProfileMenu() {
  const { user, idLabel, isGuest } = useAuth();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const close = () => setOpen(false);

  async function handleDelete() {
    if (deleting) return;
    const first = isGuest
      ? "ゲストデータ（登録作品・視聴状況・通知設定）を削除します。削除後は復元できません。続けますか？"
      : "退会すると、登録した作品や課金状況などは二度と復元できなくなります。続けますか？";
    const second = isGuest ? "本当にゲストデータを削除してよろしいですか？" : "本当に退会してよろしいですか？";
    if (!window.confirm(first)) return;
    if (!window.confirm(second)) return;
    setDeleting(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error("no-auth");
      const res = await fetch(
        "https://asia-northeast1-anime-notify-app-86ccc.cloudfunctions.net/deleteAccount",
        { method: "POST", headers: { Authorization: `Bearer ${idToken}` } }
      );
      if (!res.ok) throw new Error("failed");
      await logout().catch(() => {});
      window.location.href = "/";
    } catch {
      setDeleting(false);
      window.alert("退会に失敗しました。時間をおいて再度お試しください。");
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="アカウント"
        className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-panel text-ink-2 transition hover:border-bell hover:text-ink"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={close} />
          <div className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-2xl border border-line bg-panel py-1 shadow-xl">
            {user ? (
              isGuest ? (
                <>
                  <p className="px-4 py-2.5 text-sm font-bold text-ink">👤 ゲスト利用中</p>
                  {/* ゲストの最重要導線：メール登録でデータ保護 */}
                  <Link
                    href="/login"
                    onClick={close}
                    className="mx-3 mb-1 block rounded-xl bg-amber-deep px-3 py-2 text-center text-xs font-bold text-white"
                  >
                    📧 メール登録してデータを保護
                  </Link>
                </>
              ) : (
                <p className="px-4 py-2.5 text-sm font-bold text-ink">ID: {idLabel}</p>
              )
            ) : (
              <Link href="/login" onClick={close} className="block px-4 py-2.5 text-sm font-bold text-amber">
                ログイン
              </Link>
            )}
            {/* 左サイドバーにあった個人の画面（2026-12 にサイドバーを廃止してここへ） */}
            <div className="my-1 border-t border-line" />
            <Link href="/me" onClick={close} className="block px-4 py-2 text-sm text-ink hover:bg-panel-2">
              マイリスト
            </Link>
            <Link href="/calendar" onClick={close} className="block px-4 py-2 text-sm text-ink hover:bg-panel-2">
              マイカレンダー
            </Link>
            <Link href="/notifications" onClick={close} className="block px-4 py-2 text-sm text-ink hover:bg-panel-2">
              通知
            </Link>
            <Link href="/settings" onClick={close} className="block px-4 py-2 text-sm text-ink hover:bg-panel-2">
              設定
            </Link>
            <div className="my-1 border-t border-line" />
            <Link
              href="/guide"
              onClick={close}
              className="block px-4 py-2 text-sm text-ink"
            >
              使い方ガイド
            </Link>
            <Link
              href="/survey"
              onClick={close}
              className="block px-4 py-2 text-sm text-ink"
            >
              アンケートに答える
            </Link>
            <a
              href="mailto:animemangapushtuchi@gmail.com"
              onClick={close}
              className="block px-4 py-2 text-sm text-ink"
            >
              お問い合わせ
            </a>
            <div className="my-1 border-t border-line" />
            <Link href="/terms" onClick={close} className="block px-4 py-2 text-sm text-ink">
              利用規約
            </Link>
            <Link href="/privacy" onClick={close} className="block px-4 py-2 text-sm text-ink">
              プライバシーポリシー
            </Link>
            {user && isGuest && (
              <>
                <div className="my-1 border-t border-line" />
                {/* 匿名状態でログアウトすると再ログインできないため、通常のログアウトは出さない */}
                <Link
                  href="/login"
                  onClick={close}
                  className="block px-4 py-2.5 text-sm font-bold text-amber"
                >
                  既存アカウントへログイン（データ統合）
                </Link>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="block w-full px-4 py-2.5 text-left text-xs text-ink-2 disabled:opacity-50"
                >
                  {deleting ? "削除中…" : "ゲストデータを削除"}
                </button>
              </>
            )}
            {user && !isGuest && (
              <>
                <div className="my-1 border-t border-line" />
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    close();
                  }}
                  className="block w-full px-4 py-2.5 text-left text-sm font-bold text-[#FF8A8A]"
                >
                  ログアウト
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="block w-full px-4 py-2.5 text-left text-xs text-ink-2 disabled:opacity-50"
                >
                  {deleting ? "退会処理中…" : "退会する"}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
