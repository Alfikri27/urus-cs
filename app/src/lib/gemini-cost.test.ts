// Uji biaya Gemini sisi web dengan respons tiruan; tidak memanggil Gemini atau bridge.
import test from "node:test";
import assert from "node:assert/strict";
import { costUnknown, formatIdr, formatSince, formatUsd, type UsageSum } from "./gemini-cost";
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

test("browser hanya boleh membaca catatan biaya", () => {
  assert.equal(isAllowedProxy("GET", "gemini-usage"), true);
  assert.equal(isAllowedProxy("POST", "gemini-usage"), false);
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
