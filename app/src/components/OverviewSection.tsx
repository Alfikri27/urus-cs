"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  FlaskConical,
  Layers,
  MessageSquareQuote,
  Send,
  Smartphone,
  Sparkles,
  Zap,
} from "lucide-react";
import type {
  CorrectionRule,
  CsSettings,
  EscalationTicket,
  ProductProfile,
  SimulationResult,
  SubscriptionInfo,
  WaAccount,
} from "@/lib/types";
import SubscriptionMeter from "./SubscriptionMeter";

interface OverviewSectionProps {
  subscription: SubscriptionInfo;
  accounts: WaAccount[];
  products: ProductProfile[];
  corrections: CorrectionRule[];
  tickets: EscalationTicket[];
  settings: CsSettings;
  workerOnline: boolean;
  hasGeminiKey: boolean;
  onSimulate: (
    productId: string,
    message: string,
    strictProduct?: boolean
  ) => Promise<SimulationResult>;
  onNavigateTickets: () => void;
  onNavigateSimulator: () => void;
}

export default function OverviewSection({
  subscription,
  accounts,
  products,
  corrections,
  tickets,
  settings,
  workerOnline,
  hasGeminiKey,
  onSimulate,
  onNavigateTickets,
  onNavigateSimulator,
}: OverviewSectionProps) {
  const [selectedProductId, setSelectedProductId] = useState<string>("auto");
  const [simMessage, setSimMessage] = useState("");
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [simError, setSimError] = useState("");

  const activeProductId =
    selectedProductId === "auto" || products.some((p) => p.id === selectedProductId)
      ? selectedProductId
      : "auto";

  const connectedWa = accounts.filter((a) => a.status === "connected").length;
  const totalFaqs = products.reduce((sum, p) => sum + p.autoReplies.length, 0);
  const pendingTickets = tickets.filter((t) => t.status === "pending").length;

  const samplePrompts = [
    "Kak, berapa harga dan apakah ada biaya bulanan?",
    "Kenapa tombol absen pulang saya terkunci?",
    "Apakah aplikasi bisa dipakai tim lapangan dengan HP Android biasa?",
    "Apakah ada diskon khusus pembelian grosir bulan depan?",
  ];

  async function handleRunSimulation(e: React.FormEvent) {
    e.preventDefault();
    if (!simMessage.trim()) return;
    setSimError("");
    setSimLoading(true);
    try {
      const res = await onSimulate(
        activeProductId,
        simMessage.trim(),
        activeProductId !== "auto"
      );
      setSimResult(res);
    } catch (err) {
      setSimError(err instanceof Error ? err.message : "Gagal menjalankan simulasi.");
    } finally {
      setSimLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Subscription & Quota Meter */}
      <SubscriptionMeter
        subscription={subscription}
        accountCount={accounts.length}
        productCount={products.length}
      />

      {/* Quick Shortcut Banner to 2-Mode Simulator */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sand-300/70 bg-cream-100/80 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cocoa-600 text-white">
            <FlaskConical className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-cocoa-900">
              Simulator Interaktif 2 Mode (Pelanggan &amp; WA Pemilik)
            </p>
            <p className="text-xs text-cocoa-600">
              Uji perintah <code className="font-mono">#kata</code>,{" "}
              <code className="font-mono">#info</code>,{" "}
              <code className="font-mono">#koreksi</code>,{" "}
              <code className="font-mono">#daftar</code>, dan alur Hybrid 2 Lapis secara real-time.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onNavigateSimulator}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cocoa-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-cocoa-800"
        >
          Buka Simulator
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-cream-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-cocoa-600">WA Aktif</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cream-100 text-cocoa-600">
              <Smartphone className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-cocoa-900">
            {connectedWa}
            <span className="ml-1 text-sm font-normal text-cocoa-600">
              / {subscription.maxWaAccounts}
            </span>
          </p>
          <p className="mt-1 text-xs text-cocoa-600">
            Terdaftar: {accounts.length}/{subscription.maxWaAccounts} nomor WA
          </p>
        </div>

        <div className="rounded-2xl border border-cream-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-cocoa-600">Brand Fokus</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cream-100 text-caramel-600">
              <BookOpen className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-cocoa-900">
            {products.length}
            <span className="ml-1 text-sm font-normal text-cocoa-600">
              / {subscription.maxProducts}
            </span>
          </p>
          <p className="mt-1 text-xs text-cocoa-600">
            {corrections.length} aturan koreksi owner
          </p>
        </div>

        <div className="rounded-2xl border border-cream-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-cocoa-600">Kata Kunci &amp; FAQ</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cream-100 text-caramel-500">
              <MessageSquareQuote className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-cocoa-900">{totalFaqs}</p>
          <p className="mt-1 text-xs text-cocoa-600">Lapis 1 instan · biaya Rp 0</p>
        </div>

        <button
          type="button"
          onClick={onNavigateTickets}
          className="rounded-2xl border border-cream-200 bg-white p-4 text-left shadow-2xs transition hover:border-sand-300 hover:bg-cream-50"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-cocoa-600">Menunggu Konfirmasi</span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                pendingTickets > 0
                  ? "bg-amber-100 text-amber-800"
                  : "bg-cream-100 text-cocoa-600"
              }`}
            >
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-cocoa-900">{pendingTickets}</p>
          <p className="mt-1 text-xs text-cocoa-600">
            {pendingTickets > 0 ? "Ketuk untuk jawab & simpan FAQ" : "Semua pertanyaan terjawab"}
          </p>
        </button>
      </div>

      {/* Main 2-column content */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Simulator */}
        <section className="rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-cocoa-900">
                Simulator Uji Balasan CS
              </h2>
              <p className="mt-0.5 text-xs text-cocoa-600">
                Uji respons 2 lapis (Template 0 Kredit → AI Gemini → Eskalasi Owner) secara lokal tanpa mengirim WA asli.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-cream-100 px-3 py-1 text-xs font-medium text-cocoa-800">
              <Zap className="h-3.5 w-3.5 text-caramel-600" />
              {workerOnline ? "Terhubung Worker" : "Simulasi Lokal"}
            </span>
          </div>

          <form onSubmit={handleRunSimulation} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="sim-product"
                className="mb-1 block text-xs font-medium text-cocoa-800"
              >
                Pilih Produk
              </label>
              <select
                id="sim-product"
                value={activeProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-sm text-cocoa-900 outline-none transition focus:border-caramel-500 focus:bg-white"
              >
                <option value="auto">
                  Otomatis (Cocokkan semua {Math.min(products.length, subscription.maxProducts)} brand aktif)
                </option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.autoReplies.length} FAQ)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="sim-question"
                className="mb-1 block text-xs font-medium text-cocoa-800"
              >
                Pertanyaan Pelanggan
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="sim-question"
                  type="text"
                  value={simMessage}
                  onChange={(e) => setSimMessage(e.target.value)}
                  placeholder="Contoh: Kak, lokasi Sabak Sentral Land di mana?"
                  className="min-w-0 flex-1 rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-sm text-cocoa-900 placeholder:text-cocoa-600/60 outline-none transition focus:border-caramel-500 focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={simLoading || !simMessage.trim() || !activeProductId}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-cocoa-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cocoa-800 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {simLoading ? "Menguji..." : "Uji Balasan"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {samplePrompts.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setSimMessage(sample)}
                  className="rounded-full border border-cream-200 bg-cream-50 px-2.5 py-1 text-left text-xs text-cocoa-600 transition hover:border-sand-300 hover:bg-cream-100 hover:text-cocoa-900"
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>

          {simError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {simError}
            </div>
          )}

          {simResult && (
            <div className="mt-4 rounded-2xl border border-cream-200 bg-cream-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-cocoa-600">
                  Hasil Balasan CS
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <SourceBadge replyType={simResult.replyType} model={simResult.model} />
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-cocoa-700 ring-1 ring-cream-200">
                    {simResult.responseTimeMs} ms
                  </span>
                </div>
              </div>

              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-cocoa-900">
                {simResult.reply || "(Pesan tunggu dimatikan; pertanyaan langsung dieskalasi ke Owner)"}
              </p>

              <p className="mt-2.5 text-xs text-cocoa-600">
                <span className="font-medium text-cocoa-800">Alasan:</span> {simResult.reason}
              </p>

              {simResult.escalated && simResult.escalationMessage && (
                <div className="mt-3 rounded-xl border border-sand-300 bg-white p-3">
                  <p className="text-xs font-semibold text-caramel-600">
                    Pratinjau Pesan Eskalasi ke WA Owner
                  </p>
                  <pre className="mt-1.5 whitespace-pre-wrap font-sans text-xs leading-relaxed text-cocoa-800">
                    {simResult.escalationMessage}
                  </pre>
                </div>
              )}
            </div>
          )}
        </section>

        {/* AI Gemini Status & 2-Layer Explainer */}
        <section className="space-y-4 xl:col-span-5">
          <div className="rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cocoa-800 text-gold-400">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-cocoa-900">Status AI Gemini</h3>
                  <p className="text-xs text-cocoa-600">{settings.aiModel}</p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  settings.aiEnabled
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-cream-200 text-cocoa-600"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {settings.aiEnabled ? "Aktif" : "Nonaktif"}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-cream-50 p-3">
                <span className="text-cocoa-600">API Key Server</span>
                <p className="mt-1 font-semibold text-cocoa-900">
                  {workerOnline
                    ? hasGeminiKey
                      ? "Tersimpan Aman"
                      : "Belum Diisi"
                    : "Mode Pratinjau"}
                </p>
              </div>
              <div className="rounded-xl bg-cream-50 p-3">
                <span className="text-cocoa-600">Auto-Learn WA</span>
                <p className="mt-1 font-semibold text-cocoa-900">
                  {settings.autoLearnFromOwnerReply ? "Aktif Otomatis" : "Manual"}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-cream-200 bg-cream-100/70 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-cocoa-900">
              <Layers className="h-4 w-4 text-caramel-600" />
              Alur Kerja 2 Lapis + Belajar dari WA
            </div>
            <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-cocoa-800">
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cocoa-600 text-[11px] font-bold text-white">
                  1
                </span>
                <span>
                  <strong>Template Lokal (0 Kredit):</strong> Pertanyaan umum dicocokkan langsung ke FAQ produk tanpa menyentuh kuota AI.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-caramel-500 text-[11px] font-bold text-white">
                  2
                </span>
                <span>
                  <strong>AI Gemini ({settings.aiModel}):</strong> Menjawab pertanyaan natural sesuai skrip & referensi produk jika tidak ada di FAQ lokal.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold-400 text-[11px] font-bold text-cocoa-900">
                  3
                </span>
                <span>
                  <strong>Eskalasi & Swipe-Reply Owner:</strong> Saat AI tidak yakin, tiket dikirim ke WA Owner. Cukup <em>swipe-reply</em> untuk meneruskan jawaban ke pelanggan sekaligus menyimpannya ke FAQ (awali <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">sekali:</code> bila tidak ingin disimpan).
                </span>
              </li>
            </ol>
          </div>
        </section>
      </div>
    </div>
  );
}

function SourceBadge({
  replyType,
  model,
}: {
  replyType: SimulationResult["replyType"];
  model?: string;
}) {
  if (replyType === "keyword") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
        <Zap className="h-3 w-3" />
        Lapis 1 · Kata Kunci (Rp 0)
      </span>
    );
  }
  if (replyType === "gemini") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-cream-200 px-2.5 py-1 text-xs font-semibold text-cocoa-800">
        <Sparkles className="h-3 w-3 text-caramel-600" />
        Lapis 2 · API Gemini {model ? `· ${model}` : ""}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
      <Clock className="h-3 w-3" />
      Fallback
    </span>
  );
}
