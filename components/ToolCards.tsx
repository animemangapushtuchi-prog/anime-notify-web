import Link from "@/components/Link";

// トップの「便利な道具」：放送スケジュール・視聴表メーカー・サブスク診断の入口（2026-12-04。見つけにくいという指摘で追加）
// 上部メニュー（SiteHeader の NAV）にも「放送スケジュール」「サブスク診断」がある
// songs：主題歌一覧がある季節（2026-12-10）。あれば4つ目のカードを出す
export default function ToolCards({
  seasonLabel,
  songs,
  className = "",
}: {
  seasonLabel: string;
  songs?: { href: string; label: string; count: number } | null;
  className?: string;
}) {
  const tools = [
    {
      href: "/streaming/weekly",
      color: "#FFCA74",
      eyebrow: "毎日更新",
      title: "放送スケジュール",
      desc: "今日から7日間の放送・配信を時刻順に。契約中のサービスで絞れます。",
      icon: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h3M13 14h3M8 17h3",
    },
    {
      href: "/streaming/shichohyo",
      color: "#FF8FB8",
      eyebrow: "#今期何見る",
      title: "視聴表メーカー",
      desc: `${seasonLabel}の見たい作品を選ぶと、曜日ごとの視聴表の画像に。`,
      icon: "M3 5h18v14H3zM3 9h18M8 9v10M13 9v10M18 9v10",
    },
    {
      href: "/streaming/planner",
      color: "#5CF0B0",
      eyebrow: "いちばん安く",
      title: "サブスク診断",
      desc: "見たい作品を全部見るのに、いちばん安いサブスクの組み合わせを計算。",
      icon: "M12 3v18M7 7h7a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h8",
    },
    ...(songs
      ? [
          {
            href: songs.href,
            color: "#C9A2FF",
            eyebrow: "OP・ED",
            title: "主題歌一覧",
            desc: `${songs.label}の主題歌${songs.count}曲。曲名と歌手を公式サイトで確認。`,
            icon: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
          },
        ]
      : []),
  ];
  return (
    <section aria-labelledby="tools-h" className={className}>
      <h2 id="tools-h" className="sr-only">便利な道具</h2>
      <ul className={`grid gap-2.5 md:gap-3 ${tools.length >= 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
        {tools.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              className="group relative flex h-full items-center gap-3.5 md:items-start overflow-hidden rounded-2xl border border-line bg-panel px-4 py-3 transition md:p-4 hover:-translate-y-0.5 hover:border-[var(--c)]"
              style={{ ["--c" as string]: t.color }}
            >
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px]" style={{ background: t.color }} />
              <span
                aria-hidden="true"
                className="flex h-11 w-11 flex-none items-center justify-center rounded-xl"
                style={{ background: `${t.color}1f` }}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={t.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={t.icon} />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="hidden text-[11.5px] font-bold md:block" style={{ color: t.color }}>{t.eyebrow}</span>
                <span className="block text-[16px] font-black text-ink md:mt-0.5 md:text-[17px]">
                  {t.title}
                  <span className="ml-1 inline-block transition group-hover:translate-x-0.5">›</span>
                </span>
                <span className="mt-0.5 block text-[12px] leading-snug text-ink-2 md:mt-1 md:text-[12.5px] md:leading-relaxed">{t.desc}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
