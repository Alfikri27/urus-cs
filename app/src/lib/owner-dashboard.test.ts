import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeFolders, type CsStats } from "./folders";
import { splitReferences } from "./references";
import { checkCredentials, createSessionToken, verifySessionToken } from "./server/auth";
import { MAX_IMAGE_BYTES, parseImages } from "./server/images";
import { requireOwner } from "./server/guard";
import { htmlToText, readSource } from "./server/read-source";
import { assertSafeUrl, isBlockedIp, safeFetch, type RawResponse, type Transport } from "./server/safe-fetch";
import { extractLinks, parseTeachJson, teach } from "./server/teach";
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
  assert.equal(isAllowedProxy("POST", "tickets/t-1/send"), true);
  assert.equal(isAllowedProxy("GET", "tickets/t-1/send"), false);
  assert.equal(isAllowedProxy("POST", "tickets/t-1/send/x"), false);
  const chat = "a".repeat(24);
  assert.equal(isAllowedProxy("GET", "chats"), true);
  assert.equal(isAllowedProxy("GET", `chats/${chat}`), true);
  assert.equal(isAllowedProxy("POST", `chats/${chat}/send`), true);
  assert.equal(isAllowedProxy("POST", `chats/${chat}/read`), true);
  assert.equal(isAllowedProxy("GET", "tickets/t-1/chat"), true);
  assert.equal(isAllowedProxy("GET", "chats/628111000111@c.us"), false);
  assert.equal(isAllowedProxy("POST", "chats/628111000111/send"), false);
  assert.equal(isAllowedProxy("GET", "chats-summary"), false);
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

// ---------- chat ajar: ringkasan wajib, alasan link, repo pemilik ----------
const gemini = (...answers: Array<object | null>) => {
  const bodies: string[] = [];
  const impl = (async (_url: string, init: { body: string }) => {
    bodies.push(init.body);
    const next = answers.length > 1 ? answers.shift() : answers[0];
    if (!next) return new Response("{}", { status: 503 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(next) }] } }] }));
  }) as unknown as typeof fetch;
  return { impl, bodies };
};
const notaku = {
  ok: true as const,
  url: "https://contoh.com/urusnotaku",
  title: "Urus Notaku: nota manual jadi Excel",
  text: "Foto nota tulis tangan, isinya terbaca.\nSekali bayar Rp79.000 untuk 2 perangkat.\nCoba 10 nota gratis sebelum membayar.",
  partial: false,
  note: "",
};
const teachInput = { message: `${notaku.url} Pelajari`, history: [], products: [{ id: "a", name: "Urus Absenku" }], sources: [notaku], draft: null };
const claim = { reply: "Baik, saya sudah mempelajari informasi tentang Urus Notaku.", action: "answer" };

test("jawaban tanpa ringkasan diminta ulang dengan instruksi tegas", async () => {
  const g = gemini(claim, { reply: "Ini drafnya", action: "draft", title: "Urus Notaku", summary: "- Foto nota jadi Excel\n- Sekali bayar Rp79.000 untuk 2 perangkat\n- Coba 10 nota gratis", productId: null });
  const out = await teach(teachInput, "Pelajari", "k", g.impl);
  assert.equal(g.bodies.length, 2);
  assert.match(g.bodies[1], /WAJIB: ini bahan belajar/);
  assert.match(out?.draft?.summary || "", /Rp79\.000/);
  assert.equal(out?.draft?.newProductName, "Urus Notaku");
});

test("Gemini tetap tanpa ringkasan atau mati -> ringkasan dari teks sumber", async () => {
  for (const g of [gemini(claim), gemini(null)]) {
    const out = await teach(teachInput, "Pelajari", "k", g.impl);
    assert.match(out?.draft?.summary || "", /Rp79\.000/);
    assert.doesNotMatch(out?.reply || "", /sudah mempelajari/);
  }
});

test("tanpa bahan: tidak boleh mengklaim belajar atau tidak bisa membuka link", async () => {
  const input = { ...teachInput, message: "kenapa?", sources: [], linkLog: [{ url: "https://github.com/o/x", ok: false, detail: "Repo tidak ditemukan." }] };
  const g = gemini({ reply: "Maaf, saya tidak bisa mengakses tautan eksternal secara langsung.", action: "answer" });
  const out = await teach(input, "kenapa?", "k", g.impl);
  assert.match(out?.reply || "", /Repo tidak ditemukan/);
  assert.doesNotMatch(out?.reply || "", /tautan eksternal/);
  assert.match(g.bodies[0], /HASIL BACA LINK/);
  const learned = await teach({ ...input, linkLog: [] }, "halo", "k", gemini(claim).impl);
  assert.doesNotMatch(learned?.reply || "", /sudah mempelajari/);
});

test("repo pemilik dibaca lewat bridge; gagal dibedakan; tanpa bridge jalur publik", async () => {
  const noFetch = async () => {
    throw new Error("jalur publik tidak boleh dipakai");
  };
  const read = (data: Record<string, unknown>) => readSource("https://github.com/o/nota.git", noFetch, async () => data);
  const good = await read({ ok: true, private: true, repo: "o/nota", files: ["README.md"], text: "Nota. api_key=abcdef123456", partial: true });
  assert.ok(good.ok);
  assert.match(good.ok ? good.note : "", /privat milik Anda.*Batas ukuran/);
  assert.doesNotMatch(good.ok ? good.text : "", /abcdef123456/);
  const missing = await read({ ok: false, code: "not_found", error: "Repo o/nota tidak ditemukan.", suggestions: ["o/nota-redesign"] });
  assert.match(missing.ok ? "" : missing.reason, /tidak ditemukan.*belum saya baca.*o\/nota-redesign/);
  const denied = await read({ ok: false, code: "forbidden", error: "Repo o/nota tidak bisa diakses." });
  assert.match(denied.ok ? "" : denied.reason, /tidak bisa diakses/);

  const publicPage = async (url: string) => ({
    finalUrl: url, status: 200, contentType: "application/json", truncated: false,
    text: url.endsWith("/readme") ? "Isi README publik" : '{"private":false}',
  });
  for (const reader of [async () => ({ ok: false, code: "not_owned" }), async () => Promise.reject(new Error("mati"))]) {
    const result = await readSource("https://github.com/o/umum", publicPage, reader);
    assert.match(result.ok ? result.text : "", /README publik/);
  }
  const secret = await readSource("https://github.com/o/r/blob/main/.env", noFetch, async () => ({ ok: true, text: "X" }));
  assert.equal(secret.ok, false);
});

// ---------- sesi 1 jam, gambar, dan proxy kelola ----------
test("sesi berlaku 1 jam, diperpanjang lewat refresh, cookie Lax", async () => {
  const before = { ...process.env };
  Object.assign(process.env, env);
  try {
    const token = createSessionToken(env, 1000);
    assert.equal(verifySessionToken(token, env, 1000 + 3_599_000), true);
    assert.equal(verifySessionToken(token, env, 1000 + 3_601_000), false);
    // Token lama 7 hari tidak diterima lagi.
    assert.equal(verifySessionToken(createSessionToken(env, 1000 + 6 * 86_400_000), env, 1000), false);

    const { POST } = await import("../app/api/auth/[action]/route");
    const refresh = (cookie: string) =>
      POST(new Request("https://uruscs.online/api/auth/refresh", { method: "POST", headers: { cookie } }), {
        params: Promise.resolve({ action: "refresh" }),
      });
    assert.equal((await refresh("")).status, 401);
    const res = await refresh(`urus_cs_session=${createSessionToken()}`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("set-cookie") || "", /HttpOnly; SameSite=Lax; Max-Age=3600/);
  } finally {
    process.env = before;
  }
});

test("gambar: hanya JPG/PNG/WebP asli, maksimal 3, ukuran dibatasi", () => {
  const jpg = { mimeType: "image/jpeg", data: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]).toString("base64") };
  assert.equal(parseImages(undefined)?.length, 0);
  assert.equal(parseImages([jpg])?.length, 1);
  assert.equal(parseImages([jpg, jpg, jpg, jpg]), null);
  assert.equal(parseImages([{ ...jpg, mimeType: "image/svg+xml" }]), null);
  assert.equal(parseImages([{ ...jpg, mimeType: "image/png" }]), null);
  assert.equal(parseImages([{ ...jpg, data: "bukan base64!" }]), null);
  const huge = Buffer.alloc(MAX_IMAGE_BYTES + 1, 0xff);
  huge[1] = 0xd8;
  assert.equal(parseImages([{ mimeType: "image/jpeg", data: huge.toString("base64") }]), null);
});

test("tangkapan layar: gambar sampai ke Gemini, data pribadi disaring, folder cocok dipilih", async () => {
  const g = gemini({
    reply: "Ini draf dari tangkapan layar (0812-3456-7890).",
    action: "draft",
    title: "Urus Notaku iPhone",
    summary: "- Pelanggan +62 812 3456 7890 (a@b.id) bertanya apakah Urus Notaku mendukung iPhone\n- Dijawab dengan link https://urus-notaku.pages.dev\n- Harga Rp139.000, wa.me/6281234567890",
    productId: null,
  });
  const image = { mimeType: "image/jpeg" as const, data: "/9j/4A==" };
  const out = await teach(
    { message: "", history: [], products: [{ id: "n", name: "Urus Notaku" }], sources: [], draft: null, images: [image] },
    "",
    "k",
    g.impl
  );
  assert.match(g.bodies[0], /"inlineData":\{"mimeType":"image\/jpeg"/);
  assert.equal(out?.draft?.productId, "n");
  assert.match(out?.draft?.summary || "", /urus-notaku\.pages\.dev/);
  assert.match(out?.draft?.summary || "", /Rp139\.000/);
  assert.doesNotMatch(JSON.stringify(out), /812[\s-]?3456|a@b\.id/);
});

test("tangkapan layar yang tidak terbaca tidak dikarang jadi ringkasan", async () => {
  const input = { message: "", history: [], products: [], sources: [], draft: null, images: [{ mimeType: "image/jpeg" as const, data: "/9j/4A==" }] };
  assert.equal(await teach(input, "", "k", gemini(null).impl), null);
  const out = await teach(input, "", "k", gemini({ reply: "Gambarnya tidak memuat info produk.", action: "answer" }).impl);
  assert.equal(out?.draft, null);
});

test("proxy: kelola folder dan pengaturan diteruskan, yang lain tidak", () => {
  for (const path of ["settings", "folders", "folders/a-1/rename", "folders/a/delete", "folders/a/materials", "folders/a/materials/ref_1/edit", "folders/a/materials/blok-1/delete"]) {
    assert.equal(isAllowedProxy("POST", path), true, path);
  }
  for (const path of ["settings/gemini-key", "folders/a", "folders/a/materials/1", "folders/../delete", "folders/a/rename/x"]) {
    assert.equal(isAllowedProxy("POST", path), false, path);
  }
  assert.equal(isAllowedProxy("DELETE", "folders/a/delete"), false);
});
