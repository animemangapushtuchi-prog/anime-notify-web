// 表示・URLには利用者が入力した文字を残し、作品検索にだけ読み替えを使う。
// 先頭が同じ別作品を消さないよう、本検索では登録済みの表記に限る。
function key(value: string) {
  return value.normalize("NFKC").toLowerCase()
    .replace(/[\s・!]/g, "")
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
}

const titles = [
  ["SAKAMOTO DAYS", "サカモトデイズ", "サカモトデーズ", "坂本デイズ", "サカデイ"],
  ["SPY×FAMILY", "スパイファミリー", "スパイ×ファミリー", "spyfamily", "spyxfamily"],
  ["ONE PIECE", "ワンピース"],
  ["HUNTER×HUNTER", "ハンターハンター", "ハンター×ハンター", "hunterhunter", "hunterxhunter"],
  ["BLEACH", "ブリーチ"],
  ["NARUTO", "ナルト"],
  ["DEATH NOTE", "デスノート"],
  ["Dr.STONE", "ドクターストーン", "drstone"],
  ["D.Gray-man", "ディーグレイマン"],
  ["ブルーロック", "blue lock"],
  ["BanG Dream!", "バンドリ", "バングドリーム"],
  ["WIND BREAKER", "ウィンドブレイカー", "ウインドブレイカー"],
  ["【推しの子】", "推しの子", "オシノコ"],
  ["ワンパンマン", "one punch man"],
  ["マッシュル", "mashle"],
  ["あかね噺", "アカネバナシ"],
  ["シャングリラ・フロンティア", "シャンフロ"],
  ["薬屋のひとりごと", "クスリヤノヒトリゴト"],
  ["葬送のフリーレン", "ソウソウノフリーレン"],
  ["鬼滅の刃", "キメツノヤイバ"],
  ["呪術廻戦", "ジュジュツカイセン"],
  ["進撃の巨人", "シンゲキノキョジン"],
  ["僕のヒーローアカデミア", "ヒロアカ", "ボクノヒーローアカデミア"],
].map(([title, ...aliases]) => ({ title, base: key(title), readings: aliases.map(key) }));

const byName = new Map<string, string>();
for (const { title, base, readings } of titles) {
  for (const name of [base, ...readings]) {
    byName.set(name, title);
    // 第1期には期数が付かず、第2期と第1期の第2クールは別作品。
    if (title === "SAKAMOTO DAYS") {
      for (const prefix of ["", "第"]) {
        byName.set(name + prefix + "1期", title);
        byName.set(name + prefix + "2期", title + " 第2期");
        byName.set(name + prefix + "2くーる", title + " 第２クール");
      }
    }
  }
}

export function titleQuery(input: string, suggest = false) {
  const term = key(input);
  const exact = byName.get(term);
  if (exact) return exact;
  // 入力途中の補完は候補欄だけ。短い語・複数の候補がある語は決めつけない。
  if (suggest && term.length >= 4 && /^[ぁ-ゖー]+$/.test(term)) {
    const matches = titles.filter(t => t.readings.some(r => r.startsWith(term)));
    if (matches.length === 1) return matches[0].title;
  }
  return input.trim();
}

// 一覧内では正式名・別名とも部分一致。絞り込み条件や対象作品は変えない。
export function titleFilter(input: string) {
  const needle = key(input);
  const resolved = key(titleQuery(input));
  return (title: string) => {
    const value = key(title);
    if (value.includes(needle)) return true;
    if (resolved === "sakamotodays" && needle.endsWith("1期")) {
      return value === resolved || value === resolved + "第2くーる";
    }
    if (resolved !== needle && value.includes(resolved)) return true;
    return titles.some(({ base, readings }) => value.includes(base)
      && readings.some(reading => value.replace(base, reading).includes(needle)));
  };
}
