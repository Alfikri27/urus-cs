// Bentuk ringkasan /api/data/gemini-usage dan format angkanya. Biaya kecil tidak boleh tampil sebagai nol.
export interface UsageSum {
  calls: number;
  tokens: { prompt: number; cached: number; candidates: number; thoughts: number; total: number };
  costUsd: number;
  costIdr: number;
  unknownPriceCalls: number;
}

export interface GeminiUsage extends UsageSum {
  ok: boolean;
  startedAt: string | null;
  updatedAt: string | null;
  byKind: Array<UsageSum & { kind: "wa-reply" | "qa-script" | "web-chat" }>;
  pricing: { usdIdr: number; checked: string };
}

export const KIND_LABELS = { "wa-reply": "Balasan WhatsApp", "qa-script": "Skrip Q&A", "web-chat": "Chat Gemini web" } as const;

const number = (value: number, digits: number) =>
  new Intl.NumberFormat("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

export function formatIdr(value: number): string {
  if (!(value > 0)) return "Rp0";
  if (value < 0.01) return "< Rp0,01";
  return `Rp${number(value, value < 100 ? 2 : 0)}`;
}

export function formatUsd(value: number): string {
  if (!(value > 0)) return "$0";
  if (value < 0.0001) return "< $0,0001";
  return `$${number(value, value < 1 ? 4 : 2)}`;
}

/** Semua panggilan tanpa harga = biaya belum diketahui, bukan nol. */
export const costUnknown = (sum: UsageSum) => sum.calls > 0 && sum.unknownPriceCalls === sum.calls;

export const formatCount = (value: number) => number(value, 0);

export function formatSince(iso: string): string {
  const parts = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value || "";
  return `${part("day")} ${part("month")} ${part("hour")}:${part("minute")} WIB`;
}
