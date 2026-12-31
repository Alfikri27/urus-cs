// Bentuk ringkasan /api/data/gemini-usage dan format angkanya. Biaya kecil tidak boleh tampil sebagai nol.
export interface UsageSum {
  calls: number;
  tokens: { prompt: number; cached: number; candidates: number; thoughts: number; total: number };
  costUsd: number;
  costIdr: number;
  unknownPriceCalls: number;
  equivalentUsd?: number;
  equivalentIdr?: number;
}

export type GeminiBillingStatus = "free" | "paid" | "unverified";

export interface GeminiPrice {
  input: number;
  output: number;
  cache?: number;
}

export interface GeminiPriceChange {
  at: string;
  model: string;
  oldInput: number;
  oldOutput: number;
  newInput: number;
  newOutput: number;
  oldCache?: number;
  newCache?: number;
}

type TokenSum = { calls: number; tokens: UsageSum["tokens"] };

export interface GeminiUsageSummary extends UsageSum {
  ok: boolean;
  startedAt: string | null;
  updatedAt: string | null;
  byKind: Array<UsageSum & { kind: "wa-reply" | "qa-script" | "web-chat" }>;
  byModel?: Array<UsageSum & { model: string; priceKnown: boolean }>;
  today?: UsageSum & {
    day: string;
    byKind: Array<UsageSum & { kind: "wa-reply" | "qa-script" | "web-chat" }>;
    byModel?: Array<UsageSum & { model: string; priceKnown: boolean }>;
  };
  billing?: {
    status: GeminiBillingStatus;
    label: string;
    setByOwner: boolean;
    updatedAt: string | null;
    verifiedAt: string | null;
    verificationNote: string;
  };
  pricing: {
    usdIdr: number;
    checked: string;
    sourceUrl?: string;
    fetchedAt?: string | null;
    lastAttemptAt?: string | null;
    lastError?: string | null;
    models?: Record<string, GeminiPrice>;
    changes?: GeminiPriceChange[];
    missingOnPage?: string[];
  };
  prepaid?: {
    budgetIdr: number;
    account: string;
    since: string;
    usdIdr: number;
    calls: number;
    tokens: UsageSum["tokens"];
    usedUsd: number;
    usedIdr: number;
    unknownPriceCalls: number;
    usageUrl: string;
    pricingUrl: string;
  };
  deepseek?: TokenSum & {
    byKind: Array<TokenSum & { kind: string }>;
    byModel: Array<TokenSum & { model: string }>;
    today?: TokenSum & { day: string };
  };
}

export type GeminiUsage = GeminiUsageSummary;

export const KIND_LABELS = { "wa-reply": "Balasan WhatsApp", "qa-script": "Skrip Q&A", "web-chat": "Chat Gemini web" } as const;

export const BILLING_CHOICES: Array<{ status: GeminiBillingStatus; label: string }> = [
  { status: "free", label: "Gratis" },
  { status: "paid", label: "Berbayar" },
  { status: "unverified", label: "Belum diverifikasi" },
];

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

/** Rupiah tanpa desimal; dibulatkan ke atas agar biaya kecil tidak tampil Rp0. */
export const formatIdrWhole = (value: number) => (value > 0 ? `Rp${number(Math.ceil(value), 0)}` : "Rp0");

/** Perkiraan terpakai prabayar; bila tidak satu pun panggilan punya harga, angkanya belum diketahui. */
export const prepaidSpend = (prepaid: NonNullable<GeminiUsageSummary["prepaid"]>) =>
  prepaid.calls > 0 && prepaid.unknownPriceCalls >= prepaid.calls ? "belum diketahui" : `≈ ${formatIdrWhole(prepaid.usedIdr)}`;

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

export function billingLabel(status: GeminiBillingStatus | undefined): string {
  if (status === "paid") return "API Gemini: berbayar";
  if (status === "unverified") return "API Gemini: belum diverifikasi";
  return "API Gemini: gratis";
}

export function billingStatus(usage: GeminiUsage | null): GeminiBillingStatus {
  const status = usage?.billing?.status;
  if (status === "paid" || status === "unverified" || status === "free") return status;
  return "free";
}

/** Label ringkas untuk header HP. Sebelum data diterima, jangan menebak gratis. */
export function billingChipLabel(usage: GeminiUsage | null, failed = false): string {
  if (!usage) return failed ? "Gemini: gangguan" : "Gemini: memuat";
  if (usage.prepaid) return `Gemini: prabayar ${formatIdrWhole(usage.prepaid.budgetIdr)}, terpakai ${prepaidSpend(usage.prepaid)}`;
  const status = billingStatus(usage);
  if (status === "paid") return "Gemini: berbayar";
  if (status === "unverified") return "Gemini: belum cek";
  return "Gemini: gratis";
}

export function equivalentIdr(sum: UsageSum): number {
  return typeof sum.equivalentIdr === "number" ? sum.equivalentIdr : sum.costIdr;
}

export function actualCostIdr(usage: GeminiUsage): number {
  return billingStatus(usage) === "free" ? 0 : usage.costIdr;
}
