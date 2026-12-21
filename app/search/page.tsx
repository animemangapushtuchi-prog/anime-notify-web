"use client";

// 検索ページ。モード式：今期放送中(既定)/アニメ(全期間)/漫画/映画/来期放送/スタジオ/声優。
// ・入力中サジェストは選択中モードのカテゴリだけに限定（作品 or スタジオ or 声優・スタッフ）。
// ・ページ送りは hasNext ベース（AniListの総ページ数は成人向け除外等で過大に出るため信用しない）。
//   万一空ページに当たっても直前の有効ページへ戻る（操作不能を防止）。
// ・セッション内キャッシュ：遷移復帰でも再取得せず位置復元。
// ・詳細ページの声優クリック → /search?person=名前 で自動表示。
// ・2026-12 レイアウト改修：上部の検索欄から /search?q=作品名 で来る（今期・過去の両方＝「アニメ」で探す）。
//   結果は作品一覧と同じ3列の行（components/AnimeList.tsx の AnimeRow）。配信先は確認済みのものだけ /api/works/services から添える。
//   並べ替えに「放送開始が新しい順・古い順・作品名順」を足し、既定は新しい順。
import { Fragment, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  searchMediaPage,
  studioWorksPage,
  personWorksPage,
  suggestWorks,
  suggestStudios,
  suggestStaff,
  genreJa,
  type SeasonAnime,
  type Suggestion,
} from "@/lib/anilist";
import { titleQuery } from "@/lib/titleSearch";
import { AnimeRow } from "@/components/AnimeList";
import type { ListService, ListWork } from "@/lib/animeList";
import AdSlot from "@/components/AdSlot";
import Mascot from "@/components/Mascot";

type Season = "current" | "next" | false;
type Mode = {
  key: string;
  label: string;
  kind: "media" | "studio" | "voice";
  type?: "ANIME" | "MANGA" | null;
  status?: string | null;
  season?: Season;
  format?: string | null;
};
const MODES: Mode[] = [
  { key: "airing", label: "今期放送中", kind: "media", type: "ANIME", status: "RELEASING", season: "current", format: null },
  { key: "anime", label: "アニメ", kind: "media", type: "ANIME", status: null, season: false, format: null },
  { key: "manga", label: "漫画", kind: "media", type: "MANGA", status: null, season: false, format: null },
  { key: "movie", label: "映画", kind: "media", type: "ANIME", status: null, season: false, format: "MOVIE" },
  { key: "next", label: "来期放送", kind: "media", type: "ANIME", status: null, season: "next", format: null },
  { key: "studio", label: "スタジオ", kind: "studio" },
  { key: "voice", label: "声優", kind: "voice" },
];

const SORTS = [
  { key: "new", label: "放送開始が新しい順" },
  { key: "old", label: "放送開始が古い順" },
  { key: "name", label: "作品名順" },
  { key: "match", label: "関連順" },
  { key: "popular", label: "人気順" },
  { key: "trending", label: "急上昇" },
  { key: "score", label: "評価順" },
] as const;

// 作品ID → 確認済みの配信先（1回だけ読む。窓口は6時間ごとに作り直される）
let serviceIndex: Promise<Record<number, ListService[]>> | null = null;
function loadServiceIndex(): Promise<Record<number, ListService[]>> {
  if (!serviceIndex)
    serviceIndex = fetch("/api/works/services")
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => {
        serviceIndex = null;
        return {};
      });
  return serviceIndex;
}

function toListWork(a: SeasonAnime, services: Record<number, ListService[]>): ListWork {
  return {
    id: a.id,
    title: a.title,
    cover: a.coverUrl,
    year: a.seasonYear ?? null,
    season: a.season ?? null,
    start: a.start ?? null,
    movie: a.format === "劇場版" || a.format === "映画",
    services: services[a.id] ?? [],
  };
}

type Target = { kind: "studio" | "person"; id: number; name: string } | null;
type PageData = { items: SeasonAnime[]; hasNext: boolean };
type CacheEntry = { pages: Record<number, PageData>; page: number; scrollY: number };

const searchCache = new Map<string, CacheEntry>();
let lastState: { q: string; mode: string; sortKey: string; tags: string[]; target: Target } | null = null;

const makeKey = (mode: string, target: Target, q: string, sk: string, tags: string[]) =>
  target
    ? JSON.stringify({ t: `${target.kind}:${target.id}` })
    : JSON.stringify({ mode, q: q.trim(), sk, tags: [...tags].sort() });

export default function SearchPage() {
  // 上部の検索欄から来たときの ?q= を読むため（読み込みはブラウザ側だけ）
  return (
    <Suspense fallback={<main data-screen="search" className="mx-auto max-w-[1440px] px-4 pb-6 pt-6 text-sm text-ink-2 sm:px-6 xl:px-[52px]">読み込み中…</main>}>
      <SearchInner />
    </Suspense>
  );
}

function SearchInner() {
  const router = useRouter();
  const params = useSearchParams();
  const urlQ = params.get("q");
  const [q, setQ] = useState(() => lastState?.q ?? "");
  const [mode, setMode] = useState<string>(() => lastState?.mode ?? "airing");
  const [sortKey, setSortKey] = useState<string>(() => lastState?.sortKey ?? "new");
  const [tags, setTags] = useState<string[]>(() => lastState?.tags ?? []);
  const [target, setTarget] = useState<Target>(() => lastState?.target ?? null);

  const [items, setItems] = useState<SeasonAnime[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [paging, setPaging] = useState(false);
  const [retry, setRetry] = useState(0);
  const [searchError, setSearchError] = useState("");
  const [failedPage, setFailedPage] = useState<number | null>(null);
  const [searched, setSearched] = useState(false);

  const [sug, setSug] = useState<Suggestion[]>([]);
  const [sugOpen, setSugOpen] = useState(false);
  // シリーズまとめの展開状態（代表作品ID単位）
  const [openGroups, setOpenGroups] = useState<Set<number>>(new Set());

  // 検索レスポンス内でPREQUEL/SEQUEL関係が確認できた作品だけを同一シリーズ候補としてまとめる。
  // タイトルの類似などによる推測統合はしない。追加のAniListリクエストも発生しない。
  const groups = useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    // Union-Find（表示中のページ内だけで安全に連結）
    const parent = new Map<number, number>();
    const find = (x: number): number => {
      let r = x;
      while (parent.get(r) !== undefined && parent.get(r) !== r) r = parent.get(r)!;
      parent.set(x, r);
      return r;
    };
    const union = (a: number, b: number) => {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };
    for (const it of items) {
      parent.set(it.id, find(it.id));
      for (const rid of it.relatedIds ?? []) {
        if (byId.has(rid)) union(it.id, rid);
      }
    }
    const seen = new Set<number>();
    const out: { rep: SeasonAnime; members: SeasonAnime[] }[] = [];
    for (const it of items) {
      const root = find(it.id);
      if (seen.has(root)) continue;
      seen.add(root);
      const members = items.filter((x) => find(x.id) === root);
      out.push({ rep: members[0], members: members.slice(1) });
    }
    return out;
  }, [items]);

  // 上部の検索欄からの検索語（今期・過去の両方を探すので「アニメ」で探す）
  useEffect(() => {
    if (urlQ == null || urlQ === q) return;
    setQ(urlQ);
    setMode("anime");
    setTarget(null);
    setTags([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQ]);

  const [svcIndex, setSvcIndex] = useState<Record<number, ListService[]>>({});
  useEffect(() => {
    loadServiceIndex().then(setSvcIndex);
  }, []);
  const [openSvc, setOpenSvc] = useState<Set<number>>(new Set());

  const keyRef = useRef<string>("");
  const listTopRef = useRef<HTMLDivElement | null>(null);

  const cur = MODES.find((x) => x.key === mode)!;
  const entity = cur.kind !== "media";

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const g = sp.get("genre");
    const person = sp.get("person") || sp.get("voice");
    if (g) {
      setTarget(null);
      setMode("anime");
      setTags([g]);
      return;
    }
    if (person) {
      setMode("voice");
      setQ(person);
      (async () => {
        try {
          const r = await suggestStaff(person);
          if (r[0]) setTarget({ kind: "person", id: r[0].id, name: r[0].label });
        } catch {
          /* noop */
        }
      })();
    }
  }, []);

  const fetchPage = (pg: number, signal?: AbortSignal) => {
    if (target?.kind === "studio") return studioWorksPage(target.id, pg, signal);
    if (target?.kind === "person") return personWorksPage(target.id, pg, signal);
    return searchMediaPage(
      { search: titleQuery(q), type: cur.type ?? null, status: cur.status ?? null, genres: tags, sort: sortKey, season: cur.season, format: cur.format },
      pg,
      signal
    );
  };

  useEffect(() => {
    setSearchError("");
    setFailedPage(null);
    lastState = { q, mode, sortKey, tags, target };
    if (entity && !target) {
      setItems([]);
      setLoading(false);
      setSearched(false);
      setPage(1);
      setHasNext(false);
      keyRef.current = "";
      return;
    }
    const key = makeKey(mode, target, entity ? q : titleQuery(q), sortKey, tags);
    keyRef.current = key;

    const cached = searchCache.get(key);
    if (cached && cached.pages[cached.page]) {
      setItems(cached.pages[cached.page].items);
      setPage(cached.page);
      setHasNext(cached.pages[cached.page].hasNext);
      setLoading(false);
      setSearched(true);
      const y = cached.scrollY;
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
      return;
    }

    setLoading(true);
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetchPage(1, ctrl.signal);
        setItems(r.items);
        setPage(1);
        setHasNext(r.hasNextPage);
        searchCache.set(key, { pages: { 1: { items: r.items, hasNext: r.hasNextPage } }, page: 1, scrollY: 0 });
        setLoading(false);
        setSearched(true);
      } catch (error) {
        if (ctrl.signal.aborted) return;
        setSearchError(error instanceof Error && error.message === "AniList 429"
          ? "検索が混み合っています。少し待ってから、もう一度お試しください。"
          : "検索結果を読み込めませんでした。通信状況を確認して、もう一度お試しください。");
        setPage(1);
        setItems([]);
        setHasNext(false);
        setLoading(false);
        setSearched(true);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, mode, sortKey, tags, target, retry]);

  useEffect(() => {
    if (!sugOpen || !q.trim()) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const results = cur.kind === "studio" ? await suggestStudios(q, ctrl.signal)
          : cur.kind === "voice" ? await suggestStaff(q, ctrl.signal)
          : await suggestWorks(titleQuery(q, true), ctrl.signal, cur.type);
        if (!ctrl.signal.aborted) setSug(results);
      } catch {
        /* noop */
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, mode, sugOpen]);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const ent = searchCache.get(keyRef.current);
        if (ent) ent.scrollY = window.scrollY;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToTop = () => listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  async function goToPage(n: number) {
    if (n < 1 || n === page || loading || paging) return;
    setFailedPage(null);
    const requestedKey = keyRef.current;
    const ent = searchCache.get(requestedKey);
    if (ent?.pages[n]) {
      setItems(ent.pages[n].items);
      setPage(n);
      setHasNext(ent.pages[n].hasNext);
      if (ent) ent.page = n;
      scrollToTop();
      return;
    }
    setPaging(true);
    try {
      const r = await fetchPage(n);
      if (requestedKey !== keyRef.current) return;
      if (r.items.length === 0 && n > 1) {
        // 実データの終端（AniListのhasNext誤り／成人向け除外で空）。今のページに留まり次を無効化。
        setHasNext(false);
        if (ent && ent.pages[page]) ent.pages[page].hasNext = false;
        return;
      }
      setItems(r.items);
      setPage(n);
      setHasNext(r.hasNextPage);
      if (ent) {
        ent.pages[n] = { items: r.items, hasNext: r.hasNextPage };
        ent.page = n;
      }
      scrollToTop();
    } catch {
      if (requestedKey === keyRef.current) setFailedPage(n);
    } finally {
      setPaging(false);
    }
  }

  function pickSuggestion(s: Suggestion) {
    setSugOpen(false);
    if (s.kind === "work") {
      router.push(`/work/${s.id}`);
      return;
    }
    setTarget({ kind: s.kind, id: s.id, name: s.label });
    setSug([]);
  }

  const removeTag = (t: string) => setTags((prev) => prev.filter((x) => x !== t));

  // ページ番号（hasNextベース。lastPageは信用しない）
  const lo = Math.max(1, page - 2);
  const hi = hasNext ? page + 1 : page;
  const windowNums: number[] = [];
  for (let i = lo; i <= hi; i++) windowNums.push(i);

  const header = target
    ? `${target.name} の作品`
    : q.trim() && cur.kind === "media"
      ? "検索結果"
      : cur.label;

  return (
    <main data-screen="search" className="mx-auto max-w-[1440px] px-4 pb-6 pt-5 sm:px-6 lg:pt-7 xl:px-[52px]">
      <h1 className="text-[26px] font-black leading-tight tracking-[0.03em] text-ink sm:text-[32px]">
        {q.trim() && cur.kind === "media" && !target ? "作品の検索結果" : "作品をさがす"}
      </h1>

      <div className="sc-query relative mt-5">
        <svg aria-hidden="true" className="pointer-events-none absolute left-5 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-ink-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
        <input
          type="search"
          aria-label="検索"
          value={q}
          onChange={(e) => {
            setSug([]);
            setQ(e.target.value);
            if (target) setTarget(null);
            setSugOpen(true);
          }}
          onFocus={() => { setSug([]); setSugOpen(true); }}
          onKeyDown={e => {
            if (!e.nativeEvent.isComposing && (e.key === "Enter" || e.key === "Escape")) setSugOpen(false);
          }}
          onBlur={() => setTimeout(() => setSugOpen(false), 150)}
          placeholder={
            cur.kind === "studio"
              ? "制作会社名（例：MAPPA / 京アニ / ジブリ）"
              : cur.kind === "voice"
                ? "声優・スタッフ名（例：宮野真守）"
                : "作品名で検索"
          }
          className="w-full rounded-2xl border border-line bg-panel py-4 pl-14 pr-5 text-base shadow-[0_10px_30px_-20px_rgba(26,21,35,0.4)] outline-none transition focus:border-amber focus:shadow-[0_0_0_4px_rgba(194,119,42,0.15)]"
        />
        {sugOpen && sug.length > 0 && (
          <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-line bg-panel shadow-xl">
            {sug.map((s) => (
              <button
                key={`${s.kind}-${s.id}`}
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => pickSuggestion(s)}
                className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-amber-wash"
              >
                {s.kind === "work" && s.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.cover} alt="" className="h-10 w-7 flex-none rounded object-cover" />
                ) : (
                  <span className="flex h-10 w-7 flex-none items-center justify-center rounded bg-amber-soft text-sm">
                    {s.kind === "studio" ? "🎬" : s.kind === "person" ? "🎤" : "▶"}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-bold text-ink">{s.label}</span>
                  <span className="block text-[10px] text-ink-2">{s.sub}</span>
                </span>
                <span className="flex-none text-ink-2">›</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="sc-kinds mt-3 flex flex-wrap gap-2">
        {MODES.map((m) => (
          <button
            key={m.key}
            aria-pressed={mode===m.key}
            type="button"
            onClick={() => {
              setSug([]);
              setMode(m.key);
              setTarget(null);
            }}
            className={`rounded-full px-3 py-1 text-xs font-bold transition ${mode === m.key ? "bg-amber-deep text-white" : "bg-amber-soft text-amber-ink"}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {target && (
        <div className="mt-2 flex items-center gap-2">
          <span className="rounded-full bg-[#2C2442] px-3 py-1 text-xs font-bold text-[#C4A5FF]">
            {target.kind === "studio" ? "🎬" : "🎤"} {target.name}
          </span>
          <button type="button" onClick={() => setTarget(null)} className="rounded-full border border-line bg-panel px-2 py-1 text-[11px] font-bold text-ink-2">
            解除 ×
          </button>
        </div>
      )}

      {!entity && tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {tags.map((t) => (
            <button key={t} type="button" onClick={() => removeTag(t)} className="flex items-center gap-1 rounded-full bg-[#2C2442] px-3 py-1 text-xs font-bold text-[#C4A5FF]">
              #{genreJa(t)} <span className="text-[10px]">×</span>
            </button>
          ))}
        </div>
      )}

      <div data-results ref={listTopRef} className="mt-3 flex items-center justify-between scroll-mt-4">
        <h2 className="text-xs font-bold text-amber-ink">{header === "検索結果" && items.length ? items.length + "件" + (hasNext || page > 1 ? "（このページ）" : "") : header}</h2>
        {!entity && (
          <select value={sortKey} onChange={(e) => setSortKey(e.target.value)} className="rounded-full border border-line bg-panel px-2 py-1 text-xs font-bold text-ink">
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        )}
      </div>

      {entity && !target ? (
        <div className="mt-4 rounded-2xl border border-line bg-panel p-6 text-sm text-ink-2">
          {cur.kind === "studio"
            ? "制作会社名を入力し、候補から選ぶと、その会社の制作作品が一覧表示されます（例：MAPPA、京アニ、ジブリ、ufotable）。"
            : "声優・スタッフ名を入力し、候補から選ぶと、その人の出演・参加作品が一覧表示されます。"}
        </div>
      ) : loading ? (
        <p className="mt-4 text-sm text-ink-2">読み込み中…</p>
      ) : searchError ? (
        <div role="alert" className="mt-5 rounded-2xl border border-line bg-panel p-5 text-center">
          <p className="font-bold">{searchError}</p>
          <button type="button" className="mt-4 rounded-xl bg-amber px-5 font-bold text-night"
            onClick={() => setRetry((count) => count + 1)}>
            もう一度検索する
          </button>
        </div>
      ) : items.length === 0 && searched ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-line bg-panel p-6 text-center text-sm text-ink-2">
          <Mascot pose="worried" h={110} />
          <p>見つかりませんでした。条件を変えてみてください。</p>
          {page > 1 && (
            <button type="button" onClick={() => goToPage(1)} className="mt-3 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-bold text-amber-ink">
              ← 最初のページに戻る
            </button>
          )}
        </div>
      ) : (
        <>
          <ul data-rows className={`mt-1 grid grid-cols-1 transition-opacity min-[961px]:grid-cols-2 min-[961px]:gap-x-[42px] min-[1180px]:grid-cols-3 min-[1180px]:gap-x-[26px] ${paging ? "opacity-50" : ""}`}>
            {groups.map((g0) => {
              // シリーズの代表は、確認済みの配信先がある作品を先にする（配信先の発表前の続編が代表になって、見られる作品が隠れないように）
              const all = [g0.rep, ...g0.members];
              const rep = all.find((a) => svcIndex[a.id]?.length) ?? g0.rep;
              const g = { rep, members: all.filter((a) => a !== rep) };
              const total = g.members.length + 1;
              const open = openGroups.has(g0.rep.id);
              const row = (a: SeasonAnime, extra?: ReactNode) => (
                <AnimeRow
                  key={a.id}
                  w={toListWork(a, svcIndex)}
                  expanded={openSvc.has(a.id)}
                  onExpand={() => setOpenSvc((p) => new Set(p).add(a.id))}
                  extra={extra}
                />
              );
              return (
                <Fragment key={g0.rep.id}>
                  {row(
                    g.rep,
                    g.members.length > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenGroups((prev) => {
                            const next = new Set(prev);
                            if (next.has(g0.rep.id)) next.delete(g0.rep.id);
                            else next.add(g0.rep.id);
                            return next;
                          })
                        }
                        aria-expanded={open}
                        className="mt-2 rounded px-0 py-0.5 text-[12px] font-bold text-bell underline-offset-2 hover:underline"
                      >
                        シリーズ全{total}作品を{open ? "閉じる ▴" : "表示 ▾"}
                      </button>
                    ) : undefined
                  )}
                  {open && g.members.map((m) => row(m))}
                </Fragment>
              );
            })}
          </ul>

          {failedPage !== null && (
            <div role="alert" className="mt-4 text-center">
              <p>{failedPage}ページ目を読み込めませんでした。</p>
              <button type="button" className="font-bold text-amber" onClick={() => goToPage(failedPage)}>
                もう一度読み込む
              </button>
            </div>
          )}
          {(page > 1 || hasNext) && (
            <>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                <button type="button" onClick={() => goToPage(page - 1)} disabled={page <= 1 || paging} className="rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-bold text-amber-ink disabled:opacity-40">← 前へ</button>
                {lo > 1 && (
                  <>
                    <button type="button" onClick={() => goToPage(1)} className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-ink-2">1</button>
                    {lo > 2 && <span className="px-1 text-xs text-ink-2">…</span>}
                  </>
                )}
                {windowNums.map((n) => (
                  <button key={n} type="button" onClick={() => goToPage(n)} disabled={paging} className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${n === page ? "bg-amber-deep text-white" : "text-ink-2"}`}>{n}</button>
                ))}
                <button type="button" onClick={() => goToPage(page + 1)} disabled={!hasNext || paging} className="rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-bold text-amber-ink disabled:opacity-40">次へ →</button>
              </div>
              <p className="mt-2 text-center text-[11px] text-ink-2">
                ページ {page}
                {paging ? "　読み込み中…" : !hasNext ? "（最後）" : ""}
              </p>
            </>
          )}
        </>
      )}

      {items.length > 0 && <AdSlot name="search" className="mt-8" />}

      <p className="mt-6 text-[10px] text-ink-2">出典：AniList</p>
    </main>
  );
}
