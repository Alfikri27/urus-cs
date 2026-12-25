import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createStore } from "./store.mjs";
import {
  formatEscalationMessage,
  handleOwnerMessage,
  matchLocalFaq,
  processCustomerMessage,
} from "./ai-engine.mjs";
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

test("Lapis 1: Template/FAQ lokal menjawab dengan 0 kredit AI dan menambah hitCount", async () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: false });
    const mockFetch = makeMockGeminiFetch(async () => {
      throw new Error("Seharusnya tidak memanggil Gemini pada Lapis 1!");
    });

    const result = await processCustomerMessage({
      store,
      productId: "sabak-sentral-land",
      customerName: "Budi",
      customerMessage: "Halo kak, lokasi Sabak Sentral Land di mana ya?",
      apiKey: "dummy-test-key-123456",
      fetchImpl: mockFetch,
    });

    assert.equal(result.source, "template_local");
    assert.equal(result.confident, true);
    assert.equal(result.escalated, false);
    assert.equal(mockFetch.calls.length, 0);
    assert.match(result.reply, /Sabak Sentral Land/i);

    const product = store.getProduct("sabak-sentral-land");
    const matchedFaq = product.autoReplies.find((f) => f.id === result.matchedFaqId);
    assert.equal(matchedFaq.hitCount, 1);
  } finally {
    tmp.cleanup();
  }
});

test("Lapis 2: Gemini AI dipanggil saat Lapis 1 tidak cocok, header x-goog-api-key dipakai (bukan di URL), dan fallback ke gemini-3.5-flash", async () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: false });
    const fakeKey = "SECRET-TEST-GEMINI-KEY-987654";

    const mockFetch = makeMockGeminiFetch(async (url, init, attempt) => {
      assert.ok(!url.includes(fakeKey), "API key tidak boleh berada di URL!");
      assert.equal(init.headers["x-goog-api-key"], fakeKey);

      if (attempt === 1) {
        assert.match(url, /gemini-3\.5-flash-lite:generateContent/);
        return { ok: false, status: 503, json: async () => ({}) };
      }

      assert.match(url, /gemini-3\.5-flash:generateContent/);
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
                      reply: "Tentu Kak, tim kami bisa bantu siapkan dokumen legalitas hingga serah terima.",
                      reason: "Tersedia di referensi produk",
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    });

    const result = await processCustomerMessage({
      store,
      productId: "sabak-sentral-land",
      customerName: "Siti",
      customerMessage: "Apakah dokumen legalitas dibantu sampai serah terima?",
      apiKey: fakeKey,
      fetchImpl: mockFetch,
    });

    assert.equal(result.source, "gemini_ai");
    assert.equal(result.confident, true);
    assert.equal(result.model, "gemini-3.5-flash");
    assert.equal(mockFetch.calls.length, 2);
    assert.match(result.reply, /legalitas/i);
  } finally {
    tmp.cleanup();
  }
});

test("Eskalasi saat AI tidak yakin (confident=false) membuat tiket pending, pesan tunggu, dan format eskalasi owner", async () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: false });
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
                    confident: false,
                    reply: "",
                    reason: "Diskon khusus blok sudut tidak ada di referensi",
                  }),
                },
              ],
            },
          },
        ],
      }),
    }));

    const result = await processCustomerMessage({
      store,
      accountId: "wa-1",
      productId: "sabak-sentral-land",
      customerJid: "628123456789@s.whatsapp.net",
      customerName: "Andi",
      customerMessage: "Blok C7 masih kosong dan ada diskon Lebaran gak kak?",
      apiKey: "dummy-test-key-123456",
      fetchImpl: mockFetch,
    });

    assert.equal(result.source, "waiting_escalation");
    assert.equal(result.confident, false);
    assert.equal(result.escalated, true);
    assert.ok(result.ticket);
    assert.equal(result.ticket.status, "pending");
    assert.equal(result.ticket.ticketNumber, 1);
    assert.equal(result.reply, store.getSettings().waitingMessage);
    assert.match(result.escalationMessage, /\[CS #1 · Sabak Sentral Land\]/);
    assert.match(result.escalationMessage, /Dari: Andi/);
    assert.match(result.escalationMessage, /Awali "sekali:"/);
  } finally {
    tmp.cleanup();
  }
});

test("Swipe-reply owner: otomatis simpan ke FAQ (belajar dari WA) dan mendukung prefix sekali:", async () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: false });
    const product = store.getProduct("sabak-sentral-land");

    // Ticket 1: normal swipe-reply -> auto-learn
    const ticket1 = store.createTicket({
      accountId: "wa-1",
      productId: product.id,
      customerJid: "62811111111@s.whatsapp.net",
      customerName: "Rina",
      customerQuestion: "Berapa luas kavling standar yang tersedia?",
      ownerMessageId: "MSG-OWNER-001",
    });

    const reply1 = handleOwnerMessage({
      store,
      text: "Luas kavling standar mulai dari 100 m2 (10x10 meter) Kak.",
      quotedMessageId: "MSG-OWNER-001",
    });

    assert.equal(reply1.handled, true);
    assert.equal(reply1.action, "ticket_reply");
    assert.equal(reply1.savedToFaq, true);
    assert.ok(reply1.savedFaq);
    assert.equal(reply1.savedFaq.source, "learned_wa");
    assert.equal(store.getTicket(ticket1.id).status, "answered");

    // Pertanyaan serupa berikutnya harus langsung terjawab di Lapis 1 (0 kredit)!
    const localHit = matchLocalFaq(
      store.getProduct(product.id),
      "Kak, luas kavling standar ukuran berapa ya?"
    );
    assert.ok(localHit);
    assert.equal(localHit.source, "template_local");
    assert.match(localHit.reply, /100 m2/);

    // Ticket 2: swipe-reply with "sekali:" -> tidak disimpan ke FAQ
    const ticket2 = store.createTicket({
      accountId: "wa-1",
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
    assert.equal(reply2.customerReply, "Sudah tercatat lunas ya Pak Doni, terima kasih.");
    assert.equal(store.getProduct(product.id).autoReplies.length, faqCountBefore);
    assert.equal(store.getTicket(ticket2.id).status, "answered");
  } finally {
    tmp.cleanup();
  }
});

test("Perintah langsung #tambah-faq menyimpan FAQ ke produk yang tepat dan menjaga isolasi multi-produk", () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: false });

    const res = handleOwnerMessage({
      store,
      text: "#tambah-faq sabak-sentral-land: Apakah sertifikat SHM? | Ya Kak, seluruh kavling berstatus SHM pecah per bidang.",
    });

    assert.equal(res.handled, true);
    assert.equal(res.action, "add_faq");
    assert.equal(res.product.id, "sabak-sentral-land");
    assert.equal(res.savedFaq.source, "learned_wa");

    // Cocok di Sabak Sentral Land
    const matchSabak = matchLocalFaq(
      store.getProduct("sabak-sentral-land"),
      "Apakah sertifikat SHM di sini?"
    );
    assert.ok(matchSabak);
    assert.match(matchSabak.reply, /SHM pecah/);

    // Tidak bocor ke Urus Absenku
    const matchAbsen = matchLocalFaq(
      store.getProduct("urus-absenku"),
      "Apakah sertifikat SHM di sini?"
    );
    assert.equal(matchAbsen, null);
  } finally {
    tmp.cleanup();
  }
});

test("Seed otomatis read-only dari mcp-whatsapp mengisi Urus Absenku, Absensi Sidiq, dan Sabak Sentral Land", () => {
  const tmp = makeTempWorkspace();
  try {
    const store = createStore({ storePath: tmp.storePath, readMcpSeed: true });
    const products = store.listProducts();
    const ids = products.map((p) => p.id);
    assert.ok(ids.includes("urus-absenku"));
    assert.ok(ids.includes("absensi-sidiq"));
    assert.ok(ids.includes("sabak-sentral-land"));

    const ua = store.getProduct("urus-absenku");
    const as = store.getProduct("absensi-sidiq");
    const ssl = store.getProduct("sabak-sentral-land");

    assert.ok(ua.autoReplies.length > 0 && ua.autoReplies.length <= 20);
    assert.ok(as.autoReplies.length > 0 && as.autoReplies.length <= 20);
    assert.equal(ssl.autoReplies.length, 3);
  } finally {
    tmp.cleanup();
  }
});

test("REST API lengkap bekerja normal dan TIDAK PERNAH membocorkan Gemini API key", async () => {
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
                  confident: false,
                  reply: "",
                  reason: "Perlu cek tim sales",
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
    // 1. Health & Summary
    const health = await reqJson("GET", "/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
    assert.equal(health.data.service, "urus-cs-worker");
    assert.equal(health.data.hasGeminiKey, false);

    // 2. Save Gemini key & verify no leak
    const saveKey = await reqJson("POST", "/api/settings/gemini-key", { apiKey: secretKey });
    assert.equal(saveKey.status, 200);
    assert.equal(saveKey.data.hasGeminiKey, true);

    const getSettings = await reqJson("GET", "/api/settings");
    assert.equal(getSettings.status, 200);
    assert.equal(getSettings.data.hasGeminiKey, true);

    const updateSettings = await reqJson("POST", "/api/settings", {
      ownerWaNumber: "6281234567890",
      aiModel: "gemini-3.5-flash-lite",
    });
    assert.equal(updateSettings.status, 200);
    assert.equal(updateSettings.data.settings.ownerWaNumber, "6281234567890");

    // 3. Accounts CRUD + connect/disconnect
    const createAcc = await reqJson("POST", "/api/accounts", {
      name: "CS Properti",
      productId: "sabak-sentral-land",
    });
    assert.equal(createAcc.status, 201);
    const accId = createAcc.data.account.id;

    const connectAcc = await reqJson("POST", `/api/accounts/${accId}/connect`);
    assert.equal(connectAcc.status, 200);
    assert.equal(connectAcc.data.account.status, "qr");

    const patchAcc = await reqJson("PATCH", `/api/accounts/${accId}`, { autoReplyEnabled: false });
    assert.equal(patchAcc.status, 200);
    assert.equal(patchAcc.data.account.autoReplyEnabled, false);

    const disconnectAcc = await reqJson("POST", `/api/accounts/${accId}/disconnect`);
    assert.equal(disconnectAcc.status, 200);
    assert.equal(disconnectAcc.data.account.status, "disconnected");

    const delAcc = await reqJson("DELETE", `/api/accounts/${accId}`);
    assert.equal(delAcc.status, 200);

    // 4. Products & FAQs CRUD
    const createProd = await reqJson("POST", "/api/products", {
      name: "Kopi Sidiq",
      description: "CS kedai kopi",
    });
    assert.equal(createProd.status, 201);
    const prodId = createProd.data.product.id;

    const addFaq = await reqJson("POST", `/api/products/${prodId}/faqs`, {
      question: "Jam buka kedai?",
      answer: "Kami buka setiap hari pukul 08.00 - 22.00 WIB.",
      triggerKeywords: ["jam buka", "buka jam"],
    });
    assert.equal(addFaq.status, 201);
    const faqId = addFaq.data.faq.id;

    const editFaq = await reqJson("PATCH", `/api/products/${prodId}/faqs/${faqId}`, {
      answer: "Kami buka setiap hari pukul 07.30 - 22.00 WIB.",
    });
    assert.equal(editFaq.status, 200);

    // 5. Simulator: Layer 1 hit & Escalation -> Ticket reply -> Logs
    const simHit = await reqJson("POST", "/api/simulate", {
      productId: prodId,
      message: "Kak jam buka kedai kapan?",
    });
    assert.equal(simHit.status, 200);
    assert.equal(simHit.data.result.source, "template_local");

    const simEsc = await reqJson("POST", "/api/simulate", {
      productId: prodId,
      message: "Apakah menerima pembayaran voucher khusus korporat?",
    });
    assert.equal(simEsc.status, 200);
    assert.equal(simEsc.data.result.escalated, true);
    const ticketId = simEsc.data.result.ticket.id;

    const replyTkt = await reqJson("POST", `/api/tickets/${ticketId}/reply`, {
      answer: "Ya Kak, voucher korporat bisa dipakai untuk minimal transaksi Rp100.000.",
      saveToFaq: true,
    });
    assert.equal(replyTkt.status, 200);
    assert.equal(replyTkt.data.savedToFaq, true);

    const logs = await reqJson("GET", "/api/logs");
    assert.equal(logs.status, 200);
    assert.ok(logs.data.logs.length >= 3);

    const clearLogs = await reqJson("DELETE", "/api/logs");
    assert.equal(clearLogs.status, 200);

    // 6. Delete FAQ, Product, Gemini Key
    const delFaq = await reqJson("DELETE", `/api/products/${prodId}/faqs/${faqId}`);
    assert.equal(delFaq.status, 200);

    const delProd = await reqJson("DELETE", `/api/products/${prodId}`);
    assert.equal(delProd.status, 200);

    const delKey = await reqJson("DELETE", "/api/settings/gemini-key");
    assert.equal(delKey.status, 200);
    assert.equal(delKey.data.hasGeminiKey, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    tmp.cleanup();
  }
});
