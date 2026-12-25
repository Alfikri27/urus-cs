"use client";

import React from "react";
import { Crown, Package, Smartphone, Sparkles } from "lucide-react";
import type { SubscriptionInfo } from "@/lib/types";

interface SubscriptionMeterProps {
  subscription: SubscriptionInfo;
  accountCount: number;
  productCount: number;
  compact?: boolean;
}

export default function SubscriptionMeter({
  subscription,
  accountCount,
  productCount,
  compact = false,
}: SubscriptionMeterProps) {
  const quotaLimit = Math.max(0, subscription.monthlyAiQuota);
  const quotaUsed = Math.max(0, subscription.monthlyAiUsed);
  const pct =
    quotaLimit > 0 ? Math.min(100, Math.round((quotaUsed / quotaLimit) * 100)) : 100;

  const waAtLimit = accountCount >= subscription.maxWaAccounts;
  const prodAtLimit = productCount >= subscription.maxProducts;

  const statusMeta =
    subscription.licenseStatus === "active"
      ? { label: "Lisensi Aktif", cls: "bg-emerald-100 text-emerald-800" }
      : subscription.licenseStatus === "paused"
      ? { label: "Lisensi Dijeda", cls: "bg-amber-100 text-amber-900" }
      : { label: "Lisensi Kedaluwarsa", cls: "bg-red-100 text-red-700" };

  const barColor =
    pct >= 100 ? "bg-red-600" : pct >= 80 ? "bg-amber-500" : "bg-caramel-500";

  return (
    <section
      aria-label="Status Langganan dan Kuota AI"
      className="rounded-2xl border border-cream-200 bg-white p-4 shadow-2xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cocoa-800 text-gold-400">
            <Crown className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-semibold text-cocoa-900">
                {subscription.planName}
              </h3>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusMeta.cls}`}
              >
                {statusMeta.label}
              </span>
            </div>
            {!compact && (
              <p className="truncate text-xs text-cocoa-600">
                Tenant: <span className="font-mono">{subscription.tenantId}</span> · Kunci:{" "}
                <span className="font-mono">{subscription.licenseKey}</span> · Periode:{" "}
                {subscription.quotaPeriod}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${
              waAtLimit
                ? "bg-amber-100 text-amber-900"
                : "bg-cream-100 text-cocoa-800"
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            Nomor WA: {accountCount}/{subscription.maxWaAccounts}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${
              prodAtLimit
                ? "bg-amber-100 text-amber-900"
                : "bg-cream-100 text-cocoa-800"
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            Produk/Brand Fokus: {productCount}/{subscription.maxProducts}
          </span>
        </div>
      </div>

      <div className="mt-3.5">
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-cocoa-800">
            <Sparkles className="h-3.5 w-3.5 text-caramel-600" />
            Kuota AI Bulan Ini ({subscription.quotaPeriod})
          </span>
          <span className="font-semibold text-cocoa-900">
            {quotaUsed.toLocaleString("id-ID")} / {quotaLimit.toLocaleString("id-ID")}{" "}
            <span className="font-normal text-cocoa-600">({pct}%)</span>
          </span>
        </div>
        <div
          className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-cream-100"
          role="progressbar"
          aria-valuenow={quotaUsed}
          aria-valuemin={0}
          aria-valuemax={quotaLimit}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </section>
  );
}
