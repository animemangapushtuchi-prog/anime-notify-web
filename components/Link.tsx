import NextLink from "next/link";
import type { ComponentProps } from "react";

// サイト内リンクの共通部品。Next.js の Link は、画面に入ったリンクの行き先を自動で先読みする。
// 作品一覧のページでは1回の表示で40〜80回の先読みが走り、Vercel の無料枠（CDN のリクエスト 月100万回）の
// 大半を使っていた（2026-12-14 に確認）。先読みは既定で止め、押したときに読む。
// 先読みしたい場所だけ prefetch を明示して渡す。
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
