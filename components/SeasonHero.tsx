import Link from "@/components/Link";
import type { ReactNode } from "react";
import Dots from "@/components/ServiceDots";
import type { ListWork } from "@/lib/animeList";

// 季節のページの上部（2026-12-04 作り直し。シンさんが見本から PC＝A「表紙の壁」、スマホ＝B「人気作から入る」を選んだ）。
// 開いた瞬間にアニメの絵が見えるようにし、説明文はページの下（「このページについて」）へ移した。
// PC：右半分に表紙を斜めに敷き詰め、左に大きな題名・数字・道具3つ。
// スマホ：AniList の登録数1位を大きく、2〜5位を横に並べ、その下に道具3つ。順位は作品の評価ではないと明記する。
// 表紙は AniList の画像を表示するだけ（転載しない）。画像はすべて loading="lazy"（隠れている側は読み込まれない）

export type HeroTool = { href: string; title: string; sub: string; color: string; icon: "table" | "yen" | "clock" | "music" };

export default function SeasonHero({
  crumbs,
  eyebrow,
  title,
  sub,
  stats,
  note,
  prev,
  next,
  works,
  ranked,
  tools,
}: {
  crumbs: { href?: string; label: string }[];
  eyebrow: string;
  title: string;
  sub: string;
  stats: { n: number | string; unit: string }[];
  note: ReactNode;
  prev?: { href: string; label: string } | null;
  next?: { href: string; label: string } | null;
  works: ListWork[]; // 人気順（表紙の壁とスマホの順位に使う）
  ranked: boolean; // 人気順が取れたか（取れなければ順位を出さない）
  tools: HeroTool[];
}) {
  const withCover = works.filter((w) => w.cover);
  const wallBase = withCover.slice(0, 21);
  const wall = wallBase.length ? Array.from({ length: 21 }, (_, i) => wallBase[i % wallBase.length]) : [];
  const top = withCover[0];
  const rest = withCover.slice(1, 5);

  return (
    <header className="relative -mx-4 overflow-hidden lg:-mx-8">
      {/* PC：表紙の壁（飾り） */}
      {wall.length > 0 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[38%] right-0 hidden overflow-hidden lg:block">
          <div className="absolute -left-10 -right-16 -top-16 grid rotate-[-6deg] grid-cols-7 gap-3">
            {wall.map((w, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={w.cover} alt="" loading="lazy" decoding="async" className="aspect-[5/7] w-full rounded-[10px] object-cover" />
            ))}
          </div>
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#161C29_0%,rgba(22,28,41,.85)_16%,rgba(22,28,41,.15)_55%,rgba(22,28,41,.4)_100%),linear-gradient(0deg,#161C29_0%,transparent_30%),linear-gradient(180deg,rgba(22,28,41,.6)_0%,transparent_14%)]" />
        </div>
      )}

      <div className="relative px-4 pt-5 lg:min-h-[470px] lg:px-8 lg:pb-10 lg:pt-7">
        <nav aria-label="パンくずリスト" className="text-[12.5px] text-ink-2">
          <ol className="flex flex-wrap items-center gap-1">
            {crumbs.map((c, i) => (
              <li key={i} className="flex items-center gap-1">
                {i > 0 && <span aria-hidden="true" className="text-ink-2/60">/</span>}
                {c.href ? (
                  <Link href={c.href} className="transition hover:text-ink hover:underline">{c.label}</Link>
                ) : (
                  <span aria-current="page" className="text-ink">{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-5 lg:mt-12">
          <p className="hidden text-[12px] font-extrabold tracking-[0.24em] text-bell lg:block">{eyebrow}</p>
          <h1 className="font-display text-[30px] leading-[1.12] text-ink sm:text-[40px] lg:mt-3 lg:text-[64px]">
            {title}
            <span className="mt-1 block text-[14px] text-ink-2 sm:text-[19px] lg:mt-2 lg:text-[28px]">{sub}</span>
          </h1>
        </div>

        {/* スマホ：数字は題名の下に1行で */}
        {stats.length > 0 && (
          <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-1 lg:hidden">
            {stats.map((s) => (
              <p key={s.unit} className="leading-none">
                <span className="num text-[26px] font-extrabold text-bell">{s.n}</span>
                <span className="ml-0.5 text-[11.5px] font-bold text-ink-2">{s.unit}</span>
              </p>
            ))}
          </div>
        )}

        {/* PC：数字 */}
        <div className="mt-7 hidden items-end gap-9 lg:flex">
          {stats.map((s) => (
            <p key={s.unit} className="leading-none">
              <span className="num text-[52px] font-extrabold text-bell">{s.n}</span>
              <span className="ml-1 text-[15px] font-bold text-ink-2">{s.unit}</span>
            </p>
          ))}
        </div>
        <p className="mt-2 text-[12.5px] leading-relaxed text-ink-2 lg:mt-3 lg:text-sm">{note}</p>

        {/* スマホ：人気作から入る */}
        {top && (
          <div className="mt-4 lg:hidden">
            <Link href={`/work/${top.id}`} className="relative block aspect-square overflow-hidden rounded-[20px] bg-panel-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={top.cover} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-[center_18%]" />
              <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(0deg,rgba(16,21,31,.97)_8%,rgba(16,21,31,.45)_45%,transparent_72%)]" />
              <span className="absolute inset-x-4 bottom-4">
                {ranked && <span className="block text-[11px] font-extrabold tracking-[0.18em] text-bell">AniList の登録数 1位</span>}
                <span className="font-display mt-1 block text-[26px] leading-[1.2] text-ink">{top.title}</span>
                <span className="mt-2 flex items-center gap-2 text-[12.5px] font-bold text-[#dfe3ea]">
                  {shortStart(top) && <span className="num">{shortStart(top)}</span>}
                  <Dots w={top} max={10} size={9} />
                </span>
              </span>
            </Link>
            {rest.length > 0 && (
              <ol className="no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4">
                {rest.map((w, i) => (
                  <li key={w.id} className="w-[124px] flex-none">
                    <Link href={`/work/${w.id}`} className="block">
                      <span className="relative block aspect-[5/7] overflow-hidden rounded-xl bg-panel-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={w.cover} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover object-[center_17%]" />
                        {ranked && (
                          <span aria-hidden="true" className="num absolute bottom-0 left-1.5 text-[44px] font-black leading-none text-transparent [-webkit-text-stroke:1.5px_#FFCA74] [text-shadow:0_2px_8px_rgba(0,0,0,.6)]">
                            {i + 2}
                          </span>
                        )}
                      </span>
                      <span className="mt-1.5 line-clamp-2 text-[12.5px] font-bold leading-snug text-ink">{w.title}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
            {ranked && <p className="mt-2 text-[11px] text-[#8f98ab]">順位は AniList でリストに登録した人の数です（作品の評価ではありません）</p>}
          </div>
        )}

        {/* 道具（視聴表メーカー・サブスク診断・放送スケジュール） */}
        {tools.length > 0 && (
          <ul className={`mt-5 grid gap-2.5 lg:mt-8 lg:gap-3 ${tools.length >= 4 ? "lg:max-w-[1240px] lg:grid-cols-4" : "lg:max-w-[930px] lg:grid-cols-3"}`}>
            {tools.map((t) => (
              <li key={t.href}>
                <Link
                  href={t.href}
                  className="group flex h-full items-center gap-3 rounded-2xl border bg-[#1a2130]/90 p-3 pr-3.5 backdrop-blur transition hover:-translate-y-0.5 hover:bg-[#202839]"
                  style={{ borderColor: `${t.color}55`, boxShadow: `0 8px 24px -14px ${t.color}` }}
                >
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-xl" style={{ backgroundColor: `${t.color}22`, color: t.color }}>
                    <ToolIcon name={t.icon} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15.5px] font-black leading-snug text-ink">{t.title}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ink-2">{t.sub}</span>
                  </span>
                  <span aria-hidden="true" className="flex-none text-[18px] font-bold transition group-hover:translate-x-0.5" style={{ color: t.color }}>›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {(prev || next) && (
          <nav aria-label="シーズン" className="mt-5 flex items-center justify-between gap-2 text-[12.5px] font-bold lg:mt-6 lg:justify-start lg:gap-5">
            {prev ? <Link href={prev.href} className="text-ink-2 transition hover:text-bell">← {prev.label}</Link> : <span />}
            {next ? <Link href={next.href} className="text-ink-2 transition hover:text-bell">{next.label} →</Link> : <span />}
          </nav>
        )}
      </div>
    </header>
  );
}

// 「10/2〜」「1/10〜」「1月〜」
function shortStart(w: ListWork): string {
  if (!w.start) return "";
  const [, m, d] = w.start.split("-").map(Number);
  return d ? `${m}/${d}〜` : `${m}月〜`;
}

function ToolIcon({ name }: { name: HeroTool["icon"] }) {
  const p = { viewBox: "0 0 24 24", className: "h-6 w-6", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "table")
    return (
      <svg {...p} aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2.5" />
        <path d="M3 9h18M9 9v11M15 9v11" />
      </svg>
    );
  if (name === "music")
    return (
      <svg {...p} aria-hidden="true">
        <path d="M9 18V5l11-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="17" cy="16" r="3" />
      </svg>
    );
  if (name === "yen")
    return (
      <svg {...p} aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="m8.5 7 3.5 5 3.5-5M12 12v5.5M9 12.5h6M9 15h6" />
      </svg>
    );
  return (
    <svg {...p} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  );
}
