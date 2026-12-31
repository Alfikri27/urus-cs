"use client";

// Chip status AI (Gemini dan DeepSeek) di header. Ketuk untuk membuka detail lengkap di atas halaman.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { billingChipLabel, billingStatus } from "@/lib/gemini-cost";
import { useGeminiUsage } from "@/lib/use-gemini-usage";
import { deepSeekChipLabel } from "@/lib/deepseek-balance";
import { useDeepSeekBalance } from "@/lib/use-deepseek-balance";
import GeminiUsagePanel from "./GeminiUsagePanel";
import DeepSeekPanel from "./DeepSeekPanel";

export default function GeminiStatusChip({ refreshKey = 0 }: { refreshKey?: number }) {
  const [open, setOpen] = useState(false);
  const [savedTick, setSavedTick] = useState(0);
  const { usage, failed } = useGeminiUsage(true, refreshKey + savedTick);
  const deepSeek = useDeepSeekBalance(refreshKey);
  const chipRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const chip = chipRef.current;
    closeRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      // Selama konfirmasi ubah status terbuka, Escape hanya milik konfirmasi itu.
      if (e.key !== "Escape" || dialogRef.current?.querySelector('[data-testid="confirm-modal"]')) return;
      setOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      chip?.focus();
    };
  }, [open]);

  const status = usage ? billingStatus(usage) : null;
  const tone = usage?.prepaid
    ? "bg-amber-100 text-amber-950"
    : status === "free"
      ? "bg-[#dcfce7] text-[#166534]"
      : status === "paid"
        ? "bg-amber-100 text-amber-950"
        : "bg-cream-200 text-cocoa-800";

  return (
    <>
      <button
        ref={chipRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="gemini-chip"
        className={`min-h-9 min-w-0 rounded-xl px-2 py-1 text-left text-[10px] font-semibold leading-[13px] ${tone}`}
      >
        <span className="block break-words">{billingChipLabel(usage, failed)}</span>
        <span className="block break-words">{deepSeekChipLabel(deepSeek.balance, deepSeek.failed)}</span>
      </button>

      {open &&
        createPortal(
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Pemakaian API AI"
            data-testid="gemini-sheet"
            className="fixed inset-0 z-[45] flex items-end justify-center bg-cocoa-900/55 sm:items-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div className="flex max-h-[85dvh] w-full max-w-md flex-col gap-2 rounded-t-2xl bg-cream-50 p-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] shadow-2xl sm:rounded-2xl sm:pb-3">
              <div className="flex shrink-0 justify-end">
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  data-testid="gemini-sheet-close"
                  className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-cocoa-800 hover:bg-cream-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  Tutup
                </button>
              </div>
              <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
                <GeminiUsagePanel
                  variant="card"
                  allowBillingChange
                  refreshKey={refreshKey}
                  onBillingSaved={() => setSavedTick((n) => n + 1)}
                />
                <DeepSeekPanel balance={deepSeek.balance} failed={deepSeek.failed} usage={usage?.deepseek ?? null} />
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
