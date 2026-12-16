// 主題歌（OP・ED）。content/upcoming/{季節}.songs.json は scripts/upcoming/songs-build.mjs が、
// 公式サイトの文で曲名と歌手を確かめてから書き出す（2026-12-10）。歌詞は持たない。季節を足すときは下の ALL に1行足す
import winter2027 from "@/content/upcoming/2027-winter.songs.json";

export type SongRole = "op" | "ed" | "theme";
export type Song = { id: number; role: SongRole; title: string; artist: string; sourceUrl: string };
export type SongWork = { id: number; title: string; cover: string; format: string };
export type SeasonSongs = { season: string; checkedAt: string; works: SongWork[]; songs: Song[] };

const ALL: Record<string, SeasonSongs> = {
  "2027-winter": winter2027 as SeasonSongs,
};

export const ROLE_LABEL: Record<SongRole, string> = { op: "OP", ed: "ED", theme: "主題歌" };
export const ROLE_LONG: Record<SongRole, string> = { op: "オープニング", ed: "エンディング", theme: "主題歌" };

// 主題歌のデータがある季節だけ返す（1曲も無ければ null）
export function seasonSongs(key: string): SeasonSongs | null {
  const s = ALL[key];
  return s && s.songs.length > 0 ? s : null;
}

export function songSeasonKeys(): string[] {
  return Object.keys(ALL).filter((key) => seasonSongs(key) !== null);
}

// 作品ページ用：その作品の主題歌と、一覧ページの季節
export function songsOfWork(id: number): { season: string; checkedAt: string; songs: Song[] } | null {
  for (const s of Object.values(ALL)) {
    const songs = s.songs.filter((x) => x.id === id);
    if (songs.length) return { season: s.season, checkedAt: s.checkedAt, songs };
  }
  return null;
}
