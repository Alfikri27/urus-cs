"use client";

// Biaya API Gemini yang sudah terpakai (angka dari usageMetadata, dihitung di bridge). Diperbarui otomatis.
import React, { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/client";
import { costUnknown, formatCount, formatIdr, formatSince, formatUsd, KIND_LABELS, type GeminiUsage, type UsageSum } from "@/lib/gemini-cost";

const POLL_MS = 20_000;
const idr = (sum: UsageSum) => (costUnknown(sum) ? "Harga belum diketahui" : formatIdr(sum.costIdr));

export default function GeminiCostCard() {
  const [usage, setUsage] = useState<GeminiUsage | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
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
  }, []);

  return (
    <section className="rounded-xl border border-cream-200 bg-cream-100 px-3 py-2.5" data-testid="gemini-cost">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-bold text-cocoa-900">Biaya API Gemini terpakai</h2>
        {usage && (
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-xl font-bold text-cocoa-900" data-testid="gemini-cost-idr">{idr(usage)}</span>
            {!costUnknown(usage) && <span className="text-xs text-cocoa-600">{formatUsd(usage.costUsd)}</span>}
          </p>
        )}
      </div>

      {!usage ? (
        <p className="mt-1 text-xs text-cocoa-600">
          {failed ? "Catatan biaya belum tersedia. Akan dicoba lagi otomatis." : "Memuat catatan biaya..."}
        </p>
      ) : (
        <>
          <p className="mt-1 text-xs text-cocoa-600">
            {usage.startedAt
              ? `tercatat sejak ${formatSince(usage.startedAt)} · ${formatCount(usage.calls)} panggilan · `
              : "pencatatan belum mulai · "}
            {failed ? "pembaruan tertunda, angka terakhir yang diterima" : "diperbarui otomatis"}
          </p>
          {usage.unknownPriceCalls > 0 && (
            <p className="mt-1 text-xs text-amber-950">
              {formatCount(usage.unknownPriceCalls)} panggilan memakai model yang harganya belum diketahui, belum masuk hitungan.
            </p>
          )}
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="mt-1 flex items-center gap-1 py-1 text-xs font-semibold text-cocoa-800"
          >
            Rincian
            <ChevronDown className={`h-3.5 w-3.5 ${open ? "rotate-180" : ""}`} />
          </button>
          {open && (
            <div className="mt-1 border-t border-cream-200 pt-2">
              <ul className="space-y-1.5">
                {usage.byKind.map((row) => (
                  <li key={row.kind} className="flex items-start justify-between gap-3 text-xs">
                    <span className="min-w-0">
                      <span className="block font-semibold text-cocoa-800">{KIND_LABELS[row.kind]}</span>
                      <span className="block text-cocoa-600">
                        {formatCount(row.calls)} panggilan · {formatCount(row.tokens.total)} token
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold text-cocoa-900">{idr(row)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-cocoa-600">
                Token: {formatCount(usage.tokens.prompt)} input ({formatCount(usage.tokens.cached)} dari cache),{" "}
                {formatCount(usage.tokens.candidates)} output, {formatCount(usage.tokens.thoughts)} thinking. Perkiraan memakai harga resmi Google dan
                kurs $1 = Rp{new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2 }).format(usage.pricing.usdIdr)}; tagihan Google bisa berbeda.
                Jawaban dari skrip tersimpan tidak berbiaya.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
