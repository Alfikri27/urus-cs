// Pengambil halaman web anti-SSRF. Tidak pernah mengirim cookie, token, atau kredensial ke tujuan.
import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";

export const MAX_BYTES = 1_500_000;
export const MAX_REDIRECTS = 3;
export const TIMEOUT_MS = 10_000;
const USER_AGENT = "UrusCS-ReferenceReader/1.0";

export class FetchRejected extends Error {}

const blocked4 = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // CGNAT, termasuk metadata sebagian cloud
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local & metadata
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
  ["168.63.129.16", 32], // layanan internal Azure
] as Array<[string, number]>) {
  blocked4.addSubnet(net, prefix, "ipv4");
}

// IPv6: hanya unicast global 2000::/3 yang boleh, kecuali rentang yang menyelipkan IPv4/dokumentasi.
const global6 = new BlockList();
global6.addSubnet("2000::", 3, "ipv6");
const blocked6 = new BlockList();
blocked6.addSubnet("2001::", 32, "ipv6"); // Teredo
blocked6.addSubnet("2001:db8::", 32, "ipv6");
blocked6.addSubnet("2002::", 16, "ipv6"); // 6to4

export function isBlockedIp(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return blocked4.check(address, "ipv4");
  if (family === 6) return !global6.check(address, "ipv6") || blocked6.check(address, "ipv6");
  return true;
}

const INTERNAL_SUFFIXES = [".localhost", ".local", ".internal", ".intranet", ".lan", ".home", ".corp", ".home.arpa", ".onion"];

export function assertSafeUrl(raw: string | URL, blockedHosts: string[] = []): URL {
  let url: URL;
  try {
    url = new URL(String(raw));
  } catch {
    throw new FetchRejected("Alamat link tidak valid.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchRejected("Hanya link http/https yang boleh dibaca.");
  }
  if (url.username || url.password) throw new FetchRejected("Link berisi kredensial ditolak.");
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new FetchRejected("Port selain 80/443 ditolak.");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  const internal = "Alamat internal/lokal tidak boleh dibaca.";
  if (blockedHosts.includes(host)) throw new FetchRejected(internal);
  if (isIP(host)) {
    if (isBlockedIp(host)) throw new FetchRejected(internal);
  } else if (!host.includes(".") || host === "localhost" || INTERNAL_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new FetchRejected(internal);
  }
  return url;
}

export type LookupImpl = (host: string) => Promise<Array<{ address: string; family: number }>>;

const realLookup: LookupImpl = (host) => dnsLookup(host, { all: true, verbatim: true });

async function resolveSafe(host: string, lookup: LookupImpl) {
  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookup(host);
  } catch {
    throw new FetchRejected("Nama domain tidak ditemukan.");
  }
  if (!addresses.length || addresses.some((a) => isBlockedIp(a.address))) {
    throw new FetchRejected("Domain mengarah ke alamat internal/lokal, ditolak.");
  }
  return addresses;
}

export interface RawResponse {
  status: number;
  headers: Record<string, string | undefined>;
  body: Buffer;
  truncated: boolean;
}

export type Transport = (
  url: URL,
  pinned: Array<{ address: string; family: number }>,
  accept: string,
  signal: AbortSignal
) => Promise<RawResponse>;

// Koneksi dipaku ke IP yang sudah diperiksa (menutup DNS rebinding).
const realTransport: Transport = (url, pinned, accept, signal) =>
  new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        agent: false,
        signal,
        headers: { "User-Agent": USER_AGENT, Accept: accept, "Accept-Encoding": "identity" },
        lookup: ((_host: string, options: { all?: boolean }, cb: (...args: unknown[]) => void) => {
          if (options?.all) cb(null, pinned);
          else cb(null, pinned[0].address, pinned[0].family);
        }) as never,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        let truncated = false;
        const done = () =>
          resolve({
            status: res.statusCode || 0,
            headers: res.headers as Record<string, string | undefined>,
            body: Buffer.concat(chunks),
            truncated,
          });
        res.on("data", (chunk: Buffer) => {
          if (truncated) return;
          const room = MAX_BYTES - size;
          chunks.push(chunk.length > room ? chunk.subarray(0, room) : chunk);
          size += Math.min(chunk.length, room);
          if (chunk.length >= room) {
            truncated = true;
            done();
            req.destroy();
          }
        });
        res.on("end", done);
        res.on("error", reject);
      }
    );
    req.on("error", reject);
    req.end();
  });

// Cloudflare Workers belum mendukung opsi `lookup`, jadi IP tidak bisa dipaku. IP tetap diperiksa
// sebelumnya, redirect diperiksa per hop, dan fetch dari edge tidak menjangkau jaringan privat.
export const workerTransport: Transport = async (url, _pinned, accept, signal) => {
  const res = await fetch(url, {
    redirect: "manual",
    signal,
    headers: { "User-Agent": USER_AGENT, Accept: accept, "Accept-Encoding": "identity" },
  });
  const headers: Record<string, string | undefined> = Object.fromEntries(res.headers);
  delete headers["content-encoding"]; // isi sudah diurai otomatis oleh fetch
  const chunks: Uint8Array[] = [];
  let size = 0;
  let truncated = false;
  const reader = res.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    const room = MAX_BYTES - size;
    chunks.push(value.length > room ? value.subarray(0, room) : value);
    size += Math.min(value.length, room);
    if (value.length >= room) {
      truncated = true;
      await reader.cancel();
      break;
    }
  }
  return { status: res.status, headers, body: Buffer.concat(chunks), truncated };
};

const isWorkers = globalThis.navigator?.userAgent === "Cloudflare-Workers";

function decode(res: RawResponse): Buffer {
  const encoding = (res.headers["content-encoding"] || "identity").toLowerCase();
  const limit = { maxOutputLength: MAX_BYTES * 2 };
  if (encoding === "identity") return res.body;
  if (encoding === "gzip") return gunzipSync(res.body, limit);
  if (encoding === "deflate") return inflateSync(res.body, limit);
  if (encoding === "br") return brotliDecompressSync(res.body, limit);
  throw new FetchRejected("Pengodean halaman tidak didukung.");
}

export interface SafeFetchResult {
  finalUrl: string;
  status: number;
  contentType: string;
  text: string;
  truncated: boolean;
}

export async function safeFetch(
  input: string,
  options: {
    accept?: string;
    blockedHosts?: string[];
    lookup?: LookupImpl;
    transport?: Transport;
    timeoutMs?: number;
  } = {}
): Promise<SafeFetchResult> {
  const lookup = options.lookup || realLookup;
  const transport = options.transport || (isWorkers ? workerTransport : realTransport);
  const accept = options.accept || "text/html,application/xhtml+xml,text/plain,text/markdown,application/json";
  const signal = AbortSignal.timeout(options.timeoutMs || TIMEOUT_MS);
  const aborted = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(new FetchRejected("Waktu baca habis (timeout).")), {
      once: true,
    });
  });
  aborted.catch(() => {});

  let url = assertSafeUrl(input, options.blockedHosts);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const pinned = isIP(host)
      ? [{ address: host, family: isIP(host) }]
      : await Promise.race([resolveSafe(host, lookup), aborted]);

    let res: RawResponse;
    try {
      res = await Promise.race([transport(url, pinned, accept, signal), aborted]);
    } catch (err) {
      if (err instanceof FetchRejected) throw err;
      throw new FetchRejected(signal.aborted ? "Waktu baca habis (timeout)." : "Situs tidak bisa dihubungi.");
    }

    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.location) {
      // Setiap tujuan redirect diperiksa ulang dari awal.
      url = assertSafeUrl(new URL(res.headers.location, url), options.blockedHosts);
      continue;
    }
    const contentType = (res.headers["content-type"] || "").toLowerCase();
    let text = "";
    try {
      text = decode(res).toString("utf8");
    } catch {
      throw new FetchRejected("Isi halaman tidak bisa diuraikan.");
    }
    return { finalUrl: url.toString(), status: res.status, contentType, text, truncated: res.truncated };
  }
  throw new FetchRejected("Terlalu banyak pengalihan (redirect).");
}
