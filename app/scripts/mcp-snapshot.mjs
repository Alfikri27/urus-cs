// Membuat src/lib/mcp-snapshot.json (sudah disamarkan) dari data gabungan dashboard di bridge CS Airin.
// Hanya memakai GET. Jalankan di CPU Box: node scripts/mcp-snapshot.mjs
// Env: WA_CS_BRIDGE_TOKEN (wajib), WA_CS_BRIDGE_URL (bawaan http://127.0.0.1:33337).
import { writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { maskName, maskPhone, safeId, scrubText } from "../src/lib/mcp-mask.mjs";

const BRIDGE_URL = (process.env.WA_CS_BRIDGE_URL || "http://127.0.0.1:33337").replace(/\/+$/, "");
const OUTPUT = fileURLToPath(new URL("../src/lib/mcp-snapshot.json", import.meta.url));

async function getJson(path) {
  const res = await fetch(`${BRIDGE_URL}${path}`, {
    headers: { Authorization: `Bearer ${process.env.WA_CS_BRIDGE_TOKEN || ""}` },
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const list = (value) => (Array.isArray(value) ? value : null);
const num = (value) => (typeof value === "number" ? value : null);
const bool = (value) => (typeof value === "boolean" ? value : null);
const date = (value) => (typeof value === "string" ? value.slice(0, 40) : null);
const nameKey = (value) => String(value || "").split("·")[0].toLowerCase().replace(/[^a-z0-9]/g, "");

// Semua fungsi di bawah memakai daftar field yang diizinkan, bukan menyalin objek.
function toFaq(f) {
  return { id: safeId(f.id), question: scrubText(f.question), answer: scrubText(f.answer) };
}

function toMaterial(m, usedByAirin) {
  return {
    id: safeId(m.id),
    title: scrubText(m.title, 120),
    usedByAirin,
    chars: typeof m.text === "string" ? m.text.length : 0,
    createdAt: date(m.createdAt),
  };
}

// Folder produk: isi referensi tidak disalin, hanya ukuran dan judulnya.
function toProduct(p, stats) {
  const faqs = list(p.autoReplies) || [];
  const text = typeof p.productReference === "string" ? p.productReference : "";
  const titles = [...text.matchAll(/^### Referensi tambahan: (.*)$/gm)].map((m) => scrubText(m[1], 120));
  const learned = list(p.learned) || [];
  const stat = stats.find((s) => s.id === p.id || s.id === p.airinId || nameKey(s.name) === nameKey(p.name));
  return {
    id: safeId(p.id),
    name: scrubText(p.name, 120),
    description: scrubText(p.description),
    visibility: scrubText(p.visibility, 20),
    categoryId: p.categoryId ? safeId(p.categoryId) : null,
    archived: bool(p.archived),
    updatedAt: date(p.updatedAt),
    reference: { chars: text.length, addedCount: titles.length, addedTitles: titles },
    learnedCount: learned.length,
    learnedTitles: learned.map((r) => scrubText(r.title, 120)),
    // Judul dan ukuran saja; isi bahan tidak disalin.
    materials: [
      ...learned.map((r) => toMaterial(r, p.visibility === "public")),
      ...(list(p.blocks) || []).map((r) => toMaterial(r, false)),
    ],
    faqCount: faqs.length,
    learnedFaqCount: faqs.filter((f) => f.source === "learned_wa").length,
    airinFaqCount: (list(p.airinFaqs) || []).length,
    airinFaqs: (list(p.airinFaqs) || []).map(toFaq),
    // FAQ hasil belajar berasal dari percakapan pelanggan: hanya dihitung.
    faqs: faqs
      .filter((f) => f.source === "manual")
      .map((f) => ({
        ...toFaq(f),
        triggerKeywords: (list(f.triggerKeywords) || []).map((k) => scrubText(k, 60)),
        enabled: bool(f.enabled),
        hitCount: num(f.hitCount),
      })),
    chat: stat
      ? {
          chats: num(stat.chats),
          unanswered: num(stat.unanswered),
          waitingOwner: num(stat.waitingOwner),
          lastActivityAt: date(stat.lastActivityAt),
        }
      : null,
  };
}

// Isi pertanyaan pelanggan dan jawaban pemilik tidak disimpan.
function toTicket(t) {
  return {
    id: safeId(t.id),
    ticketNumber: num(t.ticketNumber),
    source: t.source === "airin" ? "cs-airin" : "worker-lama",
    productId: safeId(t.productId),
    customerName: maskName(t.customerName),
    customerPhone: maskPhone(t.customerJid),
    status: scrubText(t.status, 20),
    savedToFaq: bool(t.savedToFaq),
    createdAt: date(t.createdAt),
    answeredAt: date(t.answeredAt),
  };
}

/**
 * Bagian yang gagal dibaca bernilai null (bukan nol). Produk internal tidak ikut snapshot.
 * @param {(path: string) => Promise<any>} [get]
 */
export async function buildSnapshot(get = getJson) {
  const read = (path) => get(path).catch(() => null);
  const [stats, products, tickets, settings, inbox] = await Promise.all(
    ["/api/cs-stats", "/api/dashboard/products", "/api/dashboard/tickets", "/api/dashboard/settings", "/api/dashboard/chats-summary"].map(read)
  );

  const productList = list(products?.products);
  const ticketList = list(tickets?.tickets);
  const statList = list(stats?.products) || [];
  const airin = settings?.settings?.airin;
  const internal = new Set((productList || []).filter((p) => p.visibility === "internal").map((p) => p.id));
  const connected = stats?.whatsapp?.connected;

  return {
    generatedAt: new Date().toISOString(),
    // Hanya jumlah; daftar chat, isi, dan nomor tidak pernah diambil.
    inbox: inbox?.ok ? { chats: num(inbox.chats), groups: num(inbox.groups), unreadChats: num(inbox.unreadChats) } : null,
    cs: stats?.whatsapp
      ? {
          connected: bool(connected),
          listenerActive: bool(stats.whatsapp.listenerActive),
          autoReplyFaq: bool(airin?.autoReplyFaq),
          webhookEnabled: bool(airin?.webhookEnabled),
        }
      : null,
    accounts: stats?.whatsapp
      ? [
          {
            id: "cs-airin",
            name: scrubText(airin?.csName, 80) || "CS Airin",
            status: connected === true ? "connected" : connected === false ? "disconnected" : "tidak diketahui",
          },
        ]
      : null,
    // Nama kategori saja; jumlah produk dihitung tanpa produk internal.
    categories:
      list(products?.categories) &&
      products.categories.map((c) => ({
        id: safeId(c.id),
        name: scrubText(c.name, 60),
        products: (productList || []).filter((p) => !internal.has(p.id) && p.categoryId === c.id).length,
      })),
    products: productList && productList.filter((p) => !internal.has(p.id)).map((p) => toProduct(p, statList)),
    // Daftar tiket hanya bisa disaring dari produk internal bila daftar produknya terbaca.
    tickets: productList && ticketList && ticketList.filter((t) => !internal.has(t.productId)).map(toTicket),
  };
}

async function main() {
  const snapshot = await buildSnapshot();
  if (!snapshot.products) {
    console.error("Data dashboard di bridge tidak bisa dibaca. Snapshot lama tidak diubah.");
    process.exitCode = 1;
    return;
  }
  await writeFile(OUTPUT, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  const missing = ["cs", "accounts", "products", "tickets"].filter((key) => snapshot[key] === null);
  console.log(`Snapshot ditulis. Bagian kosong: ${missing.join(", ") || "tidak ada"}`);
}

// Tanpa top-level await agar modul tetap bisa diimpor unit test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error("Snapshot gagal dibuat.");
    process.exitCode = 1;
  });
}
