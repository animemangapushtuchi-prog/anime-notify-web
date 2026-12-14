import Link from "@/components/Link";

// 検索・一覧のリスト行（カバー＋タイトル＋種別バッジ＋状態）。Flutter版の検索行に相当。
export default function WorkRow({
  id,
  title,
  coverUrl,
  format,
  status,
}: {
  id: number;
  title: string;
  coverUrl: string;
  format: string;
  status?: string;
}) {
  const airing = status === "放送中";
  return (
    <Link href={`/work/${id}`} className="flex items-center gap-3 px-3 py-3">
      {coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={coverUrl} alt={title} className="h-16 w-11 flex-none rounded-md object-cover" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-bold text-ink">{title}</span>
          {format && (
            <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[10px] font-bold text-amber-ink">
              {format}
            </span>
          )}
          {status && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                airing ? "bg-[#3A1F26] text-[#FF8A8A]" : "bg-black/5 text-ink-2"
              }`}
            >
              {status}
            </span>
          )}
        </div>
      </div>
      <span className="flex-none text-ink-2">›</span>
    </Link>
  );
}
