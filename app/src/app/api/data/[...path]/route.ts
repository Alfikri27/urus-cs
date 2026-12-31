// Proxy server-side: /api/data/<x> -> <bridge>/api/dashboard/<x>. Wajib sesi pemilik.
import { MEDIA_ROUTE } from "@/lib/chat-media";
import { BridgeUnavailable, bridgeFetch, isAllowedProxy } from "@/lib/server/bridge";
import { json, requireOwner } from "@/lib/server/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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

  // Kirim WhatsApp bisa menunggu antrean dan verifikasi, jadi diberi waktu lebih lama.
  const isSend = req.method === "POST" && path.endsWith("/send");

  // Membaca WhatsApp juga lewat antrean yang sama, jadi bisa menunggu pengiriman yang sedang berjalan.
  const isChat = path.startsWith("chats") || path.endsWith("/chat");
  // Bridge memberi WhatsApp Web sampai 35 detik untuk QR / kode tautan.
  const isConnect = path.startsWith("wa-connect");
  // Isi gambar pelanggan: tanpa query dari browser dan tidak boleh disimpan cache bersama.
  const isMedia = MEDIA_ROUTE.test(path);
  const headers: Record<string, string> = isMedia ? { "Cache-Control": "private, no-store" } : {};
  const limit = new URL(req.url).searchParams.get("limit") || "";
  const query = req.method === "GET" && path.startsWith("chats/") && !isMedia && /^\d{1,3}$/.test(limit) ? `?limit=${limit}` : "";

  try {
    const res = await bridgeFetch(`/api/dashboard/${path}${query}`, { method: req.method, body: body || undefined }, isSend ? 55_000 : isChat || isConnect ? 45_000 : undefined);
    return json(res.data, res.status, headers);
  } catch (err) {
    if (err instanceof BridgeUnavailable) {
      const error = isSend
        ? `${err.message} Status kirim belum pasti: muat ulang, lalu cek chat pelanggan sebelum mengirim ulang.`
        : err.message;
      return json({ ok: false, unreachable: true, error }, 502, headers);
    }
    throw err;
  }
}

export const GET = proxy;
export const POST = proxy;
