<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# アニミル！（anime-notify-web）— 作業の前に必ず読む

1. `docs/CODEX_HANDOFF.md`（いま途中の作業・次にやること。2026-12-15 に Claude Code から Codex へ引き継ぎ）
2. `docs/HANDOFF.md`（サービス全体・禁止事項・運用手順。とくに §0 方針・§3 ルール・§6 冬アニメの更新）

## 最重要ルール
- 運営者はシンさん（非エンジニア寄り）。返事は日本語で平易に。変更する前に、何をするかを説明する
- 見た目が変わる変更は、画面を見せてから。commit・push は、シンさんが「公開して」と言ってから（「冬アニメを更新して」は公開まで含む）
- `git reset --hard` / `git checkout --` / シンさんの変更を戻すことは禁止。`git add -A` は使わず、ファイルを名前で stage する（別リポジトリ `../anime_notify_app` では特に）
- シークレット・管理者UID・キー・トークン・メールアドレスを commit しない、チャットに書かない
- 配信情報・放送日を推測で書かない。根拠は公式の文だけ
- **最大の禁忌：定期的・自動・利用者の数などに応じて料金が増える仕組みを作らない**（Vercel Pro・有料API・定期実行のジョブを増やすこと など）。必要なら、金額の見込み・理由・無料の代替案を説明して許可を取る
- サイト内リンクは `@/components/Link` を使う（`next/link` の先読みで Vercel の無料枠を使い切りかけた）
- ナビを足すときは `components/SiteHeader.tsx` の NAV と `components/BottomTabs.tsx` の両方を検討する
- `scripts/*.ps1` は ASCII のみ
