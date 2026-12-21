import Link from "@/components/Link";
import type { ReactNode } from "react";


// 各ページ上部の見出し。パンくず・大きな日本語の h1・説明・右側の補足。
// 2026-12 改修：濃紺の配色で飾りを減らした（小さな欧文見出し eyebrow は受け取るが表示しない）
export default function PageHeader({
  crumbs = [],
  title,
  desc,
  aside,
  children,
}: {
  crumbs?: { href?: string; label: string }[];
  eyebrow?: string;
  title: ReactNode;
  desc?: ReactNode;
  aside?: ReactNode; // 右側（PC）／下（スマホ）に置く補足
  children?: ReactNode; // 見出しの下に続ける要素
}) {
  return (
    <header className="sc-head">
      {crumbs.length > 0 && (
        <nav aria-label="パンくずリスト" className="text-[13px] text-ink-2">
          <ol className="flex flex-wrap items-center gap-1">
            {crumbs.map((c, i) => (
              <li key={i} className="flex items-center gap-1">
                {i > 0 && <span aria-hidden="true" className="text-ink-2/60">/</span>}
                {c.href ? (
                  <Link href={c.href} className="transition hover:text-ink hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-ink">{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="sc-headrow">
        <div className="sc-title">
          <h1 className="text-[26px] font-black leading-[1.3] tracking-[0.03em] text-ink sm:text-[32px]">{title}</h1>

          {desc && (
            <details className="sc-desc"><summary>詳しく見る</summary><div>{desc}</div></details>
          )}
        </div>
        {aside}
      </div>
      {children}
    </header>
  );
}
