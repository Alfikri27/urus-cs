// Chat pemilik: baca link (server-side), rangkum dengan DeepSeek/Gemini, hasilkan DRAF. Tidak menyimpan.
import { after } from "next/server";
import { json, requireOwner } from "@/lib/server/guard";
import { sendUsage, type OnUsage } from "@/lib/server/gemini-usage";
import { readSource, type SourceResult } from "@/lib/server/read-source";
import { deepseekKey, extractLinks, fallbackSummary, geminiKey, guessProduct, isMaterial, teach, type Draft, type LinkResult, type TeachInput } from "@/lib/server/teach";
import { bridgeFetch } from "@/lib/server/bridge";
import { parseImages, type ChatImage } from "@/lib/server/images";
import type { Category } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function productList(): Promise<{
  products: Array<TeachInput["products"][number] & { visibility: string }>;
  categories: Category[];
} | null> {
  try {
    const res = await bridgeFetch("/api/dashboard/products", {}, 9000);
    const list = res.data.products;
    if (res.status !== 200 || !Array.isArray(list)) return null;
    // Folder terarsip tidak ditawarkan sebagai tujuan simpan.
    const products = list
      .filter((p: { archived?: boolean }) => p.archived !== true)
      .map((p: { id: string; name: string; visibility: string }) => ({ id: p.id, name: p.name, visibility: p.visibility }));
    return { products, categories: Array.isArray(res.data.categories) ? (res.data.categories as Category[]) : [] };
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

const cleanLog = (value: unknown): LinkResult[] =>
  (Array.isArray(value) ? value : []).slice(-5).map((l: Partial<LinkResult> | null) => ({
    url: String(l?.url || "").slice(0, 300),
    ok: l?.ok === true,
    detail: String(l?.detail || "").slice(0, 600),
  }));

interface Request_ {
  message: string;
  history: TeachInput["history"];
  draft: Draft | null;
  linkLog: LinkResult[];
  images: ChatImage[];
}

async function run(
  { message, history, draft, linkLog, images }: Request_,
  stage: (name: "reading" | "summarizing" | "image") => void,
  onUsage: OnUsage
) {
  const deadline = Date.now() + 54_000;
  const links = extractLinks(message);
  if (links.length) stage("reading");
  const [folderData, results] = await Promise.all([
    productList(),
    Promise.all(links.map((link) => readSource(link))),
  ]);
  const sources = results.filter((r): r is Extract<SourceResult, { ok: true }> => r.ok);
  const failures = results.flatMap((r) => (r.ok ? [] : [{ url: r.url, reason: r.reason }]));
  const notes = sources.filter((s) => s.note).map((s) => `${s.url}: ${s.note}`);
  const read: LinkResult[] = results.map((r) => ({ url: r.url, ok: r.ok, detail: r.ok ? r.note : r.reason }));
  const products = folderData?.products ?? null;
  const base = { ok: true, failures, notes, products, categories: folderData?.categories ?? [], links: read };

  // Semua link gagal dan tidak ada teks lain: jangan minta AI "menebak" isinya.
  const ownText = links.reduce((text, link) => text.split(link).join(" "), message).trim();
  if (links.length && !sources.length && ownText.length < 40 && !images.length) {
    return {
      status: 200,
      data: {
        ...base,
        reply: `Link itu belum bisa saya baca, jadi tidak ada yang saya rangkum.\n${failures.map((f) => f.reason).join("\n")}\nSalin teks isinya ke chat ini bila mau tetap dipakai.`,
        draft: null,
      },
    };
  }

  const list = (products || []).map(({ id, name }) => ({ id, name }));
  if (images.length) stage("image");
  else if (isMaterial(ownText, sources)) stage("summarizing");
  const key = geminiKey();
  if (!key && images.length) {
    return { status: 503, data: { ok: false, error: "Lampiran hanya bisa dibaca Gemini, tetapi GEMINI_API_KEY belum diisi di server web." } };
  }
  if (!key && !deepseekKey()) {
    const draftNoAi = isMaterial(ownText, sources)
      ? guessProduct(
          { title: sources[0]?.title || ownText.slice(0, 60), summary: fallbackSummary(ownText, sources), productId: null, sources: sources.map((s) => s.url) },
          { products: list, sources }
        )
      : null;
    return {
      status: 200,
      data: { ...base, reply: "Gemini belum dikonfigurasi di server web (GEMINI_API_KEY). Poin di bawah diambil langsung dari teks, tanpa AI.", draft: draftNoAi },
    };
  }

  const answer = await teach(
    { message, history, products: list, sources, draft, linkLog: [...linkLog, ...read].slice(-5), images },
    ownText,
    key,
    fetch,
    deadline,
    onUsage
  );
  if (!answer) return { status: 502, data: { ok: false, error: "Gemini tidak merespons. Coba lagi sebentar.", links: read } };
  return { status: 200, data: { ...base, ...answer } };
}

export async function POST(req: Request) {
  const denied = requireOwner(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const message = String(body?.message || "").trim();
  const images = parseImages(body?.images);
  if (!images) return json({ ok: false, error: "Lampiran tidak sah: maks 3 file: JPG/PNG/WebP <1 MB, PDF <5 MB, TXT/CSV <512 KB, audio <4 MB." }, 400);
  if (!message && !images.length) return json({ ok: false, error: "Pesan kosong." }, 400);
  if (message.length > 20_000) return json({ ok: false, error: "Teks terlalu panjang (maks 20.000 karakter)." }, 413);

  const input: Request_ = {
    message,
    history: (Array.isArray(body?.history) ? body.history : [])
      .slice(-8)
      .map((h: { role?: string; text?: string }) => ({
        role: h?.role === "assistant" ? ("assistant" as const) : ("user" as const),
        text: String(h?.text || "").slice(0, 2000),
      })),
    draft: cleanDraft(body?.draft),
    linkLog: cleanLog(body?.linkLog),
    images,
  };

  // Catatan biaya dikirim sambil jalan; after() menahan fungsi tetap hidup sampai selesai tanpa menunda jawaban.
  const pending: Array<Promise<void>> = [];
  const onUsage: OnUsage = (record) => void pending.push(sendUsage(record));
  after(async () => void (await Promise.all(pending)));

  if (body?.stream !== true) {
    const out = await run(input, () => {}, onUsage);
    return json(out.data, out.status);
  }

  // Baris JSON bertahap agar chat bisa menampilkan "Membaca link..." lalu "Merangkum...".
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const line = (value: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      try {
        line(await run(input, (stage) => line({ stage }), onUsage));
      } catch {
        line({ status: 500, data: { ok: false, error: "Gagal memproses. Coba lagi." } });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform" } });
}
