// サーバーのページ専用：公開配信データの「使い回し版」。
//
// なぜ必要か（2026-11-16）：まとめ文書は大きく（定番作品・秋はそれぞれ約1.2MB）、作品ページは1回の表示で
// 定番作品＋作品の季節＋前後の季節の4つを読んでいた（約2.8MB）。サイトのサーバー（Vercel）は米国にあり、
// 東京の Firestore からの通信は月10GBを超えると有料になる。11月は検索エンジンの巡回などで約27GB・217円になった。
// ここでは読み込んだまとめを Next.js のデータキャッシュに30分間保存し、どのページを作るときもそれを使い回す。
// ページが何回表示されても、Firestore から読むのは「まとめ1つにつき30分に1回」だけになる。
//
// ブラウザ側の部品（StreamingList など）からは lib/seasonStreaming.ts を読むこと（next/cache を持ち込まないため）。
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { createWorkSeasonIndex, SEASON_TTL_SECONDS } from "@/lib/workSeasonIndex";
import {
  readSeasonDoc,
  getSeasonMeta as getSeasonMetaWith,
  getPublishedEntries as getPublishedEntriesWith,
  getWorkEntries as getWorkEntriesWith,
  latestSeasonKeyWithData as latestSeasonKeyWithDataWith,
  type PublicEntry,
  type SeasonMeta,
} from "@/lib/seasonStreaming";

// 失敗したときは例外のまま返す＝キャッシュに入らない（「データ無し」を30分覚えてしまわないように）
const readSeasonCached = unstable_cache(
  async (seasonKey: string) => ({ ...(await readSeasonDoc(seasonKey)), loadedAt: Date.now() }),
  ["season-doc-v2"],
  { revalidate: SEASON_TTL_SECONDS, tags: ["season-doc"] }
);
// 同じページで配信一覧とカレンダーが同じ季節を読むとき、大きな文書の復元も1回にする。
const readCached = cache(readSeasonCached);
const readWork = cache(createWorkSeasonIndex(readCached));

function readerFor(workId?: number) {
  return workId === undefined ? readCached : (key: string) => readWork(key, workId);
}

export function getSeasonMeta(seasonKey: string): Promise<SeasonMeta | null> {
  return getSeasonMetaWith(seasonKey, readCached);
}

export function getPublishedEntries(seasonKey: string, workId?: number): Promise<PublicEntry[]> {
  return getPublishedEntriesWith(seasonKey, readerFor(workId));
}

export function getWorkEntries(anilistId: number, seasonKeys: string[]): Promise<PublicEntry[]> {
  return getWorkEntriesWith(anilistId, seasonKeys, readerFor(anilistId));
}

export function latestSeasonKeyWithData(maxBack = 4, workId?: number): Promise<string> {
  return latestSeasonKeyWithDataWith(maxBack, readerFor(workId));
}
