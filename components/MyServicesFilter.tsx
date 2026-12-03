"use client";

// 今週のスケジュールを「自分が契約しているサービスで見られる作品だけ」に絞る。ログイン不要。
// 選んだサービスはこの端末のブラウザに覚えておくので、次に開いたときも絞られたままになる（サーバーには送らない）。
// 一覧そのものはサーバーで描いたまま。行に付けた data-svc を見て、合わない行を CSS で隠すだけ。
import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/track";
import { serviceAccent } from "@/components/ServiceIcon";
import { FAMOUS_SERVICES } from "@/lib/animeList";

const KEY = "myServices";

export default function MyServicesFilter({ services, target }: { services: { key: string; name: string }[]; target: string }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [more, setMore] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
      const known = new Set(services.map((s) => s.key));
      const list = Array.isArray(saved) ? saved.filter((k) => typeof k === "string" && known.has(k)) : [];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 保存した選択はブラウザでしか読めない
      if (list.length) setPicked(list);
    } catch {
      /* 保存が読めなくても、絞り込みなしで表示する */
    }
  }, [services]);

  const update = (next: string[]) => {
    setPicked(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* noop */
    }
    if (next.length) trackEvent("filter");
  };
  const toggle = (key: string) => update(picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key]);

  // 選んだサービスのどれにも当てはまらない行と、作品数の表示（絞ると合わなくなる）を隠す
  const css = picked.length
    ? `#${target} li[data-svc]${picked.map((k) => `:not([data-svc~="${k}"])`).join("")}{display:none}#${target} [data-count],[data-count-for="${target}"]{display:none}`
    : "";

  // 有名な6社を先に並べ、残りは「その他」にたたむ（選んでいるサービスは常に見せる）
  const famous = services.filter((x) => FAMOUS_SERVICES.includes(x.key));
  const others = services.filter((x) => !FAMOUS_SERVICES.includes(x.key));
  const shown = more ? [...famous, ...others] : [...famous, ...others.filter((x) => picked.includes(x.key))];
  const hidden = famous.length + others.length - shown.length;

  return (
    <section aria-label="契約しているサービスで絞る" className="mt-5 border-y border-line py-3.5">
      {css && <style>{css}</style>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[14px] font-bold text-ink">
          契約中のサービスで絞る
          <span className="ml-2 text-[12px] font-normal text-ink-2">選んだサービスはこの端末に保存されます</span>
        </p>
        {picked.length > 0 && (
          <button type="button" onClick={() => update([])} className="rounded-full border border-line px-3 py-1 text-[12px] font-bold text-ink-2 transition hover:border-bell hover:text-ink">
            絞り込みをやめる
          </button>
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {shown.map((s) => {
          const on = picked.includes(s.key);
          const c = serviceAccent(s.key);
          return (
            <li key={s.key}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(s.key)}
                style={on ? { borderColor: c, backgroundColor: `${c}2E`, boxShadow: `0 0 0 1px ${c} inset` } : { borderColor: `${c}55` }}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[14px] text-[#e7eaf0] transition hover:brightness-125"
              >
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c, boxShadow: `0 0 8px ${c}99` }} />
                {s.name}
                {on && <span aria-hidden="true" className="text-[12px]">✓</span>}
              </button>
            </li>
          );
        })}
        {others.length > 0 && (
          <li>
            <button
              type="button"
              aria-expanded={more}
              onClick={() => setMore((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#5a6475] px-3 py-1.5 text-[14px] text-ink-2 transition hover:border-bell hover:text-ink"
            >
              {more ? "閉じる" : `その他 ${hidden}社`}
              <svg aria-hidden="true" viewBox="0 0 12 12" className={`h-3 w-3 transition ${more ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M2.5 4.5 6 8l3.5-3.5" />
              </svg>
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
