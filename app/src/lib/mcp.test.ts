import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { buildSnapshot } from "../../scripts/mcp-snapshot.mjs";
import { createUrusCsMcp, type SnapshotLoader } from "./mcp-data";
import { handleMcpGet, handleMcpPost } from "./mcp-server";

const TOKEN = "token-uji-palsu";
const original = process.env.URUS_CS_MCP_TOKEN;

beforeEach(() => {
  process.env.URUS_CS_MCP_TOKEN = TOKEN;
});

afterEach(() => {
  if (original === undefined) delete process.env.URUS_CS_MCP_TOKEN;
  else process.env.URUS_CS_MCP_TOKEN = original;
});

// Sumber data palsu; tidak menyentuh bridge.
const fake: Record<string, unknown> = {
  "/api/cs-stats": {
    whatsapp: { connected: true, listenerActive: true },
    products: [{ id: "a1", name: "Produk", chats: 3, unanswered: 0, waitingOwner: 1, lastActivityAt: null }],
  },
  "/api/dashboard/products": {
    products: [
      {
        id: "p1",
        airinId: "a1",
        name: "Produk",
        visibility: "public",
        categoryId: "jualan",
        archived: true,
        systemPrompt: "prompt-internal",
        productReference: "isi-referensi",
        learned: [{ id: "ref_1", title: "Judul", text: "isi-bahan" }],
        blocks: [{ id: "blok-1", title: "Arsip", text: "isi-blok-rahasia" }],
        airinFaqs: [{ id: "a", question: "Harga?", answer: "hubungi 081234567890" }],
        autoReplies: [
          { id: "f1", source: "manual", question: "Kontak?", answer: "0812-3456-7890 atau toko@contoh.id" },
          { id: "f2", source: "learned_wa", question: "pesan-pribadi", answer: "jawaban-pribadi" },
        ],
      },
      { id: "p2", name: "Aplikasi Internal", visibility: "internal", categoryId: "internal", autoReplies: [] },
    ],
    categories: [{ id: "jualan", name: "Jualan" }, { id: "internal", name: "Internal" }],
  },
  "/api/dashboard/tickets": {
    tickets: [
      {
        id: "t1",
        status: "pending",
        source: "worker",
        productId: "p1",
        customerName: "Budi Santoso",
        customerJid: "6289876543210@s.whatsapp.net",
        customerQuestion: "isi-pertanyaan",
      },
      { id: "t2", status: "pending", productId: "p2" },
    ],
  },
  "/api/dashboard/settings": { settings: { airin: { csName: "CS Uji", webhookHost: "host-rahasia" } } },
};

fake["/api/dashboard/chats-summary"] = { ok: true, chats: 9, groups: 1, unreadChats: 2, rahasia: "081234567890" };

const fakeGet = async (path: string) => {
  if (!(path in fake)) throw new Error("tidak tersedia");
  return fake[path];
};

const loader: SnapshotLoader = () => buildSnapshot(fakeGet);

function post(body: unknown, token: string | null = TOKEN, load: SnapshotLoader = loader) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return handleMcpPost(
    createUrusCsMcp(load),
    new Request("http://localhost/api/mcp", { method: "POST", headers, body: JSON.stringify(body) })
  );
}

const rpc = (method: string, params?: unknown) => ({ jsonrpc: "2.0", id: 1, method, params });

async function call(name: string, load: SnapshotLoader = loader, args = {}) {
  const res = await post(rpc("tools/call", { name, arguments: args }), TOKEN, load);
  assert.equal(res.status, 200);
  const { result } = await res.json();
  assert.equal(result.isError, undefined);
  return JSON.parse(result.content[0].text);
}

function get(token: string | null = TOKEN) {
  const headers: Record<string, string> = {};
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return handleMcpGet(createUrusCsMcp(loader), new Request("http://localhost/api/mcp", { headers }));
}

test("GET discovery dengan token valid 200 JSON", async () => {
  const res = get();
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.name, "urus-cs");
  assert.ok(body.tools.includes("urus_cs_summary"));
});

test("GET tanpa token, token salah, atau env kosong ditolak 401 tanpa daftar tool", async () => {
  const rejected = async (res: Response) => {
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.error.code, -32001);
    assert.equal(body.tools, undefined);
  };
  await rejected(get(null));
  await rejected(get("salah"));
  delete process.env.URUS_CS_MCP_TOKEN;
  await rejected(get());
});

test("POST tanpa token, token salah, atau env kosong ditolak 401", async () => {
  for (const token of [null, "salah"]) {
    const res = await post(rpc("ping"), token);
    assert.equal(res.status, 401);
    assert.equal((await res.json()).error.code, -32001);
  }
  delete process.env.URUS_CS_MCP_TOKEN;
  assert.equal((await post(rpc("ping"))).status, 401);
});

test("initialize, tools/list, dan method tidak dikenal", async () => {
  const init = await post(rpc("initialize"));
  assert.equal(init.status, 200);
  assert.equal((await init.json()).result.serverInfo.name, "urus-cs");

  const listed = await post(rpc("tools/list"));
  assert.equal(listed.status, 200);
  const names = (await listed.json()).result.tools.map((t: { name: string }) => t.name);
  assert.ok(names.includes("urus_cs_summary"));

  assert.equal((await (await post(rpc("tidak/ada"))).json()).error.code, -32601);
});

test("batch membalas ping dan melewati notifikasi", async () => {
  const res = await post([rpc("ping"), { jsonrpc: "2.0", method: "notifications/initialized" }]);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).length, 1);
});

test("urus_cs_summary menghitung dari snapshot", async () => {
  const data = await call("urus_cs_summary");
  assert.equal(data.dataAvailable, true);
  assert.deepEqual(data.accounts, { total: 1, byStatus: { connected: 1 } });
  assert.equal(data.products, 1);
  assert.deepEqual(data.inbox, { chats: 9, groups: 1, unreadChats: 2 });
  assert.equal(data.faqs, 2);
  assert.equal(data.learnedMaterials, 1);
  assert.equal(data.tickets.byStatus.pending, 1);
});

test("data pribadi dan rahasia tidak keluar", async () => {
  const output = JSON.stringify([
    await call("urus_cs_summary"),
    await call("urus_cs_accounts"),
    await call("urus_cs_products"),
    await call("urus_cs_materials"),
    await call("urus_cs_tickets"),
  ]);
  for (const secret of [
    "081234567890",
    "Aplikasi Internal",
    "isi-referensi",
    "isi-bahan",
    "isi-blok-rahasia",
    "host-rahasia",
    "0812-3456-7890",
    "toko@contoh.id",
    "6289876543210",
    "Santoso",
    "isi-pertanyaan",
    "pesan-pribadi",
    "jawaban-pribadi",
    "prompt-internal",
  ]) {
    assert.ok(!output.includes(secret), `bocor: ${secret}`);
  }
});

test("limit dan offset dipakai pada daftar tiket", async () => {
  const data = await call("urus_cs_tickets", loader, { limit: 1, offset: 1 });
  assert.equal(data.total, 1);
  assert.deepEqual(data.items, []);
});

test("tanpa snapshot tetap sukses dengan dataAvailable false", async () => {
  const missing: SnapshotLoader = async () => {
    throw new Error("ENOENT");
  };
  for (const name of ["urus_cs_summary", "urus_cs_accounts", "urus_cs_products", "urus_cs_tickets"]) {
    const data = await call(name, missing);
    assert.equal(data.dataAvailable, false);
    assert.ok(data.note);
  }
});

test("urus_cs_materials mencerminkan folder dan bahan", async () => {
  const data = await call("urus_cs_materials");
  assert.deepEqual(
    data.items.map((m: { folder: string; title: string; usedByAirin: boolean }) => [m.folder, m.title, m.usedByAirin]),
    [["Produk", "Judul", true], ["Produk", "Arsip", false]]
  );
});

test("kategori dan status arsip ikut snapshot tanpa materi internal", async () => {
  const summary = await call("urus_cs_summary");
  assert.deepEqual(summary.categories, [
    { id: "jualan", name: "Jualan", products: 1 },
    { id: "internal", name: "Internal", products: 0 },
  ]);
  assert.equal(summary.archivedProducts, 1);
  const products = await call("urus_cs_products");
  assert.deepEqual([products.items[0].categoryId, products.items[0].archived], ["jualan", true]);
  assert.doesNotMatch(JSON.stringify(products), /Aplikasi Internal/);
});
