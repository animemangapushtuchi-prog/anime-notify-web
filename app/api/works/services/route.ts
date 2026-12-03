// ブラウザ向けの窓口：作品ID → 確認済みの配信先（検索結果の各作品に配信先を添えるため。2026-12）
// 6時間ごとに作り直して Vercel の配信網から返す。Firestore を読むのは使い回し版（lib/seasonStreamingServer.ts）だけで、
// 利用者が増えても読み取り・通信料は増えない
import { getServiceIndex } from "@/lib/animeListServer";

export const revalidate = 21600;

export async function GET() {
  return Response.json(await getServiceIndex());
}
