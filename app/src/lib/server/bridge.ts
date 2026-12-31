// Akses server-side ke bridge CS Airin (VPS atau CPU Box, lewat tunnel). Token tidak pernah sampai ke browser.
import { MEDIA_ROUTE } from "../chat-media";

export const DEFAULT_BRIDGE_URL = "https://wa-cs-9m4x.sabaksentral.com";

export class BridgeUnavailable extends Error {}

export function bridgeBaseUrl(): string {
  return (process.env.WA_CS_BRIDGE_URL || DEFAULT_BRIDGE_URL).trim().replace(/\/+$/, "");
}

export async function bridgeFetch(
  path: string,
  init: { method?: string; body?: string } = {},
  timeoutMs = 20_000
): Promise<{ status: number; data: Record<string, unknown> }> {
  const token = process.env.WA_CS_BRIDGE_TOKEN;
  if (!token) throw new BridgeUnavailable("WA_CS_BRIDGE_TOKEN belum diisi di server web.");
  const base = bridgeBaseUrl();
  if (!base.startsWith("https://") && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) {
    throw new BridgeUnavailable("WA_CS_BRIDGE_URL harus https.");
  }

  let status: number;
  let data: Record<string, unknown>;
  try {
    const res = await fetch(`${base}${path}`, {
      method: init.method || "GET",
      body: init.body,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      cache: "no-store",
      // workerd tidak mendukung redirect "error"; pengalihan ditolak di bawah.
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status >= 300 && res.status < 400) throw new Error("redirect ditolak");
    status = res.status;
    data = await res.json();
  } catch {
    throw new BridgeUnavailable("Bridge CS Airin tidak terjangkau (server atau tunnel mati).");
  }
  if (status === 401) throw new BridgeUnavailable("Token bridge CS Airin ditolak.");
  if (status === 404 && data.error === "not found") {
    throw new BridgeUnavailable("Bridge CS Airin belum memuat endpoint dashboard (perlu restart bridge).");
  }
  return { status, data };
}

// Hanya yang dipakai dashboard. Bridge juga punya endpoint kirim WA bebas (/api/send); jangan pernah diteruskan
// dari sini. tickets/<id>/send dan chats/<id>/send hanya membalas tiket/chat yang ada; penerimanya ditentukan bridge.
const ALLOWED: Array<[string, RegExp]> = [
  ["GET", /^(products|tickets|settings)$/],
  ["GET", /^wa-connect$/],
  ["GET", /^gemini-usage$/],
  ["POST", /^gemini-billing$/],
  ["POST", /^wa-connect\/(refresh|pair)$/],
  ["GET", /^chats(\/[a-f0-9]{24})?$/],
  ["GET", /^tickets\/[A-Za-z0-9_-]+\/chat$/],
  ["GET", MEDIA_ROUTE],
  ["POST", /^chats\/[a-f0-9]{24}\/send$/],
  ["POST", /^tickets\/[A-Za-z0-9_-]+\/(reply|dismiss|send)$/],
  ["POST", /^settings$/],
  ["POST", /^chats\/[a-f0-9]{24}\/(archive|unarchive|read)$/],
  ["POST", /^categories(\/[A-Za-z0-9_-]+\/(rename|delete))?$/],
  ["POST", /^folders(\/[A-Za-z0-9_-]+\/(rename|delete|archive|restore|move|materials(\/[A-Za-z0-9_-]+\/(edit|delete))?))?$/],
];

export function isAllowedProxy(method: string, path: string): boolean {
  return ALLOWED.some(([m, re]) => m === method && re.test(path));
}
