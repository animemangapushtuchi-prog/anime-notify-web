import Link from "next/link";
import { fetchPopularity } from "@/lib/anilist";
import { seasonGuide, whenAnswer, type GuideWork } from "@/lib/seasonGuide";
import type { ScheduledWork } from "@/lib/upcoming";

// 来期の季節ページの上部（2026-12-04〜）。「いつから？」の答え・放送順・注目度ランキング・よくある質問。
// 検索候補の「冬アニメ いつから」「放送順」「一覧」「注目」「ランキング」に、確かめた事実だけで答える。
// 注目度は AniList の登録者数（popularity。海外を含む AniList 利用者が作品をリストに入れた人数）で、アニミル！の評価ではない
// 今日の日付（JST、「2026/12/04」）。ページは1時間ごとに作り直すので、そのときの日付になる
function jstToday(): string {
  return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10).replaceAll("-", "/");
}

export default async function SeasonGuide({ label, works, checkedAt }: { label: string; works: ScheduledWork[]; checkedAt: string }) {
  const g = seasonGuide(works as GuideWork[]);
  if (!g.first && !g.monthOnly.length) return null;
  const answer = whenAnswer(label, g, checkedAt);
  const pop = await fetchPopularity(works.map((w) => w.id)).catch(() => ({}) as Record<number, number>);
  const ranking = works
    .filter((w) => (pop[w.id] ?? 0) > 0)
    .sort((a, b) => (pop[b.id] ?? 0) - (pop[a.id] ?? 0))
    .slice(0, 10);
  const today = jstToday();
  const order = g.byDate.flatMap((d) => d.works.map((w) => `${d.label}「${w.title}」`)).slice(0, 5);

  const faq = [
    { q: `${label}はいつから？`, a: answer },
    {
      q: `${label}は何作品ありますか？`,
      a: `アニミル！が各作品の公式サイトで放送予定を確かめたのは${g.tvCount + g.movieCount}作品です（テレビアニメ${g.tvCount}作品${g.movieCount ? `・劇場版${g.movieCount}作品` : ""}）。発表が出しだい追加しています。`,
    },
    ...(order.length ? [{ q: `${label}の放送順は？`, a: `放送開始日の早い順に、${order.join("、")}…と続きます。全作品の放送順はこのページの「放送順」で確認できます。` }] : []),
    ...(ranking.length >= 3
      ? [
          {
            q: `${label}で注目度が高い作品は？`,
            a: `AniList（海外を含むアニメのデータベース）でリストに登録した人が多いのは、${ranking
              .slice(0, 3)
              .map((w) => `「${w.title}」`)
              .join("")}です（${today}時点）。作品の評価ではなく、登録した人の数です。`,
          },
        ]
      : []),
  ];

  return (
    <div className="mt-6 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
          }).replace(/</g, "\\u003c"),
        }}
      />

      {/* いつから？ */}
      <section aria-labelledby="when-h" className="rounded-3xl border border-line bg-panel p-5 sm:p-6">
        <h2 id="when-h" className="text-[20px] font-black text-ink sm:text-[22px]">{label}はいつから？</h2>
        <p className="mt-2 text-[14.5px] leading-relaxed text-ink">{answer}</p>
        <dl className="mt-4 grid grid-cols-3 gap-2 sm:max-w-lg">
          {[
            ["テレビアニメ", g.tvCount],
            ["放送日が決定", g.datedCount],
            ["劇場版", g.movieCount],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-panel-2 px-3 py-2.5">
              <dt className="text-[11px] text-ink-2">{k}</dt>
              <dd className="num text-[22px] font-bold text-bell">
                {v}
                <span className="ml-0.5 text-[12px] font-normal text-ink-2">作品</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 放送順 */}
      <section aria-labelledby="order-h">
        <h2 id="order-h" className="text-[20px] font-black text-ink">{label} 放送順（放送開始日順）</h2>
        <p className="mt-1 text-[12.5px] text-ink-2">公式サイトで発表された放送開始日の順です。時刻は最初に放送する局のもの（24:00 以降は深夜）。</p>
        <ol className="mt-3 divide-y divide-line-soft border-y border-line">
          {g.byDate.map((d) => (
            <li key={d.date} className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 py-2.5 sm:grid-cols-[110px_minmax(0,1fr)]">
              <p className="num pt-0.5 text-[15px] font-bold text-bell">{d.label}</p>
              <ul className="space-y-1">
                {d.works.map((w) => (
                  <li key={w.id} className="text-[14px] leading-snug">
                    <Link href={`/work/${w.id}`} className="font-bold text-ink hover:text-bell hover:underline">
                      {w.title}
                    </Link>
                    {(w.slot || w.tv) && (
                      <span className="ml-2 text-[12px] text-ink-2">
                        {[w.slot.replace(/〜$/, ""), w.tv].filter(Boolean).join("・")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
          {g.monthOnly.length > 0 && (
            <li className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 py-2.5 sm:grid-cols-[110px_minmax(0,1fr)]">
              <p className="pt-0.5 text-[13px] font-bold text-ink-2">日付は未発表</p>
              <p className="text-[13.5px] leading-relaxed">
                {g.monthOnly.map((w, i) => (
                  <span key={w.id}>
                    {i > 0 && <span className="text-ink-2">・</span>}
                    <Link href={`/work/${w.id}`} className="text-ink hover:text-bell hover:underline">
                      {w.title}
                    </Link>
                  </span>
                ))}
              </p>
            </li>
          )}
          {g.movies.length > 0 && (
            <li className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 py-2.5 sm:grid-cols-[110px_minmax(0,1fr)]">
              <p className="pt-0.5 text-[13px] font-bold text-ink-2">劇場版</p>
              <ul className="space-y-1 text-[13.5px]">
                {g.movies.map((w) => (
                  <li key={w.id}>
                    <Link href={`/work/${w.id}`} className="text-ink hover:text-bell hover:underline">
                      {w.title}
                    </Link>
                    <span className="ml-2 text-[12px] text-ink-2">{w.start.replaceAll("-", "/")} 公開</span>
                  </li>
                ))}
              </ul>
            </li>
          )}
        </ol>
      </section>

      {/* 注目度ランキング */}
      {ranking.length >= 3 && (
        <section aria-labelledby="rank-h">
          <h2 id="rank-h" className="text-[20px] font-black text-ink">{label} 注目度ランキング</h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">
            AniList（海外を含むアニメのデータベース）で、作品をリストに登録した人の数の順です（{today}時点）。作品の評価や、アニミル！のおすすめではありません。
          </p>
          <ol className="mt-3 grid gap-2 sm:grid-cols-2">
            {ranking.map((w, i) => (
              <li key={w.id}>
                <Link href={`/work/${w.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-panel px-3 py-2 transition hover:border-bell">
                  <span className={`num w-6 flex-none text-center text-[18px] font-black ${i < 3 ? "text-bell" : "text-ink-2"}`}>{i + 1}</span>
                  {w.cover && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={w.cover} alt="" loading="lazy" className="h-[50px] w-[36px] flex-none rounded-md object-cover" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[14px] font-bold leading-snug text-ink">{w.title}</span>
                    <span className="mt-0.5 block text-[11.5px] text-ink-2">
                      {w.kind === "movie" ? "劇場版・" : ""}
                      {/^\d{4}-\d{2}-\d{2}$/.test(w.start) ? `${Number(w.start.slice(5, 7))}/${Number(w.start.slice(8))}から` : `${Number(w.start.slice(5, 7))}月から`}
                    </span>
                  </span>
                  <span className="num flex-none text-right text-[12px] text-ink-2">
                    {(pop[w.id] ?? 0).toLocaleString("ja-JP")}
                    <span className="block text-[10px]">人</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* よくある質問 */}
      <section aria-labelledby="faq-h">
        <h2 id="faq-h" className="text-[20px] font-black text-ink">よくある質問</h2>
        <dl className="mt-3 divide-y divide-line-soft border-y border-line">
          {faq.map((f) => (
            <div key={f.q} className="py-3">
              <dt className="text-[14.5px] font-bold text-ink">Q. {f.q}</dt>
              <dd className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <h2 className="text-[20px] font-black text-ink">{label} 一覧（配信サービス・放送局）</h2>
    </div>
  );
}
