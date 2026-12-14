import Link from "@/components/Link";

// 視聴表メーカー（/streaming/shichohyo）への入口。季節のページとトップに置く。
// 右側の小さな表は飾り（実際の作品名は入れない）
export default function ShichohyoBanner({ label, className = "" }: { label: string; className?: string }) {
  const days = ["月", "火", "水", "木", "金", "土", "日"];
  const marks = [2, 1, 3, 2, 3, 4, 3];
  return (
    <Link
      href="/streaming/shichohyo"
      className={`group flex items-center gap-4 overflow-hidden rounded-2xl border border-line bg-[linear-gradient(120deg,#1c2432,#222b39_60%,#2a2638)] p-4 transition hover:border-bell sm:p-5 ${className}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-bold text-bell">今期なに見る？</span>
        <span className="mt-0.5 block text-[17px] font-black leading-snug text-ink sm:text-[19px]">{label}の視聴表をつくる</span>
        <span className="mt-1 block text-[12.5px] leading-relaxed text-ink-2">
          見たい作品を選ぶと、曜日ごとの視聴表の画像に。X に「#今期何見る」で投稿できます。いちばん安いサブスクの組み合わせも出ます。
        </span>
        <span className="mt-2 inline-block text-[13px] font-bold text-amber-ink group-hover:underline">視聴表メーカーを開く ›</span>
      </span>
      <span aria-hidden="true" className="hidden flex-none grid-cols-7 gap-1 sm:grid">
        {days.map((d, i) => (
          <span key={d} className="flex w-7 flex-col items-center gap-1 rounded-md bg-paper/70 px-1 pb-1.5 pt-1">
            <span className={`text-[10px] font-bold ${i === 5 ? "text-[#9CCBFF]" : i === 6 ? "text-[#FFA8CB]" : "text-ink-2"}`}>{d}</span>
            {Array.from({ length: marks[i] }, (_, k) => (
              <span key={k} className="h-1.5 w-full rounded-full" style={{ background: ["#FFCA74", "#8C9CFF", "#34D06A", "#FF7A2F"][(i + k) % 4], opacity: 0.85 }} />
            ))}
          </span>
        ))}
      </span>
    </Link>
  );
}
