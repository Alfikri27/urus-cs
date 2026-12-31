// Uji lampiran non-gambar dan label prabayar; tidak memanggil API mana pun.
import test from "node:test";
import assert from "node:assert/strict";
import { attachmentKind } from "./attachments";
import { billingChipLabel, type GeminiUsage } from "./gemini-cost";
import { MAX_PDF_BYTES, parseImages } from "./server/images";
import { askGemini, DEEPSEEK_URL, type TeachInput } from "./server/teach";

const b64 = (value: string | Buffer) => Buffer.from(value).toString("base64");
const pdf = { mimeType: "application/pdf", data: b64("%PDF-1.7 isi"), name: `${"a".repeat(200)}.pdf` };

test("parseImages menerima PDF dan CSV, menolak PDF palsu atau kebesaran", () => {
  const parsed = parseImages([pdf, { mimeType: "text/csv", data: b64("nama,harga\nA,1000") }]);
  assert.equal(parsed?.length, 2);
  assert.equal(parsed?.[0].name?.length, 120);
  assert.equal(parseImages([{ mimeType: "application/pdf", data: b64("bukan pdf") }]), null);
  const huge = Buffer.alloc(MAX_PDF_BYTES + 1);
  huge.write("%PDF-");
  assert.equal(parseImages([{ mimeType: "application/pdf", data: b64(huge) }]), null);
  assert.equal(parseImages([{ mimeType: "text/csv", data: "" }]), null);
});

test("jenis file ditentukan dari ekstensi walau browser melaporkan lain", () => {
  assert.equal(attachmentKind({ name: "Harga.CSV", type: "application/vnd.ms-excel" })?.mimeType, "text/csv");
  assert.equal(attachmentKind({ name: "catatan.md", type: "" })?.mimeType, "text/markdown");
  assert.equal(attachmentKind({ name: "program.exe", type: "application/x-msdownload" }), null);
});

test("lampiran PDF selalu ke Gemini sebagai inlineData, tidak pernah ke DeepSeek", async (t) => {
  const before = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = "ds-uji";
  t.after(() => {
    if (before === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = before;
  });
  const calls: Array<{ url: string; body: string }> = [];
  let status = 200;
  const fakeFetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body) });
    const text = JSON.stringify({ action: "answer", reply: "Baik." });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status });
  }) as unknown as typeof fetch;
  const input: TeachInput = { message: "", history: [], products: [], sources: [], draft: null, images: parseImages([pdf])! };

  assert.ok(await askGemini(input, "kunci-uji", fakeFetch, Date.now() + 30_000));
  const parts = JSON.parse(calls[0].body).contents.at(-1).parts;
  assert.match(parts[0].text, /LAMPIRAN TERLAMPIR: 1 file\/gambar/);
  // Field lain (mis. name) akan ditolak API Gemini.
  assert.deepEqual(parts[1].inlineData, { mimeType: "application/pdf", data: pdf.data });

  // Gemini gagal atau key kosong pun tidak boleh pindah ke DeepSeek.
  status = 503;
  assert.equal(await askGemini(input, "kunci-uji", fakeFetch, Date.now() + 30_000), null);
  assert.equal(await askGemini(input, "", fakeFetch, Date.now() + 30_000), null);
  assert.ok(calls.every((c) => c.url !== DEEPSEEK_URL && /generativelanguage/.test(c.url)));
});

test("chip header menampilkan prabayar dan perkiraan terpakai", () => {
  const usage = (usedIdr: number, unknownPriceCalls = 0) =>
    ({ prepaid: { budgetIdr: 500_000, usedIdr, calls: 2, unknownPriceCalls } }) as GeminiUsage;
  assert.equal(billingChipLabel(usage(0)), "Gemini: prabayar Rp500.000, terpakai ≈ Rp0");
  assert.equal(billingChipLabel(usage(1249.4)), "Gemini: prabayar Rp500.000, terpakai ≈ Rp1.250");
  assert.equal(billingChipLabel(usage(0.3)), "Gemini: prabayar Rp500.000, terpakai ≈ Rp1");
  assert.equal(billingChipLabel(usage(0, 2)), "Gemini: prabayar Rp500.000, terpakai belum diketahui");
});
