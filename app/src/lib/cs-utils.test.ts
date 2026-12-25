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
import {
  executeLocalOwnerCommand,
  isOwnerCommandMessage,
  parseOwnerCommand,
} from "./owner-commands";
import {
  DEMO_ACCOUNTS,
  DEMO_CORRECTIONS,
  DEMO_PRODUCTS,
  DEMO_SETTINGS,
  DEMO_SUBSCRIPTION,
} from "./demo-data";

test("matchLocalTemplate mencocokkan FAQ lokal 0 kredit dengan akurat", () => {
  const urusAbsenku = DEMO_PRODUCTS.find((p) => p.id === "urus-absenku");
  assert.ok(urusAbsenku);

  const match = matchLocalTemplate(urusAbsenku, "Kak, berapa harga Urus Absenku?");
  assert.ok(match);
  assert.equal(match.faq.id, "ua-harga");
  assert.match(match.faq.answer, /sekali bayar/i);

  const noMatch = matchLocalTemplate(urusAbsenku, "Apakah ada diskon khusus pembelian 5 unit?");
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

test("simulateLocalReply mendukung Lapis 1 lintas 2 brand aktif, replyType, costEstimate, responseTimeMs & fallback", () => {
  const keywords = extractTriggerKeywords("Apakah sertifikat kavling sudah SHM pecah?");
  assert.ok(keywords.length > 0);
  assert.ok(keywords.some((k) => k.includes("sertifikat") || k.includes("kavling")));

  // Default demo data has 1 WA account & 2 focused brands
  assert.equal(DEMO_ACCOUNTS.length, 1);
  assert.equal(DEMO_PRODUCTS.length, 2);

  // Layer 1 match on Brand 2 when primary is Brand 1
  const simKw = simulateLocalReply({
    product: DEMO_PRODUCTS[0],
    activeProducts: DEMO_PRODUCTS,
    customerMessage: "Kenapa tombol pulang terkunci ya min?",
    waitingMessage: DEMO_SETTINGS.waitingMessage,
    sendWaitingMessage: true,
    nextTicketNumber: 10,
    quotaUsed: 18,
    quotaLimit: 3000,
  });

  assert.equal(simKw.replyType, "keyword");
  assert.equal(simKw.costEstimate, "Rp 0");
  assert.equal(simKw.matchedProductId, "absensi-sidiq");
  assert.equal(simKw.quotaUsed, 18);
  assert.equal(simKw.quotaLimit, 3000);
  assert.equal(typeof simKw.responseTimeMs, "number");

  // Fallback when unmatched
  const simEsc = simulateLocalReply({
    product: DEMO_PRODUCTS[0],
    activeProducts: DEMO_PRODUCTS,
    customerMessage: "Bisa custom modul payroll khusus perusahaan tambang?",
    waitingMessage: "Sebentar ya kak, saya konfirmasi dulu ke tim kami ya.",
    sendWaitingMessage: true,
    nextTicketNumber: 12,
    quotaUsed: 18,
    quotaLimit: 3000,
  });

  assert.equal(simEsc.escalated, true);
  assert.equal(simEsc.replyType, "fallback");
  assert.equal(simEsc.source, "waiting_escalation");
  assert.equal(simEsc.ticket?.ticketNumber, 12);
  assert.equal(simEsc.reply, "Sebentar ya kak, saya konfirmasi dulu ke tim kami ya.");
});

test("owner-commands.ts: isOwnerCommandMessage, parseOwnerCommand & executeLocalOwnerCommand konsisten penuh", () => {
  assert.equal(
    isOwnerCommandMessage({
      text: "#daftar",
      senderPhone: "6281234567890",
      ownerWaNumber: "081234567890",
      fromMe: false,
      allowNoteToSelfCommands: false,
    }),
    true
  );

  assert.equal(
    isOwnerCommandMessage({
      text: "#jeda",
      fromMe: true,
      allowNoteToSelfCommands: true,
    }),
    true
  );

  const parsedKata = parseOwnerCommand("#kata 2 | gps = Aktifkan GPS akurasi tinggi.");
  assert.equal(parsedKata.type, "kata");
  if (parsedKata.type === "kata") {
    assert.equal(parsedKata.brandSelector, "2");
    assert.deepEqual(parsedKata.keywords, ["gps"]);
    assert.equal(parsedKata.answer, "Aktifkan GPS akurasi tinggi.");
  }

  let state = {
    subscription: { ...DEMO_SUBSCRIPTION },
    settings: { ...DEMO_SETTINGS },
    accounts: DEMO_ACCOUNTS.map((a) => ({ ...a })),
    products: DEMO_PRODUCTS.map((p) => ({
      ...p,
      autoReplies: p.autoReplies.map((f) => ({ ...f })),
    })),
    corrections: DEMO_CORRECTIONS.map((c) => ({ ...c })),
  };

  // #kata
  const resKata = executeLocalOwnerCommand({
    state,
    text: "#kata promo = Tersedia promo bundling untuk 2 outlet.",
  });
  assert.equal(resKata.ok, true);
  assert.equal(resKata.commandType, "kata");
  state = resKata.state;
  assert.ok(state.products[0].autoReplies.some((f) => f.triggerKeywords.includes("promo")));

  // #info 1 valid & #info 3 rejected
  const resInfo1 = executeLocalOwnerCommand({
    state,
    text: "#info 1 Layanan support buka Senin-Sabtu 08.00-20.00 WIB.",
  });
  assert.equal(resInfo1.ok, true);
  state = resInfo1.state;
  assert.match(state.products[0].productReference, /08\.00-20\.00 WIB/);

  const resInfo3 = executeLocalOwnerCommand({
    state,
    text: "#info 3 Tidak boleh melebihi batas 2 brand",
  });
  assert.equal(resInfo3.ok, false);
  assert.match(resInfo3.reply, /maksimal 2 produk\/brand/i);

  // #koreksi with quotedText
  const resKor = executeLocalOwnerCommand({
    state,
    text: "#koreksi Selalu arahkan ke link demo resmi sebelum pembayaran.",
    quotedText: "Langsung transfer saja ya kak.",
  });
  assert.equal(resKor.ok, true);
  state = resKor.state;
  assert.equal(state.corrections[0].quotedContext, "Langsung transfer saja ya kak.");

  // #jeda -> #daftar -> #lanjut -> #bantuan
  const resJeda = executeLocalOwnerCommand({ state, text: "#jeda" });
  assert.equal(resJeda.ok, true);
  state = resJeda.state;
  assert.equal(state.settings.autoReplyPaused, true);
  assert.equal(state.accounts[0].autoReplyEnabled, false);

  const resDaftar = executeLocalOwnerCommand({ state, text: "#daftar" });
  assert.equal(resDaftar.ok, true);
  assert.match(resDaftar.reply, /Status CS: Jeda/);
  assert.match(resDaftar.reply, /Urus Absenku/);

  const resLanjut = executeLocalOwnerCommand({ state, text: "#lanjut" });
  assert.equal(resLanjut.ok, true);
  state = resLanjut.state;
  assert.equal(state.settings.autoReplyPaused, false);
  assert.equal(state.accounts[0].autoReplyEnabled, true);

  const resHelp = executeLocalOwnerCommand({ state, text: "#bantuan" });
  assert.equal(resHelp.ok, true);
  assert.match(resHelp.reply, /#koreksi/);
});
