// Pemanggil API dari browser: selalu lewat server web sendiri (same-origin, cookie sesi).
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly data: Record<string, unknown>) {
    super(message);
  }
}

export async function api<T>(path: string, body?: unknown, timeoutMs = 50_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ApiError("Server tidak terjangkau. Coba lagi.", 0, {});
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  // Sesi habis: kembali ke halaman masuk.
  if (res.status === 401 && !path.startsWith("/api/auth/")) window.location.reload();
  if (!res.ok) throw new ApiError(String(data.error || `HTTP ${res.status}`), res.status, data);
  return data as T;
}
