import type { Metadata } from "next";
import Link from "@/components/Link";
import { OG_IMAGE } from "@/lib/seo";
import { GAME } from "@/lib/game";

// 運営者情報（2026-12-07〜）。サイトの目的・データの出典・確かめ方・お問い合わせ・運営者が作ったゲーム。
// 個人の名前は出さない
export const metadata: Metadata = {
  title: "アニミル！について（運営者情報）｜アニミル！",
  description:
    "アニミル！（Animiru）の目的、放送・配信情報の出典と確かめ方、お問い合わせ先、運営者が作ったゲームを紹介します。",
  alternates: { canonical: "/about" },
  openGraph: { title: "アニミル！について｜アニミル！", url: "/about", images: [OG_IMAGE] },
};

function Sec({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section id={title.replaceAll(" ", "-")} className="border-t border-line pt-5">
      <h2 className="text-[19px] font-black text-ink">{title}</h2>
      <div className="mt-2 space-y-2 text-[14px] leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <main data-screen="doc" className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="font-display text-[30px] leading-tight text-ink lg:text-[38px]">アニミル！について</h1>
      <details className="sc-index"><summary>目次</summary><nav aria-label="目次"><a href="#できること">できること</a><a href="#情報の出典と確かめ方">情報の出典と確かめ方</a><a href="#お問い合わせ">お問い合わせ</a><a href="#運営者が作ったゲーム">運営者が作ったゲーム</a></nav></details><aside className="sc-links"><h2>目次</h2><nav aria-label="目次"><a href="#できること">できること</a><a href="#情報の出典と確かめ方">情報の出典と確かめ方</a><a href="#お問い合わせ">お問い合わせ</a><a href="#運営者が作ったゲーム">運営者が作ったゲーム</a></nav></aside>
      <p className="mt-3 text-[15px] leading-relaxed text-ink">
        アニミル！は、アニメが「いつ放送されて、どこで見られるか」を調べて並べ、新しい話の放送・配信をお知らせする個人運営のサイトです。
      </p>

      <div className="mt-8 space-y-8">
        <Sec title="できること">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <Link href="/streaming" className="text-ink underline-offset-2 hover:underline">今期・来期のアニメ</Link>
              の放送開始日と、配信しているサービスの一覧
            </li>
            <li>
              <Link href="/streaming/weekly" className="text-ink underline-offset-2 hover:underline">今週の放送スケジュール</Link>
              と、カレンダーへの追加
            </li>
            <li>
              <Link href="/streaming/planner" className="text-ink underline-offset-2 hover:underline">サブスク診断</Link>
              （見たい作品をいちばん安く見られるサービスの組み合わせ）・
              <Link href="/streaming/shichohyo" className="text-ink underline-offset-2 hover:underline">視聴表メーカー</Link>
            </li>
            <li>作品を登録すると、新しい話の放送・配信をお知らせ</li>
          </ul>
        </Sec>

        <Sec title="情報の出典と確かめ方">
          <p>
            配信サービスと放送開始日は、各作品の公式サイトと各配信サービスの公式ページに書かれていたものだけを載せています。作品名から配信先や日付を推測して書くことはしません。確かめた日付を各ページに記しています。
          </p>
          <p>
            作品の題名・表紙・人気の数は AniList、テレビの放送枠はしょぼいカレンダーのデータを使っています。表紙は AniList の画像を表示しているだけで、公式の説明文や画像を転載していません。
          </p>
          <p>
            作品の良し悪しの評価は書きません。「注目度」などの順位は、AniList でリストに登録した人の数です。配信状況は変わることがあるので、見る前に各サービスでご確認ください。
          </p>
        </Sec>

        <Sec title="お問い合わせ">
          <p>
            情報の誤り・掲載についてのご連絡は、
            <a href="mailto:animemangapushtuchi@gmail.com" className="text-ink underline underline-offset-2">メール</a>
            でお知らせください。
          </p>
        </Sec>

        <Sec title="運営者が作ったゲーム">
          <a
            href={GAME.url("about")}
            target="_blank"
            rel="noopener"
            className="group mt-1 block overflow-hidden rounded-2xl border border-line bg-panel transition hover:border-bell"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/promo/onlyarms-top.webp" alt={GAME.name} width={960} height={636} loading="lazy" decoding="async" className="aspect-[960/636] w-full object-cover" />
            <span className="block p-4">
              <span className="block text-[17px] font-black text-ink group-hover:text-bell">{GAME.name}</span>
              <span className="mt-1 block text-[13.5px] leading-relaxed text-ink-2">{GAME.desc}</span>
              <span className="mt-2 inline-block text-[13px] font-bold text-amber-ink">{GAME.status} ・ Steam で見る ↗</span>
            </span>
          </a>
        </Sec>
      </div>
    </main>
  );
}
