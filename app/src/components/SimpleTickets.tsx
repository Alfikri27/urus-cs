"use client";

import React, { useState } from "react";
import type { ConfirmRequest, EscalationTicket, ProductProfile } from "@/lib/types";
import { formatShortTime } from "@/lib/cs-utils";

interface Props {
  tickets: EscalationTicket[];
  products: ProductProfile[];
  requestConfirm: (req: ConfirmRequest) => void;
  onReply: (ticket: EscalationTicket, answer: string, saveToFaq: boolean) => Promise<void>;
  onDismiss: (ticket: EscalationTicket) => Promise<void>;
}

const isTest = (t: EscalationTicket) => String(t.customerJid || "").startsWith("simulasi");

export default function SimpleTickets({ tickets, products, requestConfirm, onReply, onDismiss }: Props) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [skipFaq, setSkipFaq] = useState<Record<string, boolean>>({});
  const [showTests, setShowTests] = useState(false);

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
        Dashboard tidak mengirim WhatsApp. Balasan ke pelanggan dikirim manual dari WhatsApp Anda.
      </p>
      <div className="mt-3 space-y-3">
        {visible.map((ticket) => {
          const draft = drafts[ticket.id] || "";
          const fromWorker = ticket.source !== "airin";
          const saveToFaq = fromWorker && !skipFaq[ticket.id];
          const product = products.find((p) => p.id === ticket.productId)?.name || ticket.productId || "Produk belum diketahui";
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
                Sumber: {fromWorker ? "data worker lama (salinan)" : `CS Airin — ${ticket.reason}`}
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
              {fromWorker && (
                <label className="mt-2 flex items-center gap-2 text-xs text-cocoa-800">
                  <input type="checkbox" checked={saveToFaq} onChange={(e) => setSkipFaq((p) => ({ ...p, [ticket.id]: !e.target.checked }))} className="h-4 w-4 accent-cocoa-600" />
                  Simpan ke FAQ dashboard (belum dipakai CS Airin)
                </label>
              )}
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    requestConfirm({
                      title: `Abaikan ${label}?`,
                      message: "Tiket ditandai diabaikan. Riwayatnya tetap tersimpan.",
                      confirmLabel: "Abaikan",
                      variant: "danger",
                      onConfirm: () => onDismiss(ticket),
                    })
                  }
                  className="rounded-xl border border-cream-200 bg-white px-4 py-2 text-sm font-medium text-cocoa-700"
                >
                  Abaikan
                </button>
                <button
                  type="button"
                  disabled={!draft.trim()}
                  onClick={() =>
                    requestConfirm({
                      title: `Simpan jawaban ${label}?`,
                      message: `Jawaban hanya dicatat di dashboard, TIDAK dikirim ke pelanggan${saveToFaq ? ", dan ditambahkan ke FAQ dashboard." : "."}`,
                      confirmLabel: "Simpan",
                      onConfirm: () => onReply(ticket, draft.trim(), saveToFaq),
                    })
                  }
                  className="rounded-xl bg-cocoa-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Simpan jawaban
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
