"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "@/components/winter/icons";

type Props = {
  title: string;
  label: ReactNode;
  children: ReactNode;
  className: string;
  service?: string;
  openOnRegistration?: boolean;
};

// 中身は閉じている間も保持。ログインから戻ったときの登録処理も従来どおり実行する。
export function WorkPopup({ title, label, children, className, service, openOnRegistration }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    if (openOnRegistration && new URLSearchParams(location.search).get("register") === "1") {
      ref.current?.showModal();
    }
  }, [openOnRegistration]);

  return <>
    <button type="button" data-k={service} className={className} aria-haspopup="dialog"
      onClick={() => ref.current?.showModal()}>{label}</button>
    <dialog ref={ref} className="work-popup" aria-labelledby={heading}
      onClick={e => {
        // カレンダーの選択画面は既存のページ共通部品が開く。
        if ((e.target as Element).closest(".calendar-add")) ref.current?.close();
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) ref.current?.close();
      }}>
      <div className="pophead">
        <h2 id={heading}>{title}</h2>
        <button type="button" className="close" aria-label="閉じる" onClick={() => ref.current?.close()}><Icon name="x" /></button>
      </div>
      {children}
    </dialog>
  </>;
}

export function ShareWork({ url }: { url: string }) {
  return <WorkPopup className="btn share-work" title="作品ページを共有" label={<>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 15V3M7 8l5-5 5 5M5 12H3v9h18v-9h-2" />
    </svg><span>共有</span>
  </>}>
    <input readOnly value={url} aria-label="作品ページのURL" onFocus={e => e.currentTarget.select()} onClick={e => e.currentTarget.select()} />
  </WorkPopup>;
}
