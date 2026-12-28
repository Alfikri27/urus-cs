"use client";

// Kartu Beranda: pemakaian API Gemini. Tampilan sama dengan panel chat, termasuk ubah status pemilik.
import GeminiUsagePanel from "./GeminiUsagePanel";

export default function GeminiCostCard() {
  return <GeminiUsagePanel variant="card" allowBillingChange />;
}
