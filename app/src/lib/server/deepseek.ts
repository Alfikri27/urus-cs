// Saldo akun DeepSeek. Key hanya dibaca di server; tidak pernah dikirim ke browser atau ditulis ke log.
import type { DeepSeekAmount, DeepSeekBalance } from "../deepseek-balance";

const BALANCE_URL = "https://api.deepseek.com/user/balance";
export const BALANCE_CACHE_MS = 5 * 60_000;

type Ok = Extract<DeepSeekBalance, { status: "ok" }>;

/** Cache di memori per instance server; hanya jawaban berhasil yang disimpan. */
export function balanceReader(fetchImpl: typeof fetch = fetch, now: () => number = Date.now) {
  let cached: { key: string; until: number; value: Ok } | null = null;

  return async function read(apiKey: string | undefined): Promise<DeepSeekBalance> {
    const key = (apiKey || "").trim();
    if (!key) return { status: "not_connected" };
    if (cached && cached.key === key && now() < cached.until) return cached.value;
    try {
      const res = await fetchImpl(BALANCE_URL, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        cache: "no-store",
        // Pengalihan tidak diikuti agar key tidak terkirim ke alamat lain.
        redirect: "manual",
        signal: AbortSignal.timeout(6000),
      });
      if (res.status !== 200) return { status: "error" };
      const value = parseBalance(await res.json(), new Date(now()).toISOString());
      if (!value) return { status: "error" };
      cached = { key, until: now() + BALANCE_CACHE_MS, value };
      return value;
    } catch {
      return { status: "error" };
    }
  };
}

/** Hanya field yang dikenal yang diteruskan. */
function parseBalance(data: unknown, fetchedAt: string): Ok | null {
  const d = data as { is_available?: unknown; balance_infos?: unknown } | null;
  if (!d || typeof d.is_available !== "boolean" || !Array.isArray(d.balance_infos)) return null;
  const balances: DeepSeekAmount[] = [];
  for (const item of d.balance_infos as Array<Record<string, unknown> | null>) {
    const currency = item?.currency;
    const total = item?.total_balance;
    if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) return null;
    if (typeof total !== "string" || !/^-?\d+(\.\d+)?$/.test(total)) return null;
    balances.push({ currency, total });
  }
  return { status: "ok", available: d.is_available, balances, fetchedAt };
}

export const readDeepSeekBalance = balanceReader();
