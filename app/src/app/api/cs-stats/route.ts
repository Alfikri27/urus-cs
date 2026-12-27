// Agregat chat nyata CS Airin dari bridge. Token bridge hanya dipakai di server.
import { BridgeUnavailable, bridgeFetch } from "@/lib/server/bridge";
import { json, requireOwner } from "@/lib/server/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

export async function GET(req: Request) {
  const denied = requireOwner(req);
  if (denied) return denied;

  const fail = (reason: string) => json({ ok: true, available: false, reason });
  try {
    const { status, data } = await bridgeFetch("/api/cs-stats", {}, 30_000);
    if (status !== 200 || data.ok !== true || !Array.isArray(data.products)) return fail("Jawaban bridge tidak dikenali.");
    return json({ ok: true, available: true, stats: data });
  } catch (err) {
    if (err instanceof BridgeUnavailable) return fail(err.message);
    throw err;
  }
}
