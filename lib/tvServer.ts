// サーバー専用：cache/* の使い回し版（Next.js のデータキャッシュに30分保存）。
// 作品ページ・トップ・今週の放送・窓口（/api/schedule/*）で読むたびに Firestore（東京）→ Vercel（米国）の通信が
// 発生していたので、どれだけ表示されても Firestore を読むのは「文書1つにつき30分に1回」にする（2026-11-16〜17）。
// 番組表は Functions が1日3回更新するので、30分の遅れは問題にならない。
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { fetchTvPrograms, fetchWatchedEntries, type TvProgram, type WatchedInfo } from "@/lib/home";
import { fetchStreamSchedule, type StreamProgram } from "@/lib/streaming";

// 失敗したときは例外のまま返す＝キャッシュに入らない（「空」を30分覚えてしまわないように）
// 放送枠・次回予告・カレンダーで、ページを作る間だけ同じ番組表を共有する。
const tvCached = cache(unstable_cache(() => fetchTvPrograms(), ["tv-schedule-v1"], { revalidate: 1800, tags: ["tv-schedule"] }));
const streamCached = unstable_cache(() => fetchStreamSchedule(), ["stream-schedule-v1"], {
  revalidate: 1800,
  tags: ["stream-schedule"],
});
const watchedCached = unstable_cache(() => fetchWatchedEntries(), ["watched-works-v1"], {
  revalidate: 1800,
  tags: ["watched-works"],
});

export async function getTvProgramsServer(): Promise<TvProgram[]> {
  try {
    return await tvCached();
  } catch {
    return [];
  }
}

export async function getStreamScheduleServer(): Promise<{ programs: StreamProgram[]; updatedAt: number | null }> {
  try {
    return await streamCached();
  } catch {
    return { programs: [], updatedAt: null };
  }
}

export async function getWatchedEntriesServer(): Promise<[number, WatchedInfo][]> {
  try {
    return await watchedCached();
  } catch {
    return [];
  }
}
