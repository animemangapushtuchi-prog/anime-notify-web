@AGENTS.md

# アニミル！（anime-notify-web）

作業を始める前に必ず `docs/HANDOFF.md` を読むこと（サービス概要・禁止事項・運用手順・未完了タスク）。

@docs/HANDOFF.md

## 最重要ルール（抜粋）
- 変更前に、何をするかを平易な日本語でユーザーに説明する
- `git reset --hard` / `git checkout --` / ユーザー変更の巻き戻しは禁止
- 別リポジトリ `../anime_notify_app`（Functions・firestore.rules）では `git add -A` 禁止
- シークレット・管理者UID・キーをコミットしない
- 配信情報を推測で書かない（Prime Video / Netflix の一括公開除外は 2026-09-29 に運営者判断で撤廃）
- お金がかかる仕組み（有料API・課金・新規アカウント）は、作る前に金額と理由を説明して了承を取る
- **最大の禁忌：定期的・自動・利用者など外部要因に応じて従量的に料金が発生する仕組みを作らない**（2026-11-17 シンさん）。必要なら、金額の見込み・理由・無料の代替案を十分に説明して許可を取る。シンさんの依頼による一度きりの大量通信（〜30GB程度）は可。詳細は HANDOFF §2-B
- ナビを追加するときは上部メニュー `components/SiteHeader.tsx` の NAV と、スマホ下部の `components/BottomTabs.tsx` の両方を検討する（2026-12 に左の Sidebar は廃止）
- `scripts/*.ps1` は ASCII のみ
