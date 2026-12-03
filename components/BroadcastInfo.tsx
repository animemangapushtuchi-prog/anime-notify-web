// テレビ放送（地上波・BS・CS）だけを局ごとにまとめて表示。しょぼいカレンダー由来。
// ネット同時配信のチャンネルは lib/home.ts の共通分類で除外される。
// 番組表はサーバーで読んで受け取る（HTMLに入り、検索エンジンにも見える。2026-11-03〜）
import type { BroadcastSlot } from "@/lib/home";

const WD = ["日", "月", "火", "水", "木", "金", "土"];
const fmtDate = (at: number) => {
  const d = new Date((at + 9 * 3600) * 1000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};

export default function BroadcastInfo({ slots }: { slots: BroadcastSlot[] }) {
  if (slots.length === 0)
    return (
      <p className="mt-2 text-xs text-ink-2">
        テレビ放送の情報は見つかりませんでした（配信のみ、または放送前の可能性があります）。
      </p>
    );

  // 局ごとにまとめる
  const byCh = new Map<string, BroadcastSlot[]>();
  for (const s of slots) {
    const a = byCh.get(s.ch) ?? [];
    a.push(s);
    byCh.set(s.ch, a);
  }

  return (
    <ul className="mt-1 divide-y divide-line">
      {[...byCh.entries()].map(([ch, list]) => (
        <li key={ch} className="py-2">
          <p className="text-sm font-bold text-ink">{ch}</p>
          <div className="mt-0.5 space-y-0.5">
            {list.map((s, i) => (
              <p key={i} className="text-[12px] text-ink">
                {i === 0 ? "" : "リピート："}
                毎週{WD[s.weekday]}曜 {s.hhmm}〜
                {s.nextAt ? <span className="ml-1 text-ink-2">（次 {fmtDate(s.nextAt)}）</span> : null}
              </p>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}
