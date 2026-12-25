"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Crown,
  MessageSquareReply,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  XCircle,
  Zap,
} from "lucide-react";
import type {
  ConfirmRequest,
  EscalationTicket,
  ProductProfile,
  ReplyLog,
  ReplySource,
} from "@/lib/types";
import { formatShortTime } from "@/lib/cs-utils";

interface TicketsLogsSectionProps {
  tickets: EscalationTicket[];
  logs: ReplyLog[];
  products: ProductProfile[];
  requestConfirm: (req: ConfirmRequest) => void;
  onReplyTicket: (ticketId: string, answer: string, saveToFaq: boolean) => Promise<void>;
  onDismissTicket: (ticketId: string) => Promise<void>;
  onClearLogs: () => Promise<void>;
}

export default function TicketsLogsSection({
  tickets,
  logs,
  products,
  requestConfirm,
  onReplyTicket,
  onDismissTicket,
  onClearLogs,
}: TicketsLogsSectionProps) {
  const [subTab, setSubTab] = useState<"pending" | "logs">("pending");
  const [logFilter, setLogFilter] = useState<"all" | ReplySource>("all");
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [saveToFaqFlags, setSaveToFaqFlags] = useState<Record<string, boolean>>({});

  const pendingTickets = tickets.filter((t) => t.status === "pending");
  const resolvedTickets = tickets.filter((t) => t.status !== "pending");
  const filteredLogs =
    logFilter === "all" ? logs : logs.filter((l) => l.source === logFilter);

  function getProductName(productId: string): string {
    return products.find((p) => p.id === productId)?.name || productId;
  }

  function handleReplySubmit(ticket: EscalationTicket) {
    const answer = (draftAnswers[ticket.id] || "").trim();
    if (!answer) return;
    const saveToFaq = saveToFaqFlags[ticket.id] !== false;
    requestConfirm({
      title: `Kirim Jawaban Tiket #${ticket.ticketNumber}?`,
      message: saveToFaq
        ? `Apakah Anda yakin ingin mengirim jawaban ini ke ${ticket.customerName} dan menyimpannya ke FAQ produk "${getProductName(ticket.productId)}"?`
        : `Apakah Anda yakin ingin mengirim jawaban ini ke ${ticket.customerName} tanpa menyimpannya ke FAQ?`,
      confirmLabel: "Kirim Jawaban",
      variant: "primary",
      onConfirm: async () => {
        await onReplyTicket(ticket.id, answer, saveToFaq);
        setDraftAnswers((prev) => {
          const next = { ...prev };
          delete next[ticket.id];
          return next;
        });
      },
    });
  }

  function handleDismiss(ticket: EscalationTicket) {
    requestConfirm({
      title: `Abaikan Tiket #${ticket.ticketNumber}?`,
      message: `Apakah Anda yakin ingin menandai pertanyaan dari ${ticket.customerName} sebagai diabaikan?`,
      confirmLabel: "Abaikan Tiket",
      variant: "danger",
      onConfirm: () => onDismissTicket(ticket.id),
    });
  }

  function handleClearAllLogs() {
    requestConfirm({
      title: "Bersihkan Semua Riwayat Balasan?",
      message: `Apakah Anda yakin ingin menghapus ${logs.length} catatan riwayat balasan? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: "Bersihkan Log",
      variant: "danger",
      onConfirm: onClearLogs,
    });
  }

  return (
    <div className="space-y-5">
      {/* Sub-tab header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-cream-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setSubTab("pending")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subTab === "pending"
                ? "bg-cocoa-600 text-white"
                : "text-cocoa-700 hover:bg-cream-100"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Menunggu Jawaban
            {pendingTickets.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  subTab === "pending"
                    ? "bg-white/20 text-white"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {pendingTickets.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab("logs")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subTab === "logs"
                ? "bg-cocoa-600 text-white"
                : "text-cocoa-700 hover:bg-cream-100"
            }`}
          >
            <MessageSquareReply className="h-3.5 w-3.5" />
            Riwayat Balasan ({logs.length})
          </button>
        </div>

        {subTab === "logs" && logs.length > 0 && (
          <button
            type="button"
            onClick={handleClearAllLogs}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 transition hover:bg-red-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Bersihkan Riwayat
          </button>
        )}
      </div>

      {subTab === "pending" ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-8">
            {pendingTickets.length === 0 ? (
              <div className="rounded-2xl border border-cream-200 bg-white p-8 text-center">
                <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
                <p className="mt-3 text-sm font-semibold text-cocoa-900">
                  Tidak ada tiket menunggu jawaban
                </p>
                <p className="mt-1 text-xs text-cocoa-600">
                  Saat AI Gemini tidak yakin menjawab pertanyaan pelanggan, tiket eskalasi akan muncul otomatis di sini.
                </p>
              </div>
            ) : (
              pendingTickets.map((ticket) => {
                const draft = draftAnswers[ticket.id] || "";
                const saveToFaq = saveToFaqFlags[ticket.id] !== false;
                return (
                  <article
                    key={ticket.id}
                    className="rounded-2xl border border-sand-300 bg-white p-5 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                          CS #{ticket.ticketNumber}
                        </span>
                        <span className="rounded-full bg-cream-100 px-2.5 py-0.5 text-xs font-medium text-cocoa-800">
                          {getProductName(ticket.productId)}
                        </span>
                      </div>
                      <span className="text-xs text-cocoa-600">
                        {formatShortTime(ticket.createdAt)}
                      </span>
                    </div>

                    <div className="mt-3 rounded-xl bg-cream-50 p-3.5">
                      <p className="text-xs font-semibold text-cocoa-600">
                        Pertanyaan dari {ticket.customerName}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-cocoa-900">
                        &ldquo;{ticket.customerQuestion}&rdquo;
                      </p>
                    </div>

                    <div className="mt-3 space-y-3">
                      <textarea
                        rows={3}
                        value={draft}
                        onChange={(e) =>
                          setDraftAnswers((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                        }
                        placeholder="Tulis jawaban yang benar untuk diteruskan ke pelanggan..."
                        className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-cocoa-800">
                          <input
                            type="checkbox"
                            checked={saveToFaq}
                            onChange={(e) =>
                              setSaveToFaqFlags((prev) => ({
                                ...prev,
                                [ticket.id]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-sand-300 accent-cocoa-600"
                          />
                          Simpan ke FAQ produk (otomatis 0 kredit berikutnya)
                        </label>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDismiss(ticket)}
                            className="inline-flex items-center gap-1 rounded-xl border border-cream-200 bg-white px-3 py-2 text-xs font-medium text-cocoa-700 hover:bg-cream-100"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Abaikan
                          </button>
                          <button
                            type="button"
                            disabled={!draft.trim()}
                            onClick={() => handleReplySubmit(ticket)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-cocoa-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-cocoa-800 disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Kirim Jawaban
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}

            {resolvedTickets.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-cocoa-600">
                  Tiket Selesai ({resolvedTickets.length})
                </h3>
                {resolvedTickets.slice(0, 8).map((ticket) => (
                  <div
                    key={ticket.id}
                    className="rounded-xl border border-cream-200 bg-white/80 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-cocoa-900">
                        CS #{ticket.ticketNumber} · {ticket.customerName}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          ticket.status === "answered"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-cream-200 text-cocoa-600"
                        }`}
                      >
                        {ticket.status === "answered"
                          ? ticket.savedToFaq
                            ? "Dijawab + Disimpan ke FAQ"
                            : "Dijawab"
                          : "Diabaikan"}
                      </span>
                    </div>
                    <p className="mt-1 text-cocoa-600">Tanya: {ticket.customerQuestion}</p>
                    {ticket.ownerAnswer && (
                      <p className="mt-1 text-cocoa-900">Jawab: {ticket.ownerAnswer}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Swipe-Reply WA Owner Guide */}
          <aside className="rounded-2xl border border-cream-200 bg-cream-100/70 p-5 xl:col-span-4 xl:self-start">
            <h3 className="text-sm font-semibold text-cocoa-900">
              Panduan Swipe-Reply dari WA Pribadi
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-cocoa-700">
              Anda tidak wajib membuka dashboard web untuk menjawab eskalasi. Saat pesan tiket masuk ke WA pribadi Anda:
            </p>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-cocoa-800">
              <li className="rounded-xl bg-white p-3">
                <strong className="text-cocoa-900">1. Balas langsung (Swipe-Reply):</strong>
                <br />
                Jawaban langsung diteruskan ke pelanggan <strong>dan</strong> otomatis disimpan ke FAQ produk.
              </li>
              <li className="rounded-xl bg-white p-3">
                <strong className="text-cocoa-900">2. Awali dengan &ldquo;sekali:&rdquo;</strong>
                <br />
                Contoh: <code className="rounded bg-cream-100 px-1 py-0.5">sekali: Pesanan Anda sudah dikirim hari ini.</code> → diteruskan tanpa disimpan ke FAQ.
              </li>
              <li className="rounded-xl bg-white p-3">
                <strong className="text-cocoa-900">3. Perintah cepat tambah FAQ:</strong>
                <br />
                <code className="break-all rounded bg-cream-100 px-1 py-0.5 text-[11px]">
                  #tambah-faq sabak-sentral-land: Sertifikat apa? | SHM pecah per bidang.
                </code>
              </li>
            </ul>
          </aside>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: "Semua" },
              { id: "template_local", label: "Lapis 1 · Kata Kunci" },
              { id: "gemini_ai", label: "Lapis 2 · Gemini" },
              { id: "fallback", label: "Fallback" },
              { id: "owner_self_chat", label: "Self-Chat WA" },
              { id: "owner_command", label: "Perintah Owner" },
              { id: "owner_reply", label: "Balasan Owner" },
              { id: "waiting_escalation", label: "Eskalasi" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLogFilter(item.id as "all" | ReplySource)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  logFilter === item.id
                    ? "bg-cocoa-600 text-white"
                    : "border border-cream-200 bg-white text-cocoa-800 hover:bg-cream-100"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {filteredLogs.length === 0 ? (
            <div className="rounded-2xl border border-cream-200 bg-white p-8 text-center text-xs text-cocoa-600">
              Belum ada riwayat balasan untuk filter ini.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLogs.map((log) => (
                <article
                  key={log.id}
                  className="rounded-2xl border border-cream-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <LogSourceBadge source={log.source} />
                      <span className="text-xs font-semibold text-cocoa-900">
                        {log.customerName}
                      </span>
                      <span className="rounded-full bg-cream-100 px-2 py-0.5 text-[11px] text-cocoa-600">
                        {getProductName(log.productId)}
                      </span>
                      {typeof log.responseTimeMs === "number" && (
                        <span className="rounded-full bg-cream-50 px-2 py-0.5 text-[11px] text-cocoa-600 ring-1 ring-cream-200">
                          {log.responseTimeMs} ms
                        </span>
                      )}
                      {log.costEstimate && (
                        <span className="rounded-full bg-cream-50 px-2 py-0.5 text-[11px] font-medium text-cocoa-700 ring-1 ring-cream-200">
                          {log.costEstimate}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-cocoa-600">
                      {formatShortTime(log.createdAt)}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="rounded-xl bg-cream-50 p-3">
                      <p className="text-[11px] font-semibold text-cocoa-600">Pesan Pelanggan</p>
                      <p className="mt-1 text-xs leading-relaxed text-cocoa-900">
                        {log.customerMessage}
                      </p>
                    </div>
                    <div className="rounded-xl bg-cream-100/60 p-3">
                      <p className="text-[11px] font-semibold text-caramel-600">Balasan CS</p>
                      <p className="mt-1 text-xs leading-relaxed text-cocoa-900">
                        {log.replyMessage}
                      </p>
                    </div>
                  </div>

                  {log.reason && (
                    <p className="mt-2 text-[11px] text-cocoa-600">Catatan: {log.reason}</p>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LogSourceBadge({ source }: { source: ReplySource }) {
  if (source === "template_local") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
        <Zap className="h-3 w-3" />
        Template 0 Kredit
      </span>
    );
  }
  if (source === "gemini_ai") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-cream-200 px-2.5 py-0.5 text-[11px] font-semibold text-cocoa-900">
        <Sparkles className="h-3 w-3 text-caramel-600" />
        AI Gemini
      </span>
    );
  }
  if (source === "owner_reply") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
        <UserCheck className="h-3 w-3" />
        Balasan Owner
      </span>
    );
  }
  if (source === "owner_self_chat") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-cocoa-800 px-2.5 py-0.5 text-[11px] font-semibold text-cream-50">
        <Crown className="h-3 w-3 text-gold-400" />
        Self-Chat WA Pemilik
      </span>
    );
  }
  if (source === "owner_command") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-caramel-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-caramel-600">
        <Crown className="h-3 w-3" />
        Perintah Owner WA
      </span>
    );
  }
  if (source === "fallback") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
        <ShieldAlert className="h-3 w-3" />
        Fallback
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-cream-100 px-2.5 py-0.5 text-[11px] font-semibold text-cocoa-700">
      <Clock className="h-3 w-3" />
      Pesan Tunggu
    </span>
  );
}
