// サーバーのページ専用：番組表（cache/tvSchedule、約315KB）の使い回し版。
// 作品ページ・トップ・今週の放送で読むたびに Firestore（東京）→ Vercel（米国）の通信が発生していたので、
// Next.js のデータキャッシュに30分保存して使い回す（2026-11-16。理由は lib/seasonStreamingServer.ts と同じ）。
// 番組表は Functions が1日3回更新するので、30分の遅れは問題にならない。
import { unstable_cache } from "next/cache";
import { fetchTvPrograms, type TvProgram } from "@/lib/home";

const readCached = unstable_cache(() => fetchTvPrograms(), ["tv-schedule-v1"], {
  revalidate: 1800,
  tags: ["tv-schedule"],
});

export async function getTvProgramsServer(): Promise<TvProgram[]> {
  try {
    return await readCached();
  } catch {
    return [];
  }
}
