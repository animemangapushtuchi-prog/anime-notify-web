// ブラウザ向けの窓口：テレビの番組表（cache/tvSchedule）
// 30分ごとに作り直して Vercel の配信網から返す。Firestore を読むのは30分に1回だけで、利用者が増えても通信料は増えない（2026-11-17）。
import { getTvProgramsServer } from "@/lib/tvServer";

export const revalidate = 1800;

export async function GET() {
  return Response.json(await getTvProgramsServer());
}
