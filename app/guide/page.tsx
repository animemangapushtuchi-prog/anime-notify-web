import Link from "@/components/Link";
import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/seo";

// 使い方ガイド。プロフィールメニューとフッターから開く。
export const metadata: Metadata = {
  title: "使い方ガイド｜アニミル！",
  description:
    "アニミル！の使い方。作品の探し方、通知の登録、放送カレンダー、配信サービスの設定までを画面の順に説明します。",
  alternates: { canonical: "/guide" },
  openGraph: {
    title: "使い方ガイド｜アニミル！",
    description:
      "アニミル！の使い方。作品の探し方、通知の登録、放送カレンダー、配信サービスの設定までを画面の順に説明します。",
    url: "/guide",
    images: [OG_IMAGE],
  },
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section id={title.replaceAll(" ", "-")} className="rounded-2xl border border-line bg-panel p-4">
      <h2 className="text-sm font-extrabold text-ink">{title}</h2>
      <div className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-ink-2">
        {children}
      </div>
    </section>
  );
}

export default function GuidePage() {
  return (
    <main data-screen="doc" className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="text-[28px] font-black leading-tight text-ink lg:text-[34px]">使い方ガイド</h1>
      <details className="sc-index"><summary>目次</summary><nav aria-label="目次"><a href="#①-はじめかた">① はじめかた</a><a href="#②-マイリスト">② マイリスト</a><a href="#③-カレンダー">③ カレンダー</a><a href="#④-検索・登録">④ 検索・登録</a><a href="#⑤-通知の仕組み">⑤ 通知の仕組み</a><a href="#⑥-ブラウザ通知（iPhoneの方は特に重要）">⑥ ブラウザ通知（iPhoneの方は特に重要）</a><a href="#⑦-データと安全性">⑦ データと安全性</a><a href="#⑧-よくある質問">⑧ よくある質問</a></nav></details><aside className="sc-links"><h2>目次</h2><nav aria-label="目次"><a href="#①-はじめかた">① はじめかた</a><a href="#②-マイリスト">② マイリスト</a><a href="#③-カレンダー">③ カレンダー</a><a href="#④-検索・登録">④ 検索・登録</a><a href="#⑤-通知の仕組み">⑤ 通知の仕組み</a><a href="#⑥-ブラウザ通知（iPhoneの方は特に重要）">⑥ ブラウザ通知（iPhoneの方は特に重要）</a><a href="#⑦-データと安全性">⑦ データと安全性</a><a href="#⑧-よくある質問">⑧ よくある質問</a></nav></aside>
      <p className="mt-1 text-sm text-ink-2">
        登録した作品の「新話の放送」「配信入り」を自動で通知するアプリです。
      </p>

      <div className="mt-4 space-y-3">
        <Section title="① はじめかた">
          <p>
            メール登録なしでも、作品詳細で「通知登録」を押すだけで5作品までゲスト利用できます。
            メール登録すると登録枠が10件になり、ログインボーナス（1日+1件・最大+5件）で最大15件まで増えます。
            ゲストから始めた場合も、メール登録でデータをそのまま引き継げます。端末を変えて使うにはメール登録が必要です。
          </p>
        </Section>

        <Section title="② マイリスト">
          <p>
            通知登録した作品の一覧です。各作品の「次の予定（第◯話・放送日時・放送局）」や配信サービスが表示されます。
            右上のソートで並び替え、「編集」で解除ができます（登録枠：ゲスト5件／メール登録10件〜最大15件）。
          </p>
        </Section>

        <Section title="③ カレンダー">
          <p>
            「カレンダー」タブでは、マイリストのテレビ放送予定を週・月表示で確認できます。
            月表示の作品画像を押すと、その作品の詳細画面を開けます。
          </p>
        </Section>

        <Section title="④ 検索・登録">
          <p>
            下タブの「検索」から作品を探せます。チップ（アニメ/漫画/今期放送中…）やジャンルのタグ、ソートで絞り込み。
            作品を開いて「🔔 この作品を通知登録」で登録できます。
          </p>
        </Section>

        <Section title="⑤ 通知の仕組み">
          <p>
            サーバーが毎日、登録作品の「新話の放送」「配信入り」を自動でチェックし、通知します。
            「通知」タブに履歴が残ります。設定で通知のON/OFF（全体・種別ごと）を切り替えられます。
          </p>
        </Section>

        <Section title="⑥ ブラウザ通知（iPhoneの方は特に重要）">
          <p>
            設定 →「ブラウザ通知を有効にする」でこの端末に通知が届きます。
          </p>
          <p className="font-bold text-[#FF8A8A]">
            iPhoneの場合：Safariで開き「ホーム画面に追加」してから、追加したアイコンで開かないと通知が使えません（iOSの仕様です）。
          </p>
        </Section>

        <Section title="⑦ データと安全性">
          <p>
            パスワードはGoogleの認証基盤が管理し、開発者にも見えません。集めるのはID・登録作品・通知設定・履歴・配達用トークンのみで、メール・本名・位置情報は集めません。
            データは本人以外読めないようDBルールで守られています。通知は設定OFFかログアウトで完全に止まります。
          </p>
        </Section>

        <Section title="⑧ よくある質問">
          <p>
            <span className="font-bold">Q. 通知が来ない？</span> → 設定でブラウザ通知が有効か、通知トグルがONかを確認。iPhoneはホーム画面追加が必要です。
          </p>
          <p>
            <span className="font-bold">Q. 検索で出ない？</span> → 表記ゆれ（ひらがな/カタカナ/英語）を変えてみてください。
          </p>
          <p>
            <span className="font-bold">Q. 海外の配信しか出ない？</span> → 地域制限のある海外専用サービスは、日本のユーザー向けに非表示にしています。
          </p>
        </Section>
      </div>

      <Link href="/" className="mt-5 inline-block text-sm font-bold text-amber">
        ← マイリストへ
      </Link>
    </main>
  );
}
