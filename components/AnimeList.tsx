"use client";

// 作品一覧（今期・過去・来期・サービス別・検索結果で共通。2026-12 レイアウト改修）。
// 設計：上から「絞り込み・並べ替え」「該当作品数」「作品一覧」。PC は絞り込みを左、並べ替えを右。
// 一覧は 1180px 以上で3列・961〜1179px で2列・960px 以下で1列。各作品は左に表紙（横5：縦7）、右に文字。
// 右側は「放送年・季節」「作品名」「放送開始日」「配信先」の順。放送日と配信先は行の下側に揃える。
// 配信先は公式ロゴを使わず名前の文字で出し、1件ずつ押せる（作品ページのリンクが無ければサービス内の検索へ）。
// 配信先が3件以上あるときは代表2件と「ほか○件」。押すと全件を出す。
// 絞り込み・並べ替えはアドレスの ?year=&season=&svc=&day=&sort= に残す（作品を開いて戻ったときに条件が残るように）。
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "@/components/Link";
import { useAuth } from "@/lib/auth";
import { getUserPrefs, isSubscribedService } from "@/lib/subscriptions";
import { publicSearchUrl, searchTitle, STREAM_SERVICES } from "@/lib/streaming";
import { trackEvent } from "@/lib/track";
import { serviceAccent } from "@/components/ServiceIcon";
import Dots from "@/components/ServiceDots";
import { feeLabel, selectedSchedule } from "@/lib/serviceDetails";
import {
  FAMOUS_SERVICES,
  SEASON_COLOR,
  SEASON_ORDER,
  SORTS,
  periodLabel,
  rankServices,
  seasonJa,
  serviceNameOf,
  sortWorks,
  startLabel,
  type ListService,
  type ListWork,
  type SortKey,
} from "@/lib/animeList";

const PAGE = 60; // 一度に出す作品数（多いときは「さらに表示」）
const WD = ["日", "月", "火", "水", "木", "金", "土"];

type Filters = { year: string; season: string; svc: string; day: string; sort: SortKey; mine: boolean };

export type AnimeListProps = {
  works: ListWork[];
  yearSeason?: boolean; // 放送年・季節の絞り込み（過去のアニメ）
  serviceFilter?: boolean; // 配信サービスの絞り込み
  dayFilter?: boolean; // 配信の曜日の絞り込み（今期）
  lockedService?: string; // サービス別ページ：このサービスを先頭に出す
  defaultSort?: SortKey;
  emptyText?: string;
  showWeekly?: boolean; // 「毎週○曜 ○○:○○ 配信」を出す（今期）
  view?: "rows" | "posters"; // posters：表紙の大きいカード（季節のページ。2026-12-04〜）
};

const DEFAULTS = (sort: SortKey): Filters => ({ year: "", season: "", svc: "", day: "", sort, mine: false });

export default function AnimeList({
  works,
  yearSeason = false,
  serviceFilter = false,
  dayFilter = false,
  lockedService,
  defaultSort = "new",
  emptyText = "該当する作品はありません。",
  showWeekly = false,
  view = "rows",
}: AnimeListProps) {
  const { user } = useAuth();
  const [f, setF] = useState<Filters>(DEFAULTS(defaultSort));
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [subKeys, setSubKeys] = useState<string[]>([]);

  // アドレスに残した条件を戻す（戻る操作で開き直したとき）
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const sort = SORTS.some((s) => s.key === sp.get("sort")) ? (sp.get("sort") as SortKey) : defaultSort;
    const next: Filters = {
      year: sp.get("year") ?? "",
      season: sp.get("season") ?? "",
      svc: serviceFilter ? sp.get("svc") ?? "" : "",
      day: dayFilter ? sp.get("day") ?? "" : "",
      sort,
      mine: sp.get("mine") === "1",
    };
    if (JSON.stringify(next) !== JSON.stringify(DEFAULTS(defaultSort))) setF(next);
    const n = Number(sessionStorage.getItem(`listLimit:${location.pathname}${location.search}`));
    if (n > PAGE) setLimit(n);
  }, [defaultSort, serviceFilter, dayFilter]);

  useEffect(() => {
    if (!user) return;
    getUserPrefs(user.uid).then((p) => setSubKeys(p.services)).catch(() => {});
  }, [user]);

  const update = (patch: Partial<Filters>) => {
    const next = { ...f, ...patch };
    setF(next);
    setLimit(PAGE);
    if (patch.svc || patch.mine) trackEvent("filter");
    const sp = new URLSearchParams(window.location.search);
    for (const k of ["year", "season", "svc", "day"] as const) {
      if (next[k]) sp.set(k, next[k]);
      else sp.delete(k);
    }
    if (next.sort !== defaultSort) sp.set("sort", next.sort);
    else sp.delete("sort");
    if (next.mine) sp.set("mine", "1");
    else sp.delete("mine");
    const qs = sp.toString();
    window.history.replaceState(window.history.state, "", `${location.pathname}${qs ? `?${qs}` : ""}`);
  };
  const reset = () => update(DEFAULTS(defaultSort));

  // 選べる年・サービス（データにあるものだけ）
  const years = useMemo(
    () => [...new Set(works.map((w) => w.year).filter((y): y is number => !!y))].sort((a, b) => b - a),
    [works]
  );
  const services = useMemo(() => {
    const c = new Map<string, number>();
    for (const w of works) for (const s of w.services) c.set(s.key, (c.get(s.key) ?? 0) + 1);
    return STREAM_SERVICES.filter((s) => c.has(s.key))
      .map((s) => ({ key: s.key, name: serviceNameOf(s.key), count: c.get(s.key)! }))
      .sort((a, b) => b.count - a.count);
  }, [works]);

  const shown = useMemo(() => {
    const key = lockedService || f.svc;
    const list = works.map((w) => selectedSchedule(w, key)).filter((w) => {
      if (f.year && String(w.year) !== f.year) return false;
      if (f.season && w.season !== f.season) return false;
      if (f.svc && !w.services.some((s) => s.key === f.svc)) return false;
      if (f.day && !w.weekly?.startsWith(`毎週${WD[Number(f.day)]}曜`)) return false;
      if (f.mine && !w.services.some((s) => isSubscribedService(serviceNameOf(s.key), subKeys))) return false;
      return true;
    });
    return sortWorks(list, f.sort);
  }, [works, f, subKeys, lockedService]);

  // 札は有名な6社を先に（作品数の多い順）。残りは「その他」を押すと出る。選んでいるサービスは常に見せる
  const [moreSvc, setMoreSvc] = useState(false);
  const famous = services.filter((sv) => FAMOUS_SERVICES.includes(sv.key));
  const others = services.filter((sv) => !FAMOUS_SERVICES.includes(sv.key));
  const shownSvc = moreSvc ? services : [...famous, ...others.filter((sv) => sv.key === f.svc)];
  const hiddenSvc = services.length - shownSvc.length;

  const filtering = !!(f.year || f.season || f.svc || f.day || f.mine);
  const preferred = new Set([lockedService, f.svc].filter((x): x is string => !!x));

  // スマホは「見出しの下に選択欄」を2列に並べ、PC は1行に「絞り込みを左・並べ替えを右」
  const select = "w-full rounded-[5px] border border-[#637085] bg-panel-2 py-2 pl-3 pr-8 text-[15px] text-ink sm:w-auto";
  const label = "grid min-w-0 gap-1 text-[13px] text-[#c6ceda] sm:flex sm:items-center sm:gap-2.5 sm:text-[15px]";

  return (
    <div className="sc-filter">
      {/* 配信サービスで絞る（サービスの色の札。もう一度押すと解除） */}
      {serviceFilter && services.length > 1 && (
        <details className="sc-picker"><summary>配信先で絞り込む{f.svc && " ・ "+serviceNameOf(f.svc)}{f.mine && " ・ 契約中"}</summary><div role="group" data-filter aria-label="配信サービスで絞り込む" className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          <button
            type="button"
            aria-pressed={!f.svc}
            onClick={() => update({ svc: "" })}
            className={`flex-none rounded-full border px-3.5 py-1.5 text-[14px] font-bold transition ${
              !f.svc ? "border-bell bg-bell text-night" : "border-[#4a5261] text-[#e0e3ea] hover:border-bell"
            }`}
          >
            すべて <span className="num text-[12px] font-normal opacity-80">{works.length}</span>
          </button>
          {shownSvc.map((sv) => {
            const c = serviceAccent(sv.key);
            const on = f.svc === sv.key;
            return (
              <button
                key={sv.key}
                type="button"
                aria-pressed={on}
                onClick={() => update({ svc: on ? "" : sv.key })}
                style={on ? { borderColor: c, backgroundColor: `${c}2E`, boxShadow: `0 0 0 1px ${c} inset` } : { borderColor: `${c}55` }}
                className="flex flex-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-[14px] text-[#e7eaf0] transition hover:brightness-125"
              >
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c, boxShadow: `0 0 8px ${c}99` }} />
                {sv.name}
                <span className="num text-[12px] text-ink-2">{sv.count}</span>
              </button>
            );
          })}
          {others.length > 0 && (
            <button
              type="button"
              aria-expanded={moreSvc}
              onClick={() => setMoreSvc((v) => !v)}
              className="flex flex-none items-center gap-1 rounded-full border border-dashed border-[#5a6475] px-3 py-1.5 text-[14px] text-ink-2 transition hover:border-bell hover:text-ink"
            >
              {moreSvc ? "閉じる" : `その他 ${hiddenSvc}社`}
              <svg aria-hidden="true" viewBox="0 0 12 12" className={`h-3 w-3 transition ${moreSvc ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M2.5 4.5 6 8l3.5-3.5" />
              </svg>
            </button>
          )}
        </div></details>
      )}

      {/* 絞り込み・並べ替え */}
      <div className={`${serviceFilter && services.length > 1 ? "mt-4" : "mt-6"} grid grid-cols-2 gap-x-3 gap-y-3 border-y border-line py-3.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5`}>
        {yearSeason && (
          <>
            <label className={label}>
              放送年
              <select value={f.year} onChange={(e) => update({ year: e.target.value })} className={select}>
                <option value="">すべての年</option>
                {years.map((y) => (
                  <option key={y} value={y}>{y}年</option>
                ))}
              </select>
            </label>
            <label className={label}>
              季節
              <select value={f.season} onChange={(e) => update({ season: e.target.value })} className={select}>
                <option value="">すべての季節</option>
                {SEASON_ORDER.map((s) => (
                  <option key={s} value={s}>{seasonJa(s)}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {dayFilter && (
          <label className={label}>
            毎週の配信曜日
            <select value={f.day} onChange={(e) => update({ day: e.target.value })} className={select}>
              <option value="">すべて</option>
              {WD.map((w, i) => (
                <option key={w} value={i}>{w}曜</option>
              ))}
            </select>
          </label>
        )}
        {serviceFilter && user && subKeys.length > 0 && (
          <label className="col-span-2 flex items-center gap-2 text-[15px] text-[#c6ceda]">
            <input type="checkbox" checked={f.mine} onChange={(e) => update({ mine: e.target.checked })} className="h-4 w-4 accent-[#ffca74]" />
            契約中のサービスだけ
          </label>
        )}
        <label className={`${label} sm:ml-auto`}>
          並べ替え
          <select value={f.sort} onChange={(e) => update({ sort: e.target.value as SortKey })} className={select}>
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </label>
      </div>

      <p className="mt-4 text-[14px] text-ink-2" aria-live="polite">
        {shown.length > 0 ? `${shown.length}作品` : emptyText}
      </p>
      {shown.length === 0 && filtering && (
        <button type="button" onClick={reset} className="mt-3 rounded-md border border-line px-4 py-2 text-sm font-bold text-ink hover:border-bell">
          条件をすべて戻す
        </button>
      )}

      {shown.length > 0 && view === "posters" && (
        <ul data-posters className="mt-3 grid grid-cols-2 gap-x-3.5 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-5 lg:gap-y-7 xl:grid-cols-6">
          {shown.slice(0, limit).map((w) => (
            <AnimePoster key={w.id} w={w} preferred={preferred} showWeekly={showWeekly} />
          ))}
        </ul>
      )}
      {shown.length > 0 && view === "rows" && (
        <ul data-rows className="mt-1 grid grid-cols-1 min-[961px]:grid-cols-2 min-[961px]:gap-x-[42px] min-[1180px]:grid-cols-3 min-[1180px]:gap-x-[26px]">
          {shown.slice(0, limit).map((w) => (
            <AnimeRow
              key={w.id}
              w={w}
              preferred={preferred}
              lockedService={lockedService}
              expanded={open.has(w.id)}
              onExpand={() => setOpen((p) => new Set(p).add(w.id))}
              showWeekly={showWeekly}
            />
          ))}
        </ul>
      )}

      {shown.length > limit && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => {
              const n = limit + PAGE;
              setLimit(n);
              try {
                sessionStorage.setItem(`listLimit:${location.pathname}${location.search}`, String(n));
              } catch {
                /* noop */
              }
            }}
            className="rounded-md border border-line px-5 py-2.5 text-sm font-bold text-ink transition hover:border-bell"
          >
            さらに表示（残り {shown.length - limit} 作品）
          </button>
        </div>
      )}
    </div>
  );
}

// 表紙の大きいカード（季節のページ）。表紙・作品名・開始日（今期は毎週の配信）・配信サービスの色の点。
// 配信先の名前は点の title と読み上げ用の文字に入れ、細かい情報（リンク・独占・見放題）は作品ページで見せる
function AnimePoster({ w, preferred, showWeekly }: { w: ListWork; preferred: Set<string>; showWeekly: boolean }) {
  const excl = w.services.find((s) => s.exclusive);
  const chosen = w.services.find((s) => preferred.has(s.key));
  const when = chosen ? [chosen.release, chosen.weekly].filter(Boolean).join("・") || "配信日時は未確認"
    : showWeekly && w.weekly ? w.weekly.replace(/曜/, "") : posterStart(w);
  return (
    <li>
      <Link href={`/work/${w.id}`} className="group block">
        <span className="relative block">
          <Cover src={w.cover} className="rounded-xl! transition duration-300 group-hover:brightness-110" />
          {excl && (
            <span className="absolute left-2 top-2 rounded-md bg-[rgba(16,21,31,.85)] px-2 py-0.5 text-[11px] font-extrabold text-[#FF9C9C] backdrop-blur">
              {serviceNameOf(excl.key)}独占
            </span>
          )}
        </span>
        <span className="mt-2 text-[17px] font-bold leading-snug text-ink [overflow-wrap:anywhere] group-hover:text-bell">{w.title}</span>
      </Link>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#8f98ab]">
        {when && <span className="num">{when}</span>}
        {chosen?.fee && <span className="w-full text-ink-2">{feeLabel(chosen.key, chosen.fee)}</span>}
        {w.services.length ? (
          <Dots w={w} preferred={preferred} />
        ) : (
          <span>{w.start && w.start > TODAY_JST ? "配信は未発表" : "配信は未確認"}</span>
        )}
      </p>
    </li>
  );
}

// 「10/2〜」「1/10（日）〜」「1月〜」「劇場 2/19〜」
function posterStart(w: ListWork): string {
  if (!w.start) return "";
  const [y, m, d] = w.start.split("-").map(Number);
  const s = d ? (w.start > TODAY_JST ? `${m}/${d}（${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）〜` : `${m}/${d}〜`) : `${m}月〜`;
  return w.movie ? `劇場 ${s}` : s;
}

// 表紙：横5：縦7。原画像は縦横同じ割合で拡大・縮小し、はみ出す部分だけ切る（顔が上寄りの絵が多いので中央より少し上を残す）
export function Cover({ src, className = "" }: { src: string; className?: string }) {
  return (
    <span className={`block aspect-[5/7] overflow-hidden rounded-md bg-panel-2 ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover object-[center_17%]" />
      ) : (
        <span aria-hidden="true" className="flex h-full w-full items-center justify-center text-[11px] text-ink-2/70">
          画像なし
        </span>
      )}
    </span>
  );
}

function ServiceChip({ s, title }: { s: ListService; title: string }) {
  const name = serviceNameOf(s.key);
  const search = s.url ? null : publicSearchUrl(s.key, title);
  const href = s.url ?? search;
  const marks = [s.exclusive && "独占", s.fastest && "最速", s.rental && "レンタル"].filter(Boolean) as string[];
  const c = serviceAccent(s.key);
  const inner = (
    <>
      <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full" style={{ backgroundColor: c }} />
      {name}
      {s.url && <span aria-hidden="true" className="text-[10px] text-ink-2">↗</span>}
      {marks.map((m) => (
        <span key={m} className={`text-[10px] font-bold ${m === "独占" ? "text-[#FF9C9C]" : m === "最速" ? "text-[#8FD6A8]" : "text-ink-2"}`}>
          {m}
        </span>
      ))}
    </>
  );
  const cls = "inline-flex items-center gap-1 rounded border px-[7px] py-0.5 text-[12px] leading-[1.5] text-[#e7eaf0]";
  const style = { borderColor: `${c}66`, backgroundColor: `${c}14` };
  return href ? (
    <a
      style={style}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={search ? `${name}で「${searchTitle(title)}」を検索` : `${name}の作品ページ`}
      aria-label={search ? `${name}で「${searchTitle(title)}」を検索（新しいタブ）` : `${name}で「${title}」を見る（新しいタブ）${marks.length ? `・${marks.join("・")}` : ""}`}
      className={`${cls} transition hover:brightness-125`}
    >
      {inner}
    </a>
  ) : (
    <span style={style} className={cls}>{inner}</span>
  );
}

// 今日（日本時間、YYYY-MM-DD）。放送開始前の作品だけ「未発表・確認中」と出すのに使う
const TODAY_JST = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

export function AnimeRow({
  w,
  lockedService,
  preferred = new Set(),
  expanded = false,
  onExpand,
  showWeekly = false,
  extra,
}: {
  w: ListWork;
  lockedService?: string;
  preferred?: Set<string>;
  expanded?: boolean;
  onExpand?: () => void;
  showWeekly?: boolean;
  extra?: ReactNode; // 行の下に足す要素（検索結果の「シリーズ全○作品」など）
}) {
  const ranked = rankServices(w.services, preferred);
  const chosen = w.services.find((s) => s.key === lockedService);
  const schedule = [chosen?.release, w.weekly].filter(Boolean).join("・");
  const visible = expanded || ranked.length <= 3 ? ranked : ranked.slice(0, 2);
  const hidden = ranked.length - visible.length;
  const period = periodLabel(w);
  return (
    <li data-result className="grid grid-cols-[92px_minmax(0,1fr)] gap-3.5 border-b border-line-soft py-5 min-[551px]:grid-cols-[125px_minmax(0,1fr)] min-[551px]:gap-[23px] min-[1180px]:grid-cols-[110px_minmax(0,1fr)] min-[1180px]:gap-4">
      <Link href={`/work/${w.id}`} tabIndex={-1} aria-hidden="true" className="self-start">
        <Cover src={w.cover} />
      </Link>
      <div className="flex min-w-0 flex-col items-start py-0.5">
        {period && (
          <p className="flex items-center gap-1.5 text-[13px] tracking-[0.05em] text-period" style={w.season && !w.movie ? { color: SEASON_COLOR[w.season] } : undefined}>
            <span aria-hidden="true" className="h-2 w-2 rotate-45 rounded-[1px] bg-current" />
            {period}
          </p>
        )}
        <h3 className="mb-3 mt-1.5 text-[19px] font-bold leading-[1.4] [overflow-wrap:anywhere] min-[551px]:text-[22px] min-[1180px]:text-[20px]">
          <Link href={`/work/${w.id}`} className="hover:text-bell hover:underline">
            {w.title}
          </Link>
        </h3>
        <dl className="mt-auto grid w-full gap-2">
          <div className="grid grid-cols-1 items-baseline gap-0.5 min-[551px]:grid-cols-[60px_minmax(0,1fr)] min-[551px]:gap-2">
            <dt className="whitespace-nowrap text-[13px] text-[#b6bfcc]">{w.movie ? "公開" : "放送開始"}</dt>
            <dd className={`num text-[14px] ${w.start ? "text-ink" : "text-ink-2"}`}>{startLabel(w.start)}</dd>
          </div>
          {w.broadcast && (
            <div className="grid grid-cols-1 items-baseline gap-0.5 min-[551px]:grid-cols-[60px_minmax(0,1fr)] min-[551px]:gap-2">
              <dt className="whitespace-nowrap text-[13px] text-[#b6bfcc]">テレビ</dt>
              <dd className="num text-[14px] text-ink">{w.broadcast}</dd>
            </div>
          )}
          {showWeekly && (schedule || chosen) && (
            <div className="grid grid-cols-1 items-baseline gap-0.5 min-[551px]:grid-cols-[60px_minmax(0,1fr)] min-[551px]:gap-2">
              <dt className="whitespace-nowrap text-[13px] text-[#b6bfcc]">配信</dt>
              <dd className="num text-[14px] text-ink">{schedule || "日時は未確認"}</dd>
            </div>
          )}
          {chosen?.fee && (
            <div className="grid grid-cols-1 items-baseline gap-0.5 min-[551px]:grid-cols-[60px_minmax(0,1fr)] min-[551px]:gap-2">
              <dt className="text-[13px] text-[#b6bfcc]">料金</dt>
              <dd className={`text-[13px] font-bold ${chosen.fee === "unknown" ? "text-ink-2" : chosen.fee === "included" || chosen.fee === "free" ? "text-[#8FD6A8]" : "text-amber-ink"}`}>
                {feeLabel(chosen.key, chosen.fee)}
              </dd>
            </div>
          )}
          <div className="grid grid-cols-1 items-baseline gap-1 min-[551px]:grid-cols-[60px_minmax(0,1fr)] min-[551px]:gap-2">
            <dt className="whitespace-nowrap text-[13px] text-[#b6bfcc]">配信先</dt>
            <dd className="flex flex-wrap gap-1.5">
              {ranked.length === 0 ? (
                <span className="text-[13px] text-ink-2">
                  {w.start && w.start > TODAY_JST ? "未発表・確認中" : "アニミル！では未確認"}
                </span>
              ) : (
                <>
                  {visible.map((s) => (
                    <ServiceChip key={s.key} s={s} title={w.title} />
                  ))}
                  {hidden > 0 && (
                    <button
                      type="button"
                      onClick={onExpand}
                      aria-label={`${w.title}の配信先をすべて表示（ほか${hidden}件）`}
                      className="rounded px-1.5 py-0.5 text-[12px] font-bold text-bell underline-offset-2 hover:underline"
                    >
                      ほか{hidden}件
                    </button>
                  )}
                </>
              )}
            </dd>
          </div>
        </dl>
        {extra}
      </div>
    </li>
  );
}
