"use client";

// 今週のスケジュールの「日付の切り替え」（スマホだけ。PC は7日分を横に並べるので出さない）。
// 一覧はサーバーで描いたまま。一覧の箱の data-day を書き換え、ほかの日を CSS で隠すだけ（ページの <style> を参照）
import { useState } from "react";

export default function WeekTabs({ days, target }: { days: { label: string; wd: string; isToday: boolean; count: number }[]; target: string }) {
  const [on, setOn] = useState(0);
  const pick = (i: number) => {
    setOn(i);
    const el = document.getElementById(target);
    if (el) {
      el.dataset.day = String(i);
      const top = el.getBoundingClientRect().top + window.scrollY - 120;
      if (window.scrollY > top) window.scrollTo({ top, behavior: "smooth" });
    }
  };
  return (
    <nav aria-label="日付" className="sc-days">
      {days.map((d, i) => (
        <button
          key={d.label} aria-label={d.label+" "+d.wd+"曜日 "+d.count+"作品"}
          type="button"
          aria-pressed={on === i}
          onClick={() => pick(i)}
          className={`flex flex-none flex-col items-center rounded-2xl px-3.5 py-1.5 transition ${
            on === i ? "bg-bell text-night" : "border border-line text-ink-2"
          }`}
        >
          <span className="text-[13px] font-black">{d.isToday ? "今日" : d.wd}</span>
          <span className="num">{d.label.split("/").pop()}</span><span className="sc-daycount">{d.count}作品</span>
        </button>
      ))}
    </nav>
  );
}
