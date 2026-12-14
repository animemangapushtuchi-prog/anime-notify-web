import Link from "@/components/Link";
import type { ReactNode } from "react";
import ClampText from "@/components/ClampText";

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
    <header className="pt-5 lg:pt-7">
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
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-3xl">
          <h1 className="text-[26px] font-black leading-[1.3] tracking-[0.03em] text-ink sm:text-[32px]">{title}</h1>
          <span aria-hidden="true" className="mt-2.5 block h-1 w-14 rounded-full bg-[linear-gradient(90deg,#FFCA74,#FF8FB8)]" />
          {desc && (
            <div className="mt-3 text-sm leading-relaxed text-ink-2">
              <ClampText>{desc}</ClampText>
            </div>
          )}
        </div>
        {aside}
      </div>
      {children}
    </header>
  );
}
