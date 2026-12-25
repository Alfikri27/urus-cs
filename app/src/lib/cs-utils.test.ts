import test from "node:test";
import assert from "node:assert/strict";
import {
  extractTriggerKeywords,
  formatTicketEscalation,
  matchLocalTemplate,
  normalizeWaNumber,
  parseSekaliPrefix,
  simulateLocalReply,
  validateWaNumber,
} from "./cs-utils";
import { DEMO_PRODUCTS } from "./demo-data";

test("matchLocalTemplate mencocokkan FAQ lokal 0 kredit dengan akurat", () => {
  const sabak = DEMO_PRODUCTS.find((p) => p.id === "sabak-sentral-land");
  assert.ok(sabak);

  const match = matchLocalTemplate(sabak, "Kak, lokasi Sabak Sentral Land di mana ya?");
  assert.ok(match);
  assert.equal(match.faq.id, "ssl-lokasi");
  assert.match(match.faq.answer, /Sabak Sentral Land/i);

  const noMatch = matchLocalTemplate(sabak, "Apakah ada diskon khusus pembelian 5 unit?");
  assert.equal(noMatch, null);
});

test("formatTicketEscalation menghasilkan format tiket standar Urus CS", () => {
  const formatted = formatTicketEscalation(
    {
      ticketNumber: 7,
      customerName: "Dina",
      customerQuestion: "Apakah bisa bayar via virtual account BNI?",
    },
    "Urus Absenku · Landing Page"
  );

  assert.match(formatted, /^\[CS #7 · Urus Absenku · Landing Page\]/);
  assert.match(formatted, /Dari: Dina/);
  assert.match(formatted, /Tanya: "Apakah bisa bayar via virtual account BNI\?"/);
  assert.match(formatted, /Awali "sekali:"/);
});

test("validateWaNumber dan normalizeWaNumber menangani format 08 dan 628 dengan benar", () => {
  assert.equal(normalizeWaNumber("0812-3456-7890"), "6281234567890");
  assert.equal(normalizeWaNumber("+62 812 3456 7890"), "6281234567890");

  const valid1 = validateWaNumber("081234567890");
  assert.equal(valid1.valid, true);
  assert.equal(valid1.normalized, "6281234567890");

  const validEmpty = validateWaNumber("");
  assert.equal(validEmpty.valid, true);

  const invalid = validateWaNumber("12345");
  assert.equal(invalid.valid, false);
  assert.ok(invalid.error);
});

test("parseSekaliPrefix mendeteksi prefix sekali: secara case-insensitive", () => {
  const once1 = parseSekaliPrefix("sekali: Pesanan atas nama Budi sudah lunas ya.");
  assert.equal(once1.isOnceOnly, true);
  assert.equal(once1.cleanedAnswer, "Pesanan atas nama Budi sudah lunas ya.");

  const once2 = parseSekaliPrefix("SEKALI : Cek nomor transaksi #991");
  assert.equal(once2.isOnceOnly, true);
  assert.equal(once2.cleanedAnswer, "Cek nomor transaksi #991");

  const regular = parseSekaliPrefix("Kami buka pukul 08.00 sampai 17.00 WIB.");
  assert.equal(regular.isOnceOnly, false);
  assert.equal(regular.cleanedAnswer, "Kami buka pukul 08.00 sampai 17.00 WIB.");
});

test("extractTriggerKeywords dan simulateLocalReply bekerja untuk mode pratinjau lokal", () => {
  const keywords = extractTriggerKeywords("Apakah sertifikat kavling sudah SHM pecah?");
  assert.ok(keywords.length > 0);
  assert.ok(keywords.some((k) => k.includes("sertifikat") || k.includes("kavling")));

  const product = DEMO_PRODUCTS[0];
  const simEsc = simulateLocalReply({
    product,
    customerMessage: "Bisa custom modul payroll khusus perusahaan tambang?",
    waitingMessage: "Sebentar ya kak, saya konfirmasi dulu ke tim kami ya.",
    sendWaitingMessage: true,
    nextTicketNumber: 12,
  });

  assert.equal(simEsc.escalated, true);
  assert.equal(simEsc.source, "waiting_escalation");
  assert.equal(simEsc.ticket?.ticketNumber, 12);
  assert.equal(simEsc.reply, "Sebentar ya kak, saya konfirmasi dulu ke tim kami ya.");
});
