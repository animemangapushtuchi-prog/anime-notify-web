import Link from "@/components/Link";
import type { ReactNode } from "react";

import type { ListWork } from "@/lib/animeList";

// 季節の作品数と登録数上位の表紙を表示。冬専用の画面には適用しない。
export type HeroTool = { href: string; title: string; sub: string; color: string; icon: "table" | "yen" | "clock" | "music" };

export default function SeasonHero({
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
  return (
    <header className="sc-season">
      <div>
        <nav aria-label="シーズン">
          {prev && <Link href={prev.href}>‹ {prev.label}</Link>}
          {next && <Link href={next.href}>{next.label} ›</Link>}
        </nav>
        <h1>{title}</h1>
        <p>{sub}</p>
        <div className="sc-stats">{stats.map((s,i)=><span key={i}><strong>{s.n}</strong> {s.unit}</span>)}</div>
        <div className="sc-date">{note}</div>
      </div>
      {withCover.length>0 && <div className="sc-picks">
        <p>{ranked?"AniList 登録数上位":"ピックアップ"}</p>
        <div>{withCover.slice(0,4).map((w,i)=><Link href={"/work/"+w.id} key={w.id}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={w.cover} alt="" loading="eager" />
          {ranked && <span>{i+1}</span>}{w.title}
        </Link>)}</div>
      </div>}
      <details><summary>視聴に役立つ機能</summary>
      <div>{tools.map(t=><Link key={t.href} href={t.href}>{t.title} ›</Link>)}</div></details>
    </header>
  );
}
