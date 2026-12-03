"use client";

// ページ上部の説明文を「最初の1行＋▼」にたたむ（2026-12）。中身はいつも HTML に入っているので、検索エンジンにも見える。
// 押すと全文が開き、もう一度押すと閉じる
import { useState, type ReactNode } from "react";

export default function ClampText({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-start gap-2">
      <div className={`min-w-0 flex-1 ${open ? "" : "line-clamp-1 [&_p]:inline [&_p+p]:ml-1"}`}>{children}</div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex flex-none items-center gap-1 whitespace-nowrap rounded-full border border-line px-2.5 py-0.5 text-[12px] font-bold text-ink-2 transition hover:border-bell hover:text-ink"
      >
        {open ? "閉じる" : "詳しく"}
        <svg aria-hidden="true" viewBox="0 0 12 12" className={`h-3 w-3 transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
    </div>
  );
}
