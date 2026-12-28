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

/** Angka asli dari respons Gemini. Tanpa usageMetadata tidak ada yang dicatat. */
export function usageRecord(response: unknown, model: string): UsageRecord | null {
  const u = (response as { usageMetadata?: Record<string, unknown> } | null)?.usageMetadata;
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
