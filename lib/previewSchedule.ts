// 「登録するとこうなる」の見本に使う放送予定（サーバー専用、2026-12）。
// 架空のデータは使わない：今期の人気作品（AniList）のうち、これから7日以内にテレビ放送がある作品を、
// 番組表（しょぼいカレンダー由来の cache/tvSchedule。lib/tvServer.ts の30分使い回し版）から拾う。
// 画面には必ず「見本」と書いて出す（マイカレンダー・マイリスト・トップ・一覧の未ログイン向け）。
import { fetchSeasonPopular } from "@/lib/anilist";
import { isTvBroadcastChannel, normTitle } from "@/lib/home";
import { getTvProgramsServer } from "@/lib/tvServer";

export type PreviewEntry = {
  id: number;
  title: string;
  cover: string;
  at: number; // 次の放送（UNIX秒）
  ep: number | null;
  station: string;
};

export async function getPreviewSchedule(limit = 8): Promise<PreviewEntry[]> {
  const [popular, progs] = await Promise.all([fetchSeasonPopular().catch(() => []), getTvProgramsServer()]);
  const now = Math.floor(Date.now() / 1000);
  const end = now + 7 * 86400;
  const upcoming = progs.filter((p) => p.st >= now && p.st < end && isTvBroadcastChannel(p.ch));
  const out: PreviewEntry[] = [];
  for (const w of popular.slice(0, 40)) {
    const n = normTitle(w.title);
    if (n.length < 2 || !w.coverUrl) continue;
    // 題名が完全に一致する放送を優先し、無ければ「番組表の題名が作品名を含む」もの（今夜の放送と同じ照合）
    const hits = upcoming.filter((p) => normTitle(p.title) === n);
    const list = hits.length ? hits : upcoming.filter((p) => normTitle(p.title).includes(n));
    const first = list.sort((a, b) => a.st - b.st)[0];
    if (!first) continue;
    out.push({ id: w.id, title: w.title, cover: w.coverUrl, at: first.st, ep: first.count, station: first.ch });
    if (out.length >= limit) break;
  }
  return out.sort((a, b) => a.at - b.at);
}
