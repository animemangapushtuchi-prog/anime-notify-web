import MyListView from "@/components/MyListView";
import { getPreviewSchedule } from "@/lib/previewSchedule";

// マイリスト。中身はログイン状態に依存するので画面はクライアント側（components/MyListView.tsx）。
// サーバーでは、未ログインの人向けの「見本」に使う放送予定（今期の人気作品・実際の番組表）だけを作って渡す
export const revalidate = 1800;

export default async function MePage() {
  const preview = await getPreviewSchedule().catch(() => []);
  return <MyListView preview={preview} />;
}
