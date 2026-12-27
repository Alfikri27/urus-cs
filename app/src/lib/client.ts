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

/** Seperti api(), tetapi membaca tahapan yang dikirim server sebagai baris JSON. */
export async function apiStream<T>(path: string, body: object, onStage: (stage: string) => void, timeoutMs = 75_000): Promise<T> {
  let final: { status: number; data: Record<string, unknown> } | null = null;
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, stream: true }),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split("\n");
        buffer = done ? "" : lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const item = JSON.parse(line);
          if (item.stage) onStage(item.stage);
          else final = item;
        }
        if (done) break;
      }
    }
  } catch {
    throw new ApiError("Server tidak terjangkau. Coba lagi.", 0, {});
  }
  if (!res.ok) {
    if (res.status === 401) window.location.reload();
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new ApiError(String(data.error || `HTTP ${res.status}`), res.status, data);
  }
  if (!final) throw new ApiError("Jawaban server terputus. Coba lagi.", 0, {});
  if (final.status >= 400) throw new ApiError(String(final.data.error || `HTTP ${final.status}`), final.status, final.data);
  return final.data as T;
}
