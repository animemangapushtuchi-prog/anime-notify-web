"use client";

// 作品詳細「ネット配信」の一覧。
// AniListの配信リンクと、しょぼいカレンダー由来のネット配信枠(cache/streamSchedule)を
// 正規化サービスキーで統合して表示する。配信日時は番組表に根拠がある場合のみ表示（推測しない）。
// 契約中サービスは先頭＋バッジ。未ログイン・未設定・取得失敗時は従来どおりの一覧。
//
// 管理画面で確認済みの配信情報（confirmed）は、作品ページ（サーバー側）で読んで props で受け取る。
// 以前はここ（ブラウザ側）で今期の全件を読んでいたため、Googleに届くHTMLに配信情報が入らず、
// しかも1回の表示で数百回の Firestore 読み取りが発生していた。
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useAuth } from "@/lib/auth";
import { getUserPrefs } from "@/lib/subscriptions";
import {
  mergeStreaming,
  subscribedServiceKeys,
  type MergedStream,
  type StreamProgram,
  publicSearchUrl,
} from "@/lib/streaming";
import { Icon } from "@/components/winter/icons";
import { toOffer } from "@/components/winter/model";
import plans from "@/components/winter/plans.json";
import { latestCheckedLabel } from "@/lib/workMeta";
import { WorkPopup } from "@/app/work/[id]/WorkPopup";
import { adjacentSeasonKey, currentSeasonKey } from "@/lib/season";
import { feeLabel, releaseLabel } from "@/lib/serviceDetails";
import { type Availability, weeklyLabel, type PublicEntry } from "@/lib/seasonStreaming";

type Item = { name: string; url: string };
const CONTACT = "animemangapushtuchi@gmail.com";
const WD = ["日", "月", "火", "水", "木", "金", "土"];

// 更新時刻（JST。サーバーとブラウザで同じ表示になるよう UTC から計算する）
function jstStamp(sec: number): string {
  const d = new Date((sec + 9 * 3600) * 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

// 配信日時の表示（JST。深夜は25時表記にせず素直に表示）
function fmtAt(st: number): string {
  const d = new Date((st + 9 * 3600) * 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}（${WD[d.getUTCDay()]}）${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

export default function StreamingLinks({
  items,
  title,
  workId,
  confirmed,
  seasonKey,
  upcoming,
  source,
  streamPrograms,
  streamUpdatedAt,
}: {
  items: Item[];
  title: string;
  workId: number;
  confirmed: PublicEntry[]; // 管理画面で確認済みの配信情報（この作品ぶん。サーバーで取得済み）
  upcoming: boolean;
  source?: string;
  seasonKey?: string;
  // ネット配信の番組表（この作品に一致した枠）と、その更新時刻（UNIX秒）。サーバーで読んで渡す
  // （ブラウザから Firestore を読まない：利用者が増えると通信料が増えるため。2026-11-17）
  streamPrograms: StreamProgram[];
  streamUpdatedAt: number | null;
}) {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<{ uid: string; keys: string[] } | null>(null);
  const subKeys = prefs && prefs.uid === user?.uid ? prefs.keys : [];
  const current = currentSeasonKey();
  const recent = seasonKey === current || seasonKey === adjacentSeasonKey(current, 1);

  useEffect(() => {
    if (!user) return;
    let active = true;
    getUserPrefs(user.uid).then(p => {
      if (active) setPrefs({ uid: user.uid, keys: subscribedServiceKeys(p.services) });
    }).catch(() => { if (active) setPrefs(null); });
    return () => { active = false; };
  }, [user]);

  const base = useMemo(() => mergeStreaming(items, streamPrograms), [items, streamPrograms]);
  // 確認済みデータを最優先で統合（同じサービスは1件にまとめる）
  const confirmedKeys = new Set(confirmed.map((c) => c.serviceKey));
  const list: MergedStream[] = [
    ...confirmed.map((c) => {
      const b = base.find((s) => s.key === c.serviceKey);
      return {
        key: c.serviceKey,
        name: c.serviceName || b?.name || c.serviceKey,
        // 推測リンクは作らない：作品の公式サイトに載っていた配信サービスの作品ページ → AniList のリンク の順
        url: c.watchUrl ?? b?.url,
        nextAt: b?.nextAt,
        nextEp: b?.nextEp,
      };
    }),
    ...base.filter((s) => !confirmedKeys.has(s.key)),
  ];
  const confirmedOf = (key: string) => confirmed.find((c) => c.serviceKey === key);
  const mailto = `mailto:${CONTACT}?subject=${encodeURIComponent(
    `【配信情報の報告】${title}（AniList ${workId}）`
  )}&body=${encodeURIComponent(
    `作品：${title}（AniList ID: ${workId}）\n\n■ 不足しているサービス：\n（例：ABEMAで配信中なのに表示されない など）\n\n■ 誤っている情報：\n（例：配信していないサービスが表示されている など）\n`
  )}`;

  const [filter, setFilter] = useState<Availability | "all">("all");
  const [expanded, setExpanded] = useState(false);
  const offers = new Map(confirmed.map(entry => [entry.serviceKey, toOffer(entry)]));
  const feeOf = (key: string) => offers.get(key)?.fee ?? "unknown";
  const priority = ["netflix", "abema", "prime-video", "disney-plus", "telasa"];
  const rank = (key: string) => {
    const i = priority.indexOf(key);
    return i < 0 ? priority.length : i;
  };
  // 海外向けのリンクだけでは、国内で配信が決まったとはいえない。
  const reference = list.filter(s => !confirmedKeys.has(s.key) && !s.nextAt && s.url && /^https?:\/\//i.test(s.url));
  const rows = list.filter(s => confirmedKeys.has(s.key) || s.nextAt).sort((a, b) =>
    Number(subKeys.includes(b.key)) - Number(subKeys.includes(a.key)) ||
    Number(confirmedKeys.has(b.key)) - Number(confirmedKeys.has(a.key)) ||
    rank(a.key) - rank(b.key));
  const counts = (key: Availability | "all") => rows.filter(s => key === "all" || feeOf(s.key) === key).length;
  const filters = (["all", "free", "included", "rental", "channel", "unknown"] as const).filter(key => counts(key));
  const active = counts(filter) ? filter : "all";
  const labels = { all: "すべて", free: "無料", included: "見放題", rental: "レンタル", channel: "別契約", unknown: "料金未確認" };
  const letters: Record<string, string> = {
    netflix: "N", abema: "ABEMA", "prime-video": "prime", "disney-plus": "D+", telasa: "T",
    "u-next": "U", "d-anime": "d", "dmm-tv": "DM", hulu: "Hu", "bandai-channel": "B",
    fod: "F", lemino: "L", niconico: "ニ", "anime-times": "AT",
  };
  const checked = latestCheckedLabel(confirmed);

  return <section aria-labelledby="where-h">
    <div className="sectionhead">
      <h2 id="where-h">配信先{rows.length > 0 && <span>{rows.length}社</span>}</h2>
      {checked && <small>{checked} 確認</small>}
    </div>
    {filters.length > 2 && <div className="tabs" role="group" aria-label="料金で絞り込み">
      {filters.map(key => <button type="button" data-filter={key} key={key} aria-pressed={active === key}
        onClick={() => { setFilter(key); setExpanded(false); }}>
        {labels[key]}<b>{counts(key)}</b>
      </button>)}
    </div>}
    {!rows.length && <p className="empty">日本で見られる配信先は確認中です。</p>}
    <div className="work-results">
      {rows.map((s, index) => {
        const entry = confirmedOf(s.key);
        const offer = offers.get(s.key);
        const fee = feeOf(s.key);
        const plan = plans[s.key as keyof typeof plans];
        const url = s.url && /^https?:\/\//i.test(s.url) ? s.url : null;
        const search = url ? null : publicSearchUrl(s.key, title);
        const href = url || search;
        const schedule = s.nextAt
          ? "次回 " + fmtAt(s.nextAt) + (s.nextEp != null ? " 第" + s.nextEp + "話" : "")
          : entry && [recent && releaseLabel(entry), weeklyLabel(entry.weeklyDay, entry.weeklyTime)].filter(Boolean).join("・");
        const opening = workId === 204363 && entry && !s.nextAt && upcoming;
        const note = opening && s.key === "netflix" ? "初回はTVと同時　第2話から1話先行"
          : opening && s.key === "abema" && fee === "free" ? "1/18（月）24:30〜　期間中は全話無料"
          : schedule || offer?.note || (fee === "included" ? plan?.plan : null)
            || (fee === "unknown" && s.key === "prime-video" && upcoming ? "配信開始後に追加料金の有無を確認" : "");
        const flags = [subKeys.includes(s.key) && "契約中", entry?.isExclusive && "独占", entry?.isFastest && !opening && "最速"].filter(Boolean).join("・");
        const hidden = active === "all" ? !expanded && index >= 4 : fee !== active;
        return <div key={s.key} hidden={hidden} style={{ "--brand": plan?.color || "#b3d4ff" } as CSSProperties}>
          <WorkPopup className="stream" service={s.key} title={s.name + "　" + labels[fee]} label={<>
            <span className="badge" aria-hidden="true">{letters[s.key] || s.name.slice(0, 1)}</span>
            <span className="sname">
              <b>{s.name}</b>
              {note && <span className="row-note">{note}</span>}
              {flags && <span className="flags">{flags}</span>}
            </span>
            <span className={"fee " + fee}><Icon name={fee} />{labels[fee]}</span>
            <span className="go">詳細<Icon name="next" /></span>
          </>}>
            {opening && entry?.isFastest && <p>最速配信</p>}
            {note && <p>{note}</p>}
            {opening && s.key === "abema" && fee === "free" && <p>初回は1月19日（火）午前0時30分から。</p>}
            {schedule && schedule !== note && <p>{schedule}</p>}
            {offer?.note && offer.note !== note && <p>{offer.note}</p>}
            {fee === "included" && plan ? <p>{plan.plan}で見放題。{s.key === "netflix" && "広告つきプランでの視聴は未確認です。"}</p>
              : <p>{feeLabel(s.key, fee)}{fee === "unknown" && "。視聴前にサービス上で料金をご確認ください。"}</p>}
            {href && <a className="btn primary" href={href} target="_blank" rel="noopener noreferrer">
              {s.name}で{url ? "開く" : "検索"} ↗</a>}
            {offer?.source && <a className="btn" href={offer.source} target="_blank" rel="noopener noreferrer">配信情報の出典 ↗</a>}
            {plan?.urls[0] && <a className="btn" href={plan.urls[0]} target="_blank" rel="noopener noreferrer">プランの条件 ↗</a>}
          </WorkPopup>
        </div>;
      })}
      {active === "all" && rows.length > 4 && <button type="button" className="more flex" aria-expanded={expanded}
        onClick={e => {
          const box = e.currentTarget.parentElement;
          setExpanded(!expanded);
          requestAnimationFrame(() => {
            if (expanded) box?.scrollIntoView({ block: "start" });
            else box?.querySelectorAll<HTMLButtonElement>(".stream")[4]?.focus();
          });
        }}>{expanded ? "閉じる" : "ほか" + (rows.length - 4) + "社を見る"}<Icon name="down" /></button>}
    </div>
    {rows.length === 1 && !confirmed[0]?.isExclusive && <p className="work-note">ほかのサービスでも配信されている場合があります。</p>}
    <div className="sources">
      {source && <a href={source} target="_blank" rel="noopener noreferrer">公式の放送・配信情報 ↗</a>}
      {workId === 204363 && <a href="https://times.abema.tv/articles/-/10297579" target="_blank" rel="noopener noreferrer">ABEMAの発表 ↗</a>}
      <a href={mailto}>情報の不足・誤りを報告</a>
    </div>
    {reference.length > 0 && <details>
      <summary>日本での配信は未確認（{reference.length}社）</summary>
      <p>海外向けを含む参考リンクです。</p>
      <div className="sources">{reference.map(s => <a key={s.key} href={s.url} target="_blank" rel="noopener noreferrer">{s.name} ↗</a>)}</div>
    </details>}
    {base.length > 0 && <p className="work-note">参考　AniList・しょぼいカレンダー
      {streamUpdatedAt != null && "（番組表更新 " + jstStamp(streamUpdatedAt) + "）"}</p>}
  </section>;
}
