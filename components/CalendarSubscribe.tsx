"use client";

// 「カレンダーに入れる」ボタン（2026-12〜）。
// - CalendarSubscribe：マイリスト・視聴表の作品をまとめて「購読」する（/cal/anime.ics）。カレンダーが1つ増え、日時が変われば読み直したときに直る
// - CalendarAdd：作品ページ用。いつものカレンダーに毎週の予定を1つ足すだけ（作品ごとにカレンダーが増えないように。2026-12-04）
// ボタンは3つとも同じ見た目で、指した（触った）ボタンだけ琥珀色になる
import { useState, type ReactNode } from "react";
import { calendarPath, type CalendarKind } from "@/lib/calendarIcs";
import { trackEvent } from "@/lib/track";

const HOST = "www.animiru.com";
const BTN =
  "flex h-11 items-center justify-center rounded-[10px] border border-line px-3 text-[13.5px] font-bold text-ink transition hover:border-transparent hover:bg-amber-deep hover:text-white focus-visible:border-transparent focus-visible:bg-amber-deep focus-visible:text-white";

function Box({ title, note, foot, className, children }: { title: string; note: ReactNode; foot: ReactNode; className: string; children: ReactNode }) {
  return (
    <div className={`rounded-2xl border border-line bg-panel p-4 ${className}`}>
      <p className="flex items-center gap-2 text-[15px] font-black text-ink">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFCA74" strokeWidth="2" strokeLinejoin="round">
          <path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" />
        </svg>
        {title}
      </p>
      <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">{note}</p>
      {children}
      <p className="mt-2 text-[11.5px] leading-relaxed text-ink-2">{foot}</p>
    </div>
  );
}

export function CalendarAdd({
  google,
  icsPath,
  note,
  foot,
  className = "",
}: {
  google: string;
  icsPath: string;
  note: ReactNode;
  foot: ReactNode;
  className?: string;
}) {
  return (
    <Box title="カレンダーに追加" note={note} foot={foot} className={className}>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <a href={icsPath} onClick={() => trackEvent("cal")} className={BTN}>
          iPhone・Mac のカレンダー
        </a>
        <a href={google} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("cal")} className={BTN}>
          Google カレンダー
        </a>
      </div>
    </Box>
  );
}

export default function CalendarSubscribe({
  ids,
  kind = "mylist",
  title = "毎週の予定をカレンダーに入れる",
  note,
  className = "",
}: {
  ids: number[];
  kind?: CalendarKind;
  title?: string;
  note?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!ids.length) return null;
  const path = calendarPath(ids, kind);
  const webcal = `webcal://${HOST}${path}`;
  const https = `https://${HOST}${path}`;
  const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;
  const copy = async () => {
    await navigator.clipboard.writeText(https).catch(() => {});
    setCopied(true);
    trackEvent("cal");
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <Box
      title={title}
      className={className}
      note={note ?? "アプリもログインもいりません。放送・配信の日時が毎週の予定として入り、変更があればカレンダーが読み直したときに直ります。"}
      foot={
        <>
          「{kind === "mylist" ? "アニミル！ マイリスト" : "アニミル！ 視聴表"}」という名前のカレンダーが1つ増えます。日時は公式サイトで確かめた枠と、放送中の作品はしょぼいカレンダーの番組表（1週間先まで）です。
          予定はカレンダーが読み直すたびに先へ延びます。
        </>
      }
    >
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <a href={webcal} onClick={() => trackEvent("cal")} className={BTN}>
          iPhone・Mac のカレンダー
        </a>
        <a href={google} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent("cal")} className={BTN}>
          Google カレンダー
        </a>
        <button type="button" onClick={copy} className={BTN}>
          {copied ? "コピーしました" : "アドレスをコピー"}
        </button>
      </div>
    </Box>
  );
}
