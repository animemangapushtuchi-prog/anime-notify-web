"use client";

// 視聴表メーカー：見たい作品を選ぶと、曜日ごとの視聴表の画像（X に投稿する用）を作る。
// - 選んだ作品はアドレスの ?w= に入れる（ログイン不要・どこにも保存しない）。共有されたアドレスを開くと同じ選択で始まる
// - 画像はブラウザの中で描く（lib/watchTableImage.ts）。サーバーの費用・通信は増えない
// - いちばん安いサブスクの組み合わせは、サブスク診断と同じ計算（確認済みの見放題の配信先と、公式で確かめた月額だけ）
import { useEffect, useMemo, useState } from "react";
import Link from "@/components/Link";
import { cheapestPlan, type PlanWork, type Prices } from "@/lib/planner";
import { serviceNameOf } from "@/lib/streaming";
import { serviceAccent } from "@/components/ServiceIcon";
import { DAY_JA, groupByDay, metaLine, type MakerWork } from "@/lib/watchTable";
import { renderWatchTable, type ImageFormat } from "@/lib/watchTableImage";
import { trackEvent } from "@/lib/track";
import CalendarSubscribe from "@/components/CalendarSubscribe";

type Props = {
  seasonKey: string;
  seasonLabel: string; // 「2027年 冬アニメ」
  seasonName: string; // 「冬アニメ」
  seasonTag: string; // 「2027 WINTER」
  seasonColor: string;
  works: MakerWork[];
  prices: Prices;
};

const SITE = "https://www.animiru.com";

export default function WatchTableMaker({ seasonLabel, seasonName, seasonTag, seasonColor, works, prices }: Props) {
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [q, setQ] = useState("");
  const [day, setDay] = useState<number | "all" | "none">("all");
  const [format, setFormat] = useState<ImageFormat>("wide");
  const [image, setImage] = useState<{ url: string; blob: Blob } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  // 共有されたアドレスから選択を復元する
  useEffect(() => {
    const ids = new URLSearchParams(location.search).get("w")?.split(",").map(Number).filter(Number.isFinite) ?? [];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- アドレスはブラウザでしか読めない
    if (ids.length) setPicked(new Set(ids.filter((id) => works.some((w) => w.id === id))));
  }, [works]);

  useEffect(() => {
    const url = new URL(location.href);
    if (picked.size) url.searchParams.set("w", [...picked].join(","));
    else url.searchParams.delete("w");
    history.replaceState(null, "", url);
  }, [picked]);

  // スマホでは縦長を最初に選んでおく（スマホの X では縦長のほうが大きく表示される）
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 画面の幅はブラウザでしか分からない
    if (window.matchMedia("(max-width: 639px)").matches) setFormat("tall");
  }, []);

  // 作った画像のアドレスは、作り直したとき・閉じたときに捨てる
  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);

  const selected = useMemo(() => works.filter((w) => picked.has(w.id)), [works, picked]);
  const plan = useMemo(() => {
    const pw: PlanWork[] = selected.map((w) => ({ id: w.id, title: w.title, cover: w.cover, services: w.services.filter((s) => s.plan).map((s) => s.key) }));
    return cheapestPlan(pw, prices);
  }, [selected, prices]);

  const groups = useMemo(() => {
    const k = q.trim().toLowerCase();
    const list = k ? works.filter((w) => w.title.toLowerCase().includes(k)) : works;
    return groupByDay(list).filter((g) => g.works.length && (day === "all" || (day === "none" ? g.day == null : g.day === day)));
  }, [works, q, day]);

  const counts = useMemo(() => {
    const c = new Map<number | "none", number>();
    for (const w of works) c.set(w.day ?? "none", (c.get(w.day ?? "none") ?? 0) + 1);
    return c;
  }, [works]);

  const toggle = (id: number) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const shareUrl = () => `${SITE}/streaming/shichohyo${picked.size ? `?w=${[...picked].join(",")}` : ""}`;
  const shareText = `わたしの${seasonName}${selected.length}作品 #今期何見る #${seasonName}`;

  const make = async () => {
    if (!selected.length || busy) return;
    setBusy(true);
    setNote("");
    try {
      const blob = await renderWatchTable({
        seasonTag,
        seasonName,
        seasonColor,
        works: selected,
        plan: plan.services.length ? { services: plan.services, total: plan.total, covered: plan.covered } : null,
        format,
      });
      if (blob) {
        setImage({ url: URL.createObjectURL(blob), blob });
        trackEvent("mk");
      } else setNote("画像を作れませんでした。別のブラウザでお試しください。");
    } finally {
      setBusy(false);
    }
  };

  const file = () => (image ? new File([image.blob], `animiru-${seasonTag.replace(/\s+/g, "-").toLowerCase()}.png`, { type: "image/png" }) : null);
  const canShareFile = () => {
    const f = file();
    return !!f && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [f] });
  };

  const shareImage = async () => {
    const f = file();
    if (!f) return;
    try {
      await navigator.share({ files: [f], text: `${shareText}\n${shareUrl()}` });
      trackEvent("share");
    } catch {
      /* 取り消し */
    }
  };

  const save = () => {
    if (!image) return;
    const a = document.createElement("a");
    a.href = image.url;
    a.download = file()!.name;
    a.click();
    trackEvent("share");
    setNote("画像を保存しました。X の投稿画面で画像を添付してください。");
  };

  const postX = () => {
    const u = `https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl())}`;
    window.open(u, "_blank", "noopener,noreferrer");
  };

  const tabs: { key: number | "all" | "none"; label: string; n: number }[] = [
    { key: "all", label: "すべて", n: works.length },
    ...[1, 2, 3, 4, 5, 6, 0].map((d) => ({ key: d, label: DAY_JA[d], n: counts.get(d) ?? 0 })),
    { key: "none", label: "未定", n: counts.get("none") ?? 0 },
  ];

  return (
    <div data-maker className="mt-6">
      <div className="sticky top-0 z-10 -mx-4 bg-paper/95 px-4 pb-2 pt-2 backdrop-blur lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="作品名でしぼる"
          className="h-11 w-full rounded-[7px] border border-[#647184] bg-panel-2 px-3.5 text-[15px] text-ink outline-none placeholder:text-[#c4ccd8] focus:border-bell"
        />
        <div role="tablist" aria-label="曜日" className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={String(t.key)}
              type="button"
              role="tab"
              aria-selected={day === t.key}
              disabled={t.n === 0}
              onClick={() => setDay(t.key)}
              className={`flex h-9 flex-none items-center gap-1 rounded-full border px-3 text-[13px] font-bold transition disabled:opacity-40 ${
                day === t.key ? "border-ink bg-ink text-paper" : "border-line text-ink-2 hover:border-ink-2"
              }`}
            >
              {t.label}
              <span className="num text-[11px] font-normal opacity-80">{t.n}</span>
            </button>
          ))}
        </div>
      </div>

      {groups.map((g) => (
        <section key={String(g.day)} aria-label={g.day == null ? "曜日未定" : `${DAY_JA[g.day]}曜日`} className="mt-5">
          <h2 className="flex items-baseline gap-2 border-b border-line pb-1.5 text-[17px] font-black text-ink">
            <span style={{ color: g.day === 6 ? "#9CCBFF" : g.day === 0 ? "#FFA8CB" : undefined }}>
              {g.day == null ? "曜日未定" : `${DAY_JA[g.day]}曜日`}
            </span>
            <span className="num text-xs font-normal text-ink-2">{g.works.length}作品</span>
          </h2>
          <ul>
            {g.works.map((w) => {
              const on = picked.has(w.id);
              const hl = w.services.filter((s) => s.exclusive || s.fastest).slice(0, 2);
              const rest = w.services.length - hl.length;
              return (
                <li key={w.id} className="border-b border-line-soft">
                  <button type="button" aria-pressed={on} onClick={() => toggle(w.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
                    <span
                      aria-hidden="true"
                      className={`flex h-6 w-6 flex-none items-center justify-center rounded-md border-2 text-sm font-black transition ${
                        on ? "border-bell bg-bell text-paper" : "border-line"
                      }`}
                    >
                      {on ? "✓" : ""}
                    </span>
                    <span className="block aspect-[5/7] w-10 flex-none overflow-hidden rounded bg-paper-2">
                      {w.cover && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={w.cover} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[14px] font-bold leading-snug text-ink">
                        {w.time && <span className="num mr-1.5 text-bell">{w.time}</span>}
                        {w.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[12px] text-ink-2">{metaLine(w)}</span>
                      {w.services.length > 0 && (
                        <span className="mt-1 flex flex-wrap gap-1">
                          {(hl.length ? hl : w.services.slice(0, 2)).map((s) => (
                            <span key={s.key} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-ink-2">
                              <i aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: serviceAccent(s.key) }} />
                              {serviceNameOf(s.key)}
                              {s.exclusive ? " 独占" : s.fastest ? " 最速" : ""}
                            </span>
                          ))}
                          {w.services.length > (hl.length || 2) && (
                            <span className="px-1 text-[11px] text-ink-2">ほか{hl.length ? rest : w.services.length - 2}社</span>
                          )}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {groups.length === 0 && <p className="mt-8 text-center text-sm text-ink-2">一致する作品がありません。</p>}

      {/* 下に固定する帯：選んだ数・月額・画像をつくる */}
      <div className="sticky bottom-[calc(57px+env(safe-area-inset-bottom))] z-20 -mx-4 mt-6 border-t border-line bg-panel/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:mx-0 lg:rounded-t-2xl lg:border-x">
        <div className="flex items-baseline justify-between gap-3 text-[13px] text-ink-2">
          <span>{picked.size ? `${picked.size}作品を選択中` : "見たい作品を選んでください"}</span>
          {picked.size > 0 &&
            (plan.services.length ? (
              <span>
                全部見るなら <b className="num text-[15px] text-bell">月額 {plan.total.toLocaleString()}円</b>
              </span>
            ) : (
              <span>配信先は発表待ち</span>
            ))}
        </div>
        {picked.size > 0 && plan.services.length > 0 && (
          <p className="mt-0.5 truncate text-[12px] text-ink-2">
            {plan.services.map(serviceNameOf).join("＋")}
            {plan.covered < picked.size && `（${picked.size - plan.covered}作品は配信先の発表待ち）`}
          </p>
        )}
        <div className="mt-2 flex gap-2">
          <div role="radiogroup" aria-label="画像の形" className="flex flex-none overflow-hidden rounded-[10px] border border-line">
            {(["wide", "tall"] as const).map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={format === f}
                onClick={() => setFormat(f)}
                className={`px-3 text-[12px] font-bold ${format === f ? "bg-night-3 text-ink" : "text-ink-2"}`}
              >
                {f === "wide" ? "横長" : "縦長"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={make}
            disabled={!picked.size || busy}
            className="h-12 flex-1 rounded-[10px] bg-amber-deep text-[15px] font-black text-white transition hover:brightness-110 disabled:opacity-50"
          >
            {busy ? "つくっています…" : "視聴表の画像をつくる"}
          </button>
        </div>
      </div>

      {image && (
        <div role="dialog" aria-modal="true" aria-label="できた視聴表" className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center" onClick={() => setImage(null)}>
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-line bg-paper p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-black text-ink sm:text-[17px]">視聴表ができました</h2>
              <button type="button" onClick={() => setImage(null)} className="h-9 flex-none whitespace-nowrap rounded-full px-3 text-sm text-ink-2 hover:text-ink">
                閉じる
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.url} alt={`${seasonLabel}の視聴表（${selected.length}作品）`} className={`mx-auto mt-3 rounded-lg border border-line-soft ${format === "tall" ? "max-h-[60vh] w-auto" : "w-full"}`} />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {canShareFile() && (
                <button type="button" onClick={shareImage} className="h-12 rounded-[10px] bg-amber-deep font-black text-white sm:col-span-2">
                  画像を共有する（X などのアプリへ）
                </button>
              )}
              <button type="button" onClick={save} className="h-11 rounded-[10px] border border-line font-bold text-ink hover:border-bell">
                画像を保存
              </button>
              <button type="button" onClick={postX} className="h-11 rounded-[10px] border border-line font-bold text-ink hover:border-bell">
                X に投稿する（画像は添付してください）
              </button>
            </div>
            {note && <p className="mt-2 text-[13px] text-bell">{note}</p>}
            <CalendarSubscribe ids={[...picked]} kind="table" title="選んだ作品をカレンダーにも入れる" className="mt-4" />
            <p className="mt-3 text-[12px] leading-relaxed text-ink-2">
              曜日・時刻は公式サイトで確かめたテレビ放送の枠（無いときは配信の曜日・時刻）です。放送局や地域でずれることがあります。
              配信先と月額は<Link href="/streaming/planner" className="underline underline-offset-2">サブスク診断</Link>と同じく、確認済みの情報だけで計算しています。
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
