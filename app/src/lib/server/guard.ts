// Penjaga route handler: wajib sesi pemilik + tolak permintaan ubah data lintas situs.
import { SESSION_COOKIE, verifySessionToken } from "./auth";

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

export function readCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.get("cookie") || "").split(";")) {
    const eq = part.indexOf("=");
    if (eq !== -1 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // klien non-browser; cookie SameSite=Lax tidak ikut pada POST lintas situs
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  try {
    return new URL(origin).host === (host || new URL(req.url).host);
  } catch {
    return false;
  }
}

/** Mengembalikan Response penolakan, atau null bila boleh lanjut. */
export function requireOwner(req: Request): Response | null {
  if (!verifySessionToken(readCookie(req, SESSION_COOKIE))) {
    return json({ ok: false, error: "Sesi tidak ada atau sudah berakhir. Silakan masuk lagi." }, 401);
  }
  if (req.method !== "GET" && req.method !== "HEAD" && !isSameOrigin(req)) {
    return json({ ok: false, error: "Permintaan lintas situs ditolak." }, 403);
  }
  return null;
}
