"use client";

// Saldo DeepSeek di detail chip header. Aplikasi belum mencatat pemakaian DeepSeek per fitur.
import React from "react";
import { formatBalance, type DeepSeekBalance } from "@/lib/deepseek-balance";
import { formatSince } from "@/lib/gemini-cost";

export default function DeepSeekPanel({ balance, failed }: { balance: DeepSeekBalance | null; failed: boolean }) {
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
        <p className="font-semibold text-cocoa-800">Pemakaian per fitur</p>
        <p className="mt-1 text-cocoa-600">belum ada data</p>
      </div>
    </section>
  );
}
