// Proxy server-side: /api/data/<x> -> <bridge>/api/dashboard/<x>. Wajib sesi pemilik.
import { BridgeUnavailable, bridgeFetch, isAllowedProxy } from "@/lib/server/bridge";
import { json, requireOwner } from "@/lib/server/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function proxy(req: Request, context: { params: Promise<{ path: string[] }> }) {
  const denied = requireOwner(req);
  if (denied) return denied;

  const path = (await context.params).path.join("/");
  if (!isAllowedProxy(req.method, path)) {
    return json({ ok: false, error: "Endpoint tidak diizinkan." }, 404);
  }

  let body: string | undefined;
  if (req.method === "POST") {
    body = await req.text();
    if (body.length > 100_000) return json({ ok: false, error: "Data terlalu besar." }, 413);
  }

  try {
    const res = await bridgeFetch(`/api/dashboard/${path}`, { method: req.method, body: body || undefined });
    return json(res.data, res.status);
  } catch (err) {
    if (err instanceof BridgeUnavailable) return json({ ok: false, unreachable: true, error: err.message }, 502);
    throw err;
  }
}

export const GET = proxy;
export const POST = proxy;
