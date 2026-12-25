import test from "node:test";
import assert from "node:assert/strict";
import {
  BOT_CONFIRMATION_PREFIX,
  executeLocalSelfChatReference,
  isBotConfirmationMessage,
  parseSelfChatCommand,
} from "./self-chat-reference";
import {
  DEMO_ACCOUNTS,
  DEMO_CORRECTIONS,
  DEMO_PRODUCTS,
  DEMO_SELF_CHAT_REFERENCES,
  DEMO_SETTINGS,
  DEMO_SUBSCRIPTION,
} from "./demo-data";

test("parseSelfChatCommand mengenali perintah natural Bahasa Indonesia & fallback bebas", () => {
  const pAdd = parseSelfChatCommand("tambah referensi 2: Support laporan PDF");
  assert.equal(pAdd.type, "tambah_referensi");
  if (pAdd.type === "tambah_referensi") {
    assert.equal(pAdd.brandSelector, "2");
    assert.equal(pAdd.content, "Support laporan PDF");
  }

  const pUpd = parseSelfChatCommand("update referensi: 08.00-17.00 => 08.00-20.00");
  assert.equal(pUpd.type, "update_referensi");
  if (pUpd.type === "update_referensi") {
    assert.equal(pUpd.oldText, "08.00-17.00");
    assert.equal(pUpd.newText, "08.00-20.00");
  }

  const pDel = parseSelfChatCommand("hapus referensi: promo lama");
  assert.equal(pDel.type, "hapus_referensi");

  const pKw = parseSelfChatCommand("kata kunci: ongkir, kirim = Gratis ongkir via WA.");
  assert.equal(pKw.type, "kata_kunci");
  if (pKw.type === "kata_kunci") {
    assert.deepEqual(pKw.keywords, ["ongkir", "kirim"]);
    assert.equal(pKw.answer, "Gratis ongkir via WA.");
  }

  const pDelKw = parseSelfChatCommand("hapus kata kunci: ongkir");
  assert.equal(pDelKw.type, "hapus_kata_kunci");

  const pCor = parseSelfChatCommand("koreksi: Selalu ramah saat membalas.");
  assert.equal(pCor.type, "koreksi");

  const pDelCor = parseSelfChatCommand("hapus koreksi: 1");
  assert.equal(pDelCor.type, "hapus_koreksi");

  const pFree = parseSelfChatCommand("Info promo akhir pekan gratis instalasi.");
  assert.equal(pFree.type, "fallback_referensi");

  assert.equal(isBotConfirmationMessage("🤖 Urus CS: Tersimpan."), true);
  assert.equal(isBotConfirmationMessage("[Urus CS] Tersimpan."), true);
  assert.equal(isBotConfirmationMessage("Halo pemilik"), false);
});

test("executeLocalSelfChatReference menjalankan tambah/update/hapus referensi, kata kunci, koreksi & fallback", () => {
  let state = {
    subscription: { ...DEMO_SUBSCRIPTION },
    settings: { ...DEMO_SETTINGS },
    accounts: DEMO_ACCOUNTS.map((a) => ({ ...a })),
    products: DEMO_PRODUCTS.map((p) => ({
      ...p,
      autoReplies: p.autoReplies.map((f) => ({ ...f, triggerKeywords: [...f.triggerKeywords] })),
    })),
    corrections: DEMO_CORRECTIONS.map((c) => ({ ...c })),
    selfChatReferences: DEMO_SELF_CHAT_REFERENCES.map((r) => ({ ...r })),
  };
  const fixedDate = new Date("2026-12-25T10:00:00.000Z");

  // 1. Tambah referensi
  const rAdd = executeLocalSelfChatReference({
    state,
    text: "tambah referensi: Layanan CS buka Senin-Sabtu 08.00-17.00 WIB.",
    date: fixedDate,
  });
  assert.equal(rAdd.ok, true);
  assert.ok(rAdd.reply.startsWith(BOT_CONFIRMATION_PREFIX));
  state = rAdd.state;
  assert.match(state.products[0].productReference, /\[Self-chat WA 2026-12-25\]/);

  // 2. Anti-duplikasi
  const rDup = executeLocalSelfChatReference({
    state,
    text: "referensi: Layanan CS buka Senin-Sabtu 08.00-17.00 WIB.",
    date: fixedDate,
  });
  assert.equal(rDup.ok, true);
  assert.match(rDup.reply, /tidak diduplikasi/i);

  // 3. Update referensi
  const rUpd = executeLocalSelfChatReference({
    state,
    text: "update referensi: 08.00-17.00 WIB => 08.00-20.00 WIB",
    date: fixedDate,
  });
  assert.equal(rUpd.ok, true);
  state = rUpd.state;
  assert.match(state.products[0].productReference, /08\.00-20\.00 WIB/);

  // 4. Hapus referensi
  const rDel = executeLocalSelfChatReference({
    state,
    text: "hapus referensi: 08.00-20.00 WIB",
    date: fixedDate,
  });
  assert.equal(rDel.ok, true);
  state = rDel.state;
  assert.doesNotMatch(state.products[0].productReference, /08\.00-20\.00 WIB/);

  // 5. Fallback otomatis ke brand 2 (menyebut Absensi Sidiq)
  const rFallback = executeLocalSelfChatReference({
    state,
    text: "Absensi Sidiq mendukung login sidik jari dan wajah.",
    date: fixedDate,
  });
  assert.equal(rFallback.ok, true);
  state = rFallback.state;
  assert.match(state.products[1].productReference, /login sidik jari dan wajah/);

  // 6. Kata kunci tambah & hapus
  const rKw = executeLocalSelfChatReference({
    state,
    text: "kata kunci: ongkir = Gratis ongkir via WA.",
    date: fixedDate,
  });
  assert.equal(rKw.ok, true);
  state = rKw.state;
  assert.ok(state.products[0].autoReplies.some((f) => f.triggerKeywords.includes("ongkir")));

  const rDelKw = executeLocalSelfChatReference({
    state,
    text: "hapus kata kunci: ongkir",
    date: fixedDate,
  });
  assert.equal(rDelKw.ok, true);
  state = rDelKw.state;
  assert.ok(!state.products[0].autoReplies.some((f) => f.triggerKeywords.includes("ongkir")));

  // 7. Koreksi tambah & hapus
  const corBefore = state.corrections.length;
  const rCor = executeLocalSelfChatReference({
    state,
    text: "koreksi: Selalu tawarkan demo terlebih dahulu.",
    date: fixedDate,
  });
  assert.equal(rCor.ok, true);
  state = rCor.state;
  assert.equal(state.corrections.length, corBefore + 1);

  const rDelCor = executeLocalSelfChatReference({
    state,
    text: "hapus koreksi: 1",
    date: fixedDate,
  });
  assert.equal(rDelCor.ok, true);
  state = rDelCor.state;
  assert.equal(state.corrections.length, corBefore);
});
