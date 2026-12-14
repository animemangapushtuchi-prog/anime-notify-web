import Link from "@/components/Link";

// ブランドロゴ：「アニミル！」（「！」だけ首輪の赤）＋小さなミーアキャット。上部のヘッダーで使う。
// 2026-12 改修：濃紺の配色に合わせて文字は白、マスコットは文字の右に小さく立たせる
export default function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex flex-none items-center gap-2.5" aria-label="アニミル！ トップへ">
      <span className={`${compact ? "text-[26px]" : "text-[26px] xl:text-[33px]"} palt font-display font-black leading-none tracking-[0.02em] text-ink`}>
        アニミル<span className="text-collar">！</span>
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/mascot/w/stand.webp" alt="" aria-hidden="true" className="h-8 w-auto xl:h-9" />
    </Link>
  );
}
