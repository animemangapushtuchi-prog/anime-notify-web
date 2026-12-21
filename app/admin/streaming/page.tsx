"use client";

// 今期配信データの確認・補正・公開（管理者のみ）。
// 書き込みはログイン中UIDが NEXT_PUBLIC_ADMIN_UIDS に含まれる場合だけ許可（URLの合言葉は使わない）。
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { currentSeasonKey, seasonInfo, adjacentSeasonKey } from "@/lib/season";
import { STREAM_SERVICES, serviceSearchUrl, serviceNameOf } from "@/lib/streaming";
import {
  listAdminEntries,
  saveEntry,
  saveEntries,
  parseImport,
  applyImport,
  isAdminUid,
  adminConfigured,
  MANUAL_ONLY_SERVICES,
  ensureSeasonSummary,
  type AdminEntry,
  type EntryStatus,
} from "@/lib/seasonAdmin";
import type { Availability } from "@/lib/seasonStreaming";
import { buildCandidates, fetchSeasonWorks } from "@/lib/seasonImport";
import type { ImportRow } from "@/lib/seasonAdmin";
import ServiceIcon from "@/components/ServiceIcon";

const STATUS_JA: Record<EntryStatus, string> = {
  candidate: "候補",
  confirmed: "確認済み",
  rejected: "配信なし",
  unknown: "不明",
};
const AVAIL_JA: Record<Availability, string> = {
  included: "見放題",
  rental: "レンタル",
  channel: "追加チャンネル",
  free: "無料",
  unknown: "不明",
};
const WD = ["日", "月", "火", "水", "木", "金", "土"];

const toDateInput = (sec: number | null) =>
  sec == null ? "" : new Date(sec * 1000 + 9 * 3600 * 1000).toISOString().slice(0, 10);
const fromDateInput = (v: string) =>
  v ? Math.floor(new Date(`${v}T00:00:00+09:00`).getTime() / 1000) : null;

// 長いURLは見た目だけ折り返す。貼り付け時の改行は従来のURL入力欄と同じく除く。
function EntryField({ label, hint, value, url = false, onChange }: {
  label: string;
  hint: string;
  value: string;
  url?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="entry-field">
      <span>{label} <small>{hint}</small></span>
      <span className="entry-text">
        <textarea
          rows={1}
          wrap="soft"
          inputMode={url ? "url" : "text"}
          autoCapitalize={url ? "none" : undefined}
          spellCheck={url ? false : undefined}
          value={value}
          onChange={(ev) => onChange(url ? ev.target.value.replace(/[\r\n]/g, "") : ev.target.value)}
        />
        {/* 内容に応じた自動伸縮に未対応のブラウザで、同じ幅の文字から高さを決める */}
        <span aria-hidden="true">{value}{"\u200b"}</span>
      </span>
    </label>
  );
}

export default function AdminStreamingPage() {
  const { user, loading } = useAuth();
  const [seasonKey, setSeasonKey] = useState(currentSeasonKey());
  const [rows, setRows] = useState<AdminEntry[] | null>(null);
  const [filter, setFilter] = useState<EntryStatus | "all">("all");
  const [svcFilter, setSvcFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [importText, setImportText] = useState("");
  const [preview, setPreview] = useState<{ count: number; errors: string[] } | null>(null);
  // 公式サイトからの自動収集の進み具合と結果
  const [collect, setCollect] = useState<{
    running: boolean;
    done: number;
    total: number;
    current: string;
    added: number;
    updated: number;
    excluded: number;
    failed: { title: string; url: string; reason: string }[];
  } | null>(null);

  const admin = isAdminUid(user?.uid);
  const info = seasonInfo(seasonKey);

  const load = async (key: string) => {
    setRows(null);
    try {
      setRows(await listAdminEntries(key));
      // 公開データのまとめ（表示側の読み取り1回化）がまだ無いシーズンなら作っておく
      ensureSeasonSummary(key)
        .then((made) => made && setMsg(`${seasonInfo(key).label}の公開データをまとめました（表示の高速化）`))
        .catch(() => {});
    } catch {
      setRows([]);
      setMsg("読み込みに失敗しました（権限またはネットワークをご確認ください）");
    }
  };

  useEffect(() => {
    if (admin) load(seasonKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, seasonKey]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { candidate: 0, confirmed: 0, rejected: 0, unknown: 0 };
    for (const r of rows ?? []) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    let list = rows ?? [];
    if (filter !== "all") list = list.filter((r) => r.status === filter);
    if (svcFilter !== "all") list = list.filter((r) => r.serviceKey === svcFilter);
    return [...list].sort((a, b) => a.title.localeCompare(b.title, "ja"));
  }, [rows, filter, svcFilter]);

  const patch = (id: string, p: Partial<AdminEntry>) =>
    setRows((prev) => (prev ? prev.map((r) => (r.id === id ? { ...r, ...p } : r)) : prev));

  const save = async (e: AdminEntry) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await saveEntry(seasonKey, e);
      setMsg(`保存しました：${e.title}（${e.serviceName}）`);
    } catch (err) {
      setMsg(`保存できません：${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const publishAllConfirmed = async () => {
    if (busy || !rows) return;
    const target = rows.filter((r) => r.status === "confirmed" && !r.published);
    if (target.length === 0) {
      setMsg("公開対象（確認済みで未公開）はありません");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const next = target.map((r) => ({ ...r, published: true }));
      await saveEntries(seasonKey, next);
      setRows((prev) =>
        prev ? prev.map((r) => (target.some((t) => t.id === r.id) ? { ...r, published: true } : r)) : prev
      );
      setMsg(`${target.length}件を公開しました`);
    } catch (err) {
      setMsg(`公開できません：${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  // 出典URLがある候補を、まとめて「確認済み＋公開」にする。
  // MANUAL_ONLY_SERVICES に入っているサービスは対象外（2026-09-29 以降は空＝全サービス対象）。
  const confirmAllWithSource = async () => {
    if (busy || !rows) return;
    const target = rows.filter(
      (r) =>
        r.status === "candidate" &&
        r.sourceUrl.trim().startsWith("http") &&
        !MANUAL_ONLY_SERVICES.includes(r.serviceKey)
    );
    const skipped = rows.filter(
      (r) =>
        r.status === "candidate" &&
        r.sourceUrl.trim().startsWith("http") &&
        MANUAL_ONLY_SERVICES.includes(r.serviceKey)
    ).length;
    if (target.length === 0) {
      setMsg("対象（出典URLつきの候補）がありません");
      return;
    }
    if (
      !window.confirm(
        `出典URLがある候補 ${target.length} 件を「確認済み＋公開」にします。\n` +
          (skipped ? `※個別確認が必要なサービスの ${skipped} 件は対象外です\n` : "") +
          "よろしいですか？"
      )
    )
      return;
    setBusy(true);
    setMsg(null);
    try {
      const next = target.map((r) => ({
        ...r,
        status: "confirmed" as EntryStatus,
        published: true,
        sourceCheckedAt: Math.floor(Date.now() / 1000),
      }));
      await saveEntries(seasonKey, next);
      setMsg(
        `${target.length}件を確認済み＋公開にしました` +
          (skipped ? `（個別確認のサービス ${skipped}件は対象外）` : "")
      );
      await load(seasonKey);
    } catch (err) {
      setMsg(`一括更新に失敗：${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  // AniList＋番組表から候補を自動生成（すべて「候補」。自動で確認済みにはしない）
  const doBuild = async () => {
    if (busy) return;
    if (!window.confirm("AniListと番組表から今期の候補を作成します。既存の確認済み・配信なしの内容は変更しません。よろしいですか？")) return;
    setBusy(true);
    setMsg("候補を作成しています…（作品数によっては数十秒かかります）");
    try {
      const r = await buildCandidates(seasonKey);
      setMsg(`候補を更新しました：対象作品${r.works}件／生成${r.rows}行 → 新規${r.added}件・補完${r.updated}件・スキップ${r.skipped}件`);
      await load(seasonKey);
    } catch (err) {
      setMsg(`候補の作成に失敗：${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  // その作品に、別サービスの行を新規追加（U-NEXT・dアニメなど自動で拾えないサービス用）
  const addServiceRow = async (base: AdminEntry, serviceKey: string) => {
    if (busy) return;
    const id = `${base.anilistId}_${serviceKey}`;
    if ((rows ?? []).some((r) => r.id === id)) {
      setMsg("その作品には、すでにこのサービスの行があります");
      return;
    }
    const fresh: AdminEntry = {
      ...base,
      id,
      serviceKey,
      serviceName: serviceNameOf(serviceKey),
      status: "candidate",
      availability: "unknown",
      firstAvailableAt: null,
      weeklyDay: null,
      weeklyTime: null,
      isExclusive: false,
      isFastest: false,
      sourceType: "manual",
      sourceUrl: "",
      sourceLabel: "手動追加",
      sourceCheckedAt: null,
      watchUrl: "",
      note: "",
      published: false,
    };
    setBusy(true);
    try {
      await saveEntry(seasonKey, fresh);
      setRows((prev) => (prev ? [...prev, fresh] : [fresh]));
      setMsg(`${base.title} に「${fresh.serviceName}」の行を追加しました`);
    } catch (err) {
      setMsg(`追加できません：${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  // 公式サイトから候補を集める：AniListの作品一覧 → 1作品ずつサーバーで公式サイトを読んでAIで抽出
  // → 返ってきた行を「候補」として取り込む（確認済みの内容は上書きせず、空欄だけ補完）
  const doCollect = async () => {
    if (busy || !user) return;
    setBusy(true);
    setMsg(null);
    try {
      const works = (await fetchSeasonWorks(seasonKey))
        .map((w) => ({
          ...w,
          official: w.links.find((l) => /official\s*site/i.test(l.site))?.url ?? "",
        }))
        .filter((w) => w.official);
      if (works.length === 0) {
        setMsg("公式サイトのURLが分かる作品がありませんでした");
        return;
      }
      if (
        !window.confirm(
          `${info.label}の ${works.length} 作品の公式サイトを読み、配信情報の候補を作ります。\n` +
            "（料金はかかりません。入るのは「候補」だけで、公開はされません）\n" +
            "数分かかります。よろしいですか？"
        )
      )
        return;

      const state = {
        running: true,
        done: 0,
        total: works.length,
        current: "",
        added: 0,
        updated: 0,
        excluded: 0,
        failed: [] as { title: string; url: string; reason: string }[],
      };
      setCollect({ ...state });

      // 同時に2作品ずつ処理する（公式サイトに負荷をかけすぎない）
      let next = 0;
      const worker = async () => {
        while (next < works.length) {
          const w = works[next++];
          state.current = w.title;
          setCollect({ ...state });
          try {
            const token = await user.getIdToken();
            const res = await fetch("/api/admin/official-candidates", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ anilistId: w.id, title: w.title, officialUrl: w.official, seasonKey }),
            });
            const json = (await res.json()) as {
              status?: string;
              reason?: string;
              error?: string;
              rows?: Omit<ImportRow, "coverImage">[];
              excluded?: number;
            };
            if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
            state.excluded += json.excluded ?? 0;
            if (json.status !== "ok") {
              state.failed.push({ title: w.title, url: w.official, reason: json.reason ?? json.status ?? "" });
            } else if ((json.rows ?? []).length === 0) {
              state.failed.push({ title: w.title, url: w.official, reason: "配信情報が見つかりませんでした" });
            } else {
              const r = await applyImport(
                seasonKey,
                (json.rows ?? []).map((row) => ({ ...row, coverImage: w.cover }))
              );
              state.added += r.added;
              state.updated += r.updated;
            }
          } catch (err) {
            state.failed.push({ title: w.title, url: w.official, reason: (err as Error).message });
          }
          state.done++;
          setCollect({ ...state });
        }
      };
      await Promise.all([worker(), worker()]);
      state.running = false;
      state.current = "";
      setCollect({ ...state });
      setMsg(
        `公式サイトからの収集が完了：新規${state.added}件／補完${state.updated}件` +
          `（読めなかった・情報が無かった作品 ${state.failed.length}件）`
      );
      await load(seasonKey);
    } catch (err) {
      setMsg(`収集に失敗：${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const doPreview = () => {
    const { rows: parsed, errors } = parseImport(importText);
    setPreview({ count: parsed.length, errors });
  };

  const doImport = async () => {
    if (busy) return;
    const { rows: parsed, errors } = parseImport(importText);
    if (parsed.length === 0) {
      setMsg("取り込める行がありません" + (errors[0] ? `：${errors[0]}` : ""));
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const r = await applyImport(seasonKey, parsed);
      setMsg(`取り込み完了：新規${r.added}件／補完${r.updated}件／スキップ${r.skipped}件`);
      setImportText("");
      setPreview(null);
      await load(seasonKey);
    } catch (err) {
      setMsg(`取り込みに失敗：${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(rows ?? [], null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `seasonStreaming_${seasonKey}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (loading) return <main data-screen="editor" className="mx-auto max-w-2xl px-4 py-10 text-sm text-ink-2">読み込み中…</main>;

  // 管理者UIDが未設定 / 権限なしのときは、設定に必要な「自分のUID」を画面に出す
  if (!adminConfigured || !admin)
    return (
      <main data-screen="editor" className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-xl font-extrabold text-ink">今期配信データ管理</h1>
        {!user ? (
          <p className="mt-3 text-sm text-ink-2">
            管理に使うアカウントで<a href="/login" className="font-bold text-amber underline">ログイン</a>してください。
            ログインすると、ここにあなたのUIDが表示されます。
          </p>
        ) : (
          <>
            <p className="mt-3 text-sm text-ink-2">
              {adminConfigured
                ? "このアカウントには権限がありません。管理者にするには、下のUIDを設定してください。"
                : "管理者がまだ設定されていません。下のUIDを設定すると、このアカウントで管理できます。"}
            </p>
            <div className="mt-4 rounded-2xl border border-line bg-panel p-4">
              <p className="text-[11px] font-bold text-ink-2">ログイン中のアカウント</p>
              <p className="mt-0.5 text-sm text-ink">{user.email ?? "（メール未設定）"}</p>
              <p className="mt-3 text-[11px] font-bold text-ink-2">あなたのUID</p>
              <p className="mt-0.5 break-all font-mono text-sm text-ink">{user.uid}</p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(user.uid);
                  setMsg("UIDをコピーしました");
                }}
                className="mt-3 rounded-full bg-amber-deep px-4 py-1.5 text-xs font-bold text-white"
              >
                UIDをコピー
              </button>
              {msg && <p className="mt-2 text-[11px] font-bold text-amber-ink">{msg}</p>}
            </div>
            <ol className="mt-4 space-y-1 text-[11px] text-ink-2">
              <li>① このUIDをコピー</li>
              <li>② Vercel → Settings → Environment Variables に <code>NEXT_PUBLIC_ADMIN_UIDS</code> として登録</li>
              <li>③ 再デプロイ後、firestore.rules のUIDも同じ値に差し替えてデプロイ</li>
            </ol>
          </>
        )}
      </main>
    );

  return (
    <main data-screen="editor" className="mx-auto max-w-2xl px-4 py-6 lg:max-w-6xl lg:px-8">
      <h1 className="text-xl font-extrabold text-ink">今期配信データ管理</h1>
      <p className="mt-1 text-[11px] text-ink-2">
        確認済み＋公開のものだけが一般ページに出ます。一括で公開する前に、各行の「根拠」を確認してください。
      </p>

      {/* シーズン切替 */}
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-bold">
        <button type="button" onClick={() => setSeasonKey(adjacentSeasonKey(seasonKey, -1))} className="rounded-full border border-line bg-panel px-3 py-1 text-amber">← 前</button>
        <span className="rounded-full bg-amber-soft px-3 py-1 text-amber-ink">{info.label}（{seasonKey}）</span>
        <button type="button" onClick={() => setSeasonKey(adjacentSeasonKey(seasonKey, 1))} className="rounded-full border border-line bg-panel px-3 py-1 text-amber">次 →</button>
        <button type="button" onClick={() => load(seasonKey)} className="rounded-full border border-line bg-panel px-3 py-1 text-amber">再読み込み</button>
        <button type="button" onClick={doBuild} disabled={busy} className="rounded-full border border-amber bg-panel px-3 py-1 text-amber disabled:opacity-50">候補を更新</button>
        <button type="button" onClick={doCollect} disabled={busy} className="rounded-full border border-amber bg-amber-wash px-3 py-1 text-amber-ink disabled:opacity-50">公式サイトから候補を集める</button>
        <button type="button" onClick={exportJson} className="rounded-full border border-line bg-panel px-3 py-1 text-amber">JSONエクスポート</button>
        <button type="button" onClick={publishAllConfirmed} disabled={busy} className="rounded-full bg-amber-deep px-3 py-1 text-white disabled:opacity-50">確認済みを公開</button>
        <button type="button" onClick={confirmAllWithSource} disabled={busy} className="rounded-full bg-[#3B6D11] px-3 py-1 text-white disabled:opacity-50">出典つき候補を一括で確認済み＋公開</button>
      </div>

      {msg && <p className="mt-3 rounded-xl bg-amber-soft px-3 py-2 text-xs font-bold text-amber-ink">{msg}</p>}

      {/* 公式サイトからの収集：進み具合と、手作業に回す作品 */}
      {collect && (
        <section className="mt-3 rounded-2xl border border-line bg-panel p-4 text-xs">
          <p className="font-bold text-ink">
            公式サイトから収集 {collect.running ? "中" : "完了"}：{collect.done} / {collect.total} 作品
            {collect.running && collect.current ? `（${collect.current}）` : ""}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-2">
            <div
              className="h-full rounded-full bg-amber-deep"
              style={{ width: `${collect.total ? (collect.done / collect.total) * 100 : 0}%` }}
            />
          </div>
          <p className="mt-2 text-ink-2">
            新規 {collect.added} 件／補完 {collect.updated} 件／特番・前シーズンなどで除外 {collect.excluded} 件
          </p>
          <p className="mt-1 text-[11px] text-ink-2">
            入った行はすべて「候補」です。出典（公式サイトのページと根拠の文）を確認してから公開してください。
          </p>
          {collect.failed.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer font-bold text-amber-ink">
                読めなかった・情報が無かった作品 {collect.failed.length} 件（手作業で確認）
              </summary>
              <ul className="mt-1 space-y-1">
                {collect.failed.map((f, i) => (
                  <li key={i}>
                    <a href={f.url} target="_blank" rel="noreferrer" className="font-bold text-amber-ink underline">
                      {f.title}
                    </a>
                    <span className="ml-1 text-ink-2">— {f.reason}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {/* 取り込み */}
      <details className="mt-4 rounded-2xl border border-line bg-panel p-4">
        <summary className="cursor-pointer text-sm font-bold text-ink">候補を貼り付けて取り込む（CSV / JSON）</summary>
        <p className="mt-2 text-[11px] text-ink-2">
          CSV列：anilistId,title,serviceKey,availability,開始日(YYYY-MM-DD),曜日(0=日),時刻,出典URL<br />
          取り込んだ行は「候補」になります。確認済み・配信なしの既存データは上書きしません。
        </p>
        <textarea
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          rows={6}
          placeholder={`21,作品名,d-anime,included,2026-07-05,6,23:30,https://...`}
          className="mt-2 w-full rounded-xl border border-line p-2 font-mono text-[11px] outline-none focus:border-amber"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold">
          <button type="button" onClick={doPreview} className="rounded-full border border-line px-3 py-1 text-amber">検証（プレビュー）</button>
          <button type="button" onClick={doImport} disabled={busy || !preview || preview.count === 0} className="rounded-full bg-amber-deep px-3 py-1 text-white disabled:opacity-50">取り込む</button>
          {preview && (
            <span className="text-[11px] font-normal text-ink-2">
              取り込み可能 {preview.count}件{preview.errors.length ? ` / エラー ${preview.errors.length}件：${preview.errors.slice(0, 2).join(" / ")}` : ""}
            </span>
          )}
        </div>
      </details>

      {/* 絞り込み */}
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-bold">
        {(["all", "candidate", "confirmed", "rejected", "unknown"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`rounded-full px-3 py-1 ${filter === k ? "bg-amber-deep text-white" : "border border-line bg-panel text-ink-2"}`}
          >
            {k === "all" ? `すべて ${rows?.length ?? 0}` : `${STATUS_JA[k]} ${counts[k] ?? 0}`}
          </button>
        ))}
        <select value={svcFilter} onChange={(e) => setSvcFilter(e.target.value)} className="rounded-full border border-line bg-panel px-2 py-1 text-ink">
          <option value="all">全サービス</option>
          {STREAM_SERVICES.map((s) => (
            <option key={s.key} value={s.key}>{s.name}</option>
          ))}
        </select>
      </div>

      {/* 一覧 */}
      {rows === null ? (
        <p className="mt-6 text-sm text-ink-2">読み込み中…</p>
      ) : shown.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-line bg-panel p-6 text-sm text-ink-2">
          データがありません。上の「貼り付けて取り込む」から候補を追加してください。
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {shown.map((e) => {
            const manualOnly = MANUAL_ONLY_SERVICES.includes(e.serviceKey);
            return (
              <li key={e.id} className="rounded-2xl border border-line bg-panel p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <ServiceIcon name={e.serviceName} size={18} />
                  <span className="sc-editor-title font-bold text-ink">{e.title || `#${e.anilistId}`}</span>
                  <span className="text-[11px] text-ink-2">{e.serviceName}</span>
                  {manualOnly && <span className="rounded bg-[#3A1F26] px-1.5 py-0.5 text-[10px] font-bold text-[#FF8A8A]">要手動確認</span>}
                  {e.published && <span className="rounded bg-[#1D3328] px-1.5 py-0.5 text-[10px] font-bold text-[#8FD6A8]">公開中</span>}
                  {serviceSearchUrl(e.serviceKey, e.title) && (
                    <a
                      href={serviceSearchUrl(e.serviceKey, e.title)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto text-[11px] font-bold text-amber-ink underline-offset-2 hover:underline"
                    >
                      {e.serviceName}で検索 ↗
                    </a>
                  )}
                </div>

                {/* この作品に別サービスの行を足す（U-NEXT・dアニメなど自動で拾えないもの用） */}
                <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] text-ink-2">
                  <span>他サービスを追加：</span>
                  {STREAM_SERVICES.filter(
                    (s) => !(rows ?? []).some((r) => r.anilistId === e.anilistId && r.serviceKey === s.key)
                  ).map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => addServiceRow(e, s.key)}
                      disabled={busy}
                      className="rounded-full border border-line px-2 py-0.5 font-bold text-amber hover:bg-amber-wash disabled:opacity-50"
                    >
                      ＋{s.name}
                    </button>
                  ))}
                </div>

                <div className="sc-editor-fields mt-2 grid gap-3">
                  <label className="flex flex-col gap-0.5">状態
                    <select value={e.status} onChange={(ev) => patch(e.id, { status: ev.target.value as EntryStatus })} className="rounded border border-line px-1.5 py-1">
                      {(Object.keys(STATUS_JA) as EntryStatus[]).map((k) => (
                        <option key={k} value={k}>{STATUS_JA[k]}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5">種別
                    <select value={e.availability} onChange={(ev) => patch(e.id, { availability: ev.target.value as Availability })} className="rounded border border-line px-1.5 py-1">
                      {(Object.keys(AVAIL_JA) as Availability[]).map((k) => (
                        <option key={k} value={k}>{AVAIL_JA[k]}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5">初回配信日
                    <input type="date" value={toDateInput(e.firstAvailableAt)} onChange={(ev) => patch(e.id, { firstAvailableAt: fromDateInput(ev.target.value) })} className="rounded border border-line px-1.5 py-1" />
                  </label>
                  <label className="flex flex-col gap-0.5">毎週
                    <span className="flex gap-1">
                      <select value={e.weeklyDay ?? ""} onChange={(ev) => patch(e.id, { weeklyDay: ev.target.value === "" ? null : Number(ev.target.value) })} className="w-full rounded border border-line px-1 py-1">
                        <option value="">—</option>
                        {WD.map((w, i) => (<option key={i} value={i}>{w}</option>))}
                      </select>
                      <input type="time" value={e.weeklyTime ?? ""} onChange={(ev) => patch(e.id, { weeklyTime: ev.target.value || null })} className="w-full rounded border border-line px-1 py-1" />
                    </span>
                  </label>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px]">
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={e.isExclusive} onChange={(ev) => patch(e.id, { isExclusive: ev.target.checked })} />独占
                  </label>
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={e.isFastest} onChange={(ev) => patch(e.id, { isFastest: ev.target.checked })} />最速
                  </label>
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={e.published} onChange={(ev) => patch(e.id, { published: ev.target.checked })} />公開する
                  </label>
                </div>

                {e.sourceLabel && e.sourceLabel !== "手動追加" && (
                  <p className="mt-2 text-[11px] text-ink-2">
                    根拠：
                    {e.sourceUrl ? (
                      <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="text-amber-ink underline">
                        {e.sourceLabel}
                      </a>
                    ) : (
                      e.sourceLabel
                    )}
                  </p>
                )}
                <div className="entry-links">
                  <EntryField label="出典URL" hint="確認済みにする場合は必須" url
                    value={e.sourceUrl} onChange={(sourceUrl) => patch(e.id, { sourceUrl })} />
                  <EntryField label={e.serviceName + "の作品ページURL"} hint="任意・公式サイト掲載分のみ" url
                    value={e.watchUrl} onChange={(watchUrl) => patch(e.id, { watchUrl })} />
                  <div className="entry-note">
                    <EntryField label="管理メモ" hint="非公開"
                      value={e.note} onChange={(note) => patch(e.id, { note })} />
                    <button type="button" onClick={() => save(e)} disabled={busy}
                      className="rounded-xl bg-amber px-5 font-bold text-night disabled:opacity-50">
                      保存
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
