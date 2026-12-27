// Menyimpan draf yang SUDAH dikonfirmasi pemilik. Bridge CS Airin yang menentukan tempat simpannya.
import { BridgeUnavailable, bridgeFetch } from "@/lib/server/bridge";
import { json, requireOwner } from "@/lib/server/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  const denied = requireOwner(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const summary = String(body?.summary || "").trim();
  const productId = String(body?.productId || "");
  const newProductName = String(body?.newProductName || "").trim();
  if ((!productId && !newProductName) || !summary || summary.length > 4000) {
    return json({ ok: false, error: "Folder produk dan isi referensi (maks 4000 karakter) wajib ada." }, 400);
  }

  try {
    const res = await bridgeFetch("/api/dashboard/references", {
      method: "POST",
      body: JSON.stringify({
        productId,
        newProductName,
        categoryId: String(body?.categoryId || ""),
        title: String(body?.title || ""),
        summary,
        sources: Array.isArray(body?.sources) ? body.sources.slice(0, 3) : [],
        allowOverLimit: body?.allowOverLimit === true,
        activate: body?.activate === true,
      }),
    });
    return json(res.data, res.status);
  } catch (err) {
    if (err instanceof BridgeUnavailable) {
      return json({ ok: false, error: `${err.message} Tidak ada yang disimpan.` }, 502);
    }
    throw err;
  }
}
