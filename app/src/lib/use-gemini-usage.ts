"use client";

// Ambil catatan pemakaian Gemini selama tampilan aktif. Angka terakhir tetap tampil saat pembaruan gagal.
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { GeminiUsage } from "@/lib/gemini-cost";

const POLL_MS = 20_000;

export function useGeminiUsage(enabled: boolean, refreshKey = 0) {
  const [usage, setUsage] = useState<GeminiUsage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let latest = 0;
    const load = async () => {
      if (document.hidden) return;
      const id = ++latest;
      try {
        const next = await api<GeminiUsage>("/api/data/gemini-usage");
        if (!active || id !== latest) return;
        if (!next.tokens || !next.byKind) throw new Error("jawaban tidak dikenal");
        setUsage(next);
        setFailed(false);
      } catch {
        if (active && id === latest) setFailed(true);
      }
    };
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    const onVisible = () => void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, refreshKey]);

  return { usage, failed };
}
