"use client";

// Pemakaian API Gemini: token, biaya, dan status gratis/berbayar. Dipakai detail chip header dan panel chat.
import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/client";
import {
  BILLING_CHOICES,
  actualCostIdr,
  billingLabel,
  billingStatus,
  costUnknown,
  equivalentIdr,
  formatCount,
  formatIdr,
  formatIdrWhole,
  formatSince,
  formatUsd,
  KIND_LABELS,
  prepaidSpend,
  type GeminiBillingStatus,
  type UsageSum,
} from "@/lib/gemini-cost";
import { useGeminiUsage } from "@/lib/use-gemini-usage";
import ConfirmModal from "./ConfirmModal";

const money = (sum: UsageSum, value: number) => (costUnknown(sum) ? "Harga belum diketahui" : formatIdr(value));

export default function GeminiUsagePanel({
  variant = "card",
  allowBillingChange = false,
  enabled = true,
  refreshKey = 0,
  onBillingSaved,
}: {
  variant?: "card" | "fab";
  allowBillingChange?: boolean;
  enabled?: boolean;
  refreshKey?: number;
  onBillingSaved?: () => void;
}) {
  const [savedTick, setSavedTick] = useState(0);
  const { usage, failed } = useGeminiUsage(enabled, refreshKey + savedTick);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<GeminiBillingStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const fab = variant === "fab";
  const id = fab ? "chat-gemini" : "gemini";

  const status = billingStatus(usage);
  // Key prabayar: status gratis/berbayar lama tidak berlaku, jadi tidak ditampilkan.
  const prepaid = usage?.prepaid;
  const actual = usage ? actualCostIdr(usage) : 0;
  const estimate = usage ? equivalentIdr(usage) : 0;

  async function saveStatus() {
    if (!pending) return;
    setSaving(true);
    setSaveError("");
    try {
      await api("/api/data/gemini-billing", { status: pending });
      setSavedTick((n) => n + 1);
      setPending(null);
      onBillingSaved?.();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Status belum tersimpan.");
    } finally {
      setSaving(false);
    }
  }

  const billingText = prepaid ? `Prabayar ${formatIdrWhole(prepaid.budgetIdr)}` : usage ? billingLabel(status) : "API Gemini: memuat status";
  const pillTone =
    !usage ? "bg-cream-200 text-cocoa-800"
      : prepaid ? "bg-amber-100 text-amber-950"
      : status === "free" ? "bg-[#dcfce7] text-[#166534]"
        : status === "paid" ? "bg-amber-100 text-amber-950"
          : "bg-cream-200 text-cocoa-800";
  const updatedPhrase = usage
    ? usage.updatedAt
      ? `Terakhir diperbarui ${formatSince(usage.updatedAt)}`
      : usage.startedAt
        ? `tercatat sejak ${formatSince(usage.startedAt)}`
        : "pencatatan belum mulai"
    : "";
  const refreshPhrase = failed ? "pembaruan tertunda, angka terakhir yang diterima" : "diperbarui otomatis";

  return (
    <section
      className={
        fab
          ? "shrink-0 border-b border-cream-200 bg-cream-100 px-3 py-2"
          : "flex shrink-0 flex-col gap-2 rounded-2xl border border-cream-200 bg-cream-100 px-4 py-3"
      }
      data-testid={fab ? "chat-gemini-cost" : "gemini-cost"}
    >
      <div className={`flex items-center justify-between gap-2 ${fab ? "flex-wrap items-start gap-x-3 gap-y-1" : ""}`}>
        <h2 className="min-w-0 text-sm font-bold text-cocoa-900">Pemakaian API Gemini</h2>
        {fab ? (
          <p className="text-xs font-semibold text-cocoa-800" data-testid={`${id}-billing-label`}>
            {billingText}
          </p>
        ) : (
          <p className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${pillTone}`} data-testid={`${id}-billing-label`}>
            {billingText}
          </p>
        )}
      </div>

      {!usage ? (
        <p className={`${fab ? "mt-1" : ""} text-xs text-cocoa-600`}>
          {failed ? "Catatan pemakaian belum tersedia. Akan dicoba lagi otomatis." : "Memuat catatan pemakaian..."}
        </p>
      ) : (
        <>
          {prepaid ? (
            <div className={`space-y-1 text-xs text-cocoa-700 ${fab ? "mt-1" : ""}`} data-testid={`${id}-prepaid`}>
              <p className="break-words">Akun: {prepaid.account}</p>
              <p className="break-words text-base font-bold text-cocoa-900">Perkiraan terpakai: {prepaidSpend(prepaid)}</p>
              <p className="break-words">
                Sejak key baru aktif ({formatSince(prepaid.since)}): {formatCount(prepaid.calls)} panggilan, {formatCount(prepaid.tokens.total)} token.
              </p>
              <p className="break-words text-cocoa-600">
                Ini perkiraan dari token tercatat × harga resmi Gemini per token, kurs tetap 1 USD = {formatIdr(prepaid.usdIdr)}.
              </p>
              {prepaid.unknownPriceCalls > 0 && (
                <p className="break-words text-amber-950">
                  {formatCount(prepaid.unknownPriceCalls)} panggilan memakai model tanpa harga yang diketahui: hanya dihitung tokennya, tidak masuk biaya.
                </p>
              )}
              <a href="https://aistudio.google.com/usage" target="_blank" rel="noopener noreferrer" className="inline-block py-1 font-semibold text-cocoa-900 underline">
                Cek angka pasti di AI Studio ↗
              </a>
            </div>
          ) : (
            <>
            <dl className={fab ? "mt-2 grid grid-cols-1 gap-1.5 min-[360px]:grid-cols-3" : "grid grid-cols-3 gap-3"}>
              <div className="min-w-0">
                <dt className="text-[11px] text-cocoa-600">Token terpakai</dt>
                <dd className={`break-words font-bold text-cocoa-900 ${fab ? "text-lg" : "text-base"}`} data-testid={`${id}-tokens`}>
                  {formatCount(usage.tokens.total)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[11px] text-cocoa-600">Biaya</dt>
                <dd className={`break-words font-bold text-cocoa-900 ${fab ? "text-lg" : "text-base"}`} data-testid={`${id}-cost-idr`}>
                  {status === "free" ? "Rp0" : money(usage, actual)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[11px] text-cocoa-600">Status</dt>
                <dd className={`break-words font-bold text-cocoa-900 ${fab ? "text-sm font-semibold" : "text-base"}`}>{billingLabel(status).replace("API Gemini: ", "")}</dd>
              </div>
            </dl>

            {status === "free" && !costUnknown(usage) && (
              <p className={`${fab ? "mt-1 text-xs text-cocoa-600" : "text-xs text-cocoa-800"} break-words`} data-testid={`${id}-estimate`}>
                Setara tarif berbayar (hanya perkiraan):{" "}
                <span className="whitespace-nowrap">
                  {formatIdr(estimate)}
                  {estimate > 0 ? ` · ${formatUsd(usage.equivalentUsd ?? usage.costUsd)}` : ""}
                </span>
              </p>
            )}
            {status === "unverified" && !costUnknown(usage) && (
              <p className={`${fab ? "mt-1" : ""} break-words text-xs text-cocoa-600`} data-testid={`${id}-estimate`}>
                Perkiraan menurut tarif berbayar: {formatIdr(estimate)}. Status paket belum diverifikasi, jadi ini bukan tagihan pasti.
              </p>
            )}
            {status === "paid" && !costUnknown(usage) && (
              <p className={`${fab ? "mt-1" : ""} text-xs text-cocoa-600`}>{formatUsd(usage.costUsd)}</p>
            )}

            </>
          )}

          {fab ? (
            <p className="mt-1 break-words text-xs text-cocoa-600">
              {updatedPhrase}
              {" · "}
              {formatCount(usage.calls)} panggilan
              {" · "}
              {refreshPhrase}
            </p>
          ) : (
            <>
              <p className="hidden text-[11px] leading-[15px] text-cocoa-600 lg:block">
                {updatedPhrase}
                {" · "}
                {formatCount(usage.calls)} panggilan
                {" · "}
                {refreshPhrase}
              </p>
              <div className="text-[11px] leading-[15px] text-cocoa-600 lg:hidden">
                <p>{updatedPhrase}</p>
                <p>
                  {formatCount(usage.calls)} panggilan
                  {" · "}
                  {refreshPhrase}
                </p>
              </div>
            </>
          )}
          {!prepaid && usage.unknownPriceCalls > 0 && (
            <p className="mt-1 break-words text-xs text-amber-950">
              {formatCount(usage.unknownPriceCalls)} panggilan memakai model yang harganya belum diketahui, belum masuk hitungan.
            </p>
          )}
          {fab ? (
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              data-testid={`${id}-detail-toggle`}
              className="mt-1 flex items-center gap-1 py-1 text-xs font-semibold text-cocoa-800"
            >
              Info detail
              <ChevronDown className={`h-3.5 w-3.5 ${open ? "rotate-180" : ""}`} />
            </button>
          ) : (
            <>
              <div className="h-px w-full bg-cream-200" />
              <button
                type="button"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                data-testid={`${id}-detail-toggle`}
                className="flex w-full items-center gap-2 text-xs font-semibold text-cocoa-900"
              >
                <span className="min-w-0 flex-1 text-left">Info detail</span>
                <ChevronDown className={`h-4 w-4 shrink-0 ${open ? "rotate-180" : ""}`} />
              </button>
            </>
          )}
          {open && (
            <div
              className={`space-y-2 text-xs text-cocoa-700 ${fab ? "mt-1 max-h-44 overflow-y-auto border-t border-cream-200 pt-2" : "border-t border-cream-200 pt-2"}`}
              data-testid={`${id}-detail`}
            >
              <p className="break-words">
                Token input {formatCount(usage.tokens.prompt)} ({formatCount(usage.tokens.cached)} dari cache), output{" "}
                {formatCount(usage.tokens.candidates)}, thinking {formatCount(usage.tokens.thoughts)}.
              </p>
              {usage.today && (
                <p className="break-words">
                  Hari ini ({usage.today.day}): {formatCount(usage.today.tokens.total)} token, {formatCount(usage.today.calls)} panggilan
                  {prepaid ? "" : `, biaya ${status === "free" ? "Rp0" : money(usage.today, usage.today.costIdr)}`}
                  {!prepaid && status !== "paid" && !costUnknown(usage.today) ? `, setara tarif berbayar ${formatIdr(equivalentIdr(usage.today))} (hanya perkiraan)` : ""}.
                </p>
              )}
              <p className="break-words">
                Total: {formatCount(usage.tokens.total)} token, {formatCount(usage.calls)} panggilan
                {prepaid ? "" : `, biaya ${status === "free" ? "Rp0" : money(usage, actual)}`}
                {!prepaid && status !== "paid" && !costUnknown(usage) ? `, setara tarif berbayar ${formatIdr(estimate)} (hanya perkiraan)` : ""}.
              </p>
              <div>
                <p className="font-semibold text-cocoa-800">Model</p>
                <ul className="mt-1 space-y-1">
                  {(usage.byModel && usage.byModel.length ? usage.byModel : []).map((row) => (
                    <li key={row.model} className="break-words">
                      {row.model}: {formatCount(row.tokens.prompt)} input, {formatCount(row.tokens.candidates)} output, {formatCount(row.calls)} panggilan
                      {!row.priceKnown ? " · harga belum diketahui" : ""}
                    </li>
                  ))}
                  {(!usage.byModel || usage.byModel.length === 0) && <li>Belum ada model tercatat.</li>}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-cocoa-800">Pemakaian per fitur</p>
                <ul className="mt-1 space-y-1.5">
                  {usage.byKind.map((row) => (
                    <li key={row.kind} className="flex items-start justify-between gap-3">
                      <span className="min-w-0 break-words">
                        <span className="block font-semibold text-cocoa-800">{KIND_LABELS[row.kind]}</span>
                        <span className="block text-cocoa-600">
                          {formatCount(row.calls)} panggilan · {formatCount(row.tokens.total)} token
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold text-cocoa-900">
                        {prepaid ? "" : status === "free" ? "Rp0" : money(row, row.costIdr)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-cocoa-800">Tarif harga tersimpan</p>
                <ul className="mt-1 space-y-1">
                  {Object.entries(usage.pricing.models || {}).map(([model, price]) => (
                    <li key={model} className="break-words">
                      {model}: ${price.input} input / ${price.output} output
                      {typeof price.cache === "number" ? ` / $${price.cache} cache` : ""} per 1 juta token
                    </li>
                  ))}
                </ul>
                <p className="mt-1 break-words text-cocoa-600">
                  Kurs $1 = Rp{new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2 }).format(usage.pricing.usdIdr)}.
                  {usage.pricing.fetchedAt ? ` Tarif dicek ${formatSince(usage.pricing.fetchedAt)}.` : " Memakai harga valid terakhir."}
                  {usage.pricing.lastError ? ` ${usage.pricing.lastError}` : ""}
                </p>
                {(usage.pricing.missingOnPage || []).length > 0 && (
                  <p className="mt-1 break-words text-cocoa-600">
                    Tidak tercantum di halaman tarif resmi: {(usage.pricing.missingOnPage || []).join(", ")}. Harga valid terakhir dipertahankan.
                  </p>
                )}
                {(usage.pricing.changes || []).length > 0 && (
                  <ul className="mt-1 space-y-1" data-testid={`${id}-price-changes`}>
                    {(usage.pricing.changes || []).map((change) => (
                      <li key={change.at + change.model} className="break-words">
                        {formatSince(change.at)} · {change.model}: input ${change.oldInput} → ${change.newInput}, output ${change.oldOutput} → ${change.newOutput}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {!prepaid && (
                <>
                  <p className="break-words">
                    Status terakhir diverifikasi: {usage.billing?.verifiedAt ? formatSince(usage.billing.verifiedAt) : "28 Des 2026 13.25 WIB"}.{" "}
                    {usage.billing?.verificationNote || "28 Des 2026, Google AI Studio: Free tier akun sabaksentrals."}
                  </p>
                  <p className="break-words text-cocoa-600">
                    API generate Gemini tidak melaporkan andal apakah paket gratis atau berbayar. Status diubah hanya oleh pemilik.
                  </p>
                  {allowBillingChange && (
                    <div>
                      <p className="font-semibold text-cocoa-800">Ubah status paket</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {BILLING_CHOICES.map((choice) => (
                          <button
                            key={choice.status}
                            type="button"
                            data-testid={`${id}-billing-${choice.status}`}
                            onClick={() => setPending(choice.status)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                              status === choice.status ? "border-cocoa-600 bg-cocoa-600 text-white" : "border-cream-200 bg-white text-cocoa-800"
                            }`}
                          >
                            {choice.label}
                          </button>
                        ))}
                      </div>
                      {saveError && <p className="mt-1 break-words text-red-800">{saveError}</p>}
                    </div>
                  )}
                </>
              )}
              <p className="break-words text-cocoa-600">
                Jawaban dari skrip tersimpan tidak memakai token Gemini. Angka tetap ada setelah halaman dimuat ulang.
              </p>
            </div>
          )}
        </>
      )}

      {allowBillingChange && (
        <ConfirmModal
          open={pending !== null}
          title="Ubah status API Gemini?"
          message={
            pending === "free"
              ? "Tandai API Gemini sebagai gratis. Biaya sebenarnya ditampilkan Rp0, dan perkiraan tarif berbayar tetap hanya perkiraan."
              : pending === "paid"
                ? "Tandai API Gemini sebagai berbayar. Biaya dihitung dari token tercatat dikali tarif tersimpan."
                : "Tandai status API Gemini sebagai belum diverifikasi. Jangan menebak gratis atau berbayar."
          }
          confirmLabel="Ya, simpan status"
          busy={saving}
          onConfirm={() => void saveStatus()}
          onCancel={() => {
            if (!saving) setPending(null);
          }}
        />
      )}
    </section>
  );
}
