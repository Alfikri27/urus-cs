// /api/auth/login, /api/auth/refresh, dan /api/auth/logout.
import {
  checkCredentials,
  createSessionToken,
  isAuthConfigured,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
} from "@/lib/server/auth";
import { isSameOrigin, json, requireOwner } from "@/lib/server/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Rem sederhana per instance server terhadap tebak kata sandi.
const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000;

function cookie(value: string, maxAge: number) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  // Lax, bukan Strict: Strict tidak mengirim cookie saat web dibuka lewat link dari WhatsApp/aplikasi lain,
  // sehingga pemilik yang masih masuk melihat halaman login. POST lintas situs tetap ditolak.
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function POST(req: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (!isSameOrigin(req)) return json({ ok: false, error: "Permintaan lintas situs ditolak." }, 403);

  if (action === "logout") return json({ ok: true }, 200, { "Set-Cookie": cookie("", 0) });
  if (action === "refresh") {
    return requireOwner(req) || json({ ok: true }, 200, { "Set-Cookie": cookie(createSessionToken(), SESSION_MAX_AGE_S) });
  }
  if (action !== "login") return json({ ok: false, error: "Tidak ditemukan." }, 404);

  if (!isAuthConfigured()) {
    return json({ ok: false, error: "Login pemilik belum dikonfigurasi di server." }, 503);
  }

  // Di Workers, awal x-forwarded-for bisa dipalsukan klien; cf-connecting-ip diisi Cloudflare.
  const edgeIp = globalThis.navigator?.userAgent === "Cloudflare-Workers" ? req.headers.get("cf-connecting-ip") : null;
  const ip = (edgeIp || req.headers.get("x-forwarded-for") || "lokal").split(",")[0].trim();
  const now = Date.now();
  const entry = attempts.get(ip);
  const current = entry && entry.resetAt > now ? entry : { count: 0, resetAt: now + WINDOW_MS };
  if (current.count >= MAX_ATTEMPTS) {
    return json({ ok: false, error: "Terlalu banyak percobaan. Coba lagi beberapa menit lagi." }, 429);
  }

  const body = (await req.json().catch(() => ({}))) as { email?: unknown; password?: unknown };
  if (!checkCredentials(body.email, body.password)) {
    if (attempts.size > 1000) attempts.clear();
    attempts.set(ip, { ...current, count: current.count + 1 });
    return json({ ok: false, error: "Email atau kata sandi salah." }, 401);
  }

  attempts.delete(ip);
  return json({ ok: true }, 200, { "Set-Cookie": cookie(createSessionToken(), SESSION_MAX_AGE_S) });
}
