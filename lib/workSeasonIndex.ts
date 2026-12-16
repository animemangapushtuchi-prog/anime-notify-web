import type { PublicEntry, SeasonDoc, SeasonMeta } from "./seasonStreaming";

export const SEASON_TTL_SECONDS = 1800;
type Snapshot = SeasonDoc & { loadedAt: number };
type Index = { loadedAt: number; meta: SeasonMeta | null; byId: Map<number, PublicEntry[]> };

// 公開済みの季節データだけを作品番号で引く。サーバーが入れ替わったら従来の共有データから作り直す。
// 作品自身の季節が古い場合もあるので、保持する季節数を制限する。
export function createWorkSeasonIndex(read: (key: string) => Promise<Snapshot>) {
  const seasons = new Map<string, Index>();
  const fresh = (loadedAt: number) => Date.now() < loadedAt + SEASON_TTL_SECONDS * 1000;

  return async (key: string, id: number): Promise<SeasonDoc> => {
    let index = seasons.get(key);
    if (!index || !fresh(index.loadedAt)) {
      const { loadedAt, meta, entries } = await read(key);
      const byId = new Map<number, PublicEntry[]>();
      for (const entry of entries) {
        const group = byId.get(entry.anilistId);
        if (group) group.push(entry);
        else byId.set(entry.anilistId, [entry]);
      }
      index = { loadedAt, meta, byId };
      // 共有データの更新待ちで古い内容が返っても、そこからさらに30分延長しない。
      if (fresh(loadedAt) && (seasons.get(key)?.loadedAt ?? -1) < loadedAt) {
        seasons.delete(key);
        seasons.set(key, index);
        if (seasons.size > 8) seasons.delete(seasons.keys().next().value!);
      }
    }
    return { meta: index.meta, entries: index.byId.get(id) ?? [] };
  };
}
