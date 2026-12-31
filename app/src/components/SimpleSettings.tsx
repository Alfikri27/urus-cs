"use client";

import React, { useState } from "react";
import type { ConfirmRequest } from "@/lib/types";
import { checkDelay, DEFAULT_DELAY_SEC, describeDelay } from "@/lib/reply-delay";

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
    // Tidak ada pada bridge lama.
    replyDelaySec?: number;
    replyDelayJitterSec?: number;
    showTyping?: boolean;
  };
  archivedWorker: { waitingMessage?: string; ownerWaNumber?: string; autoReplyPaused?: boolean };
}

export type SettingsForm = Pick<
  DashboardSettings["airin"],
  "csName" | "autoReplyFaq" | "holdingReplyEnabled" | "webhookEnabled" | "waitingMessage"
> & { replyDelaySec: number; replyDelayJitterSec: number; showTyping: boolean };

// Di dalam form, detik disimpan sebagai teks supaya bisa diketik bebas.
type FormState = Omit<SettingsForm, "replyDelaySec" | "replyDelayJitterSec"> & { replyDelaySec: string; replyDelayJitterSec: string };

const TOGGLES = [
  ["autoReplyFaq", "Balasan FAQ otomatis", "Pertanyaan umum dijawab langsung dari daftar FAQ."],
  ["holdingReplyEnabled", "Pesan \"mohon tunggu\"", "Kirim pesan singkat selagi CS mencari jawaban."],
  ["webhookEnabled", "Teruskan pertanyaan sulit ke admin", "Bila mati, pertanyaan tetap ditandai menunggu di menu Chat."],
] as const;

const TYPING_TOGGLE = ["showTyping", "Tampilkan sedang mengetik", "Selama jeda, pelanggan melihat status \"sedang mengetik\" bila WhatsApp mendukungnya."] as const;

const LABELS: Record<keyof SettingsForm, string> = {
  replyDelaySec: "jeda balasan",
  replyDelayJitterSec: "acak jeda",
  showTyping: "tampilkan sedang mengetik",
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
  const delaySupported = typeof airin.replyDelaySec === "number";
  const initial: FormState = {
    csName: airin.csName,
    autoReplyFaq: airin.autoReplyFaq,
    holdingReplyEnabled: airin.holdingReplyEnabled,
    webhookEnabled: airin.webhookEnabled,
    waitingMessage: airin.waitingMessage,
    replyDelaySec: String(airin.replyDelaySec ?? DEFAULT_DELAY_SEC),
    replyDelayJitterSec: String(airin.replyDelayJitterSec ?? 0),
    showTyping: airin.showTyping ?? false,
  };
  const [form, setForm] = useState(initial);
  const changed = (Object.keys(initial) as Array<keyof FormState>).filter((k) => form[k] !== initial[k]);
  const nameOk = form.csName.trim().length >= 2;
  const textOk = form.waitingMessage.trim().length >= 5;
  const { delay, jitter, delayError, jitterError } = checkDelay(form.replyDelaySec, form.replyDelayJitterSec);
  const delayOk = !delayError && !jitterError;
  const delayChanged = changed.includes("replyDelaySec") || changed.includes("replyDelayJitterSec");

  const toggle = ([key, label, hint]: readonly [keyof FormState & ("showTyping" | (typeof TOGGLES)[number][0]), string, string], disabled: boolean) => (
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
        disabled={disabled}
        onClick={() => setForm({ ...form, [key]: !form[key] })}
        className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40 ${form[key] ? "bg-emerald-600" : "bg-cocoa-600/30"}`}
      >
        <span className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${form[key] ? "translate-x-5" : ""}`} />
      </button>
    </div>
  );

  const seconds = (key: "replyDelaySec" | "replyDelayJitterSec", width: string, error: string) => (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      maxLength={3}
      autoComplete="off"
      value={form[key]}
      disabled={!delaySupported}
      aria-invalid={Boolean(error)}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      className={`${field} ${width} disabled:opacity-50`}
    />
  );

  return (
    <section className="rounded-2xl border border-cream-200 bg-white px-3 py-3 sm:px-4" data-testid="settings">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          requestConfirm({
            title: "Simpan pengaturan CS?",
            message: `Yang berubah: ${changed.map((k) => LABELS[k]).join(", ")}. ${delayChanged ? `${describeDelay(delay!, jitter!)} ` : ""}Berlaku untuk balasan ke pelanggan.`,
            confirmLabel: "Simpan",
            onConfirm: () => onSave({ ...form, replyDelaySec: delay!, replyDelayJitterSec: jitter! }),
          });
        }}
        className="space-y-4"
      >
        <label className="block text-sm font-semibold text-cocoa-900">
          Nama CS
          <input type="text" value={form.csName} maxLength={40} onChange={(e) => setForm({ ...form, csName: e.target.value })} className={field} />
        </label>

        <div className="divide-y divide-cream-200">
          {TOGGLES.map((t) => toggle(t, t[0] === "webhookEnabled" && airin.webhookAvailable === false && !form.webhookEnabled))}
        </div>

        <div className="space-y-3 border-b border-cream-200 pb-1">
          <div>
            <label className="block text-sm font-semibold text-cocoa-900">
              Jeda balasan (detik)
              {seconds("replyDelaySec", "block !w-32", delayError)}
            </label>
            <p className="mt-1 text-xs text-cocoa-600">Bot menunggu sekian detik sebelum membalas. Isi 0 untuk membalas langsung.</p>
            {delayError && <p role="alert" className="mt-1 text-xs font-semibold text-red-700">{delayError}</p>}
          </div>
          <div>
            <label className="flex items-center gap-2 text-xs font-semibold text-cocoa-700">
              Acak ± (detik)
              {seconds("replyDelayJitterSec", "!mt-0 !w-20", jitterError)}
            </label>
            <p className="mt-1 text-xs text-cocoa-600">Opsional. 0 = jeda selalu sama.</p>
            {jitterError && <p role="alert" className="mt-1 text-xs font-semibold text-red-700">{jitterError}</p>}
          </div>
          {toggle(TYPING_TOGGLE, !delaySupported)}
          {!delaySupported && (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
              Jeda balasan belum bisa diatur: program CS di komputer perlu diperbarui dulu. Pengaturan lain tetap bisa disimpan.
            </p>
          )}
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
          <button type="submit" disabled={!changed.length || !nameOk || !textOk || !delayOk} className="rounded-xl bg-cocoa-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            Simpan
          </button>
        </div>
      </form>
    </section>
  );
}
