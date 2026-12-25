"use client";

import React, { useState } from "react";
import {
  Clock,
  Crown,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
  User,
  Zap,
} from "lucide-react";
import type {
  CorrectionRule,
  CsSettings,
  OwnerCommandResponse,
  ProductProfile,
  SimulationResult,
  SubscriptionInfo,
  WaAccount,
} from "@/lib/types";

interface SimulatorSectionProps {
  subscription: SubscriptionInfo;
  accounts: WaAccount[];
  products: ProductProfile[];
  corrections: CorrectionRule[];
  settings: CsSettings;
  workerOnline: boolean;
  onSimulateCustomer: (
    productId: string,
    message: string,
    strictProduct?: boolean
  ) => Promise<SimulationResult>;
  onRunOwnerCommand: (payload: {
    command: string;
    productId?: string;
    quotedText?: string;
  }) => Promise<OwnerCommandResponse>;
  onNavigateProducts: () => void;
}

interface CustomerBubble {
  id: string;
  role: "customer" | "cs";
  text: string;
  replyType?: SimulationResult["replyType"];
  costEstimate?: string;
  responseTimeMs?: number;
  model?: string;
  reason?: string;
  matchedProductName?: string;
  escalationMessage?: string | null;
}

interface OwnerBubble {
  id: string;
  role: "owner" | "bot";
  text: string;
  quotedText?: string;
  commandType?: string;
  ok?: boolean;
}

export default function SimulatorSection({
  subscription,
  accounts,
  products,
  corrections,
  settings,
  workerOnline,
  onSimulateCustomer,
  onRunOwnerCommand,
  onNavigateProducts,
}: SimulatorSectionProps) {
  const [mode, setMode] = useState<"customer" | "owner">("customer");

  // Mode Pelanggan state
  const [targetProductId, setTargetProductId] = useState<string>("auto");
  const [customerInput, setCustomerInput] = useState("");
  const [customerBusy, setCustomerBusy] = useState(false);
  const [customerError, setCustomerError] = useState("");
  const [customerChat, setCustomerChat] = useState<CustomerBubble[]>([]);

  // Mode WA Pemilik state
  const [ownerInput, setOwnerInput] = useState("");
  const [quotedInput, setQuotedInput] = useState("");
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [ownerError, setOwnerError] = useState("");
  const [ownerChat, setOwnerChat] = useState<OwnerBubble[]>([]);

  const activeProducts = products.slice(0, subscription.maxProducts || 2);
  const isPaused =
    settings.autoReplyPaused ||
    (accounts.length > 0 && accounts.every((a) => !a.autoReplyEnabled));

  const customerPresets = [
    {
      label: "Lapis 1 · Harga (Rp 0)",
      text: "Kak, berapa harga Urus Absenku? Bayar bulanan gak?",
    },
    {
      label: "Lapis 1 · Brand 2 (Rp 0)",
      text: "Min, kenapa tombol absen pulang saya terkunci?",
    },
    {
      label: "Lapis 2 · Tanya Alur AI",
      text: "Apakah aplikasi bisa dipakai untuk tim sales yang sering dinas luar kota?",
    },
    {
      label: "Fallback · Di Luar Referensi",
      text: "Bisa request integrasi custom ke ERP SAP internal kantor kami?",
    },
  ];

  const ownerPresets = [
    {
      label: "Self-Chat: Tambah Referensi",
      cmd: "tambah referensi: Jam operasional CS Senin-Sabtu 08.00-20.00 WIB.",
      quoted: "",
    },
    {
      label: "Self-Chat: Kata Kunci",
      cmd: "kata kunci: ongkir, kirim = Gratis ongkir dan setup jarak jauh via WA.",
      quoted: "",
    },
    {
      label: "Self-Chat: Daftar Referensi",
      cmd: "daftar referensi",
      quoted: "",
    },
    {
      label: "#kata (Tambah FAQ)",
      cmd: "#kata garansi = Garansi pendampingan setup via WA sampai aplikasi lancar dipakai ya Kak.",
      quoted: "",
    },
    {
      label: "#info 1 (Referensi Brand 1)",
      cmd: "#info 1 Tersedia sesi onboarding gratis via WhatsApp untuk tim baru setiap Senin-Sabtu.",
      quoted: "",
    },
    {
      label: "#koreksi (+ Quoted)",
      cmd: "#koreksi Jika pelanggan menanyakan garansi, selalu tekankan ada pendampingan gratis via WA tanpa biaya tambahan.",
      quoted: "Mohon maaf, saat ini belum ada informasi garansi.",
    },
    {
      label: "#daftar",
      cmd: "#daftar",
      quoted: "",
    },
    {
      label: "#jeda",
      cmd: "#jeda",
      quoted: "",
    },
    {
      label: "#lanjut",
      cmd: "#lanjut",
      quoted: "",
    },
    {
      label: "#bantuan",
      cmd: "#bantuan",
      quoted: "",
    },
    {
      label: "Uji Limit #info 3",
      cmd: "#info 3 Brand ketiga ini seharusnya ditolak batas paket.",
      quoted: "",
    },
  ];

  async function handleSendCustomer(e: React.FormEvent) {
    e.preventDefault();
    const text = customerInput.trim();
    if (!text) return;
    setCustomerError("");
    setCustomerBusy(true);
    setCustomerInput("");

    setCustomerChat((prev) => [
      ...prev,
      { id: `c-user-${Date.now()}`, role: "customer", text },
    ]);

    try {
      const strictProduct = targetProductId !== "auto";
      const res = await onSimulateCustomer(targetProductId, text, strictProduct);
      const matchedName =
        products.find((p) => p.id === res.matchedProductId)?.name || "";
      setCustomerChat((prev) => [
        ...prev,
        {
          id: `c-bot-${Date.now()}`,
          role: "cs",
          text:
            res.reply ||
            "(Pesan tunggu dimatikan; pertanyaan dieskalasi ke WA Pemilik)",
          replyType: res.replyType,
          costEstimate: res.costEstimate,
          responseTimeMs: res.responseTimeMs,
          model: res.model,
          reason: res.reason,
          matchedProductName: matchedName,
          escalationMessage: res.escalationMessage,
        },
      ]);
    } catch (err) {
      setCustomerError(
        err instanceof Error ? err.message : "Gagal menjalankan simulasi pelanggan."
      );
    } finally {
      setCustomerBusy(false);
    }
  }

  async function handleSendOwner(e: React.FormEvent) {
    e.preventDefault();
    const cmd = ownerInput.trim();
    if (!cmd) return;
    const quoted = quotedInput.trim();
    setOwnerError("");
    setOwnerBusy(true);
    setOwnerInput("");

    setOwnerChat((prev) => [
      ...prev,
      {
        id: `o-cmd-${Date.now()}`,
        role: "owner",
        text: cmd,
        quotedText: quoted || undefined,
      },
    ]);

    try {
      const res = await onRunOwnerCommand({
        command: cmd,
        productId: targetProductId !== "auto" ? targetProductId : activeProducts[0]?.id,
        quotedText: quoted,
      });
      setQuotedInput("");
      setOwnerChat((prev) => [
        ...prev,
        {
          id: `o-bot-${Date.now()}`,
          role: "bot",
          text: res.reply || "(Perintah diterima)",
          commandType: res.commandType,
          ok: res.ok,
        },
      ]);
    } catch (err) {
      setOwnerError(
        err instanceof Error ? err.message : "Gagal menjalankan perintah WA Pemilik."
      );
    } finally {
      setOwnerBusy(false);
    }
  }

  const quotaPct =
    subscription.monthlyAiQuota > 0
      ? Math.min(
          100,
          Math.round((subscription.monthlyAiUsed / subscription.monthlyAiQuota) * 100)
        )
      : 100;

  return (
    <div className="space-y-5">
      {/* Mode Switch Header */}
      <div className="rounded-2xl border border-cream-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-cocoa-900">
              Simulator Uji Alur Komersial (2 Mode)
            </h2>
            <p className="mt-0.5 text-xs text-cocoa-600">
              Uji balasan Hybrid 2 Lapis sebagai Pelanggan atau latih CS langsung lewat perintah{" "}
              <code className="rounded bg-cream-100 px-1 py-0.5 font-mono">#</code> sebagai WA
              Pemilik.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                isPaused
                  ? "bg-amber-100 text-amber-900"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {isPaused ? (
                <PauseCircle className="h-3.5 w-3.5" />
              ) : (
                <PlayCircle className="h-3.5 w-3.5" />
              )}
              CS: {isPaused ? "Dijeda" : "Aktif"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-cream-100 px-2.5 py-1 text-xs font-semibold text-cocoa-800">
              <Sparkles className="h-3.5 w-3.5 text-caramel-600" />
              Kuota AI: {subscription.monthlyAiUsed.toLocaleString("id-ID")} /{" "}
              {subscription.monthlyAiQuota.toLocaleString("id-ID")}
            </span>
          </div>
        </div>

        {/* Prominent 2-Mode Switch */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-cream-200 bg-cream-50 p-1.5">
          <button
            type="button"
            onClick={() => setMode("customer")}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
              mode === "customer"
                ? "bg-cocoa-600 text-white shadow-xs"
                : "text-cocoa-800 hover:bg-cream-100"
            }`}
          >
            <User className="h-4 w-4 shrink-0" />
            <span>Mode Pelanggan</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("owner")}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
              mode === "owner"
                ? "bg-caramel-600 text-white shadow-xs"
                : "text-cocoa-800 hover:bg-cream-100"
            }`}
          >
            <Crown className="h-4 w-4 shrink-0" />
            <span>Mode WA Pemilik (Owner)</span>
          </button>
        </div>

        {/* Live AI Quota Progress */}
        <div className="mt-3">
          <div className="h-2 w-full overflow-hidden rounded-full bg-cream-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                quotaPct >= 100
                  ? "bg-red-600"
                  : quotaPct >= 80
                  ? "bg-amber-500"
                  : "bg-caramel-500"
              }`}
              style={{ width: `${quotaPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Split: Interactive Chat + Live State / Corrections Summary */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="flex flex-col rounded-2xl border border-cream-200 bg-white p-4 shadow-2xs sm:p-5 xl:col-span-8">
          {mode === "customer" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-100 pb-3">
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 text-cocoa-600" />
                  <h3 className="text-sm font-semibold text-cocoa-900">
                    Simulasi Chat Pelanggan
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Pilih brand target simulasi"
                    value={targetProductId}
                    onChange={(e) => setTargetProductId(e.target.value)}
                    className="max-w-[220px] rounded-xl border border-cream-200 bg-cream-50 px-2.5 py-1.5 text-xs font-medium text-cocoa-900 outline-none focus:border-caramel-500"
                  >
                    <option value="auto">
                      Otomatis ({activeProducts.length} Brand Aktif)
                    </option>
                    {activeProducts.map((p, idx) => (
                      <option key={p.id} value={p.id}>
                        Brand {idx + 1}: {p.name}
                      </option>
                    ))}
                  </select>
                  {customerChat.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCustomerChat([])}
                      className="rounded-lg border border-cream-200 p-1.5 text-cocoa-600 hover:bg-cream-100"
                      aria-label="Bersihkan chat simulasi"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Conversation Area */}
              <div className="mt-3 flex min-h-[260px] max-h-[420px] flex-1 flex-col gap-3 overflow-y-auto rounded-2xl border border-cream-200/80 bg-cream-50/70 p-3.5">
                {customerChat.length === 0 ? (
                  <div className="my-auto text-center text-xs text-cocoa-600">
                    Ketik pertanyaan pelanggan di bawah atau klik salah satu contoh cepat untuk
                    menguji alur Lapis 1 (Kata Kunci Rp 0) → Lapis 2 (API Gemini) → Fallback.
                  </div>
                ) : (
                  customerChat.map((bubble) =>
                    bubble.role === "customer" ? (
                      <div key={bubble.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-tr-xs bg-cocoa-600 px-3.5 py-2.5 text-sm text-white shadow-2xs">
                          <p className="whitespace-pre-wrap leading-relaxed">{bubble.text}</p>
                        </div>
                      </div>
                    ) : (
                      <div key={bubble.id} className="flex justify-start">
                        <div className="max-w-[90%] space-y-2 rounded-2xl rounded-tl-xs border border-cream-200 bg-white px-3.5 py-3 text-sm text-cocoa-900 shadow-2xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <ReplyTypeBadge
                              replyType={bubble.replyType || "fallback"}
                              model={bubble.model}
                            />
                            {typeof bubble.responseTimeMs === "number" && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-cream-100 px-2 py-0.5 text-[11px] font-medium text-cocoa-700">
                                <Clock className="h-3 w-3" />
                                {bubble.responseTimeMs} ms
                              </span>
                            )}
                            {bubble.matchedProductName && (
                              <span className="rounded-full bg-cream-50 px-2 py-0.5 text-[11px] text-cocoa-600 ring-1 ring-cream-200">
                                {bubble.matchedProductName}
                              </span>
                            )}
                          </div>
                          <p className="whitespace-pre-wrap leading-relaxed">{bubble.text}</p>
                          {bubble.reason && (
                            <p className="text-[11px] text-cocoa-600">
                              Alasan: {bubble.reason}
                            </p>
                          )}
                          {bubble.escalationMessage && (
                            <div className="rounded-xl border border-sand-300/70 bg-cream-50 p-2.5 text-[11px] text-cocoa-800">
                              <p className="font-semibold text-caramel-600">
                                Eskalasi ke WA Pemilik:
                              </p>
                              <pre className="mt-1 whitespace-pre-wrap font-sans">
                                {bubble.escalationMessage}
                              </pre>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  )
                )}
              </div>

              {/* Quick sample buttons */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {customerPresets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setCustomerInput(preset.text)}
                    className="rounded-full border border-cream-200 bg-cream-50 px-2.5 py-1 text-xs font-medium text-cocoa-700 transition hover:border-sand-300 hover:bg-cream-100 hover:text-cocoa-900"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {customerError && (
                <div className="mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {customerError}
                </div>
              )}

              <form onSubmit={handleSendCustomer} className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={customerInput}
                  onChange={(e) => setCustomerInput(e.target.value)}
                  placeholder="Tulis pertanyaan pelanggan..."
                  className="min-w-0 flex-1 rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={customerBusy || !customerInput.trim()}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-cocoa-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cocoa-800 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {customerBusy ? "Mengirim..." : "Kirim Pesan"}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-100 pb-3">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-caramel-600" />
                  <h3 className="text-sm font-semibold text-cocoa-900">
                    Simulasi Perintah WA Pemilik (Owner)
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-cream-100 px-2.5 py-1 text-[11px] font-medium text-cocoa-700">
                    {workerOnline ? "Eksekusi ke Worker Nyata" : "Eksekusi Lokal Real-Time"}
                  </span>
                  {ownerChat.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setOwnerChat([])}
                      className="rounded-lg border border-cream-200 p-1.5 text-cocoa-600 hover:bg-cream-100"
                      aria-label="Bersihkan chat owner"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Owner Chat Bubbles */}
              <div className="mt-3 flex min-h-[240px] max-h-[380px] flex-1 flex-col gap-3 overflow-y-auto rounded-2xl border border-cream-200/80 bg-cream-50/70 p-3.5">
                {ownerChat.length === 0 ? (
                  <div className="my-auto text-center text-xs text-cocoa-600">
                    Kirim perintah <code className="font-mono">#kata</code>,{" "}
                    <code className="font-mono">#info</code>,{" "}
                    <code className="font-mono">#koreksi</code>,{" "}
                    <code className="font-mono">#daftar</code>,{" "}
                    <code className="font-mono">#jeda</code>,{" "}
                    <code className="font-mono">#lanjut</code>, atau{" "}
                    <code className="font-mono">#bantuan</code> untuk memperbarui data CS secara
                    langsung!
                  </div>
                ) : (
                  ownerChat.map((bubble) =>
                    bubble.role === "owner" ? (
                      <div key={bubble.id} className="flex justify-end">
                        <div className="max-w-[88%] rounded-2xl rounded-tr-xs bg-caramel-600 px-3.5 py-2.5 text-sm text-white shadow-2xs">
                          {bubble.quotedText && (
                            <div className="mb-1.5 rounded-lg border-l-2 border-gold-400 bg-black/15 px-2.5 py-1.5 text-[11px] text-cream-100">
                              <span className="font-semibold">Reply ke:</span> {bubble.quotedText}
                            </div>
                          )}
                          <p className="whitespace-pre-wrap font-mono text-xs leading-relaxed sm:text-sm">
                            {bubble.text}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div key={bubble.id} className="flex justify-start">
                        <div className="max-w-[90%] space-y-1.5 rounded-2xl rounded-tl-xs border border-cream-200 bg-white px-3.5 py-3 text-xs leading-relaxed text-cocoa-900 shadow-2xs sm:text-sm">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                bubble.ok
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-900"
                              }`}
                            >
                              {bubble.ok ? "Konfirmasi WA" : "Peringatan"} · #{bubble.commandType}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap">{bubble.text}</p>
                        </div>
                      </div>
                    )
                  )
                )}
              </div>

              {/* Preset chips for EVERY owner command */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {ownerPresets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setOwnerInput(preset.cmd);
                      setQuotedInput(preset.quoted);
                    }}
                    className="rounded-full border border-cream-200 bg-cream-50 px-2.5 py-1 text-xs font-medium text-cocoa-700 transition hover:border-sand-300 hover:bg-cream-100 hover:text-cocoa-900"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {ownerError && (
                <div className="mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {ownerError}
                </div>
              )}

              <form onSubmit={handleSendOwner} className="mt-3 space-y-2.5">
                <div>
                  <label
                    htmlFor="sim-quoted-text"
                    className="mb-1 block text-[11px] font-medium text-cocoa-600"
                  >
                    Teks Pesan yang Di-Reply / Quoted (opsional, khusus tes #koreksi)
                  </label>
                  <input
                    id="sim-quoted-text"
                    type="text"
                    value={quotedInput}
                    onChange={(e) => setQuotedInput(e.target.value)}
                    placeholder="Contoh: Jawaban bot sebelumnya yang ingin dikoreksi..."
                    className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-xs text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                  />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={ownerInput}
                    onChange={(e) => setOwnerInput(e.target.value)}
                    placeholder="Contoh: tambah referensi: Buka 08-20 WIB atau #kata ongkir = Gratis ongkir"
                    className="min-w-0 flex-1 rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 font-mono text-xs text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white sm:text-sm"
                  />
                  <button
                    type="submit"
                    disabled={ownerBusy || !ownerInput.trim()}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-caramel-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cocoa-800 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {ownerBusy ? "Menjalankan..." : "Kirim Perintah"}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>

        {/* Right Panel: Live Brand Snapshot + Owner Corrections Summary */}
        <aside className="space-y-4 xl:col-span-4">
          <div className="rounded-2xl border border-cream-200 bg-white p-4 shadow-2xs">
            <h3 className="text-sm font-semibold text-cocoa-900">
              Brand Aktif ({activeProducts.length}/{subscription.maxProducts})
            </h3>
            <div className="mt-3 space-y-2.5">
              {activeProducts.map((p, idx) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-cream-200 bg-cream-50/80 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-cocoa-900">
                      {idx + 1}. {p.name}
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-cocoa-700 ring-1 ring-cream-200">
                      {p.autoReplies.filter((f) => f.enabled).length} kata kunci
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-cocoa-600">
                    {p.productReference || "Belum ada referensi produk."}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-cream-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-caramel-600" />
                <h3 className="text-sm font-semibold text-cocoa-900">
                  Aturan Koreksi Owner ({corrections.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={onNavigateProducts}
                className="text-xs font-semibold text-caramel-600 hover:underline"
              >
                Kelola
              </button>
            </div>
            <p className="mt-1 text-[11px] text-cocoa-600">
              Prioritas tertinggi pada prompt AI Gemini. Tambah cepat lewat{" "}
              <code className="rounded bg-cream-100 px-1 font-mono">#koreksi</code>.
            </p>

            <div className="mt-3 space-y-2">
              {corrections.length === 0 ? (
                <p className="rounded-xl bg-cream-50 p-3 text-xs text-cocoa-600">
                  Belum ada aturan koreksi. Coba kirim perintah <code>#koreksi</code> di Mode WA
                  Pemilik!
                </p>
              ) : (
                corrections.slice(0, 4).map((cor) => (
                  <div
                    key={cor.id}
                    className="rounded-xl border border-sand-300/60 bg-cream-50 p-2.5 text-xs"
                  >
                    <p className="font-medium text-cocoa-900">{cor.rule}</p>
                    {cor.quotedContext && (
                      <p className="mt-1 truncate text-[11px] text-cocoa-600">
                        Reply: &ldquo;{cor.quotedContext}&rdquo;
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function ReplyTypeBadge({
  replyType,
  model,
}: {
  replyType: SimulationResult["replyType"];
  model?: string;
}) {
  if (replyType === "keyword") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
        <Zap className="h-3 w-3" />
        Lapis 1 · Kata Kunci (Rp 0)
      </span>
    );
  }
  if (replyType === "gemini") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-cream-200 px-2.5 py-0.5 text-[11px] font-semibold text-cocoa-900">
        <Sparkles className="h-3 w-3 text-caramel-600" />
        Lapis 2 · API Gemini {model ? `(${model})` : ""}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
      <Clock className="h-3 w-3" />
      Fallback
    </span>
  );
}
