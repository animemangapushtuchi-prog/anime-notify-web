"use client";

// 「カレンダーに入れる」ボタン（2026-12〜）。選んだ作品の放送・配信の予定を、iPhone・Google カレンダーなどに登録する。
// 登録するのは /cal/anime.ics のアドレス（購読）。アプリもログインも不要で、日時が変わればカレンダーアプリが読み直したときに直る。
import { useState } from "react";
import { calendarPath } from "@/lib/calendarIcs";
import { trackEvent } from "@/lib/track";

const HOST = "www.animiru.com";

export default function CalendarSubscribe({
  ids,
  title = "毎週の予定をカレンダーに入れる",
  note,
  className = "",
}: {
  ids: number[];
  title?: string;
  note?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!ids.length) return null;
  const path = calendarPath(ids);
  const webcal = `webcal://${HOST}${path}`;
  const https = `https://${HOST}${path}`;
  const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;
  const copy = async () => {
    await navigator.clipboard.writeText(https).catch(() => {});
    setCopied(true);
    trackEvent("cal");
    setTimeout(() => setCopied(false), 2000);
  };
  const btn = "flex h-11 items-center justify-center rounded-[10px] border border-line px-3 text-[13.5px] font-bold text-ink transition hover:border-bell";
  return (
    <div className={`rounded-2xl border border-line bg-panel p-4 ${className}`}>
      <p className="flex items-center gap-2 text-[15px] font-black text-ink">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFCA74" strokeWidth="2" strokeLinejoin="round">
          <path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" />
        </svg>
        {title}
      </p>
      <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">
        {note ?? "アプリもログインもいりません。放送・配信の日時が毎週の予定として入り、変更があればカレンダーが読み直したときに直ります。"}
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <a href={webcal} onClick={() => trackEvent("cal")} className={`${btn} border-transparent bg-amber-deep text-white hover:border-transparent hover:brightness-110`}>
          iPhone・Mac のカレンダー
        </a>
        <a href={google} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("cal")} className={btn}>
          Google カレンダー
        </a>
        <button type="button" onClick={copy} className={btn}>
          {copied ? "コピーしました" : "アドレスをコピー"}
        </button>
      </div>
      <p className="mt-2 text-[11.5px] leading-relaxed text-ink-2">
        日時は公式サイトで確かめたものだけです。開始日が決まっていない作品は、決まりしだい入ります。予定は8週間先まで作り、カレンダーが読み直すたびに延びます。
      </p>
    </div>
  );
}
