"use client";

// メール確認バナー。実メールで未認証（pending）のユーザーに、サイトを塞がず上部で認証を促す。
// 匿名ゲスト・旧IDアカウントには表示しない。
import { useState, type ReactNode } from "react";
import { useAuth, needsVerification, resendVerification } from "@/lib/auth";

export default function VerifyGate({ children }: { children: ReactNode }) {
  const { user, loading, refreshAccount } = useAuth();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);

  if (loading || !needsVerification(user)) return <>{children}</>;

  return (
    <>
      <div className="border-b border-amber/40 bg-amber-wash px-4 py-2.5">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="min-w-0 flex-1 text-xs leading-snug text-ink">
            📧 <span className="font-bold">メール確認待ち：</span>
            {user?.email} 宛の確認メールのリンクを開いてください。認証まで登録枠は5件です。
          </p>
          <div className="flex flex-none items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setChecked(false);
                try {
                  await refreshAccount();
                  setChecked(true);
                } finally {
                  setBusy(false);
                }
              }}
              className="rounded-full bg-amber-deep px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-60"
            >
              {busy ? "確認中…" : "認証を確認"}
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await resendVerification();
                  setSent(true);
                } catch {
                  /* noop */
                }
              }}
              className="rounded-full border border-amber bg-panel px-3 py-1.5 text-[11px] font-bold text-amber-ink"
            >
              再送
            </button>
          </div>
          {sent && <p className="w-full text-[11px] text-[#8FD6A8]">確認メールを再送しました。迷惑メールフォルダもご確認ください。</p>}
          {checked && needsVerification(user) && (
            <p className="w-full text-[11px] text-[#FF8A8A]">まだ認証を確認できませんでした。メールのリンクを開いてから再度お試しください。</p>
          )}
        </div>
      </div>
      {children}
    </>
  );
}
