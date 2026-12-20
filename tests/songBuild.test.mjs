import test from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { SEASON, todayJst } from "../scripts/upcoming/common.mjs";

const url = "https://anime.example/music/";
const day = (offset) => new Date(Date.parse(todayJst()) + offset * 86400000).toISOString().slice(0, 10);
const song = { id: 1, role: "op", title: "風", artist: "山田", evidence: ["山田「風」"] };

// 本番用の台帳や保存済みページを触らず、実際の書き出しを試す。
function build(t, songs, text = "") {
  const root = mkdtempSync(join(tmpdir(), "song-build-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scripts = join(root, "scripts/upcoming");
  const cache = join(root, "animiru-upcoming", SEASON);
  const content = join(root, "content/upcoming");
  for (const dir of [scripts, join(cache, "songs"), content]) mkdirSync(dir, { recursive: true });
  for (const name of ["common.mjs", "songs-build.mjs"]) {
    copyFileSync(new URL("../scripts/upcoming/" + name, import.meta.url), join(scripts, name));
  }
  const output = join(content, SEASON + ".songs.json");
  writeFileSync(output, "previous");
  writeFileSync(join(scripts, SEASON + ".evidence.json"), JSON.stringify({ songs }));
  writeFileSync(join(cache, "anilist.json"), JSON.stringify([
    { id: 1, externalLinks: [{ site: "Official Site", url: "https://anime.example/" }] },
  ]));
  if (text) writeFileSync(join(cache, "songs/1.json"), JSON.stringify({
    results: [{ pages: [{ url: "https://anime.example/news/", text }] }],
  }));
  const result = spawnSync(process.execPath, [join(scripts, "songs-build.mjs")], {
    encoding: "utf8", env: { ...process.env, TMPDIR: root, TEMP: root, TMP: root },
  });
  if (result.error) throw result.error;
  return { ...result, output: readFileSync(output, "utf8") };
}

test("手動で確認した主題歌は30日目まで公式URLを使い、自動確認の曲も残す", (t) => {
  const manual = { url, checkedAt: day(-30) };
  const ed = { ...song, role: "ed", title: "空", evidence: ["山田「空」"] };
  const result = build(t, [ed, { ...song, manual }], "山田「空」");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.output).songs.map(s => [s.title, s.sourceUrl]), [
    ["風", url], ["空", "https://anime.example/news/"],
  ]);
});

test("手動確認の不備は自動取得した本文があっても見逃さず、前の一覧を残す", (t) => {
  for (const manual of [
    { url }, { checkedAt: day(0) }, { url, checkedAt: "2026-02-30" },
    { url, checkedAt: day(-31) }, { url, checkedAt: day(1) },
    { url: "https://other.example/", checkedAt: day(0) },
    { url: "javascript:void(0)", checkedAt: day(0) },
    { url: "https://user@anime.example/", checkedAt: day(0) },
  ]) {
    const result = build(t, [{ ...song, manual }], "山田「風」");
    assert.equal(result.status, 1, JSON.stringify(manual));
    assert.equal(result.output, "previous");
  }
});

test("手動確認でも曲名・歌手の一致と重複を検査し、手動の指定がなければ本文が必要", (t) => {
  const row = { ...song, manual: { url, checkedAt: day(0) } };
  for (const songs of [[{ ...row, artist: "鈴木" }], [{ ...row, title: "雨" }], [row, row], [song]]) {
    const result = build(t, songs);
    assert.equal(result.status, 1);
    assert.equal(result.output, "previous");
  }
});
