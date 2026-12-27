"use client";

import React, { useRef, useState } from "react";
import type { ConfirmRequest, EscalationTicket, ProductProfile } from "@/lib/types";
import { formatShortTime } from "@/lib/cs-utils";

interface Props {
  tickets: EscalationTicket[];
  products: ProductProfile[];
  requestConfirm: (req: ConfirmRequest) => void;
  onReply: (ticket: EscalationTicket, answer: string, saveToFaq: boolean) => Promise<void>;
  onSend: (ticket: EscalationTicket, answer: string, saveToFaq: boolean) => Promise<void>;
  onDismiss: (ticket: EscalationTicket) => Promise<void>;
  onOpenChat: (ticket: EscalationTicket) => Promise<void>;
}

const isTest = (t: EscalationTicket) => String(t.customerJid || "").startsWith("simulasi");

export default function SimpleTickets({ tickets, products, requestConfirm, onReply, onSend, onDismiss, onOpenChat }: Props) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [skipFaq, setSkipFaq] = useState<Record<string, boolean>>({});
  const [showTests, setShowTests] = useState(false);
  const [sendingIds, setSendingIds] = useState<Record<string, boolean>>({});
  const inFlight = useRef(new Set<string>()); // menahan klik ganda sebelum layar sempat diperbarui

  async function send(ticket: EscalationTicket, answer: string, saveToFaq: boolean) {
    if (inFlight.current.has(ticket.id)) return;
    inFlight.current.add(ticket.id);
    setSendingIds((p) => ({ ...p, [ticket.id]: true }));
    try {
      await onSend(ticket, answer, saveToFaq);
      setDrafts((p) => ({ ...p, [ticket.id]: "" }));
    } finally {
      inFlight.current.delete(ticket.id);
      setSendingIds((p) => ({ ...p, [ticket.id]: false }));
    }
  }

  const pending = tickets.filter((t) => t.status === "pending");
  const tests = pending.filter(isTest).length;
  const visible = pending.filter((t) => showTests || !isTest(t));

  return (
    <section>
      <h2 className="text-base font-bold text-cocoa-900">Pertanyaan yang perlu dijawab</h2>
      {visible.length === 0 && (
        <p className="mt-3 rounded-2xl border border-cream-200 bg-white p-4 text-sm text-cocoa-600">
          Tidak ada pertanyaan pelanggan yang menunggu.
        </p>
      )}
      <p className="mt-1 text-xs text-amber-800">
        Tombol &quot;Kirim ke pelanggan&quot; mengirim balasan lewat WhatsApp CS Airin. Tiket tanpa nomor hanya bisa dicatat.
      </p>
      <div className="mt-3 space-y-3">
        {visible.map((ticket) => {
          const draft = drafts[ticket.id] || "";
          const fromWorker = ticket.source !== "airin";
          const saveToFaq = fromWorker && !skipFaq[ticket.id];
          const product = products.find((p) => p.id === ticket.productId)?.name || ticket.productId || "Produk belum diketahui";
          const canSend = ticket.canSend === true;
          const isSending = Boolean(sendingIds[ticket.id]) || ticket.sendState === "sending";
          const unverified = ticket.sendState === "unverified";
          const label = ticket.ticketNumber ? `tiket #${ticket.ticketNumber}` : `tiket ${ticket.customerName}`;
          return (
            <article key={ticket.id} className="rounded-2xl border border-sand-300 bg-white p-4">
              <p className="break-words text-xs text-cocoa-600">
                {ticket.ticketNumber ? `#${ticket.ticketNumber} · ` : ""}
                {product}
                {ticket.createdAt ? ` · ${formatShortTime(ticket.createdAt)}` : ""}
                {isTest(ticket) ? " · tiket uji" : ""}
              </p>
              <p className="break-words text-[11px] text-cocoa-600">
                Dari: {fromWorker ? "catatan aplikasi lama" : `CS Airin — ${ticket.reason}`}
              </p>
              <p className="mt-2 break-words text-sm text-cocoa-900">
                <span className="font-semibold">{ticket.customerName}:</span> {ticket.customerQuestion}
              </p>
              <textarea
                rows={2}
                value={draft}
                onChange={(e) => setDrafts((p) => ({ ...p, [ticket.id]: e.target.value }))}
                placeholder="Tulis jawaban..."
                aria-label={`Jawaban ${label}`}
                className="mt-3 w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-base text-cocoa-900 outline-none focus:border-caramel-500 sm:text-sm"
              />
              {!canSend && (
                <p className="mt-2 break-words text-xs text-cocoa-600">
                  Tidak bisa dikirim dari sini. {ticket.sendBlockedReason || "Bridge CS Airin belum mendukung kirim balasan."}
                </p>
              )}
              {unverified && (
                <p className="mt-2 break-words text-xs font-medium text-red-700">
                  Kiriman sebelumnya belum terkonfirmasi. Cek chat pelanggan di WhatsApp sebelum mengirim ulang.
                </p>
              )}
              {fromWorker && (
                <label className="mt-2 flex items-center gap-2 text-xs text-cocoa-800">
                  <input type="checkbox" checked={saveToFaq} onChange={(e) => setSkipFaq((p) => ({ ...p, [ticket.id]: !e.target.checked }))} className="h-4 w-4 accent-cocoa-600" />
                  Simpan ke FAQ dashboard (belum dipakai CS Airin)
                </label>
              )}
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void onOpenChat(ticket)}
                  className="mr-auto rounded-xl border border-sand-300 bg-cream-50 px-4 py-2 text-sm font-semibold text-cocoa-800"
                >
                  Buka chat
                </button>
                <button
                  type="button"
                  disabled={isSending}
                  onClick={() =>
                    requestConfirm({
                      title: `Abaikan ${label}?`,
                      message: "Tiket ditandai diabaikan. Riwayatnya tetap tersimpan.",
                      confirmLabel: "Abaikan",
                      variant: "danger",
                      onConfirm: () => onDismiss(ticket),
                    })
                  }
                  className="rounded-xl border border-cream-200 bg-white px-4 py-2 text-sm font-medium text-cocoa-700 disabled:opacity-50"
                >
                  Abaikan
                </button>
                <button
                  type="button"
                  disabled={!draft.trim() || isSending}
                  onClick={() =>
                    requestConfirm(
                      canSend
                        ? {
                            title: `${unverified ? "Kirim ulang" : "Kirim"} balasan ${label}?`,
                            message: `${unverified ? "PERHATIAN: kiriman sebelumnya mungkin sudah sampai. " : ""}Balasan AKAN dikirim ke pelanggan via WhatsApp CS Airin dan tidak bisa ditarik dari sini${saveToFaq ? ". Juga ditambahkan ke FAQ dashboard." : "."}`,
                            confirmLabel: "Kirim",
                            onConfirm: () => send(ticket, draft.trim(), saveToFaq),
                          }
                        : {
                            title: `Simpan catatan ${label}?`,
                            message: `Jawaban hanya dicatat di dashboard, TIDAK dikirim ke pelanggan${saveToFaq ? ", dan ditambahkan ke FAQ dashboard." : "."}`,
                            confirmLabel: "Simpan",
                            onConfirm: () => onReply(ticket, draft.trim(), saveToFaq),
                          }
                    )
                  }
                  className="rounded-xl bg-cocoa-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {isSending ? "Mengirim..." : canSend ? "Kirim ke pelanggan" : "Simpan catatan"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {tests > 0 && (
        <button type="button" onClick={() => setShowTests((v) => !v)} className="mt-3 text-xs font-medium text-caramel-600 underline">
          {showTests ? "Sembunyikan" : "Tampilkan"} {tests} tiket uji simulator
        </button>
      )}
    </section>
  );
}
