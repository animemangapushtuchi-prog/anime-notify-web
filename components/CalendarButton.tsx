"use client";

// ワンタップの「カレンダーに追加」（2026-12-04〜。シンさんの案）
// - 追加先は3つ：アニミル！のマイカレンダー（＝マイリストに登録。通知も届く）／iPhone・Mac のカレンダー／Google カレンダー
// - カレンダーマーク（CalButton）を押すと、初めての1回だけ追加先を選ぶ。「次からはワンタップで追加する」にすると端末に覚え、次からは選ばずに追加
// - 追加したあとのお知らせから、追加先を選び直せる
// - まとめて選ぶ（CalSelectBar）：作品を複数選んで一度に追加。iPhone・Mac は予定をまとめた1つのファイル、マイカレンダーは一度に登録、
//   Google は1回に1作品しか開けない（ブラウザが続けて開くのを止める）ので、作品ごとのボタンを並べる
// - 選ぶ画面とお知らせはページに1つだけ（CalendarChooser）。ボタンは小さな共有の入れ物（store）を見るだけなので、100個あっても軽い
// 中身：iPhone・Mac は /cal/add/{作品番号,…}（予定の .ics。開くと「追加」が出る）、Google は予定の作成画面（保存を押すと入る）
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "@/components/Link";
import { fromPlain, googleAddUrl, type PlainEvent } from "@/lib/calendarIcs";
import { ensureGuestSession, authErrorJa } from "@/lib/auth";
import { addWorks, GUEST_SLOTS } from "@/lib/works";
import { trackEvent } from "@/lib/track";

export type CalItem = {
  id: number;
  title: string;
  cover: string;
  meta: string; // マイリストに出す補足（「2026年秋アニメ」など）
  status: "RELEASING" | "FINISHED";
  episodes: number | null;
  ev: PlainEvent | null; // 日時が分からない作品は null（マイカレンダーにだけ入れられる）
};

type Target = "mylist" | "apple" | "google";
const KEY = "calTarget";
const NAME: Record<Target, string> = {
  mylist: "アニミル！のマイカレンダー",
  apple: "iPhone・Mac のカレンダー",
  google: "Google カレンダー",
};
const SUB: Record<Target, string> = {
  mylist: "マイリストに登録。放送前の通知も届きます",
  apple: "いつものカレンダーに毎週の予定を追加",
  google: "予定の作成画面が開きます（保存を押すと入ります）",
};

// ---- 共有の入れ物（選んでいる作品・選ぶ画面・お知らせ） ----
type Toast = { text: string; link?: { href: string; label: string }; items?: CalItem[] };
type State = { selecting: boolean; picked: Map<number, CalItem>; ask: CalItem[] | null; toast: Toast | null; google: CalItem[] | null; target: Target | null };
const initial: State = { selecting: false, picked: new Map(), ask: null, toast: null, google: null, target: null };
let state: State = initial;
const subs = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const useStore = () => useSyncExternalStore(subscribe, () => state, () => initial);

function readTarget(): Target | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "mylist" || v === "apple" || v === "google" ? v : null;
  } catch {
    return null;
  }
}
function saveTarget(t: Target | null) {
  try {
    if (t) window.localStorage.setItem(KEY, t);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* 覚えられなくても追加はできる */
  }
  set({ target: t });
}

async function addTo(target: Target, items: CalItem[]): Promise<void> {
  trackEvent("cal");
  if (target === "mylist") {
    try {
      const u = await ensureGuestSession();
      const r = await addWorks(
        u.uid,
        items.map((it) => ({ id: it.id, title: it.title, meta: it.meta, status: it.status, cover: it.cover || undefined, episodes: it.episodes ?? undefined }))
      );
      if (r.blocked) {
        set({
          toast: {
            text: `マイカレンダーの空きが足りません（あと${r.free}作品まで）。メール登録すると10作品まで入れられます。`,
            link: { href: "/login", label: "メール登録" },
            items,
          },
        });
        return;
      }
      if (r.addedIds.length) trackEvent("reg");
      const n = r.addedIds.length;
      set({
        toast: {
          text: n ? `マイカレンダーに${n}作品を追加しました。` : "すでにマイカレンダーに入っています。",
          link: { href: "/calendar", label: "マイカレンダーを見る" },
          items,
        },
      });
    } catch (e) {
      set({ toast: { text: authErrorJa(e), items } });
    }
    return;
  }
  const dated = items.filter((it) => it.ev);
  if (!dated.length) {
    set({ toast: { text: "放送の日時が分からない作品は、マイカレンダーにだけ入れられます。", items } });
    return;
  }
  const skipped = items.length - dated.length;
  const note = skipped ? `（日時が分からない${skipped}作品は入れていません）` : "";
  if (target === "apple") {
    window.location.href = `/cal/add/${dated.map((it) => it.id).join(",")}`;
    set({ toast: { text: `カレンダーに追加する画面を開きました${note}。`, items } });
    return;
  }
  if (dated.length === 1) {
    window.open(googleAddUrl(fromPlain(dated[0].ev!)), "_blank", "noopener,noreferrer");
    set({ toast: { text: `Google カレンダーを開きました。保存を押すと入ります${note}。`, items } });
    return;
  }
  set({ google: dated });
}

// 押したとき：覚えている追加先があればそのまま、無ければ選ぶ画面
function request(items: CalItem[]) {
  const saved = readTarget();
  // 日時が無い作品だけのときは、マイカレンダー以外を覚えていても選ぶ画面を出す
  if (saved && (saved === "mylist" || items.some((it) => it.ev))) void addTo(saved, items);
  else set({ ask: items });
}

const CalIcon = ({ size = 16 }: { size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M12 13v5M9.5 15.5h5" />
  </svg>
);

// 作品ごとのボタン。icon＝丸いカレンダーマーク（指すと「カレンダーに追加」）、labeled＝文字つき。
// まとめて選んでいるあいだは、カード全体が「選ぶ」ボタンになる（親に relative が必要）
export function CalButton({ item, variant = "icon", className = "" }: { item: CalItem; variant?: "icon" | "labeled"; className?: string }) {
  const s = useStore();
  if (variant === "labeled")
    return (
      <button
        type="button"
        onClick={() => request([item])}
        className={`inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border border-line px-4 text-[14px] font-bold text-ink transition hover:border-transparent hover:bg-amber-deep hover:text-white ${className}`}
      >
        <CalIcon size={18} />
        カレンダーに追加
      </button>
    );
  if (s.selecting) {
    const on = s.picked.has(item.id);
    return (
      <button
        type="button"
        aria-pressed={on}
        aria-label={`「${item.title}」を${on ? "選ぶのをやめる" : "選ぶ"}`}
        onClick={() => {
          const next = new Map(s.picked);
          if (on) next.delete(item.id);
          else next.set(item.id, item);
          set({ picked: next });
        }}
        className={`absolute inset-0 z-10 rounded-xl transition lg:rounded-lg ${on ? "bg-bell/15 ring-2 ring-bell" : "hover:bg-white/5"}`}
      >
        <span
          className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 text-[14px] font-black lg:bottom-1.5 lg:right-1.5 lg:top-auto lg:h-6 lg:w-6 ${
            on ? "border-bell bg-bell text-night" : "border-white/70 bg-[#10151f]/70 text-transparent"
          }`}
        >
          ✓
        </span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => request([item])}
      aria-label={`「${item.title}」をカレンダーに追加`}
      className={`group/cal flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#10151f]/80 text-ink backdrop-blur transition hover:border-transparent hover:bg-amber-deep hover:text-white focus-visible:bg-amber-deep ${className}`}
    >
      <CalIcon />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full right-0 z-20 mb-1.5 whitespace-nowrap rounded-md bg-[#0b0f17] px-2 py-1 text-[11.5px] font-bold text-white opacity-0 shadow-lg transition group-hover/cal:opacity-100 group-focus-visible/cal:opacity-100"
      >
        カレンダーに追加
      </span>
    </button>
  );
}

// 「まとめて選ぶ」の切り替えと、いまの追加先の表示（今週のスケジュールの一覧の上）
export function CalSelectBar() {
  const s = useStore();
  useEffect(() => {
    set({ target: readTarget() });
  }, []);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
      <button
        type="button"
        aria-pressed={s.selecting}
        onClick={() => set({ selecting: !s.selecting, picked: new Map() })}
        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 font-bold transition ${
          s.selecting ? "border-bell bg-bell text-night" : "border-line text-ink hover:border-bell"
        }`}
      >
        <CalIcon />
        {s.selecting ? "選ぶのをやめる" : "まとめて選んでカレンダーに追加"}
      </button>
      {s.target && (
        <span className="text-ink-2">
          追加先：{NAME[s.target]}
          <button type="button" onClick={() => saveTarget(null)} className="ml-2 font-bold text-amber-ink underline-offset-2 hover:underline">
            変える
          </button>
        </span>
      )}
    </div>
  );
}

// 選ぶ画面・まとめて追加の帯・お知らせ。ページに1つだけ置く
export function CalendarChooser() {
  const s = useStore();
  const [remember, setRemember] = useState(true);
  const [opened, setOpened] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!s.toast) return;
    const t = setTimeout(() => set({ toast: null }), 7000);
    return () => clearTimeout(t);
  }, [s.toast]);

  useEffect(() => {
    if (!s.ask && !s.google) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && set({ ask: null, google: null });
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [s.ask, s.google]);

  const ask = s.ask;
  const anyDated = !!ask?.some((it) => it.ev);
  const choose = (target: Target) => {
    if (!ask) return;
    if (remember) saveTarget(target);
    set({ ask: null, selecting: false, picked: new Map() });
    setOpened(new Set());
    void addTo(target, ask);
  };
  const change = () => {
    const items = s.toast?.items ?? null;
    saveTarget(null);
    setRemember(true);
    set({ toast: null, ask: items });
  };
  const picked = [...s.picked.values()];

  return (
    <>
      {/* まとめて選んでいるあいだの帯 */}
      {s.selecting && (
        <div className="fixed inset-x-3 bottom-[calc(72px+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-lg items-center gap-3 rounded-2xl border border-bell/60 bg-[#0f141e] px-4 py-3 shadow-2xl lg:bottom-6">
          <span className="min-w-0 flex-1 text-[13.5px] font-bold text-ink">
            {picked.length ? `${picked.length}作品を選んでいます` : "追加する作品を押して選んでください"}
          </span>
          <button
            type="button"
            disabled={!picked.length}
            onClick={() => request(picked)}
            className="inline-flex h-10 flex-none items-center gap-1.5 rounded-[10px] bg-amber-deep px-4 text-[13.5px] font-bold text-white transition hover:brightness-110 disabled:opacity-40"
          >
            <CalIcon />
            まとめて追加
          </button>
        </div>
      )}

      {/* 追加先を選ぶ画面 */}
      {ask && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-3 sm:items-center" onClick={() => set({ ask: null })}>
          <div role="dialog" aria-modal="true" aria-labelledby="cal-choose-h" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-line bg-panel p-5 shadow-2xl">
            <p id="cal-choose-h" className="flex items-center gap-2 text-[16px] font-black text-ink">
              <span className="text-bell"><CalIcon size={18} /></span>
              カレンダーに追加
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">
              {ask.length === 1 ? `「${ask[0].title}」` : `選んだ${ask.length}作品`}をどこに入れますか？
            </p>
            <div className="mt-4 grid gap-2">
              {(["mylist", "apple", "google"] as Target[]).map((t) => {
                const off = t !== "mylist" && !anyDated;
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={off}
                    onClick={() => choose(t)}
                    className="flex flex-col items-center justify-center rounded-[10px] border border-line px-3 py-2.5 text-ink transition hover:border-transparent hover:bg-amber-deep hover:text-white disabled:pointer-events-none disabled:opacity-40"
                  >
                    <span className="text-[14px] font-bold">{NAME[t]}</span>
                    <span className="text-[11px] opacity-75">{off ? "放送の日時が分からないので入れられません" : SUB[t]}</span>
                  </button>
                );
              })}
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug text-ink">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#FFCA74]" />
              <span>
                次からはワンタップで追加する
                <span className="block text-[11.5px] text-ink-2">選んだ追加先をこの端末に覚えます。あとから選び直せます。</span>
              </span>
            </label>
            <p className="mt-3 text-[11px] leading-relaxed text-ink-2">マイカレンダーは、メール登録なしでも{GUEST_SLOTS}作品まで入れられます。</p>
            <button type="button" onClick={() => set({ ask: null })} className="mt-3 w-full text-center text-[12.5px] text-ink-2 hover:text-ink">
              やめる
            </button>
          </div>
        </div>
      )}

      {/* Google にまとめて：1作品ずつ開く */}
      {s.google && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-3 sm:items-center" onClick={() => set({ google: null })}>
          <div role="dialog" aria-modal="true" aria-labelledby="cal-google-h" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-line bg-panel p-5 shadow-2xl">
            <p id="cal-google-h" className="text-[16px] font-black text-ink">Google カレンダーに追加</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">Google カレンダーは1作品ずつ開きます。開いた画面で保存を押してから、次の作品を押してください。</p>
            <ul className="mt-3 max-h-[50vh] space-y-1.5 overflow-y-auto">
              {s.google.map((it) => (
                <li key={it.id}>
                  <a
                    href={googleAddUrl(fromPlain(it.ev!))}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpened((o) => new Set(o).add(it.id))}
                    className="flex items-center gap-2 rounded-[10px] border border-line px-3 py-2.5 text-[13px] font-bold text-ink transition hover:border-transparent hover:bg-amber-deep hover:text-white"
                  >
                    <span className="min-w-0 flex-1 truncate">{it.title}</span>
                    <span className={`flex-none text-[12px] ${opened.has(it.id) ? "text-[#8FD6A8]" : "opacity-70"}`}>{opened.has(it.id) ? "開いた ✓" : "開く ›"}</span>
                  </a>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => set({ google: null })} className="mt-4 w-full text-center text-[12.5px] text-ink-2 hover:text-ink">
              閉じる
            </button>
          </div>
        </div>
      )}

      {/* お知らせ */}
      {s.toast && !s.selecting && (
        <div role="status" className="fixed inset-x-3 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-md flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-[#0f141e] px-4 py-3 text-[13px] text-ink shadow-2xl lg:bottom-6">
          <span className="text-bell"><CalIcon /></span>
          <span className="min-w-0 flex-1">{s.toast.text}</span>
          {s.toast.link && (
            <Link href={s.toast.link.href} className="flex-none text-[12px] font-bold text-amber-ink underline-offset-2 hover:underline">
              {s.toast.link.label}
            </Link>
          )}
          {s.toast.items && (
            <button type="button" onClick={change} className="flex-none text-[12px] font-bold text-amber-ink underline-offset-2 hover:underline">
              追加先を変える
            </button>
          )}
        </div>
      )}
    </>
  );
}
