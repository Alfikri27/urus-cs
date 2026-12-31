// Jalankan: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { deepSeekChipLabel, type DeepSeekBalance } from "./deepseek-balance";
import { BALANCE_CACHE_MS, balanceReader } from "./server/deepseek";
import { GET } from "../app/api/data/deepseek-balance/route";

const reply = (currency: string, total: string, available = true) =>
  new Response(JSON.stringify({ is_available: available, balance_infos: [{ currency, total_balance: total }] }));

test("tanpa key: belum terhubung dan DeepSeek tidak dipanggil", async () => {
  const read = balanceReader((async () => assert.fail("tidak boleh memanggil")) as typeof fetch);
  for (const key of [undefined, "", "  "]) assert.deepEqual(await read(key), { status: "not_connected" });
  assert.equal(deepSeekChipLabel({ status: "not_connected" }), "DeepSeek: belum terhubung");
});

test("saldo diambil dengan Bearer, mata uang asli dipertahankan, key tidak ikut ke hasil", async () => {
  const seen: Array<[string, RequestInit]> = [];
  const read = balanceReader((async (url: string, init: RequestInit) => {
    seen.push([url, init]);
    return reply("USD", "4.87");
  }) as unknown as typeof fetch);
  const usd = await read("kunci-uji");
  assert.equal(seen[0][0], "https://api.deepseek.com/user/balance");
  assert.equal(new Headers(seen[0][1].headers).get("authorization"), "Bearer kunci-uji");
  assert.equal(seen[0][1].redirect, "manual");
  assert.equal(deepSeekChipLabel(usd), "DeepSeek: $4.87");
  assert.doesNotMatch(JSON.stringify(usd), /kunci-uji/);

  const cny = await balanceReader((async () => reply("CNY", "35")) as typeof fetch)("k");
  assert.equal(deepSeekChipLabel(cny), "DeepSeek: CNY 35.00");
  const empty = await balanceReader((async () => reply("USD", "0.00", false)) as typeof fetch)("k");
  assert.equal(deepSeekChipLabel(empty), "DeepSeek: tidak tersedia");
});

test("saldo disimpan sekitar 5 menit lalu diambil ulang", async () => {
  let calls = 0;
  let time = 1_000_000;
  const read = balanceReader((async () => reply("USD", String(++calls))) as typeof fetch, () => time);
  await read("k");
  time += BALANCE_CACHE_MS - 1;
  await read("k");
  assert.equal(calls, 1);
  time += 1;
  const next = (await read("k")) as Extract<DeepSeekBalance, { status: "ok" }>;
  assert.equal(calls, 2);
  assert.equal(next.balances[0].total, "2");
});

test("gagal, ditolak, timeout, atau jawaban aneh: status gangguan tanpa detail dan tidak disimpan", async () => {
  const failures: Array<() => Promise<Response>> = [
    async () => {
      throw new DOMException("kunci-uji", "TimeoutError");
    },
    async () => new Response("kunci-uji ditolak", { status: 401 }),
    async () => new Response("bukan json"),
    async () => new Response(JSON.stringify({ is_available: true })),
    async () => reply("USD", "banyak"),
  ];
  let calls = 0;
  const read = balanceReader((async () => (calls < failures.length ? failures[calls++]() : reply("USD", "1"))) as typeof fetch);
  for (let i = 0; i < failures.length; i++) assert.deepEqual(await read("kunci-uji"), { status: "error" });
  assert.equal((await read("kunci-uji")).status, "ok");
});

test("route saldo DeepSeek wajib sesi pemilik", async () => {
  const res = await GET(new Request("https://uruscs.online/api/data/deepseek-balance"));
  assert.equal(res.status, 401);
});
