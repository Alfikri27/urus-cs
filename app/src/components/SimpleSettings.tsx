"use client";

import React, { useState } from "react";
import type { ConfirmRequest } from "@/lib/types";

export interface DashboardSettings {
  airin: {
    csName: string;
    autoReplyFaq: boolean;
    holdingReplyEnabled: boolean;
    webhookEnabled: boolean;
    webhookAvailable?: boolean;
    webhookHost: string | null;
    waitingMessage: string;
    listenerNeedsRestart?: boolean;
  };
  archivedWorker: { waitingMessage?: string; ownerWaNumber?: string; autoReplyPaused?: boolean };
}

export type SettingsForm = Pick<
  DashboardSettings["airin"],
  "csName" | "autoReplyFaq" | "holdingReplyEnabled" | "webhookEnabled" | "waitingMessage"
>;

const TOGGLES = [
  ["autoReplyFaq", "Balasan FAQ otomatis", "Pertanyaan umum dijawab langsung dari daftar FAQ."],
  ["holdingReplyEnabled", "Pesan \"mohon tunggu\"", "Kirim pesan singkat selagi CS mencari jawaban."],
  ["webhookEnabled", "Teruskan pertanyaan sulit ke admin", "Bila mati, pertanyaan tetap ditandai menunggu di menu Chat."],
] as const;

const LABELS: Record<keyof SettingsForm, string> = {
  csName: "nama CS",
  autoReplyFaq: "balasan FAQ otomatis",
  holdingReplyEnabled: "pesan mohon tunggu",
  webhookEnabled: "teruskan ke admin",
  waitingMessage: "teks balasan saat dicek ke admin",
};

const field =
  "mt-1 w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2.5 text-base text-cocoa-900 outline-none focus:border-caramel-500 sm:text-sm";

// Arsip pengaturan worker lama (archivedWorker) tetap tersimpan, hanya tidak ditampilkan.
export default function SimpleSettings({
  settings,
  requestConfirm,
  onSave,
}: {
  settings: DashboardSettings;
  requestConfirm: (req: ConfirmRequest) => void;
  onSave: (form: SettingsForm) => Promise<void>;
}) {
  const { airin } = settings;
  const initial: SettingsForm = {
    csName: airin.csName,
    autoReplyFaq: airin.autoReplyFaq,
    holdingReplyEnabled: airin.holdingReplyEnabled,
    webhookEnabled: airin.webhookEnabled,
    waitingMessage: airin.waitingMessage,
  };
  const [form, setForm] = useState(initial);
  const changed = (Object.keys(initial) as Array<keyof SettingsForm>).filter((k) => form[k] !== initial[k]);
  const nameOk = form.csName.trim().length >= 2;
  const textOk = form.waitingMessage.trim().length >= 5;

  return (
    <section className="rounded-2xl border border-cream-200 bg-white px-3 py-3 sm:px-4" data-testid="settings">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          requestConfirm({
            title: "Simpan pengaturan CS?",
            message: `Yang berubah: ${changed.map((k) => LABELS[k]).join(", ")}. Berlaku untuk balasan ke pelanggan.`,
            confirmLabel: "Simpan",
            onConfirm: () => onSave(form),
          });
        }}
        className="space-y-4"
      >
        <label className="block text-sm font-semibold text-cocoa-900">
          Nama CS
          <input type="text" value={form.csName} maxLength={40} onChange={(e) => setForm({ ...form, csName: e.target.value })} className={field} />
        </label>

        <div className="divide-y divide-cream-200">
          {TOGGLES.map(([key, label, hint]) => (
            <div key={key} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-cocoa-900">{label}</p>
                <p className="text-xs text-cocoa-600">{hint}</p>
              </div>
              <span className="w-10 shrink-0 text-right text-xs font-semibold text-cocoa-600">{form[key] ? "Aktif" : "Mati"}</span>
              <button
                type="button"
                role="switch"
                aria-checked={form[key]}
                aria-label={label}
                disabled={key === "webhookEnabled" && airin.webhookAvailable === false && !form[key]}
                onClick={() => setForm({ ...form, [key]: !form[key] })}
                className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40 ${form[key] ? "bg-emerald-600" : "bg-cocoa-600/30"}`}
              >
                <span className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${form[key] ? "translate-x-5" : ""}`} />
              </button>
            </div>
          ))}
        </div>

        <label className="block text-sm font-semibold text-cocoa-900">
          Balasan saat dicek ke admin
          <textarea rows={3} value={form.waitingMessage} maxLength={500} onChange={(e) => setForm({ ...form, waitingMessage: e.target.value })} className={field} />
        </label>

        {airin.listenerNeedsRestart && (
          <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            Nama CS, teks balasan, dan pesan mohon tunggu baru berlaku setelah program CS di komputer dimulai ulang satu kali.
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={!changed.length} onClick={() => setForm(initial)} className="rounded-xl border border-cream-200 bg-white px-4 py-2.5 text-sm font-medium text-cocoa-700 disabled:opacity-50">
            Batalkan
          </button>
          <button type="submit" disabled={!changed.length || !nameOk || !textOk} className="rounded-xl bg-cocoa-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            Simpan
          </button>
        </div>
      </form>
    </section>
  );
}
