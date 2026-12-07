// 運営者が作った Steam のゲーム（components/GamePromo.tsx・app/about）。サーバーの部品からも読めるよう、"use client" の外に置く
const STORE = "https://store.steampowered.com/app/5477370/Only_Arms_Grab_Sometimes_Fall/";
export const GAME = {
  name: "Only Arms: Grab, Sometimes Fall",
  desc: "腕だけの生き物になって、崖を登る。指で岩の角をつかみ、手のひらで体を支え、腕の力で体を引き上げる。ときどき落ちるかもね。",
  status: "Steam 先行アクセス中",
  url: (medium: "footer" | "top" | "about") => `${STORE}?utm_source=animiru&utm_medium=${medium}`,
};
