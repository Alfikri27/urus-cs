import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeFolders, type CsStats } from "./folders";
import { splitReferences } from "./references";
import { checkCredentials, createSessionToken, verifySessionToken } from "./server/auth";
import { requireOwner } from "./server/guard";
import { htmlToText, readSource } from "./server/read-source";
import { assertSafeUrl, isBlockedIp, safeFetch, type RawResponse, type Transport } from "./server/safe-fetch";
import { extractLinks, parseTeachJson } from "./server/teach";
import { bridgeFetch, BridgeUnavailable, isAllowedProxy } from "./server/bridge";
import type { ProductProfile } from "./types";

test("IP internal, metadata, dan IPv6 non-publik diblokir", () => {
  for (const ip of [
    "0.0.0.0", "127.0.0.1", "127.255.0.9", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1",
    "169.254.169.254", "100.100.100.200", "224.0.0.1", "::", "::1", "fe80::1", "fc00::1", "fd12::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::a00:1", "2002:7f00:1::", "bukan-ip",
  ]) {
    assert.equal(isBlockedIp(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700:4700::1111"]) assert.equal(isBlockedIp(ip), false, ip);
});

test("URL berbahaya ditolak, termasuk IP tersamar", () => {
  for (const url of [
    "file:///etc/passwd", "ftp://contoh.com/", "gopher://contoh.com/", "http://localhost/", "http://LOCALHOST./",
    "http://127.1/", "http://2130706433/", "http://0x7f000001/", "http://0177.0.0.1/", "http://[::1]/",
    "http://[::ffff:169.254.169.254]/", "http://metadata.google.internal/", "http://printer.local/",
    "http://intranet/", "http://user:pass@contoh.com/", "http://contoh.com:22/",
  ]) {
    assert.throws(() => assertSafeUrl(url), Error, url);
  }
  assert.equal(assertSafeUrl("https://contoh.com/a").hostname, "contoh.com");
  assert.throws(() => assertSafeUrl("http://203.0.113.9/", ["203.0.113.9"]));
});

const publicDns = async () => [{ address: "93.184.215.14", family: 4 }];
const response = (status: number, headers: Record<string, string> = {}, body = ""): RawResponse => ({
  status, headers, body: Buffer.from(body), truncated: false,
});

test("domain yang mengarah ke IP internal ditolak sebelum tersambung", async () => {
  let connected = false;
  const transport: Transport = async () => {
    connected = true;
    return response(200);
  };
  const lookup = async () => [{ address: "93.184.215.14", family: 4 }, { address: "10.0.0.5", family: 4 }];
  await assert.rejects(safeFetch("http://jahat.contoh.com/", { lookup, transport }), /internal/);
  assert.equal(connected, false);
});

test("redirect diperiksa ulang dan dibatasi", async () => {
  let calls = 0;
  const toMetadata: Transport = async () => {
    calls++;
    return response(302, { location: "http://169.254.169.254/latest/meta-data/" });
  };
  await assert.rejects(safeFetch("https://contoh.com/", { lookup: publicDns, transport: toMetadata }), /internal/);
  assert.equal(calls, 1);

  calls = 0;
  const loop: Transport = async () => {
    calls++;
    return response(302, { location: "/lagi" });
  };
  await assert.rejects(safeFetch("https://contoh.com/", { lookup: publicDns, transport: loop }), /redirect/);
  assert.equal(calls, 4);
});

test("situs yang tidak menjawab kena batas waktu", async () => {
  const hang: Transport = () => new Promise(() => {});
  const keepAlive = setTimeout(() => {}, 2000);
  await assert.rejects(safeFetch("https://contoh.com/", { lookup: publicDns, transport: hang, timeoutMs: 50 }), /timeout/);
  clearTimeout(keepAlive);
});

const page = (body: string, extra: Partial<{ status: number; finalUrl: string; contentType: string }> = {}) =>
  async (url: string) => ({
    finalUrl: url, status: 200, contentType: "text/html", text: body, truncated: false, ...extra,
  });

test("sumber yang tidak terbaca dilaporkan jujur", async () => {
  const cases = [
    await readSource("https://contoh.com/privat", page("x", { status: 403 })),
    await readSource("https://contoh.com/a", page("x", { finalUrl: "https://contoh.com/login?next=/a" })),
    await readSource("https://www.instagram.com/p/abc", page("<title>Instagram</title><div></div>")),
    await readSource("https://contoh.com/spa", page('<html><body><div id="root"></div></body></html>')),
    await readSource("http://192.168.0.1/"),
    await readSource("https://github.com/o/privat", page("{}", { status: 404 })),
  ];
  for (const result of cases) {
    assert.equal(result.ok, false);
    assert.ok(!result.ok && result.reason.length > 10);
  }
});

test("teks halaman diambil tanpa skrip", async () => {
  const html = `<title>Toko &amp; Jasa</title><script>var rahasia=1</script><p>${"Harga paket Rp139.000. ".repeat(12)}</p>`;
  assert.equal(htmlToText(html).title, "Toko & Jasa");
  const result = await readSource("https://contoh.com/", page(html));
  assert.ok(result.ok);
  assert.match(result.ok ? result.text : "", /Rp139\.000/);
  assert.doesNotMatch(result.ok ? result.text : "", /rahasia/);
});

test("blok bahan di arsip referensi terbaca per bagian", () => {
  const parsed = splitReferences("Lama\n\n### Referensi tambahan: Promo\n(Disimpan hari ini; sumber: teks)\nDiskon 10%");
  assert.equal(parsed.base, "Lama");
  assert.deepEqual(parsed.blocks.map((b) => [b.title, b.text]), [["Promo", "Diskon 10%"]]);
});

test("draf AI: produk baru hanya bila tidak ada di daftar", () => {
  const input = { message: "", history: [], products: [{ id: "a", name: "A" }], sources: [], draft: null };
  const draft = (extra: string) => parseTeachJson(`{"action":"draft","summary":"s",${extra}}`, input)?.draft;
  assert.equal(draft('"productId":null,"newProductName":"Urus Notaku"')?.newProductName, "Urus Notaku");
  assert.equal(draft('"productId":"a","newProductName":"Urus Notaku"')?.newProductName, null);
});

test("bridge: tanpa token atau tidak terjangkau -> status jelas, bukan data contoh", async () => {
  const before = { ...process.env };
  try {
    delete process.env.WA_CS_BRIDGE_TOKEN;
    await assert.rejects(bridgeFetch("/api/dashboard/products"), BridgeUnavailable);
    Object.assign(process.env, { WA_CS_BRIDGE_TOKEN: "token-uji", WA_CS_BRIDGE_URL: "http://contoh.com" });
    await assert.rejects(bridgeFetch("/api/dashboard/products"), /https/);
    process.env.WA_CS_BRIDGE_URL = "http://127.0.0.1:9";
    await assert.rejects(bridgeFetch("/api/dashboard/products"), /tidak terjangkau/);
  } finally {
    process.env = before;
  }
});

test("draf AI: folder di luar daftar menjadi null", () => {
  const input = { message: "", history: [], products: [{ id: "a", name: "A" }], sources: [], draft: null };
  const parsed = parseTeachJson('{"reply":"ok","action":"draft","productId":"z","title":"t","summary":"s"}', input);
  assert.equal(parsed?.draft?.productId, null);
  assert.equal(parseTeachJson('{"reply":"halo","action":"answer"}', input)?.draft, null);
  assert.equal(parseTeachJson("bukan json", input), null);
  assert.deepEqual(extractLinks("lihat https://a.com/x, dan https://a.com/x."), ["https://a.com/x"]);
});

const env = {
  URUS_CS_ADMIN_EMAIL: " Pemilik@Contoh.id ",
  URUS_CS_ADMIN_PASSWORD: "sandi-uji-palsu",
  URUS_CS_SESSION_SECRET: "rahasia-sesi-uji-panjang",
};

test("login: email tidak peka huruf besar, sesi bertanda tangan dan kedaluwarsa", () => {
  assert.equal(checkCredentials("PEMILIK@contoh.id  ", "sandi-uji-palsu", env), true);
  assert.equal(checkCredentials("pemilik@contoh.id", "salah", env), false);
  assert.equal(checkCredentials("pemilik@contoh.id", "sandi-uji-palsu", {}), false);
  const token = createSessionToken(env, 1000);
  assert.equal(verifySessionToken(token, env, 2000), true);
  assert.equal(verifySessionToken(token + "x", env, 2000), false);
  assert.equal(verifySessionToken(token, env, Number.MAX_SAFE_INTEGER), false);
  assert.equal(verifySessionToken(token, { ...env, URUS_CS_ADMIN_PASSWORD: "baru" }, 2000), false);
  assert.equal(verifySessionToken(token, {}, 2000), false);
});

test("tanpa sesi ditolak; lintas situs ditolak", () => {
  const before = { ...process.env };
  Object.assign(process.env, env);
  try {
    const url = "https://uruscs.online/api/chat";
    assert.equal(requireOwner(new Request(url))?.status, 401);
    const cookie = `urus_cs_session=${createSessionToken()}`;
    assert.equal(requireOwner(new Request(url, { headers: { cookie } })), null);
    const cross = new Request(url, { method: "POST", headers: { cookie, origin: "https://jahat.example", host: "uruscs.online" } });
    assert.equal(requireOwner(cross)?.status, 403);
  } finally {
    process.env = before;
  }
});

test("proxy hanya meneruskan endpoint yang dipakai dashboard", () => {
  assert.equal(isAllowedProxy("GET", "products"), true);
  assert.equal(isAllowedProxy("POST", "references"), false);
  assert.equal(isAllowedProxy("POST", "send"), false);
  assert.equal(isAllowedProxy("POST", "tickets/t-1/reply"), true);
  for (const [method, path] of [
    ["DELETE", "products/a"], ["POST", "products"], ["GET", "../health"], ["POST", "settings/gemini-key"],
  ]) {
    assert.equal(isAllowedProxy(method, path), false, `${method} ${path}`);
  }
});

test("folder worker dan statistik Airin disatukan; produk luar jadi folder sendiri", () => {
  const stat = { chats: 1, replies: 2, unanswered: 0, waitingOwner: 0, lastActivityAt: null };
  const stats = {
    products: [
      { id: "landing-x", name: "Urus Absenku", kind: "product", ...stat },
      { id: "other:urus-notaku", name: "Urus Notaku", kind: "unsupported", ...stat },
    ],
  } as unknown as CsStats;
  const products = [
    { id: "urus-absenku", name: "Urus Absenku · Landing Page" },
    { id: "lain", name: "Lain" },
  ] as ProductProfile[];
  const folders = mergeFolders(products, stats);
  assert.deepEqual(folders.map((f) => [f.key, Boolean(f.stats)]), [["urus-absenku", true], ["lain", false], ["other:urus-notaku", true]]);
});
