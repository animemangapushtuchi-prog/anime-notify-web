"use client";

// 作品詳細「ネット配信」の一覧。
// AniListの配信リンクと、しょぼいカレンダー由来のネット配信枠(cache/streamSchedule)を
// 正規化サービスキーで統合して表示する。配信日時は番組表に根拠がある場合のみ表示（推測しない）。
// 契約中サービスは先頭＋バッジ。未ログイン・未設定・取得失敗時は従来どおりの一覧。
//
// 管理画面で確認済みの配信情報（confirmed）は、作品ページ（サーバー側）で読んで props で受け取る。
// 以前はここ（ブラウザ側）で今期の全件を読んでいたため、Googleに届くHTMLに配信情報が入らず、
// しかも1回の表示で数百回の Firestore 読み取りが発生していた。
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { getUserPrefs } from "@/lib/subscriptions";
import {
  mergeStreaming,
  subscribedServiceKeys,
  type MergedStream,
  type StreamProgram,
  publicSearchUrl,
  searchTitle,
} from "@/lib/streaming";
import ServiceIcon, { serviceAccent } from "@/components/ServiceIcon";
import Link from "@/components/Link";
import { adjacentSeasonKey, currentSeasonKey, seasonInfo } from "@/lib/season";
import { feeLabel, releaseLabel } from "@/lib/serviceDetails";
import { AVAILABILITY_JA, weeklyLabel, type PublicEntry } from "@/lib/seasonStreaming";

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
  streamPrograms,
  streamUpdatedAt,
}: {
  items: Item[];
  title: string;
  workId: number;
  confirmed: PublicEntry[]; // 管理画面で確認済みの配信情報（この作品ぶん。サーバーで取得済み）
  seasonKey?: string; // 「配信サービス別一覧」リンク先のシーズン（無ければ今期）
  // ネット配信の番組表（この作品に一致した枠）と、その更新時刻（UNIX秒）。サーバーで読んで渡す
  // （ブラウザから Firestore を読まない：利用者が増えると通信料が増えるため。2026-11-17）
  streamPrograms: StreamProgram[];
  streamUpdatedAt: number | null;
}) {
  const { user } = useAuth();
  const [subKeys, setSubKeys] = useState<string[]>([]);

  const current = currentSeasonKey();
  const season = seasonInfo(seasonKey ?? current);
  const recent = seasonKey === current || seasonKey === adjacentSeasonKey(current, 1);


  useEffect(() => {
    if (!user) {
      setSubKeys([]);
      return;
    }
    getUserPrefs(user.uid)
      .then((p) => setSubKeys(subscribedServiceKeys(p.services)))
      .catch(() => setSubKeys([]));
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
  // 契約中サービスを先頭へ（元の順序は保つ安定並べ替え）
  const sub = list.filter((s) => subKeys.includes(s.key));
  const rest = list.filter((s) => !subKeys.includes(s.key));
  const sorted = [...sub, ...rest];

  const mailto = `mailto:${CONTACT}?subject=${encodeURIComponent(
    `【配信情報の報告】${title}（AniList ${workId}）`
  )}&body=${encodeURIComponent(
    `作品：${title}（AniList ID: ${workId}）\n\n■ 不足しているサービス：\n（例：ABEMAで配信中なのに表示されない など）\n\n■ 誤っている情報：\n（例：配信していないサービスが表示されている など）\n`
  )}`;

  return (
    <div>
      {sorted.length === 0 ? (
        <p className="mt-2 text-xs text-ink-2">日本で見られる配信情報は現在確認中です</p>
      ) : (
        <>
          <p className="mt-1 text-xs text-ink-2">
            配信日時は取得できた公式相当の番組表情報のみ表示しています
          </p>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {sorted.map((s) => {
              const isSub = subKeys.includes(s.key);
              const entry = confirmedOf(s.key);
              const fee = entry && (recent ? feeLabel(s.key, entry.availability) : AVAILABILITY_JA[entry.availability]);
              const schedule = entry && [recent && releaseLabel(entry), weeklyLabel(entry.weeklyDay, entry.weeklyTime)].filter(Boolean).join("・");
              // 作品ページのリンクが無ければ、そのサービス内の検索結果へ（ログイン無しで検索できると確かめたサービスだけ）
              const search = s.url ? null : publicSearchUrl(s.key, title);
              const href = s.url ?? search;
              // サービスの色で左に線と淡い光（ロゴではなく色だけ）
              const c = serviceAccent(s.key);
              const tint = { boxShadow: `inset 3px 0 0 ${c}`, backgroundImage: `linear-gradient(90deg, ${c}1F, transparent 60%)` };
              const inner = (
                <>
                  <ServiceIcon name={s.name} size={22} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1">
                      <span className="truncate text-sm font-bold text-ink">{s.name}</span>
                      {fee && (
                        <span className={`rounded px-1.5 py-0.5 text-[12px] font-bold ${entry?.availability === "unknown" ? "text-ink-2" : "bg-amber-soft text-amber-ink"}`}>
                          {fee}
                        </span>
                      )}
                      {confirmedOf(s.key)?.isExclusive && (
                        <span className="rounded bg-[#3A1F26] px-1.5 py-0.5 text-[10px] font-bold text-[#FF8A8A]">独占</span>
                      )}
                      {confirmedOf(s.key)?.isFastest && (
                        <span className="rounded bg-[#1D3328] px-1.5 py-0.5 text-[10px] font-bold text-[#8FD6A8]">最速</span>
                      )}
                    </span>
                    {s.nextAt != null && (
                      <span className="block text-[10px] text-ink-2">
                        次回：{fmtAt(s.nextAt)}
                        {s.nextEp != null ? `　第${s.nextEp}話` : ""}
                      </span>
                    )}
                    {s.nextAt == null && schedule && (
                      <span className="block text-[12px] text-ink-2">{schedule}</span>
                    )}
                  </span>
                  {isSub && (
                    <span className="flex-none rounded-full border border-amber bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-amber-ink">
                      ✓ 契約中
                    </span>
                  )}
                  {s.url ? (
                    <span className="flex-none text-xs font-bold text-amber-ink">開く ›</span>
                  ) : search ? (
                    <span className="flex-none text-xs font-bold text-amber-ink">検索 ›</span>
                  ) : (
                    <span className="flex-none text-[10px] text-ink-2">リンクなし</span>
                  )}
                </>
              );
              return (
                <li key={s.key}>
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={search ? `${s.name}で「${searchTitle(title)}」を検索` : `${s.name}で見る`}
                      style={tint}
                      className="flex items-center gap-3 rounded-xl bg-panel px-3 py-2 transition hover:brightness-125"
                    >
                      {inner}
                    </a>
                  ) : (
                    <div style={tint} className="flex items-center gap-3 rounded-xl bg-panel px-3 py-2">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {confirmedOf("prime-video")?.availability === "unknown" && (
            <p className="mt-2 text-[10px] leading-relaxed text-ink-2">
              Prime Videoは、見放題か、1話ごとに料金がかかるレンタルかを確認できていません。見る前にPrime Videoでご確認ください。
            </p>
          )}
        </>
      )}
      <p className="mt-2 text-[10px] text-ink-2">
        出典：{confirmed.length > 0 ? "作品公式サイト・各配信サービス（確認済み）／" : ""}AniList／しょぼいカレンダー
        {streamUpdatedAt != null ? `　配信情報の最終更新：${jstStamp(streamUpdatedAt)}` : ""}
      </p>
      <p className="mt-1 flex flex-wrap gap-3 text-[10px]">
        <a href={mailto} className="font-bold text-amber underline-offset-2 hover:underline">
          情報の不足・誤りを報告
        </a>
        <Link
          href={`/streaming/${season.key}`}
          className="font-bold text-amber underline-offset-2 hover:underline"
        >
          {season.label}の配信サービス別一覧を見る ›
        </Link>
      </p>
    </div>
  );
}
