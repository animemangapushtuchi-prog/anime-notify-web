// ブラウザ向けの窓口：監視中の作品の次回放送・配信先（cache/watchedWorks）
// 30分ごとに作り直して Vercel の配信網から返す。Firestore を読むのは30分に1回だけで、利用者が増えても通信料は増えない（2026-11-17）。
import { getWatchedEntriesServer } from "@/lib/tvServer";

export const revalidate = 1800;

export async function GET() {
  return Response.json(await getWatchedEntriesServer());
}
