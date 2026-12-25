import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createStore } from "./store.mjs";
import {
  buildGeminiSystemPrompt,
  formatEscalationMessage,
  handleOwnerMessage,
  matchLocalFaq,
  processCustomerMessage,
} from "./ai-engine.mjs";
import {
  executeOwnerCommand,
  isOwnerCommandMessage,
  parseOwnerCommand,
} from "./owner-commands.mjs";
import { createWaManager } from "./wa-manager.mjs";
import { createServer } from "./server.mjs";

function makeTempWorkspace(prefix = "urus-cs-test-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  return {
    dir,
    storePath: path.join(dir, "store.json"),
    envFilePath: path.join(dir, "gemini.env"),
    sessionsDir: path.join(dir, "sessions"),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

function makeMockGeminiFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init, calls.length);
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

test("Default seed & limit paket: maks 1 nomor WA, maks 2 produk/brand, auto-reset kuota bulanan, dan path sesi per tenant", () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: false });
    const sub = store.getSubscription();
    assert.equal(sub.tenantId, "tenant-utama");
    assert.equal(sub.planName, "Paket Komersial UMKM");
    assert.equal(sub.licenseStatus, "active");
    assert.equal(sub.maxWaAccounts, 1);
    assert.equal(sub.maxProducts, 2);
    assert.equal(sub.monthlyAiQuota, 3000);
    assert.equal(sub.monthlyAiUsed, 0);
    assert.match(sub.quotaPeriod, /^\d{4}-\d{2}$/);

    // Default seed has 1 WA account & 2 focused brands
    assert.equal(store.listAccounts().length, 1);
    assert.equal(store.listProducts().length, 2);

    // Limit 1 nomor WA enforced
    assert.throws(
      () => store.createAccount({ name: "WA Kedua", productId: "urus-absenku" }),
      /Batas paket tercapai: 1 akun langganan maksimal 1 nomor WhatsApp\./
    );

    // Limit 2 produk/brand enforced
    assert.throws(
      () => store.createProduct({ name: "Brand Ketiga" }),
      /Batas paket tercapai: maksimal 2 produk\/brand fokus per langganan\./
    );

    // Monthly quota auto-reset when quotaPeriod is an older month
    store.updateSubscription({ monthlyAiUsed: 123, quotaPeriod: "2020-01" });
    const resetSub = store.getSubscription();
    assert.equal(resetSub.monthlyAiUsed, 0);
    assert.notEqual(resetSub.quotaPeriod, "2020-01");

    // Tenant session path in wa-manager.mjs: sessions/<tenantId>/<accountId>
    const waManager = createWaManager({
      store,
      getApiKey: () => "",
      sessionsDir: tmp.sessionsDir,
    });
    const expectedPath = path.join(tmp.sessionsDir, "tenant-utama", "wa-urus-absenku");
    assert.equal(waManager.getAccountSessionPath("wa-urus-absenku"), expectedPath);
  } finally {
    tmp.cleanup();
  }
});

test("isOwnerCommandMessage mendeteksi ownerWaNumber (normalisasi 08->628) dan Note-to-Self fromMe", () => {
  assert.equal(
    isOwnerCommandMessage({
      text: "#daftar",
      senderPhone: "6281234567890",
      ownerWaNumber: "0812-3456-7890",
      fromMe: false,
      allowNoteToSelfCommands: false,
    }),
    true
  );

  assert.equal(
    isOwnerCommandMessage({
      text: "#kata promo = Diskon 10%",
      senderPhone: "628999999999",
      ownerWaNumber: "6281234567890",
      fromMe: false,
      allowNoteToSelfCommands: true,
    }),
    false
  );

  // Note-to-Self fromMe enabled
  assert.equal(
    isOwnerCommandMessage({
      text: "#jeda",
      senderPhone: "62877777777",
      ownerWaNumber: "",
      fromMe: true,
      allowNoteToSelfCommands: true,
    }),
    true
  );

  // Note-to-Self fromMe disabled
  assert.equal(
    isOwnerCommandMessage({
      text: "#jeda",
      senderPhone: "62877777777",
      ownerWaNumber: "6281234567890",
      fromMe: true,
      allowNoteToSelfCommands: false,
    }),
    false
  );

  // Non-# message is never treated as owner command
  assert.equal(
    isOwnerCommandMessage({
      text: "Halo admin",
      senderPhone: "6281234567890",
      ownerWaNumber: "6281234567890",
      fromMe: true,
      allowNoteToSelfCommands: true,
    }),
    false
  );
});

test("Parser & eksekutor semua perintah owner WA (#kata, #info, #koreksi, #daftar, #jeda, #lanjut, #bantuan, tolak #info 3)", () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: false });

    // 1. #bantuan
    const helpRes = executeOwnerCommand({ store, text: "#bantuan" });
    assert.equal(helpRes.ok, true);
    assert.equal(helpRes.commandType, "bantuan");
    assert.match(helpRes.reply, /#kata/);
    assert.match(helpRes.reply, /#koreksi/);

    // 2. #kata (default brand 1) & update existing keyword
    const kata1 = executeOwnerCommand({
      store,
      text: "#kata ongkir = Gratis ongkir dan setup jarak jauh via WA.",
    });
    assert.equal(kata1.ok, true);
    assert.equal(kata1.commandType, "kata");
    const match1 = matchLocalFaq(store.getProduct("urus-absenku"), "Kak ongkir berapa?");
    assert.ok(match1);
    assert.match(match1.reply, /Gratis ongkir/);

    // #kata brand 2 using `2 |`
    const kata2 = executeOwnerCommand({
      store,
      text: "#kata 2 | gps eror = Aktifkan mode akurasi tinggi GPS lalu muat ulang aplikasi.",
    });
    assert.equal(kata2.ok, true);
    const match2 = matchLocalFaq(store.getProduct("absensi-sidiq"), "Min gps eror terus nih");
    assert.ok(match2);
    assert.match(match2.reply, /akurasi tinggi GPS/);

    // 3. #info 1 & #info 2 & tolak #info 3
    const info1 = executeOwnerCommand({
      store,
      text: "#info 1 Garansi bimbingan instalasi penuh untuk semua paket UMKM.",
    });
    assert.equal(info1.ok, true);
    assert.match(store.getProduct("urus-absenku").productReference, /Garansi bimbingan instalasi/);

    const infoByName = executeOwnerCommand({
      store,
      text: "#info absensi-sidiq Mendukung ekspor rekap absensi ke format Excel.",
    });
    assert.equal(infoByName.ok, true);
    assert.match(store.getProduct("absensi-sidiq").productReference, /format Excel/);

    const info3 = executeOwnerCommand({
      store,
      text: "#info 3 Produk ketiga tidak boleh masuk",
    });
    assert.equal(info3.ok, false);
    assert.equal(info3.handled, true);
    assert.match(info3.reply, /maksimal 2 produk\/brand/i);

    // 4. #koreksi tanpa quotedText dan dengan quotedText
    const kor1 = executeOwnerCommand({
      store,
      text: "#koreksi Jangan janjikan potongan harga khusus di luar daftar resmi.",
    });
    assert.equal(kor1.ok, true);
    assert.equal(kor1.commandType, "koreksi");
    assert.equal(store.listCorrections().length, 1);
    assert.equal(store.listCorrections()[0].quotedContext, "");

    const kor2 = executeOwnerCommand({
      store,
      text: "#koreksi Tekankan selalu bahwa tidak ada biaya bulanan.",
      quotedText: "Biaya langganan Rp 50.000 per bulan.",
    });
    assert.equal(kor2.ok, true);
    assert.equal(store.listCorrections().length, 2);
    assert.equal(store.listCorrections()[0].quotedContext, "Biaya langganan Rp 50.000 per bulan.");
    assert.equal(store.listCorrections()[0].source, "owner_wa");

    // 5. #jeda -> pauses settings and account
    const jeda = executeOwnerCommand({ store, text: "#jeda" });
    assert.equal(jeda.ok, true);
    assert.equal(store.getSettings().autoReplyPaused, true);
    assert.equal(store.listAccounts()[0].autoReplyEnabled, false);

    // 6. #daftar while paused
    const daftarPaused = executeOwnerCommand({ store, text: "#daftar" });
    assert.equal(daftarPaused.ok, true);
    assert.match(daftarPaused.reply, /Status CS: Jeda/);
    assert.match(daftarPaused.reply, /Kuota AI/);
    assert.match(daftarPaused.reply, /Urus Absenku/);
    assert.match(daftarPaused.reply, /Absensi Sidiq/);
    assert.match(daftarPaused.reply, /Tekankan selalu/);

    // 7. #lanjut -> resumes settings and account
    const lanjut = executeOwnerCommand({ store, text: "#lanjut" });
    assert.equal(lanjut.ok, true);
    assert.equal(store.getSettings().autoReplyPaused, false);
    assert.equal(store.listAccounts()[0].autoReplyEnabled, true);

    const parsedUnknown = parseOwnerCommand("#perintah-aneh");
    assert.equal(parsedUnknown.type, "unknown");
  } finally {
    tmp.cleanup();
  }
});

test("Lapis 1: Kata Kunci Instan (Rp 0) lintas 2 brand aktif, TIDAK mengurangi kuota AI, catat responseTimeMs", async () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: false });
    const mockFetch = makeMockGeminiFetch(async () => {
      throw new Error("Seharusnya tidak memanggil Gemini pada Lapis 1!");
    });

    // Primary product is urus-absenku, but customer asks about Brand 2 (absensi-sidiq)
    const result = await processCustomerMessage({
      store,
      productId: "urus-absenku",
      customerName: "Budi",
      customerMessage: "Min, kenapa tombol pulang terkunci ya?",
      apiKey: "dummy-test-key-123456",
      fetchImpl: mockFetch,
    });

    assert.equal(result.source, "template_local");
    assert.equal(result.replyType, "keyword");
    assert.equal(result.costEstimate, "Rp 0");
    assert.equal(typeof result.responseTimeMs, "number");
    assert.equal(result.matchedProductId, "absensi-sidiq");
    assert.equal(result.quotaUsed, 0);
    assert.equal(store.getSubscription().monthlyAiUsed, 0);
    assert.equal(mockFetch.calls.length, 0);
    assert.match(result.reply, /Istirahat/i);
  } finally {
    tmp.cleanup();
  }
});

test("Lapis 2: Gemini AI menempatkan ATURAN KOREKSI OWNER di prioritas tertinggi, menambah kuota AI, dan fallback saat kuota habis/error", async () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: false });
    store.addCorrection({
      rule: "WAJIB sebutkan bahwa onboarding gratis lewat WhatsApp selama 7 hari.",
      quotedContext: "Tidak ada pendampingan setup.",
      source: "owner_wa",
    });

    const fakeKey = "SECRET-TEST-GEMINI-KEY-987654";
    let capturedSystemPrompt = "";

    const mockFetch = makeMockGeminiFetch(async (url, init) => {
      assert.ok(!url.includes(fakeKey), "API key tidak boleh berada di URL!");
      assert.equal(init.headers["x-goog-api-key"], fakeKey);
      const parsedBody = JSON.parse(init.body);
      capturedSystemPrompt = parsedBody.systemInstruction.parts[0].text;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      confident: true,
                      reply: "Tentu Kak, kami sediakan onboarding gratis lewat WhatsApp selama 7 hari.",
                      reason: "Sesuai aturan koreksi owner",
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    });

    // Verify prompt priority order directly as well
    const directPrompt = buildGeminiSystemPrompt({
      primaryProduct: store.getProduct("urus-absenku"),
      activeProducts: store.listProducts(),
      corrections: store.listCorrections(),
    });
    const idxCorr = directPrompt.indexOf("ATURAN KOREKSI OWNER");
    const idxBrand = directPrompt.indexOf("KONTEKS PRODUK / BRAND AKTIF");
    const idxFaq = directPrompt.indexOf("REFERENSI KATA KUNCI / FAQ");
    assert.ok(idxCorr !== -1 && idxBrand > idxCorr && idxFaq > idxBrand);

    const aiRes = await processCustomerMessage({
      store,
      productId: "urus-absenku",
      customerName: "Siti",
      customerMessage: "Apakah ada pendampingan onboarding untuk tim baru?",
      apiKey: fakeKey,
      fetchImpl: mockFetch,
    });

    assert.equal(aiRes.source, "gemini_ai");
    assert.equal(aiRes.replyType, "gemini");
    assert.equal(aiRes.quotaUsed, 1);
    assert.equal(store.getSubscription().monthlyAiUsed, 1);
    assert.equal(typeof aiRes.responseTimeMs, "number");
    assert.match(capturedSystemPrompt, /WAJIB sebutkan bahwa onboarding gratis/);
    assert.match(capturedSystemPrompt, /Tidak ada pendampingan setup/);

    // When quota is exhausted, Gemini must NOT be called and polite fallback is returned
    store.updateSubscription({ monthlyAiQuota: 1, monthlyAiUsed: 1 });
    const callCountBeforeExhausted = mockFetch.calls.length;
    const exhaustedRes = await processCustomerMessage({
      store,
      productId: "urus-absenku",
      customerName: "Raka",
      customerMessage: "Apakah bisa dipakai di tablet Android?",
      apiKey: fakeKey,
      fetchImpl: mockFetch,
    });
    assert.equal(mockFetch.calls.length, callCountBeforeExhausted);
    assert.equal(exhaustedRes.replyType, "fallback");
    assert.equal(exhaustedRes.source, "fallback");
    assert.ok(exhaustedRes.reply.length > 0);

    // When license is paused, Gemini must NOT be called
    store.updateSubscription({ monthlyAiQuota: 3000, monthlyAiUsed: 1, licenseStatus: "paused" });
    const pausedRes = await processCustomerMessage({
      store,
      productId: "urus-absenku",
      customerName: "Raka",
      customerMessage: "Apakah bisa dipakai di tablet Android?",
      apiKey: fakeKey,
      fetchImpl: mockFetch,
    });
    assert.equal(mockFetch.calls.length, callCountBeforeExhausted);
    assert.equal(pausedRes.replyType, "fallback");

    // When Gemini returns error (HTTP 503), returns polite fallback and does NOT increment quota
    store.updateSubscription({ licenseStatus: "active", monthlyAiUsed: 1 });
    const errorFetch = makeMockGeminiFetch(async () => ({
      ok: false,
      status: 503,
      json: async () => ({}),
    }));
    const errRes = await processCustomerMessage({
      store,
      productId: "urus-absenku",
      customerName: "Dina",
      customerMessage: "Apakah bisa dipakai di tablet Android?",
      apiKey: fakeKey,
      fetchImpl: errorFetch,
    });
    assert.equal(errRes.replyType, "fallback");
    assert.ok(errRes.reply.length > 0);
    assert.equal(store.getSubscription().monthlyAiUsed, 1);
  } finally {
    tmp.cleanup();
  }
});

test("Swipe-reply owner & prefix sekali: tetap bekerja penuh dengan auto-learn", () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: false });
    const product = store.getProduct("urus-absenku");

    const ticket1 = store.createTicket({
      accountId: "wa-urus-absenku",
      productId: product.id,
      customerJid: "62811111111@s.whatsapp.net",
      customerName: "Rina",
      customerQuestion: "Apakah bisa digunakan untuk 50 karyawan sekaligus?",
      ownerMessageId: "MSG-OWNER-001",
    });

    const reply1 = handleOwnerMessage({
      store,
      text: "Bisa banget Kak, Urus Absenku mendukung hingga ratusan karyawan tanpa biaya tambahan.",
      quotedMessageId: "MSG-OWNER-001",
    });

    assert.equal(reply1.handled, true);
    assert.equal(reply1.savedToFaq, true);
    assert.equal(store.getTicket(ticket1.id).status, "answered");

    const ticket2 = store.createTicket({
      accountId: "wa-urus-absenku",
      productId: product.id,
      customerJid: "62822222222@s.whatsapp.net",
      customerName: "Doni",
      customerQuestion: "Pesanan atas nama Doni sudah lunas?",
    });

    const escalationText = formatEscalationMessage(ticket2, product);
    const faqCountBefore = store.getProduct(product.id).autoReplies.length;

    const reply2 = handleOwnerMessage({
      store,
      text: "sekali: Sudah tercatat lunas ya Pak Doni, terima kasih.",
      quotedText: escalationText,
    });

    assert.equal(reply2.handled, true);
    assert.equal(reply2.savedToFaq, false);
    assert.equal(store.getProduct(product.id).autoReplies.length, faqCountBefore);
  } finally {
    tmp.cleanup();
  }
});

test("REST API lengkap (/api/subscription, /api/corrections, /api/owner-command, /api/simulate, limit 400) & anti bocor API key", async () => {
  const tmp = makeTempWorkspace();
  const fakeWaManager = {
    connectAccount: async (id) =>
      server.store.updateAccount(id, { status: "qr", qrDataUrl: "data:image/png;base64,TEST" }),
    disconnectAccount: async (id) =>
      server.store.updateAccount(id, { status: "disconnected", qrDataUrl: null }),
    sendText: async () => null,
    shutdownAll: async () => {},
    isConnected: () => false,
  };

  const mockFetch = makeMockGeminiFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  confident: true,
                  reply: "Ya Kak, aplikasi siap dipakai di banyak cabang.",
                  reason: "Dijawab Gemini test",
                }),
              },
            ],
          },
        },
      ],
    }),
  }));

  const server = createServer({
    port: 0,
    storePath: tmp.storePath,
    envFilePath: tmp.envFilePath,
    sessionsDir: tmp.sessionsDir,
    readMcpSeed: false,
    waManager: fakeWaManager,
    fetchImpl: mockFetch,
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const secretKey = "SUPER-SECRET-GEMINI-KEY-DO-NOT-LEAK-999";

  async function reqJson(method, urlPath, body) {
    const res = await fetch(`${base}${urlPath}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    assert.ok(!text.includes(secretKey), `API key bocor pada respons ${method} ${urlPath}!`);
    return { status: res.status, data: JSON.parse(text) };
  }

  try {
    // 1. Subscription GET & PATCH
    const getSub = await reqJson("GET", "/api/subscription");
    assert.equal(getSub.status, 200);
    assert.equal(getSub.data.subscription.maxWaAccounts, 1);
    assert.equal(getSub.data.subscription.maxProducts, 2);

    const patchSub = await reqJson("PATCH", "/api/subscription", {
      planName: "Paket Komersial UMKM Pro",
      monthlyAiQuota: 3500,
    });
    assert.equal(patchSub.status, 200);
    assert.equal(patchSub.data.subscription.planName, "Paket Komersial UMKM Pro");
    assert.equal(patchSub.data.subscription.monthlyAiQuota, 3500);

    // 2. Limit validation on POST /api/accounts & POST /api/products (HTTP 400)
    const rejectAcc = await reqJson("POST", "/api/accounts", {
      name: "WA Tambahan",
      productId: "urus-absenku",
    });
    assert.equal(rejectAcc.status, 400);
    assert.match(rejectAcc.data.error, /maksimal 1 nomor WhatsApp/i);

    const rejectProd = await reqJson("POST", "/api/products", {
      name: "Produk Ketiga",
    });
    assert.equal(rejectProd.status, 400);
    assert.match(rejectProd.data.error, /maksimal 2 produk\/brand/i);

    // 3. Settings supports owner_phone alias + save Gemini key without leaking
    const saveKey = await reqJson("POST", "/api/settings/gemini-key", { apiKey: secretKey });
    assert.equal(saveKey.status, 200);
    assert.equal(saveKey.data.hasGeminiKey, true);

    const updateSet = await reqJson("POST", "/api/settings", {
      owner_phone: "081234567890",
      allowNoteToSelfCommands: true,
    });
    assert.equal(updateSet.status, 200);
    assert.equal(updateSet.data.settings.ownerWaNumber, "6281234567890");
    assert.equal(updateSet.data.settings.allowNoteToSelfCommands, true);

    // 4. Corrections CRUD
    const createCor = await reqJson("POST", "/api/corrections", {
      rule: "Gunakan sapaan Kak yang ramah.",
      source: "manual",
    });
    assert.equal(createCor.status, 201);
    const corId = createCor.data.correction.id;

    const listCor = await reqJson("GET", "/api/corrections");
    assert.equal(listCor.status, 200);
    assert.equal(listCor.data.corrections.length, 1);

    const patchCor = await reqJson("PATCH", `/api/corrections/${corId}`, {
      rule: "Gunakan sapaan Kak yang ramah dan ringkas.",
    });
    assert.equal(patchCor.status, 200);
    assert.match(patchCor.data.correction.rule, /ringkas/);

    const delCor = await reqJson("DELETE", `/api/corrections/${corId}`);
    assert.equal(delCor.status, 200);

    // 5. POST /api/owner-command
    const ownerCmd = await reqJson("POST", "/api/owner-command", {
      command: "#koreksi Selalu tawarkan demo gratis terlebih dahulu.",
      quotedText: "Silakan langsung bayar dulu.",
    });
    assert.equal(ownerCmd.status, 200);
    assert.equal(ownerCmd.data.ok, true);
    assert.equal(ownerCmd.data.handled, true);
    assert.equal(ownerCmd.data.commandType, "koreksi");
    assert.equal(ownerCmd.data.state.corrections.length, 1);
    assert.equal(ownerCmd.data.state.corrections[0].quotedContext, "Silakan langsung bayar dulu.");

    // 6. POST /api/simulate (Layer 1 Keyword vs Layer 2 Gemini)
    const simKw = await reqJson("POST", "/api/simulate", {
      productId: "auto",
      message: "Kak berapa harga Urus Absenku?",
    });
    assert.equal(simKw.status, 200);
    assert.equal(simKw.data.result.replyType, "keyword");
    assert.equal(simKw.data.result.costEstimate, "Rp 0");
    assert.equal(simKw.data.result.quotaUsed, 0);
    assert.equal(simKw.data.result.quotaLimit, 3500);
    assert.equal(typeof simKw.data.result.responseTimeMs, "number");

    const simAi = await reqJson("POST", "/api/simulate", {
      productId: "urus-absenku",
      message: "Apakah bisa dipakai di banyak cabang toko sekaligus?",
    });
    assert.equal(simAi.status, 200);
    assert.equal(simAi.data.result.replyType, "gemini");
    assert.equal(simAi.data.result.quotaUsed, 1);
    assert.equal(simAi.data.result.quotaLimit, 3500);
    assert.equal(typeof simAi.data.result.responseTimeMs, "number");

    // 7. Delete Gemini key
    const delKey = await reqJson("DELETE", "/api/settings/gemini-key");
    assert.equal(delKey.status, 200);
    assert.equal(delKey.data.hasGeminiKey, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    tmp.cleanup();
  }
});
