// Uji biaya Gemini sisi web dengan respons tiruan; tidak memanggil Gemini atau bridge.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { actualCostIdr, billingChipLabel, billingLabel, billingStatus, costUnknown, formatIdr, formatSince, formatUsd, type GeminiUsage, type UsageSum } from "./gemini-cost";
import { isAllowedProxy } from "./server/bridge";
import { sendUsage, usageRecord, type UsageRecord } from "./server/gemini-usage";
import { askGemini } from "./server/teach";

const usageMetadata = { promptTokenCount: 40, candidatesTokenCount: 10, totalTokenCount: 50 };
const input = { message: "halo", history: [], products: [], sources: [], draft: null };

test("angka kecil tidak dibulatkan jadi nol", () => {
  assert.equal(formatIdr(0), "Rp0");
  assert.equal(formatIdr(0.42), "Rp0,42");
  assert.equal(formatIdr(0.001), "< Rp0,01");
  assert.equal(formatIdr(1234.6), "Rp1.235");
  assert.equal(formatUsd(0.0067), "$0,0067");
  assert.equal(formatUsd(0.00001), "< $0,0001");
  assert.equal(formatSince("2026-12-28T02:05:00.000Z"), "28 Des 09:05 WIB");
  assert.equal(costUnknown({ calls: 2, unknownPriceCalls: 2 } as UsageSum), true);
  assert.equal(costUnknown({ calls: 0, unknownPriceCalls: 0 } as UsageSum), false);
});

test("browser hanya boleh membaca catatan biaya; ubah status lewat billing", () => {
  assert.equal(isAllowedProxy("GET", "gemini-usage"), true);
  assert.equal(isAllowedProxy("POST", "gemini-usage"), false);
  assert.equal(isAllowedProxy("POST", "gemini-billing"), true);
  assert.equal(isAllowedProxy("GET", "gemini-billing"), false);
});

test("status gratis menampilkan biaya sebenarnya Rp0", () => {
  assert.equal(billingLabel("free"), "API Gemini: gratis");
  assert.equal(billingLabel("paid"), "API Gemini: berbayar");
  assert.equal(billingLabel("unverified"), "API Gemini: belum diverifikasi");
  const usage = { billing: { status: "free" }, costIdr: 367, tokens: { total: 10 } } as GeminiUsage;
  assert.equal(billingStatus(usage), "free");
  assert.equal(actualCostIdr(usage), 0);
  assert.equal(actualCostIdr({ ...usage, billing: { status: "paid" } } as GeminiUsage), 367);
});

test("chip header ringkas dan tidak menebak gratis sebelum data ada", () => {
  const usage = (status: string) => ({ billing: { status } }) as GeminiUsage;
  assert.equal(billingChipLabel(null), "Gemini: memuat");
  assert.equal(billingChipLabel(null, true), "Gemini: gangguan");
  assert.equal(billingChipLabel(usage("free")), "Gemini: gratis");
  assert.equal(billingChipLabel(usage("paid"), true), "Gemini: berbayar");
  assert.equal(billingChipLabel(usage("unverified")), "Gemini: belum cek");
});

test("detail Gemini dibuka dari chip header, bukan kartu di badan halaman", () => {
  const app = readFileSync(new URL("../components/UrusCsApp.tsx", import.meta.url), "utf8");
  const chip = readFileSync(new URL("../components/GeminiStatusChip.tsx", import.meta.url), "utf8");
  assert.match(app, /<GeminiStatusChip refreshKey=\{inboxTick\}/);
  assert.doesNotMatch(app, /GeminiCostCard|GeminiUsagePanel/);
  assert.match(chip, /createPortal/);
  assert.match(chip, /allowBillingChange/);
  assert.match(chip, /Escape/);
});

test("chat web mencatat setiap respons yang ditagih, termasuk yang tidak bisa dipakai", async () => {
  const texts = ["bukan json", JSON.stringify({ action: "answer", reply: "Baik." })];
  const seen: UsageRecord[] = [];
  let calls = 0;
  const fakeFetch = (async () => {
    calls++;
    if (calls === 1) return new Response("sibuk", { status: 503 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: texts.shift() }] } }], usageMetadata }));
  }) as typeof fetch;
  const answer = await askGemini(input, "kunci-uji", fakeFetch, Date.now() + 30_000, (r) => seen.push(r));
  assert.ok(answer);
  assert.equal(seen.length, 2);
  assert.deepEqual([seen[0].kind, seen[0].model, seen[0].thoughtsTokenCount, seen[0].totalTokenCount], ["web-chat", "gemini-3.5-flash", 0, 50]);
  assert.equal(usageRecord({}, "gemini-3.5-flash"), null);
});

test("panel chat Gemini menampilkan pemakaian di bagian atas tanpa tombol ubah status", () => {
  const fab = readFileSync(new URL("../components/ChatFab.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../components/GeminiUsagePanel.tsx", import.meta.url), "utf8");
  assert.match(fab, /GeminiUsagePanel variant="fab"/);
  assert.match(fab, /usageRefresh/);
  assert.match(panel, /API Gemini: /);
  assert.match(panel, /hanya perkiraan/);
  assert.match(panel, /Google AI Studio: Free tier akun sabaksentrals/);
  assert.match(panel, /allowBillingChange &&/);
  assert.doesNotMatch(fab, /gemini-billing/);
});

test("gagal mencatat tidak melempar dan memakai id yang sama saat mencoba ulang", async () => {
  const bodies: string[] = [];
  const record = usageRecord({ usageMetadata }, "gemini-3.5-flash-lite") as UsageRecord;
  await sendUsage(record, async (_path, init) => {
    bodies.push(init?.body || "");
    throw new Error("bridge mati");
  });
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0], bodies[1]);
});
