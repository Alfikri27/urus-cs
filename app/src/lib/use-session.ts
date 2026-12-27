"use client";

import { useEffect } from "react";

const EVERY_MS = 60_000;

/** Memperpanjang sesi 1 jam hanya saat pemilik benar-benar memakai halaman; polling latar tidak dihitung. */
export function useKeepSession() {
  useEffect(() => {
    let last = 0;
    let used = false;
    const refresh = () => {
      last = Date.now();
      used = false;
      void fetch("/api/auth/refresh", { method: "POST", keepalive: true, cache: "no-store" })
        .then((res) => {
          if (res.status === 401) window.location.reload();
        })
        .catch(() => {});
    };
    const onUse = () => {
      used = true;
      if (Date.now() - last >= EVERY_MS) refresh();
    };
    // Saat ditinggalkan, hitungan 1 jam dimulai dari pemakaian terakhir.
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
      else if (used) refresh();
    };
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, onUse, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", onVisibility);
    refresh();
    return () => {
      events.forEach((e) => window.removeEventListener(e, onUse, { capture: true }));
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
}
