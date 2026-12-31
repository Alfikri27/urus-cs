// Saldo DeepSeek untuk dashboard. Wajib sesi pemilik; DEEPSEEK_API_KEY tetap di server.
import { readDeepSeekBalance } from "@/lib/server/deepseek";
import { json, requireOwner } from "@/lib/server/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = requireOwner(req);
  if (denied) return denied;
  // Belum terhubung dan gangguan dijawab 200: panel tetap tampil wajar.
  return json(await readDeepSeekBalance(process.env.DEEPSEEK_API_KEY));
}
