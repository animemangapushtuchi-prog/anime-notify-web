"use client";

import { useRef, useState } from "react";
import Link from "@/components/Link";
import { trackEvent } from "@/lib/track";
import { Icon } from "./icons";
import { normalize, weekday, days } from "./model";
import { startDates, type PrimeCard } from "./primeSchedule";
import s from "./PrimeWinter.module.css";

const groups = {
  included: ["追加料金なし", "プライム会員で見放題"],
  unknown: ["料金未確認", "配信後に料金を確認"],
  rental: ["レンタル", "レンタル対象"],
  free: ["無料枠", "無料で見られる作品"],
  channel: ["別契約", "追加チャンネルの契約が必要"],
  all: ["すべて", "すべての配信予定"],
} as const;
type Group = keyof typeof groups;
const shortDate = (date: string) => date.slice(5).split("-").map(Number).join("/");
const lookup = (text: string) => normalize(text).replaceAll("sakamotodays", "さかもとでいず");

export default function PrimeWinter({ cards, label }: { cards: PrimeCard[]; label: string }) {
  const [fee, setFee] = useState<Group>(cards.some(c => c.fee === "included") ? "included" : "all");
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [byTitle, setByTitle] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const aside = useRef<HTMLElement>(null);
  const dates = startDates(cards);
  const categories = (Object.keys(groups) as Group[]).filter(k => k === "all" || cards.some(c => c.fee === k));
  const needle = lookup(query);
  const matching = cards.filter(c => lookup(c.title).includes(needle));
  const shown = matching.filter(c => fee === "all" || c.fee === fee);
  if (byTitle) shown.sort((a, b) => a.title.localeCompare(b.title, "ja"));

  const sort = <button type="button" onClick={() => {
    setByTitle(!byTitle);
    window.scrollTo(0, 0);
  }}><Icon name="sort" />{byTitle ? "作品名順" : "注目作から"}</button>;

  return <div className={s.root}>
    <div className={s.heading}>
      <div><p>{label}</p><h1>アマプラ配信予定<span>全{cards.length}作品</span></h1></div>
      <button type="button" className={s.search} aria-label="作品を検索" aria-expanded={searching}
        onClick={() => {
          setSearching(!searching);
          if (searching) setQuery("");
          else requestAnimationFrame(() => input.current?.focus());
        }}><Icon name={searching ? "x" : "search"}/></button>
      <input ref={input} data-open={searching} type="search" placeholder="作品名で絞り込み"
        aria-label="作品名で絞り込み" value={query} onChange={e => {
          setQuery(e.target.value);
          if (e.target.value) setFee("all");
        }} />
    </div>
    <div className={s.layout} data-dates={dates.length > 0}>
      <section>
        <div className={s.options} data-count={categories.length} role="group" aria-label="料金で絞り込み">
          {categories.map(k => <button type="button" key={k} data-fee={k} aria-pressed={fee === k}
            onClick={() => { setFee(k); trackEvent("filter"); }}>
            {groups[k][0]}<b>{matching.filter(c => k === "all" || c.fee === k).length}</b>
          </button>)}
        </div>
        <div className={s.sub}>
          <h2 aria-live="polite">{groups[fee][1]}</h2>
          <div className={s.controls}>
            {dates.length > 0 && <button type="button" className={s.jump} onClick={() => {
              aside.current?.focus({ preventScroll: true });
              aside.current?.scrollIntoView();
            }}><Icon name="cal"/>開始日 {dates.length}件 ›</button>}
            {sort}
          </div>
        </div>
        {fee === "unknown" && <p className={s.note}>配信予定は発表済みです。追加料金の有無はまだ分かりません。</p>}
        {fee === "rental" && <p className={s.note}>プライム会費とは別にレンタル料金がかかります。</p>}
        <div className={s.grid}>
          {shown.map((c, i) => <Link className={s.tile} key={c.id} href={`/work/${c.id}`}>
            <div className={s.poster}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.cover && <img src={c.cover} alt="" loading={i < 4 ? "eager" : "lazy"} referrerPolicy="no-referrer" />}
              {fee === "all" && <span className={s.tag} data-fee={c.fee}>{groups[c.fee][0]}</span>}
              {c.date && <span className={s.known}>{shortDate(c.date)} 配信開始</span>}
            </div>
            <h3>{c.title}</h3>
          </Link>)}
          {!shown.length && <div className={s.empty}>この条件の作品はありません
            <button onClick={() => {setFee("all"); setQuery("");}}>すべての作品を見る</button>
          </div>}
        </div>
        <div className={s.mobileLinks}>
          <Link href="/streaming/2027-winter">← 冬アニメ一覧</Link>{sort}
        </div>
      </section>
      {dates.length > 0 && <aside ref={aside} tabIndex={-1} aria-label="アマプラ配信開始日">
        <div className={s.line}><Icon name="cal" /><h2>アマプラ配信開始日</h2><small>{dates.length}作品</small></div>
        <div>{dates.map(c => <Link className={s.when} href={`/work/${c.id}`} key={c.id}>
          <time dateTime={c.date}>{shortDate(c.date)}<span>{days[weekday(c.date)]}曜</span></time>
          <div><h3>{c.title}</h3><p>{c.time && (c.weekly ? "毎週 " : "") + c.time}
            <span className={s.tag} data-fee={c.fee}>{groups[c.fee][0]}</span></p></div>
        </Link>)}</div>
        <p className={s.hint}>開始日が発表された作品のみ掲載。深夜の時刻は公式表記に合わせています。</p>
        <button className={s.lower} onClick={() => window.scrollTo(0, 0)}>↑　作品に戻る</button>
      </aside>}
    </div>
  </div>;
}
