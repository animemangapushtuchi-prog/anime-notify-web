import CalendarView from "@/components/CalendarView";
import { getPreviewSchedule } from "@/lib/previewSchedule";

// マイカレンダー。中身はログイン状態に依存するので画面はクライアント側（components/CalendarView.tsx）。
// サーバーでは、未ログインの人向けの「見本」に使う放送予定（今期の人気作品・実際の番組表）だけを作って渡す
export const revalidate = 1800;

export default async function CalendarPage() {
  const preview = await getPreviewSchedule().catch(() => []);
  return <CalendarView preview={preview} />;
}
