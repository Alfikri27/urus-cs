// Pemakaian token chat Gemini web, dikirim ke bridge (perhitungan biaya ada di bridge: gemini-usage.mjs).
import { bridgeFetch } from "./bridge";

export interface UsageRecord {
  id: string;
  kind: "web-chat";
  model: string;
  at: string;
  promptTokenCount: number;
  candidatesTokenCount: number;
  thoughtsTokenCount: number;
  cachedContentTokenCount: number;
  totalTokenCount: number;
}

export type OnUsage = (record: UsageRecord) => void;

// Format usage OpenAI/DeepSeek dipetakan ke nama field Gemini.
function fromOpenAi(usage: unknown): Record<string, unknown> | undefined {
  const u = usage as
    | (Record<string, unknown> & {
        prompt_tokens_details?: { cached_tokens?: unknown };
        completion_tokens_details?: { reasoning_tokens?: unknown };
      })
    | undefined;
  if (!u || !Number.isInteger(u.prompt_tokens)) return undefined;
  const cached = u.prompt_cache_hit_tokens ?? u.prompt_tokens_details?.cached_tokens ?? u.cached_tokens;
  return {
    promptTokenCount: u.prompt_tokens,
    candidatesTokenCount: u.completion_tokens,
    thoughtsTokenCount: u.completion_tokens_details?.reasoning_tokens ?? u.reasoning_tokens,
    cachedContentTokenCount: Number.isInteger(cached) ? Math.min(cached as number, u.prompt_tokens as number) : 0,
    totalTokenCount: u.total_tokens,
  };
}

/** Angka asli dari respons Gemini atau DeepSeek. Tanpa data pemakaian tidak ada yang dicatat. */
export function usageRecord(response: unknown, model: string): UsageRecord | null {
  const r = response as { usageMetadata?: Record<string, unknown>; usage?: unknown } | null;
  const u = r?.usageMetadata ?? fromOpenAi(r?.usage);
  if (!u || !Number.isInteger(u.promptTokenCount)) return null;
  // Gemini tidak mengirim field bernilai 0.
  const count = (key: string) => (Number.isInteger(u[key]) ? (u[key] as number) : 0);
  return {
    id: crypto.randomUUID(),
    kind: "web-chat",
    model,
    at: new Date().toISOString(),
    promptTokenCount: count("promptTokenCount"),
    candidatesTokenCount: count("candidatesTokenCount"),
    thoughtsTokenCount: count("thoughtsTokenCount"),
    cachedContentTokenCount: count("cachedContentTokenCount"),
    totalTokenCount: count("totalTokenCount"),
  };
}

/** Tidak pernah melempar: chat pemilik tidak boleh gagal hanya karena pencatatan. */
export async function sendUsage(record: UsageRecord, send: typeof bridgeFetch = bridgeFetch): Promise<void> {
  const body = JSON.stringify({ records: [record] });
  // Dua kali coba; id yang sama tidak dihitung dobel oleh bridge.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await send("/api/dashboard/gemini-usage", { method: "POST", body }, 2500);
      if (res.status === 200) return;
    } catch {
      // coba sekali lagi
    }
  }
  console.warn("Pemakaian Gemini web-chat tidak tercatat: bridge tidak menerima.");
}
