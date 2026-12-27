// Chat pemilik: baca link (server-side), rangkum dengan Gemini, hasilkan DRAF. Tidak menyimpan.
import { json, requireOwner } from "@/lib/server/guard";
import { readSource, type SourceResult } from "@/lib/server/read-source";
import { askGemini, extractLinks, geminiKey, type Draft, type TeachInput } from "@/lib/server/teach";
import { bridgeFetch } from "@/lib/server/bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function productList(): Promise<Array<TeachInput["products"][number] & { visibility: string }> | null> {
  try {
    const res = await bridgeFetch("/api/dashboard/products", {}, 9000);
    const list = res.data.products;
    return res.status === 200 && Array.isArray(list)
      ? list.map((p: { id: string; name: string; visibility: string }) => ({ id: p.id, name: p.name, visibility: p.visibility }))
      : null;
  } catch {
    return null;
  }
}

function cleanDraft(value: unknown): Draft | null {
  const d = value as Draft | null;
  if (!d || typeof d.summary !== "string" || typeof d.title !== "string") return null;
  return {
    title: d.title.slice(0, 120),
    summary: d.summary.slice(0, 4000),
    productId: typeof d.productId === "string" ? d.productId : null,
    newProductName: typeof d.newProductName === "string" ? d.newProductName.slice(0, 60) : null,
    sources: Array.isArray(d.sources) ? d.sources.filter((s) => typeof s === "string").slice(0, 3) : [],
  };
}

export async function POST(req: Request) {
  const denied = requireOwner(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as {
    message?: unknown;
    history?: unknown;
    draft?: unknown;
  } | null;
  const message = String(body?.message || "").trim();
  if (!message) return json({ ok: false, error: "Pesan kosong." }, 400);
  if (message.length > 20_000) return json({ ok: false, error: "Teks terlalu panjang (maks 20.000 karakter)." }, 413);

  const history = (Array.isArray(body?.history) ? body.history : [])
    .slice(-8)
    .map((h: { role?: string; text?: string }) => ({
      role: h?.role === "assistant" ? ("assistant" as const) : ("user" as const),
      text: String(h?.text || "").slice(0, 2000),
    }));

  const links = extractLinks(message);
  const [products, results] = await Promise.all([
    productList(),
    Promise.all(links.map((link) => readSource(link))),
  ]);
  const sources = results.filter((r): r is Extract<SourceResult, { ok: true }> => r.ok);
  const failures = results.flatMap((r) => (r.ok ? [] : [{ url: r.url, reason: r.reason }]));
  const notes = sources.filter((s) => s.note).map((s) => `${s.url}: ${s.note}`);
  const base = { ok: true, failures, notes, products };

  // Semua link gagal dan tidak ada teks lain: jangan minta AI "menebak" isinya.
  const ownText = links.reduce((text, link) => text.split(link).join(" "), message).trim();
  if (links.length && !sources.length && ownText.length < 40) {
    return json({
      ...base,
      reply: "Link tersebut tidak bisa saya baca, jadi tidak ada yang saya rangkum. Salin teks isinya ke chat ini kalau mau tetap dipakai.",
      draft: null,
    });
  }

  const key = geminiKey();
  if (!key) {
    const raw = [ownText, ...sources.map((s) => `${s.title}\n${s.text}`)].filter(Boolean).join("\n\n").slice(0, 4000);
    return json({
      ...base,
      reply: "Gemini belum dikonfigurasi di server web (GEMINI_API_KEY), jadi teks ini tidak saya rangkum. Bila isinya sudah pas, pilih folder lalu simpan apa adanya.",
      draft: raw.length >= 40
        ? { title: sources[0]?.title || raw.slice(0, 60), summary: raw, productId: null, sources: sources.map((s) => s.url) }
        : null,
    });
  }

  const answer = await askGemini(
    { message, history, products: (products || []).map(({ id, name }) => ({ id, name })), sources, draft: cleanDraft(body?.draft) },
    key
  );
  if (!answer) return json({ ok: false, error: "Gemini tidak merespons. Coba lagi sebentar." }, 502);
  return json({ ...base, ...answer });
}
