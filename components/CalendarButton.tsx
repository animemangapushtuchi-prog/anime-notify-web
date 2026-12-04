"use client";

// ワンタップの「カレンダーに追加」（2026-12-04〜。シンさんの案）
// - カレンダーマーク（CalButton）を押すと、その作品の毎週の予定をいつものカレンダーに追加する
// - 初めての1回だけ「iPhone・Mac」か「Google」を選ぶ。「次からはワンタップで追加する」にすると、この端末に覚えて、次からは選ばずに追加する
// - 追加したあとに出るお知らせから、追加先を選び直せる
// - 選ぶ画面とお知らせはページに1つだけ（CalendarChooser）。ボタンは合図を送るだけなので、ボタンが100個あっても軽い
// 追加の中身：iPhone・Mac は /cal/add/{作品番号}（予定1つの .ics。開くと「追加」が出る）、Google は予定の作成画面（保存を押すと入る）
import { useEffect, useState } from "react";
import { fromPlain, googleAddUrl, type PlainEvent } from "@/lib/calendarIcs";
import { trackEvent } from "@/lib/track";

type Target = "apple" | "google";
const KEY = "calTarget";
const EVT = "animiru:cal";
const NAME: Record<Target, string> = { apple: "iPhone・Mac のカレンダー", google: "Google カレンダー" };

const CalIcon = ({ size = 16 }: { size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M12 13v5M9.5 15.5h5" />
  </svg>
);

function readTarget(): Target | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "apple" || v === "google" ? v : null;
  } catch {
    return null;
  }
}

function add(target: Target, ev: PlainEvent) {
  trackEvent("cal");
  if (target === "google") window.open(googleAddUrl(fromPlain(ev)), "_blank", "noopener,noreferrer");
  else window.location.href = `/cal/add/${ev.id}`;
}

// 作品ごとのボタン。icon＝丸いカレンダーマーク（指すと「カレンダーに追加」）、labeled＝文字つき
export function CalButton({ ev, variant = "icon", className = "" }: { ev: PlainEvent; variant?: "icon" | "labeled"; className?: string }) {
  const open = () => window.dispatchEvent(new CustomEvent<PlainEvent>(EVT, { detail: ev }));
  if (variant === "labeled")
    return (
      <button
        type="button"
        onClick={open}
        className={`inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border border-line px-4 text-[14px] font-bold text-ink transition hover:border-transparent hover:bg-amber-deep hover:text-white ${className}`}
      >
        <CalIcon size={18} />
        カレンダーに追加
      </button>
    );
  return (
    <button
      type="button"
      onClick={open}
      aria-label={`「${ev.title}」をカレンダーに追加`}
      className={`group/cal flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#10151f]/80 text-ink backdrop-blur transition hover:border-transparent hover:bg-amber-deep hover:text-white focus-visible:bg-amber-deep ${className}`}
    >
      <CalIcon />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full right-0 z-20 mb-1.5 whitespace-nowrap rounded-md bg-[#0b0f17] px-2 py-1 text-[11.5px] font-bold text-white opacity-0 shadow-lg transition group-hover/cal:opacity-100 group-focus-visible/cal:opacity-100"
      >
        カレンダーに追加
      </span>
    </button>
  );
}

// 選ぶ画面とお知らせ。ページに1つだけ置く
export function CalendarChooser() {
  const [ev, setEv] = useState<PlainEvent | null>(null); // 選ぶ画面を出している作品
  const [remember, setRemember] = useState(true);
  const [toast, setToast] = useState<{ ev: PlainEvent; target: Target } | null>(null);

  useEffect(() => {
    const on = (e: Event) => {
      const detail = (e as CustomEvent<PlainEvent>).detail;
      const saved = readTarget();
      if (saved) {
        add(saved, detail);
        setToast({ ev: detail, target: saved });
      } else {
        setRemember(true);
        setEv(detail);
      }
    };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!ev) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setEv(null);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [ev]);

  const choose = (target: Target) => {
    if (!ev) return;
    try {
      if (remember) window.localStorage.setItem(KEY, target);
    } catch {
      /* 覚えられなくても追加はできる */
    }
    add(target, ev);
    setToast(remember ? { ev, target } : null);
    setEv(null);
  };

  const change = () => {
    if (!toast) return;
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      /* noop */
    }
    setRemember(true);
    setEv(toast.ev);
    setToast(null);
  };

  return (
    <>
      {ev && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-3 sm:items-center" onClick={() => setEv(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cal-choose-h"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-line bg-panel p-5 shadow-2xl"
          >
            <p id="cal-choose-h" className="flex items-center gap-2 text-[16px] font-black text-ink">
              <span className="text-bell"><CalIcon size={18} /></span>
              カレンダーに追加
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">
              「{ev.title}」の毎週の予定を、いつものカレンダーに追加します。どちらに入れますか？
            </p>
            <div className="mt-4 grid gap-2">
              {(["apple", "google"] as Target[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => choose(t)}
                  className="flex h-12 items-center justify-center rounded-[10px] border border-line text-[14px] font-bold text-ink transition hover:border-transparent hover:bg-amber-deep hover:text-white"
                >
                  {NAME[t]}
                </button>
              ))}
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug text-ink">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#FFCA74]" />
              <span>
                次からはワンタップで追加する
                <span className="block text-[11.5px] text-ink-2">選んだカレンダーをこの端末に覚えます。あとから選び直せます。</span>
              </span>
            </label>
            <button type="button" onClick={() => setEv(null)} className="mt-4 w-full text-center text-[12.5px] text-ink-2 hover:text-ink">
              やめる
            </button>
          </div>
        </div>
      )}
      {toast && (
        <div role="status" className="fixed inset-x-3 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-md items-center gap-3 rounded-xl border border-line bg-[#0f141e] px-4 py-3 text-[13px] text-ink shadow-2xl lg:bottom-6">
          <span className="text-bell"><CalIcon /></span>
          <span className="min-w-0 flex-1">
            {toast.target === "google" ? "Google カレンダーを開きました。保存を押すと入ります。" : "カレンダーに追加する画面を開きました。"}
          </span>
          <button type="button" onClick={change} className="flex-none text-[12px] font-bold text-amber-ink underline-offset-2 hover:underline">
            追加先を変える
          </button>
        </div>
      )}
    </>
  );
}
