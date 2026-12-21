"use client";

// 開発者ダッシュボード（管理者のみ）。Functionsが集計した cache/stats を表示。
// 以前は URL の ?key=... で入れる方式だったが、合言葉はクライアントJSに
// そのまま含まれて誰でも読めてしまうため、/admin/streaming と同じ
// 「ログイン中UIDが NEXT_PUBLIC_ADMIN_UIDS に含まれるか」で判定する方式に変更した。
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore/lite";
import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/auth";
import { isAdminUid, adminConfigured } from "@/lib/seasonAdmin";

type Stats = {
  updatedAt?: { seconds: number };
  users?: number;
  registrations?: number;
  avgReg?: number;
  worksTop?: { id: number; title: string; count: number }[];
  statusCount?: Record<string, number>;
  tokens?: number;
  platforms?: Record<string, number>;
  survey?: { count?: number; satisfactionAvg?: number | null; continueUse?: Record<string, number> };
  pv?: Record<string, number>;
  uv?: Record<string, number>;
  pages?: Record<string, Record<string, number>>; // 日付 → ページの種類 → 表示数（2026-10-09〜）
  refs?: Record<string, Record<string, number>>; // 日付 → どこから来たか → 訪問数（2026-10-09〜）
  // 2026-11-12〜
  visitors?: Record<string, Record<string, number>>; // 日付 → new / back → その日初めての訪問
  human?: Record<string, Record<string, number>>; // 日付 → new / back → 読んだ訪問（動かす・押す・15秒とどまる）
  humanRefs?: Record<string, Record<string, number>>; // 日付 → どこから来たか → 読んだ訪問
  events?: Record<string, Record<string, number>>; // 日付 → reg / push / out / filter
  outSvc?: Record<string, Record<string, number>>; // 日付 → 配信サービス → 移動した回数
  // 2026-11-30〜：アカウントの内訳（Functions の computeStats が Firebase Auth の一覧から3時間ごとに作る）
  accounts?: {
    total?: number;
    kinds?: Record<string, number>; // guest / member / pending / legacy
    active?: { d1?: Record<string, number>; d7?: Record<string, number>; d30?: Record<string, number> };
    returned?: Record<string, number>; // 作った日より後にも使った
    oneDay?: Record<string, number>; // 作った日だけ
    worksDist?: Record<string, number>; // 登録作品の数 0 / 1 / 2-4 / 5+
  };
  accountsNew?: Record<string, Record<string, number>>; // 日付 → 種類 → 新しく作られたアカウント
  accountsActive?: Record<string, Record<string, number>>; // 日付 → 種類 → その日に使ったアカウント
  humanAcct?: Record<string, Record<string, number>>; // 日付 → visitor_new など → 読んだ訪問（2026-11-30〜）
};
// ページごとの数（statsDaily/{日付}）
type Daily = { paths?: Record<string, number>; land?: Record<string, number>; out?: Record<string, number> };

const EVENT_JA: Record<string, string> = { reg: "作品を登録した", push: "通知をオンにした", out: "配信サービスへ移動した", filter: "絞り込みを使った", mk: "視聴表の画像を作った", share: "視聴表を共有・保存した", cal: "カレンダー登録を押した" };
const VISITOR_JA: Record<string, string> = { new: "初めて来た人", back: "前にも来た人" };
const ACCT_JA: Record<string, string> = { guest: "ゲスト", member: "メール会員", pending: "メール未確認", legacy: "旧ID" };
const HUMAN_ACCT_JA: Record<string, string> = {
  visitor_new: "アカウントなし・初めて", visitor_back: "アカウントなし・前にも来た",
  guest_new: "ゲスト・初めて", guest_back: "ゲスト・前にも来た",
  member_new: "会員・初めて", member_back: "会員・前にも来た",
};
const WORKS_JA: Record<string, string> = { "0": "0作品", "1": "1作品", "2-4": "2〜4作品", "5+": "5作品以上" };
const total = (m?: Record<string, number>) => Object.values(m ?? {}).reduce((a, b) => a + b, 0);
// 種類別の数を「ゲスト 3・メール会員 2」の形に
const kindsText = (m?: Record<string, number>) =>
  Object.entries(m ?? {})
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${ACCT_JA[k] ?? k} ${v}`)
    .join("・") || "—";

// 「work:123」→「/work/123」
const keyToPath = (k: string) => (k === "top" ? "/" : "/" + k.split(":").join("/"));

// 日ごとのページ別の数を合計して、多い順に上位を返す
function topPaths(daily: Record<string, Daily>, days: string[], field: keyof Daily, n = 15) {
  const tot: Record<string, number> = {};
  for (const d of days) for (const [k, v] of Object.entries(daily[d]?.[field] ?? {})) tot[k] = (tot[k] ?? 0) + v;
  return Object.entries(tot)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => ({ path: keyToPath(k), value: v }));
}

function PathList({ rows, empty }: { rows: { path: string; value: number }[]; empty: string }) {
  if (rows.length === 0) return <p className="mt-2 text-xs text-ink-2">{empty}</p>;
  return (
    <ol className="mt-2 space-y-1">
      {rows.map((r) => (
        <li key={r.path} className="flex items-baseline justify-between gap-3 text-xs">
          <a href={r.path} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-amber-ink underline-offset-2 hover:underline">{r.path}</a>
          <span className="flex-none font-bold text-ink">{r.value}</span>
        </li>
      ))}
    </ol>
  );
}

const PAGE_JA: Record<string, string> = {
  top: "トップ", work: "作品ページ", streaming: "配信一覧", osusume: "記事", search: "検索",
  calendar: "カレンダー", me: "マイリスト", notifications: "通知", settings: "設定", login: "ログイン",
  guide: "使い方", survey: "アンケート", terms: "利用規約", privacy: "プライバシー", other: "その他",
};
const REF_JA: Record<string, string> = {
  google: "Google", yahoo: "Yahoo!", bing: "Bing", x: "X（旧Twitter）", sns: "その他のSNS",
  direct: "直接（ブックマーク・アプリなど）", internal: "サイト内", other: "その他のサイト",
};

// 直近の日付ぶんを合計して、多い順に並べる
function sumDays(m: Record<string, Record<string, number>> | undefined, days: string[], ja: Record<string, string>) {
  const tot: Record<string, number> = {};
  for (const d of days) for (const [k, v] of Object.entries(m?.[d] ?? {})) tot[k] = (tot[k] ?? 0) + v;
  return Object.entries(tot)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => ({ label: ja[k] ?? k, value: v }));
}

function Card({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <p className="text-[11px] font-bold text-ink-2">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-ink">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-ink-2">{sub}</p>}
    </div>
  );
}

function Bars({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="sc-bars space-y-1.5">
      {data.map((d, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="text-ink">{d.label}</span>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-paper-2">
            <div className="h-full rounded-full bg-amber-deep" style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
          <span className="text-right font-bold text-ink">{d.value}</span>
        </div>
      ))}
    </div>
  );
}

type DayValue = { label: string; value: number };

function Traffic({ pv, uv }: { pv: DayValue[]; uv: DayValue[] }) {
  const [visitors, setVisitors] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const data = visitors ? uv : pv;
  const index = selected ?? data.length - 1;
  const current = data[index];
  const max = Math.max(1, ...data.map((day) => day.value));
  const unit = visitors ? "人" : "PV";
  return (
    <section className="sc-trend">
      <h2>アクセスの推移 <small>過去14日間</small></h2>
      <div className="sc-choice" role="group" aria-label="表示する数値">
        <button type="button" aria-pressed={!visitors} onClick={() => setVisitors(false)}>ページ閲覧数</button>
        <button type="button" aria-pressed={visitors} onClick={() => setVisitors(true)}>訪問者数</button>
      </div>
      <p aria-live="polite">
        {index === data.length - 1 ? "今日" : current.label.replace("-", "/")}
        <strong>{current.value.toLocaleString("ja-JP")}</strong>{unit}
      </p>
      <div className="sc-columns" role="group" aria-label="日付を選んで数値を表示">
        {data.map((day, i) => (
          <button type="button" key={day.label} aria-label={day.label.replace("-", "/") + "　" + day.value + unit}
            aria-pressed={index === i} onClick={() => setSelected(i)}>
            <span style={{height: (day.value / max) * 100 + "%"}} />
          </button>
        ))}
      </div>
      <div className="sc-axis"><span>{data[0].label.replace("-", "/")}</span><span>{data[7].label.replace("-", "/")}</span><span>今日</span></div>
      <details>
        <summary>日別の数値を一覧で見る</summary>
        <Bars data={data} />
      </details>
    </section>
  );
}


const last14 = (): string[] => {
  const out: string[] = [];
  const now = new Date(Date.now() + 9 * 3600 * 1000);
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`);
  }
  return out;
};

export default function AdminPage() {
  const { user, loading } = useAuth();
  const [s, setS] = useState<Stats | null>(null);
  const [copied, setCopied] = useState(false);
  const [daily, setDaily] = useState<Record<string, Daily>>({});

  const admin = isAdminUid(user?.uid);

  const load = () => {
    // ページごとの数（過去7日ぶん）。読めなくても、ほかの表示は出す
    Promise.all(last14().slice(-7).map((d) => getDoc(doc(db, "statsDaily", d)).then((x) => [d, (x.data() ?? {}) as Daily] as const)))
      .then((list) => setDaily(Object.fromEntries(list)))
      .catch(() => setDaily({}));
    return getDoc(doc(db, "cache", "stats"))
      .then((d) => setS(((d.data() as Stats) || {}) as Stats))
      .catch(() => setS({}));
  };

  useEffect(() => {
    if (!admin) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin]);

  if (loading) return <main data-screen="admin" className="mx-auto max-w-2xl px-4 py-10 text-sm text-ink-2">読み込み中…</main>;

  // 管理者UIDが未設定 / 権限なしのときは、設定に必要な「自分のUID」を画面に出す
  if (!adminConfigured || !admin)
    return (
      <main data-screen="admin" className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-[28px] font-black leading-tight text-ink lg:text-[34px]">アクセス集計</h1>
        {!user ? (
          <p className="mt-3 text-sm text-ink-2">
            管理に使うアカウントで
            <a href="/login" className="font-bold text-amber-ink underline">ログイン</a>
            してください。
          </p>
        ) : (
          <>
            <p className="mt-3 text-sm text-ink-2">
              {adminConfigured
                ? "このアカウントには権限がありません。"
                : "管理者がまだ設定されていません。下のUIDを設定すると、このアカウントで管理できます。"}
            </p>
            <div className="mt-4 rounded-2xl border border-line bg-panel p-4">
              <p className="text-[11px] font-bold text-ink-2">あなたのUID</p>
              <p className="mt-0.5 break-all font-mono text-sm text-ink">{user.uid}</p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(user.uid);
                  setCopied(true);
                }}
                className="mt-3 rounded-full bg-amber-deep px-4 py-1.5 text-xs font-bold text-white"
              >
                UIDをコピー
              </button>
              {copied && <p className="mt-2 text-[11px] font-bold text-amber-ink">UIDをコピーしました</p>}
            </div>
          </>
        )}
      </main>
    );

  const st = s ?? {};
  const days = last14();
  const pvBars = days.map((d) => ({ label: d.slice(5), value: st.pv?.[d] ?? 0 }));
  const uvBars = days.map((d) => ({ label: d.slice(5), value: st.uv?.[d] ?? 0 }));
  const last7 = days.slice(-7);
  const pageBars = sumDays(st.pages, last7, PAGE_JA);
  const refBars = sumDays(st.refs, last7, REF_JA);
  const humanBars = days.map((d) => ({ label: d.slice(5), value: (st.human?.[d]?.new ?? 0) + (st.human?.[d]?.back ?? 0) }));
  const humanKind = sumDays(st.human, last7, VISITOR_JA);
  const humanRefBars = sumDays(st.humanRefs, last7, REF_JA);
  const eventBars = sumDays(st.events, last7, EVENT_JA);
  const outBars = sumDays(st.outSvc, last7, {});
  const landRows = topPaths(daily, last7, "land");
  const pathRows = topPaths(daily, last7, "paths");
  const outRows = topPaths(daily, last7, "out", 10);
  const ac = st.accounts;
  const newAcctBars = days.map((d) => ({ label: d.slice(5), value: total(st.accountsNew?.[d]) }));
  const activeAcctBars = days.map((d) => ({ label: d.slice(5), value: total(st.accountsActive?.[d]) }));
  const humanAcctBars = sumDays(st.humanAcct, last7, HUMAN_ACCT_JA);
  const worksDistBars = ["0", "1", "2-4", "5+"].map((k) => ({ label: WORKS_JA[k], value: ac?.worksDist?.[k] ?? 0 }));
  const platforms = Object.entries(st.platforms ?? {}).map(([k, v]) => ({ label: k, value: v }));
  const works = (st.worksTop ?? []).map((w) => ({ label: w.title || `#${w.id}`, value: w.count }));
  const updated = st.updatedAt?.seconds ? new Date(st.updatedAt.seconds * 1000).toLocaleString("ja-JP") : "—";

  return (
    <main data-screen="admin" className="mx-auto max-w-2xl px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-[28px] font-black leading-tight text-ink lg:text-[34px]">アクセス集計</h1>
        <button type="button" onClick={load} className="rounded-full border border-line bg-panel px-3 py-1 text-xs font-bold text-amber-ink">再読み込み</button>
      </div>
      <p className="mt-1 text-[11px] text-ink-2">集計時刻：{updated}（自動更新：3時間ごと）</p>

      {s === null ? (
        <p className="mt-6 text-sm text-ink-2">読み込み中…</p>
      ) : (
        <>
          <Traffic pv={pvBars} uv={uvBars} />
          {/* サマリーカード */}
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Card label="ユーザー数" value={st.users ?? 0} />
            <Card label="総登録数" value={st.registrations ?? 0} sub={`平均 ${st.avgReg ?? 0}件/人`} />
            <Card label="端末数（通知）" value={st.tokens ?? 0} />
            <Card label="アンケート回答" value={st.survey?.count ?? 0} sub={st.survey?.satisfactionAvg != null ? `満足度 ${st.survey.satisfactionAvg}` : undefined} />
          </div>

          {/* アカウントと利用のしかた（2026-11-30〜） */}
          <section className="mt-6 rounded-2xl border border-line bg-panel p-4">
            <h2 className="font-bold">アカウントと利用のしかた</h2>
            <p className="mt-1 text-[11px] text-ink-2">
              作品を登録すると、ログインしていない人にも「ゲスト」のアカウントが自動で作られます。「最後に使った日」は、ログインした状態でサイトを開いた日です（同じ端末・同じブラウザのときだけ。運営者自身のアカウントも含みます）。
            </p>
            {!ac ? (
              <p className="mt-2 text-xs text-ink-2">まだ集計されていません（Functions の配置後、3時間以内に出ます）。</p>
            ) : (
              <>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Card label="アカウント" value={ac.total ?? 0} sub={kindsText(ac.kinds)} />
                  <Card label="1日以内に使った" value={total(ac.active?.d1)} sub={kindsText(ac.active?.d1)} />
                  <Card label="7日以内に使った" value={total(ac.active?.d7)} sub={kindsText(ac.active?.d7)} />
                  <Card label="30日以内に使った" value={total(ac.active?.d30)} sub={kindsText(ac.active?.d30)} />
                  <Card label="作った日の後にも来た" value={total(ac.returned)} sub={kindsText(ac.returned)} />
                  <Card label="作った日だけで来なくなった" value={total(ac.oneDay)} sub={kindsText(ac.oneDay)} />
                </div>
                <h2 className="mt-4 font-bold">登録している作品の数（アカウントごと）</h2>
                <div className="mt-2"><Bars data={worksDistBars} /></div>
                <h2 className="mt-4 font-bold">新しく作られたアカウント（過去14日）</h2>
                <div className="mt-2"><Bars data={newAcctBars} /></div>
                <h2 className="mt-4 font-bold">その日にログインした状態で使ったアカウント（過去14日・2026年11月30日から記録）</h2>
                <div className="mt-2"><Bars data={activeAcctBars} /></div>
              </>
            )}
            <h2 className="mt-4 font-bold">読んだ訪問の内訳：アカウントの有無 × 初めてか（過去7日）</h2>
            {humanAcctBars.length === 0 ? (
              <p className="mt-2 text-xs text-ink-2">まだデータがありません（Functions の配置後から記録）。</p>
            ) : (
              <div className="mt-2"><Bars data={humanAcctBars} /></div>
            )}
          </section>

          {/* ページの種類・どこから来たか（過去7日） */}
          <section className="mt-6 rounded-2xl border border-line bg-panel p-4">
            <h2 className="font-bold">見られたページの種類（PV・過去7日）</h2>
            {pageBars.length === 0 ? (
              <p className="mt-2 text-xs text-ink-2">まだデータがありません（2026年10月9日から記録）。</p>
            ) : (
              <div className="mt-2">
                <Bars data={pageBars} />
              </div>
            )}
            <h2 className="mt-4 font-bold">どこから来たか（訪問の入口・過去7日）</h2>
            {refBars.length === 0 ? (
              <p className="mt-2 text-xs text-ink-2">まだデータがありません（2026年10月9日から記録）。</p>
            ) : (
              <div className="mt-2">
                <Bars data={refBars} />
              </div>
            )}
            <p className="mt-3 text-[11px] text-ink-2">本番サイトでの表示だけを数えています（確認用サイト・自動操作のブラウザ・管理画面は除外）。</p>
          </section>

          {/* 読んだ訪問・再訪・行動（2026-11-12〜） */}
          <section className="mt-6 rounded-2xl border border-line bg-panel p-4">
            <h2 className="font-bold">読んだ訪問（過去14日）</h2>
            <p className="mt-1 text-[11px] text-ink-2">画面を動かす・押す、または15秒とどまった訪問だけを数えます。巡回プログラムが混ざりにくい、いちばん信用できる数です。</p>
            <div className="mt-2">
              <Bars data={humanBars} />
            </div>
            <h2 className="mt-4 font-bold">初めて来た人と、前にも来た人（読んだ訪問・過去7日）</h2>
            {humanKind.length === 0 ? <p className="mt-2 text-xs text-ink-2">まだデータがありません（2026年11月12日から記録）。</p> : <div className="mt-2"><Bars data={humanKind} /></div>}
            <h2 className="mt-4 font-bold">どこから来たか（読んだ訪問・過去7日）</h2>
            {humanRefBars.length === 0 ? <p className="mt-2 text-xs text-ink-2">まだデータがありません。</p> : <div className="mt-2"><Bars data={humanRefBars} /></div>}
            <h2 className="mt-4 font-bold">訪問者がしたこと（過去7日）</h2>
            {eventBars.length === 0 ? <p className="mt-2 text-xs text-ink-2">まだデータがありません。</p> : <div className="mt-2"><Bars data={eventBars} /></div>}
            {outBars.length > 0 && (
              <>
                <h2 className="mt-4 font-bold">移動先の配信サービス（過去7日）</h2>
                <div className="mt-2"><Bars data={outBars} /></div>
              </>
            )}
          </section>

          {/* ページごとの数（2026-11-12〜） */}
          <section className="mt-6 rounded-2xl border border-line bg-panel p-4">
            <h2 className="font-bold">検索から来た人が最初に開いたページ（過去7日・上位15）</h2>
            <PathList rows={landRows} empty="まだデータがありません（2026年11月12日から記録）。" />
            <h2 className="mt-4 font-bold">よく見られたページ（過去7日・上位15）</h2>
            <PathList rows={pathRows} empty="まだデータがありません。" />
            <h2 className="mt-4 font-bold">配信サービスへの移動が多かったページ（過去7日・上位10）</h2>
            <PathList rows={outRows} empty="まだデータがありません。" />
          </section>

          {/* 登録作品ランキング */}
          <section className="mt-6 rounded-2xl border border-line bg-panel p-4">
            <h2 className="font-bold">登録作品ランキング（人気順・上位20）</h2>
            {works.length === 0 ? (
              <p className="mt-2 text-xs text-ink-2">まだデータがありません。</p>
            ) : (
              <div className="mt-2">
                <Bars data={works} />
              </div>
            )}
          </section>

          {/* 端末プラットフォーム比率 */}
          <section className="mt-6 rounded-2xl border border-line bg-panel p-4">
            <h2 className="font-bold">端末プラットフォーム</h2>
            {platforms.length === 0 ? (
              <p className="mt-2 text-xs text-ink-2">まだデータがありません。</p>
            ) : (
              <div className="mt-2">
                <Bars data={platforms} />
              </div>
            )}
          </section>

          {/* 視聴ステータス内訳 */}
          {st.statusCount && (
            <section className="mt-6 rounded-2xl border border-line bg-panel p-4">
              <h2 className="font-bold">視聴ステータス内訳（登録作品）</h2>
              <div className="mt-2">
                <Bars
                  data={[
                    { label: "見たい", value: st.statusCount.want ?? 0 },
                    { label: "見てる", value: st.statusCount.watching ?? 0 },
                    { label: "見た", value: st.statusCount.watched ?? 0 },
                    { label: "中断", value: st.statusCount.paused ?? 0 },
                    { label: "中止", value: st.statusCount.dropped ?? 0 },
                    { label: "未設定", value: st.statusCount.none ?? 0 },
                  ]}
                />
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
