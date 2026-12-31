"use client";

// Saldo dan pemakaian tercatat DeepSeek di detail chip header.
import React from "react";
import { formatBalance, type DeepSeekBalance } from "@/lib/deepseek-balance";
import { formatCount, formatSince, type GeminiUsageSummary } from "@/lib/gemini-cost";

const FEATURES: Record<string, string> = { "wa-reply": "Balasan WA", "qa-script": "Skrip Q&A", "web-chat": "Tanya Asisten" };

export default function DeepSeekPanel({
  balance,
  failed,
  usage,
}: {
  balance: DeepSeekBalance | null;
  failed: boolean;
  usage?: GeminiUsageSummary["deepseek"] | null;
}) {
  return (
    <section className="flex shrink-0 flex-col gap-2 rounded-2xl border border-cream-200 bg-cream-100 px-4 py-3" data-testid="deepseek-panel">
      <h2 className="text-sm font-bold text-cocoa-900">Saldo API DeepSeek</h2>
      {!balance ? (
        <p className="text-xs text-cocoa-600">{failed ? "Saldo belum tersedia. Akan dicoba lagi otomatis." : "Memuat saldo..."}</p>
      ) : balance.status === "not_connected" ? (
        <p className="text-xs text-cocoa-600">DeepSeek: belum terhubung</p>
      ) : balance.status === "error" ? (
        <p className="text-xs text-cocoa-600">Saldo DeepSeek belum bisa diambil. Akan dicoba lagi otomatis.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <dt className="text-[11px] text-cocoa-600">Saldo</dt>
              <dd className="break-words text-base font-bold text-cocoa-900" data-testid="deepseek-balance">
                {balance.balances.length ? balance.balances.map(formatBalance).join(" · ") : "belum ada data"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[11px] text-cocoa-600">Status</dt>
              <dd className="break-words text-base font-bold text-cocoa-900">{balance.available ? "Tersedia" : "Tidak tersedia"}</dd>
            </div>
          </dl>
          <p className="break-words text-[11px] text-cocoa-600">
            Dicek {formatSince(balance.fetchedAt)}, disimpan sekitar 5 menit.
            {failed ? " Pembaruan tertunda, angka terakhir yang diterima." : ""}
          </p>
        </>
      )}
      <div className="border-t border-cream-200 pt-2 text-xs">
        <p className="font-semibold text-cocoa-800">Pemakaian tercatat</p>
        {!usage || usage.calls === 0 ? (
          <p className="mt-1 text-cocoa-600">belum ada data</p>
        ) : (
          <div className="mt-1 space-y-1 text-cocoa-600" data-testid="deepseek-usage">
            <p className="break-words font-semibold text-cocoa-900">
              {formatCount(usage.calls)} panggilan · {formatCount(usage.tokens.total)} token
            </p>
            {usage.today && (
              <p className="break-words">
                Hari ini ({usage.today.day}): {formatCount(usage.today.calls)} panggilan · {formatCount(usage.today.tokens.total)} token
              </p>
            )}
            <p className="pt-1 font-semibold text-cocoa-800">Per fitur</p>
            <ul className="space-y-1">
              {usage.byKind.map((row) => (
                <li key={row.kind} className="break-words">
                  {FEATURES[row.kind] || row.kind}: {formatCount(row.calls)} panggilan · {formatCount(row.tokens.total)} token
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
