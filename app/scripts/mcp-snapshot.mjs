// Membuat src/lib/mcp-snapshot.json (sudah disamarkan) dari worker Urus CS lokal.
// Hanya memakai GET. Jalankan: node scripts/mcp-snapshot.mjs
import { writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { maskName, maskPhone, safeId, scrubText } from "../src/lib/mcp-mask.mjs";

const WORKER_URL = "http://127.0.0.1:3892";
const OUTPUT = fileURLToPath(new URL("../src/lib/mcp-snapshot.json", import.meta.url));

async function getJson(path) {
  const res = await fetch(`${WORKER_URL}${path}`, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const list = (value) => (Array.isArray(value) ? value : null);
const num = (value) => (typeof value === "number" ? value : null);
const bool = (value) => (typeof value === "boolean" ? value : null);
const date = (value) => (typeof value === "string" ? value.slice(0, 40) : null);

function countBy(items, key) {
  const counts = {};
  for (const item of items) {
    const value = scrubText(item?.[key], 40) || "lainnya";
    counts[value] = (counts[value] || 0) + 1;
  }
  return counts;
}

// Semua fungsi di bawah memakai daftar field yang diizinkan, bukan menyalin objek.
function toAccount(a) {
  return {
    id: safeId(a.id),
    name: scrubText(a.name, 80),
    phone: maskPhone(a.phone),
    productId: safeId(a.productId),
    status: scrubText(a.status, 20),
    autoReplyEnabled: bool(a.autoReplyEnabled),
    lastActiveAt: date(a.lastActiveAt),
    hasError: Boolean(a.lastError),
  };
}

function toProduct(p) {
  const faqs = list(p.autoReplies) || [];
  return {
    id: safeId(p.id),
    name: scrubText(p.name, 120),
    description: scrubText(p.description),
    updatedAt: date(p.updatedAt),
    faqCount: faqs.length,
    learnedFaqCount: faqs.filter((f) => f.source === "learned_wa").length,
    // FAQ hasil belajar berasal dari percakapan pelanggan: hanya dihitung.
    faqs: faqs
      .filter((f) => f.source === "manual")
      .map((f) => ({
        id: safeId(f.id),
        question: scrubText(f.question),
        answer: scrubText(f.answer),
        triggerKeywords: (list(f.triggerKeywords) || []).map((k) => scrubText(k, 60)),
        enabled: bool(f.enabled),
        hitCount: num(f.hitCount),
      })),
  };
}

// Isi pertanyaan pelanggan dan jawaban pemilik tidak disimpan.
function toTicket(t) {
  return {
    id: safeId(t.id),
    ticketNumber: num(t.ticketNumber),
    accountId: safeId(t.accountId),
    productId: safeId(t.productId),
    customerName: maskName(t.customerName),
    customerPhone: maskPhone(t.customerJid),
    status: scrubText(t.status, 20),
    savedToFaq: bool(t.savedToFaq),
    createdAt: date(t.createdAt),
    answeredAt: date(t.answeredAt),
  };
}

function toSubscription(s) {
  if (!s || typeof s !== "object") return null;
  return {
    planName: scrubText(s.planName, 80),
    licenseStatus: scrubText(s.licenseStatus, 20),
    maxWaAccounts: num(s.maxWaAccounts),
    maxProducts: num(s.maxProducts),
    monthlyAiQuota: num(s.monthlyAiQuota),
    monthlyAiUsed: num(s.monthlyAiUsed),
    quotaPeriod: date(s.quotaPeriod),
  };
}

/**
 * Bagian yang gagal dibaca bernilai null (bukan nol).
 * @param {(path: string) => Promise<any>} [get]
 */
export async function buildSnapshot(get = getJson) {
  const read = (path) => get(path).catch(() => null);
  const [health, accounts, products, tickets, logs, settings, corrections, subscription] =
    await Promise.all(
      [
        "/api/health",
        "/api/accounts",
        "/api/products",
        "/api/tickets",
        "/api/logs",
        "/api/settings",
        "/api/corrections",
        "/api/subscription",
      ].map(read)
    );

  const accountList = list(accounts?.accounts);
  const productList = list(products?.products);
  const ticketList = list(tickets?.tickets);
  const logList = list(logs?.logs);
  const correctionList = list(corrections?.corrections);

  return {
    generatedAt: new Date().toISOString(),
    worker: health
      ? {
          ok: bool(health.ok),
          aiEnabled: bool(health.aiEnabled),
          aiModel: scrubText(health.aiModel, 60),
          autoReplyPaused: bool(health.autoReplyPaused ?? settings?.settings?.autoReplyPaused),
          hasGeminiKey: bool(health.hasGeminiKey),
        }
      : null,
    accounts: accountList && accountList.map(toAccount),
    products: productList && productList.map(toProduct),
    tickets: ticketList && ticketList.map(toTicket),
    correctionCount: correctionList ? correctionList.length : null,
    logs: logList && { total: logList.length, bySource: countBy(logList, "source") },
    subscription: toSubscription(subscription?.subscription ?? health?.subscription),
  };
}

async function main() {
  const snapshot = await buildSnapshot();
  if (!snapshot.worker && !snapshot.accounts && !snapshot.products && !snapshot.tickets) {
    console.error("Worker lokal tidak bisa dibaca. Snapshot lama tidak diubah.");
    process.exitCode = 1;
    return;
  }
  await writeFile(OUTPUT, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  const missing = ["worker", "accounts", "products", "tickets", "logs", "subscription", "correctionCount"]
    .filter((key) => snapshot[key] === null);
  console.log(`Snapshot ditulis. Bagian kosong: ${missing.join(", ") || "tidak ada"}`);
}

// Tanpa top-level await agar modul tetap bisa diimpor unit test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error("Snapshot gagal dibuat.");
    process.exitCode = 1;
  });
}
