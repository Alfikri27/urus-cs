"use client";

// Ambil saldo DeepSeek. Server menyimpan cache, jadi pengecekan ulang tidak selalu memanggil DeepSeek.
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { DeepSeekBalance } from "@/lib/deepseek-balance";

const POLL_MS = 60_000;

export function useDeepSeekBalance(refreshKey = 0) {
  const [balance, setBalance] = useState<DeepSeekBalance | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let latest = 0;
    const load = async () => {
      if (document.hidden) return;
      const id = ++latest;
      try {
        const next = await api<DeepSeekBalance>("/api/data/deepseek-balance");
        if (!active || id !== latest) return;
        if (!["ok", "not_connected", "error"].includes(next.status)) throw new Error("jawaban tidak dikenal");
        setBalance(next);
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
  }, [refreshKey]);

  return { balance, failed };
}
