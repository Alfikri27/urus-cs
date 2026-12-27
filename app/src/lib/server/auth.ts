// Sesi pemilik: cookie httpOnly bertanda tangan HMAC. Kredensial hanya dari env.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "urus_cs_session";
// Jendela geser: sesi berakhir setelah 1 jam tidak dipakai; pemakaian memperpanjangnya (/api/auth/refresh).
export const SESSION_MAX_AGE_S = 60 * 60;
const MIN_SECRET = 16;

type Env = Record<string, string | undefined>;

function config(env: Env) {
  const email = String(env.URUS_CS_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(env.URUS_CS_ADMIN_PASSWORD || "");
  const secret = String(env.URUS_CS_SESSION_SECRET || "");
  if (!email || !password || secret.length < MIN_SECRET) return null;
  return { email, password, secret };
}

export function isAuthConfigured(env: Env = process.env): boolean {
  return config(env) !== null;
}

const digest = (value: string) => createHash("sha256").update(value).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export function checkCredentials(email: unknown, password: unknown, env: Env = process.env): boolean {
  const c = config(env);
  if (!c || typeof email !== "string" || typeof password !== "string") return false;
  const emailOk = same(email.trim().toLowerCase(), c.email);
  const passwordOk = same(password, c.password);
  return emailOk && passwordOk;
}

// Kata sandi ikut jadi kunci agar sesi lama gugur saat kata sandi diganti.
function sign(payload: string, c: { password: string; secret: string }): string {
  return createHmac("sha256", `${c.secret}\n${c.password}`).update(payload).digest("base64url");
}

export function createSessionToken(env: Env = process.env, now = Date.now()): string {
  const c = config(env);
  if (!c) throw new Error("Login pemilik belum dikonfigurasi.");
  const payload = Buffer.from(
    JSON.stringify({ sub: c.email, exp: now + SESSION_MAX_AGE_S * 1000 })
  ).toString("base64url");
  return `${payload}.${sign(payload, c)}`;
}

export function verifySessionToken(token: unknown, env: Env = process.env, now = Date.now()): boolean {
  const c = config(env);
  if (!c || typeof token !== "string") return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return false;
  if (!same(signature, sign(payload, c))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    // Batas atas menggugurkan token lama yang berlaku lebih panjang dari jendela sekarang.
    return data.sub === c.email && typeof data.exp === "number" && data.exp > now && data.exp <= now + (SESSION_MAX_AGE_S + 60) * 1000;
  } catch {
    return false;
  }
}
