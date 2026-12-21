"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "@/components/Link";
import { useAuth } from "@/lib/auth";
import ProfileMenu from "@/components/ProfileMenu";
import MyListHome from "@/components/MyListHome";

export function HomeMenu({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { user, isGuest } = useAuth();
  return <>
    <button type="button" className="menu" aria-haspopup="dialog" aria-label="メニュー"
      onClick={() => dialog.current?.showModal()}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18M3 12h18M3 19h18" /></svg>
    </button>
    <dialog ref={dialog} aria-label="メニュー" onClick={e => {
      if (e.target !== e.currentTarget) return;
      const r = e.currentTarget.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.currentTarget.close();
    }}>
      <div className="heading"><h2>メニュー</h2>
        <button type="button" className="close" aria-label="閉じる" onClick={() => dialog.current?.close()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M5 19 19 5" /></svg>
        </button>
      </div>
      <div className="links" onClick={e => { if ((e.target as Element).closest("a")) dialog.current?.close(); }}>
        {children}
        {(!user || isGuest) && <Link href="/login">ログイン ›</Link>}
      </div>
      {user && <div className="account">アカウント<ProfileMenu /></div>}
    </dialog>
  </>;
}

export function HomePanels({ tonight, services, label, moon, screen }: {
  tonight: ReactNode; services: ReactNode; label: string; moon: ReactNode; screen: ReactNode;
}) {
  const [panel, setPanel] = useState("tv");
  return <>
    <div className="toggle" role="group" aria-label="探し方">
      <button type="button" aria-pressed={panel === "tv"} aria-controls="tv" onClick={() => setPanel("tv")}>{moon}{label}</button>
      <button type="button" aria-pressed={panel === "vod"} aria-controls="vod" onClick={() => setPanel("vod")}>{screen}配信先で探す</button>
    </div>
    <div className="split" data-panel={panel}>
      <section id="tv" aria-label={label}>{tonight}</section>
      <section id="vod" aria-label="配信先で探す">{services}</section>
    </div>
  </>;
}

// ログイン・ゲスト利用中の人には、これまでの進捗や視聴状態の操作を残す。
export function HomeLibrary({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading || !user) return children;
  return <MyListHome />;
}

export function HomeCover({ src, eager = false }: { src: string; eager?: boolean }) {
  const [failed, setFailed] = useState("");
  if (!src || src === failed) return <span className="no-cover">画像なし</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading={eager ? "eager" : "lazy"} onError={() => setFailed(src)} />;
}
