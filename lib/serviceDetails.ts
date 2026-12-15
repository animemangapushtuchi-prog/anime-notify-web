import type { Availability, PublicEntry } from "@/lib/seasonStreaming";

export function feeLabel(key: string, fee: Availability): string {
  switch (fee) {
    case "included": return key === "prime-video" ? "プライム会員特典・追加料金なし" : "会員なら追加料金なし";
    case "rental": return "1話ごとに有料（レンタル）";
    case "channel": return "別途チャンネル契約が必要";
    case "free": return "無料配信";
    default: return "追加料金は未確認";
  }
}

// 公式の一挙配信案内（2027-winter.evidence.json）。公開データには開始日だけが入る。
// 作品・配信先・日付がすべて一致するときだけ時刻と一挙配信の注記を補う。
const batches = new Set(["174427:prime-video:2027-04-30", "174427:fod:2027-03-22"]);

export function releaseLabel(e: Pick<PublicEntry, "anilistId" | "serviceKey" | "firstAvailableAt" | "weeklyDay">) {
  if (!e.firstAvailableAt) return null;
  const d = new Date((e.firstAvailableAt + 9 * 3600) * 1000);
  const label = `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
  const key = `${e.anilistId}:${e.serviceKey}:${d.toISOString().slice(0, 10)}`;
  return e.weeklyDay == null && batches.has(key) ? `${label} 24:00 全話一挙配信` : `${label}から`;
}

export function selectedSchedule<T extends { weekly?: string | null; services: { key: string; weekly?: string | null }[] }>(work: T, key: string): T {
  if (!key) return work;
  // 他社だけが曜日を発表済みの場合も、選んだサービスにはその時刻を使わない。
  return { ...work, weekly: work.services.find((s) => s.key === key)?.weekly ?? null };
}
