"use client";

import React, { useEffect, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Crown,
  KeyRound,
  MessageSquarePlus,
  Plug,
  Save,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  UserCog,
} from "lucide-react";
import type {
  ConfirmRequest,
  CsSettings,
  LicenseStatus,
  SelfChatReferenceItem,
  SubscriptionInfo,
} from "@/lib/types";
import { formatShortTime, validateWaNumber } from "@/lib/cs-utils";
import SubscriptionMeter from "./SubscriptionMeter";

interface SettingsSectionProps {
  subscription: SubscriptionInfo;
  accountCount: number;
  productCount: number;
  settings: CsSettings;
  selfChatReferences: SelfChatReferenceItem[];
  hasGeminiKey: boolean;
  workerUrl: string;
  workerOnline: boolean;
  requestConfirm: (req: ConfirmRequest) => void;
  onSaveSettings: (patch: Partial<CsSettings>) => Promise<void>;
  onSaveSubscription: (patch: Partial<SubscriptionInfo>) => Promise<void>;
  onSaveGeminiKey: (apiKey: string) => Promise<void>;
  onDeleteGeminiKey: () => Promise<void>;
  onSaveWorkerUrl: (url: string) => Promise<void>;
}

export default function SettingsSection({
  subscription,
  accountCount,
  productCount,
  settings,
  selfChatReferences,
  hasGeminiKey,
  workerUrl,
  workerOnline,
  requestConfirm,
  onSaveSettings,
  onSaveSubscription,
  onSaveGeminiKey,
  onDeleteGeminiKey,
  onSaveWorkerUrl,
}: SettingsSectionProps) {
  const [ownerWa, setOwnerWa] = useState(settings.ownerWaNumber);
  const [allowNoteToSelf, setAllowNoteToSelf] = useState(
    settings.allowNoteToSelfCommands !== false
  );
  const [autoReplyPaused, setAutoReplyPaused] = useState(Boolean(settings.autoReplyPaused));
  const [waitingMsg, setWaitingMsg] = useState(settings.waitingMessage);
  const [sendWaiting, setSendWaiting] = useState(settings.sendWaitingMessage);
  const [autoLearn, setAutoLearn] = useState(settings.autoLearnFromOwnerReply);
  const [waError, setWaError] = useState("");

  const [aiEnabled, setAiEnabled] = useState(settings.aiEnabled);
  const [aiModel, setAiModel] = useState(settings.aiModel);
  const [apiKeyInput, setApiKeyInput] = useState("");

  const [workerUrlInput, setWorkerUrlInput] = useState(workerUrl);

  // Subscription editor state
  const [planName, setPlanName] = useState(subscription.planName);
  const [tenantId, setTenantId] = useState(subscription.tenantId);
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatus>(subscription.licenseStatus);
  const [licenseKey, setLicenseKey] = useState(subscription.licenseKey);
  const [maxWaAccounts, setMaxWaAccounts] = useState(String(subscription.maxWaAccounts));
  const [maxProducts, setMaxProducts] = useState(String(subscription.maxProducts));
  const [monthlyAiQuota, setMonthlyAiQuota] = useState(String(subscription.monthlyAiQuota));

  useEffect(() => {
    setOwnerWa(settings.ownerWaNumber);
    setAllowNoteToSelf(settings.allowNoteToSelfCommands !== false);
    setAutoReplyPaused(Boolean(settings.autoReplyPaused));
    setWaitingMsg(settings.waitingMessage);
    setSendWaiting(settings.sendWaitingMessage);
    setAutoLearn(settings.autoLearnFromOwnerReply);
    setAiEnabled(settings.aiEnabled);
    setAiModel(settings.aiModel);
  }, [settings]);

  useEffect(() => {
    setPlanName(subscription.planName);
    setTenantId(subscription.tenantId);
    setLicenseStatus(subscription.licenseStatus);
    setLicenseKey(subscription.licenseKey);
    setMaxWaAccounts(String(subscription.maxWaAccounts));
    setMaxProducts(String(subscription.maxProducts));
    setMonthlyAiQuota(String(subscription.monthlyAiQuota));
  }, [subscription]);

  useEffect(() => {
    setWorkerUrlInput(workerUrl);
  }, [workerUrl]);

  function handleSaveGeneral(e: React.FormEvent) {
    e.preventDefault();
    const check = validateWaNumber(ownerWa);
    if (!check.valid) {
      setWaError(check.error || "Nomor WA tidak valid.");
      return;
    }
    setWaError("");
    requestConfirm({
      title: "Simpan Pengaturan CS & WA Pemilik?",
      message:
        "Apakah Anda yakin ingin menyimpan pengaturan nomor WA Utama Pemilik, izin Note-to-Self, status jeda, dan auto-learn?",
      confirmLabel: "Simpan Pengaturan",
      variant: "primary",
      onConfirm: () =>
        onSaveSettings({
          ownerWaNumber: check.normalized,
          allowNoteToSelfCommands: allowNoteToSelf,
          autoReplyPaused,
          waitingMessage: waitingMsg.trim(),
          sendWaitingMessage: sendWaiting,
          autoLearnFromOwnerReply: autoLearn,
        }),
    });
  }

  function handleSaveSubscriptionForm(e: React.FormEvent) {
    e.preventDefault();
    const parsedMaxWa = Math.max(1, Number(maxWaAccounts) || 1);
    const parsedMaxProd = Math.max(1, Number(maxProducts) || 2);
    const parsedQuota = Math.max(0, Number(monthlyAiQuota) || 0);
    requestConfirm({
      title: "Simpan Perubahan Paket & Lisensi?",
      message: `Simpan paket "${planName.trim()}" (status: ${licenseStatus}, batas WA: ${parsedMaxWa}, batas brand: ${parsedMaxProd}, kuota AI: ${parsedQuota.toLocaleString("id-ID")}/bulan)?`,
      confirmLabel: "Simpan Langganan",
      variant: "primary",
      onConfirm: () =>
        onSaveSubscription({
          planName: planName.trim() || subscription.planName,
          tenantId: tenantId.trim() || subscription.tenantId,
          licenseStatus,
          licenseKey: licenseKey.trim() || subscription.licenseKey,
          maxWaAccounts: parsedMaxWa,
          maxProducts: parsedMaxProd,
          monthlyAiQuota: parsedQuota,
        }),
    });
  }

  function handleSaveAiConfig(e: React.FormEvent) {
    e.preventDefault();
    requestConfirm({
      title: "Simpan Pengaturan AI Gemini?",
      message: `Apakah Anda yakin ingin menyimpan status AI (${aiEnabled ? "Aktif" : "Nonaktif"}) dengan model ${aiModel}?`,
      confirmLabel: "Simpan AI",
      variant: "primary",
      onConfirm: () =>
        onSaveSettings({
          aiEnabled,
          aiModel,
        }),
    });
  }

  function handleSaveKey(e: React.FormEvent) {
    e.preventDefault();
    const key = apiKeyInput.trim();
    if (!key) return;
    requestConfirm({
      title: "Simpan Gemini API Key?",
      message:
        "API Key akan disimpan aman di server Worker lokal dan tidak pernah ditampilkan kembali di browser. Lanjutkan?",
      confirmLabel: "Simpan API Key",
      variant: "primary",
      onConfirm: async () => {
        await onSaveGeminiKey(key);
        setApiKeyInput("");
      },
    });
  }

  function handleDeleteKey() {
    requestConfirm({
      title: "Hapus Gemini API Key?",
      message:
        "Apakah Anda yakin ingin menghapus API Key Gemini yang tersimpan di server Worker? Lapis 2 AI Gemini tidak akan berjalan sampai key baru diisi.",
      confirmLabel: "Hapus API Key",
      variant: "danger",
      onConfirm: onDeleteGeminiKey,
    });
  }

  function handleSaveWorker(e: React.FormEvent) {
    e.preventDefault();
    const url = workerUrlInput.trim();
    if (!url) return;
    requestConfirm({
      title: "Simpan & Uji Koneksi Worker API?",
      message: `Apakah Anda yakin ingin menghubungkan aplikasi Urus CS ke server Worker di "${url}"?`,
      confirmLabel: "Simpan & Uji",
      variant: "primary",
      onConfirm: () => onSaveWorkerUrl(url),
    });
  }

  return (
    <div className="space-y-6">
      <SubscriptionMeter
        subscription={subscription}
        accountCount={accountCount}
        productCount={productCount}
      />

      {/* Input Referensi via WhatsApp Pemilik (Self-Chat) */}
      <section className="space-y-4 rounded-2xl border border-sand-300/80 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cocoa-800 text-gold-400">
              <MessageSquarePlus className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-cocoa-900 sm:text-base">
                Input Referensi via WhatsApp Pemilik
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-cocoa-600">
                Pemilik cukup kirim chat atau bahan informasi ke{" "}
                <strong className="text-cocoa-900">nomor WhatsApp Anda sendiri</strong> (chat ke
                diri sendiri / <em>Message Yourself</em>) untuk menambah, memperbarui, atau
                menghapus referensi CS secara langsung. Chat pelanggan dan chat keluar ke pelanggan
                tidak pernah dapat mengubah referensi.
              </p>
            </div>
          </div>
          <span
            className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              allowNoteToSelf
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            {allowNoteToSelf ? "Self-Chat Aktif" : "Self-Chat Nonaktif"}
          </span>
        </div>

        {/* Contoh format perintah */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              title: "Teks Bebas (Otomatis)",
              example: "Promo akhir bulan gratis instalasi untuk 2 cabang.",
              note: "Otomatis masuk ke referensi brand yang disebut atau brand #1.",
            },
            {
              title: "Tambah Referensi",
              example: "tambah referensi 2: Support ekspor laporan Excel & PDF.",
              note: "Bisa juga pakai referensi: atau info:.",
            },
            {
              title: "Update Referensi",
              example: "update referensi: 08.00-17.00 => 08.00-20.00",
              note: "Ganti bagian teks referensi lama dengan yang baru.",
            },
            {
              title: "Hapus Referensi",
              example: "hapus referensi: promo akhir bulan",
              note: "Hapus berdasarkan potongan teks atau nomor baris.",
            },
            {
              title: "Kata Kunci Instan (Rp 0)",
              example: "kata kunci: ongkir, kirim = Gratis ongkir via WA.",
              note: "Hapus dengan: hapus kata kunci: ongkir.",
            },
            {
              title: "Aturan Koreksi Gemini",
              example: "koreksi: Selalu tawarkan demo gratis terlebih dahulu.",
              note: "Hapus dengan: hapus koreksi: 1. Perintah # lama tetap aktif.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-cream-200 bg-cream-50/80 p-3 text-xs"
            >
              <p className="font-semibold text-cocoa-900">{item.title}</p>
              <p className="mt-1 break-words rounded-lg bg-white px-2.5 py-1.5 font-mono text-[11px] text-cocoa-800 ring-1 ring-cream-200">
                {item.example}
              </p>
              <p className="mt-1.5 text-[11px] text-cocoa-600">{item.note}</p>
            </div>
          ))}
        </div>

        {/* Daftar Referensi dari Self-Chat WA Pemilik */}
        <div className="space-y-2.5 border-t border-cream-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-cocoa-800">
              Riwayat Referensi dari Self-Chat WA ({selfChatReferences.length})
            </h3>
            {!workerOnline && (
              <span className="rounded-full bg-cream-100 px-2.5 py-0.5 text-[11px] font-medium text-cocoa-700">
                Data Pratinjau · Worker Offline
              </span>
            )}
          </div>

          {selfChatReferences.length === 0 ? (
            <div className="rounded-xl border border-dashed border-cream-200 bg-cream-50/50 py-6 text-center text-xs text-cocoa-600">
              Belum ada referensi yang masuk dari self-chat WA pemilik. Kirim pesan ke nomor WA Anda
              sendiri untuk mulai menambahkan referensi.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {selfChatReferences.slice(0, 8).map((ref) => (
                <article
                  key={ref.id}
                  className="rounded-xl border border-cream-200 bg-cream-50/70 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-cocoa-800 px-2 py-0.5 text-[10px] font-semibold text-cream-50">
                        {ref.kind === "referensi"
                          ? "Referensi"
                          : ref.kind === "kata_kunci"
                          ? "Kata Kunci"
                          : "Koreksi"}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          ref.action === "hapus"
                            ? "bg-red-100 text-red-800"
                            : ref.action === "update"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {ref.action === "hapus"
                          ? "Hapus"
                          : ref.action === "update"
                          ? "Update"
                          : "Tambah"}
                      </span>
                      {ref.productName && (
                        <span className="max-w-[160px] truncate rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-cocoa-700 ring-1 ring-cream-200">
                          {ref.productName}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-cocoa-600">
                      {formatShortTime(ref.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2 break-words leading-relaxed text-cocoa-900">{ref.text}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Owner WA & General + Subscription Editor */}
        <div className="space-y-6 xl:col-span-6">
          {/* Pengaturan WA Pemilik & Eskalasi */}
          <form
            onSubmit={handleSaveGeneral}
            className="space-y-4 rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cream-100 text-cocoa-600">
                <UserCog className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-cocoa-900">
                  WA Utama Pemilik &amp; Training Langsung
                </h2>
                <p className="text-xs text-cocoa-600">
                  Atur nomor WA Pemilik untuk perintah <code className="font-mono">#kata</code>,{" "}
                  <code className="font-mono">#info</code>,{" "}
                  <code className="font-mono">#koreksi</code> &amp; eskalasi.
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="owner-wa" className="mb-1 block text-xs font-medium text-cocoa-800">
                Nomor WA Utama Pemilik (628...)
              </label>
              <input
                id="owner-wa"
                type="text"
                value={ownerWa}
                onChange={(e) => {
                  setOwnerWa(e.target.value);
                  setWaError("");
                }}
                placeholder="6281234567890"
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
              {waError && <p className="mt-1 text-xs text-red-600">{waError}</p>}
            </div>

            <div>
              <label htmlFor="waiting-msg" className="mb-1 block text-xs font-medium text-cocoa-800">
                Pesan Tunggu / Fallback Default ke Pelanggan
              </label>
              <textarea
                id="waiting-msg"
                rows={3}
                value={waitingMsg}
                onChange={(e) => setWaitingMsg(e.target.value)}
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
            </div>

            <div className="space-y-2.5">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-cream-50 px-3.5 py-3">
                <div>
                  <p className="text-xs font-semibold text-cocoa-900">
                    Input Referensi &amp; Perintah via Self-Chat WhatsApp (Note-to-Self)
                  </p>
                  <p className="text-[11px] text-cocoa-600">
                    Aktifkan agar pesan yang Anda kirim ke nomor WhatsApp sendiri (chat ke diri
                    sendiri / Message Yourself) otomatis menambah/memperbarui referensi CS, kata
                    kunci, dan koreksi. Pesan keluar ke pelanggan tetap terisolasi.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={allowNoteToSelf}
                  onChange={(e) => setAllowNoteToSelf(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-cocoa-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-cream-50 px-3.5 py-3">
                <div>
                  <p className="text-xs font-semibold text-cocoa-900">
                    Jeda Global Auto-Reply CS (#jeda / #lanjut)
                  </p>
                  <p className="text-[11px] text-cocoa-600">
                    Jika aktif, seluruh auto-reply pelanggan berhenti sementara.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={autoReplyPaused}
                  onChange={(e) => setAutoReplyPaused(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-cocoa-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-cream-50 px-3.5 py-3">
                <div>
                  <p className="text-xs font-semibold text-cocoa-900">
                    Kirim Pesan Tunggu saat Eskalasi
                  </p>
                  <p className="text-[11px] text-cocoa-600">
                    Pelanggan langsung diberi kabar sedang dikonfirmasi ke tim.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={sendWaiting}
                  onChange={(e) => setSendWaiting(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-cocoa-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-cream-50 px-3.5 py-3">
                <div>
                  <p className="text-xs font-semibold text-cocoa-900">
                    Auto-Learn dari Reply WA Owner
                  </p>
                  <p className="text-[11px] text-cocoa-600">
                    Simpan jawaban swipe-reply ke FAQ produk (kecuali diawali &ldquo;sekali:&rdquo;).
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={autoLearn}
                  onChange={(e) => setAutoLearn(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-cocoa-600"
                />
              </label>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cocoa-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cocoa-800"
            >
              <Save className="h-4 w-4" />
              Simpan Pengaturan
            </button>
          </form>

          {/* Paket Langganan & Lisensi */}
          <form
            onSubmit={handleSaveSubscriptionForm}
            className="space-y-4 rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cocoa-800 text-gold-400">
                <Crown className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-cocoa-900">
                  Paket Langganan, Lisensi &amp; Kuota
                </h2>
                <p className="text-xs text-cocoa-600">
                  Kelola status lisensi SaaS, batas nomor WA, batas brand fokus, dan kuota AI
                  bulanan.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-cocoa-800">Nama Paket</label>
                <input
                  type="text"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-cocoa-800">
                  Status Lisensi
                </label>
                <select
                  value={licenseStatus}
                  onChange={(e) => setLicenseStatus(e.target.value as LicenseStatus)}
                  className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                >
                  <option value="active">Aktif (active)</option>
                  <option value="paused">Dijeda (paused)</option>
                  <option value="expired">Kedaluwarsa (expired)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-cocoa-800">Tenant ID</label>
                <input
                  type="text"
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                  className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 font-mono text-xs text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-cocoa-800">
                  Kunci Lisensi
                </label>
                <input
                  type="text"
                  value={licenseKey}
                  onChange={(e) => setLicenseKey(e.target.value)}
                  className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 font-mono text-xs text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-cocoa-800">
                  Maks WA
                </label>
                <input
                  type="number"
                  min={1}
                  value={maxWaAccounts}
                  onChange={(e) => setMaxWaAccounts(e.target.value)}
                  className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-cocoa-800">
                  Maks Brand
                </label>
                <input
                  type="number"
                  min={1}
                  value={maxProducts}
                  onChange={(e) => setMaxProducts(e.target.value)}
                  className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-cocoa-800">
                  Kuota AI/Bln
                </label>
                <input
                  type="number"
                  min={0}
                  value={monthlyAiQuota}
                  onChange={(e) => setMonthlyAiQuota(e.target.value)}
                  className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cocoa-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-cocoa-800"
            >
              <Save className="h-3.5 w-3.5" />
              Simpan Perubahan Langganan
            </button>
          </form>
        </div>

        {/* Right Column: AI Gemini + Worker Connection + VPS PM2 Readiness */}
        <div className="space-y-6 xl:col-span-6">
        {/* Panel AI Gemini */}
        <section className="space-y-4 rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cocoa-800 text-gold-400">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-cocoa-900">AI Gemini (Lapis 2)</h2>
                <p className="text-xs text-cocoa-600">
                  Fallback otomatis ke gemini-3.5-flash bila model utama sibuk.
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                hasGeminiKey
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {hasGeminiKey ? "API Key Tersimpan" : "API Key Belum Ada"}
            </span>
          </div>

          <form onSubmit={handleSaveAiConfig} className="space-y-3">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-cream-50 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-cocoa-900">Aktifkan AI Gemini</span>
              <input
                type="checkbox"
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
                className="h-4 w-4 accent-cocoa-600"
              />
            </label>

            <div>
              <label htmlFor="ai-model" className="mb-1 block text-xs font-medium text-cocoa-800">
                Model AI Utama
              </label>
              <select
                id="ai-model"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              >
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Hemat &amp; Cepat)</option>
                <option value="gemini-3.5-flash">gemini-3.5-flash (Penalaran Lebih Dalam)</option>
              </select>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cocoa-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-cocoa-800"
            >
              <Save className="h-3.5 w-3.5" />
              Simpan Konfigurasi AI
            </button>
          </form>

          <form onSubmit={handleSaveKey} className="space-y-2.5 border-t border-cream-100 pt-4">
            <label htmlFor="gemini-key" className="flex items-center gap-1.5 text-xs font-medium text-cocoa-800">
              <KeyRound className="h-3.5 w-3.5 text-caramel-600" />
              Perbarui Gemini API Key
            </label>
            <input
              id="gemini-key"
              type="password"
              autoComplete="new-password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Tempel API Key Gemini baru di sini..."
              className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={!apiKeyInput.trim() || !workerOnline}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-caramel-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-caramel-600 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Simpan API Key
              </button>
              <button
                type="button"
                disabled={!hasGeminiKey || !workerOnline}
                onClick={handleDeleteKey}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-45"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus API Key
              </button>
            </div>
          </form>
        </section>

        {/* Panel Koneksi Worker API */}
        <form
          onSubmit={handleSaveWorker}
          className="space-y-3 rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cream-100 text-caramel-600">
                <Plug className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-cocoa-900">Koneksi Worker API</h2>
                <p className="text-xs text-cocoa-600">
                  Alamat backend Node.js Urus CS (lokal http://localhost:3892 atau tunnel HTTPS).
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                workerOnline
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-cream-200 text-cocoa-700"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {workerOnline ? "Online" : "Offline"}
            </span>
          </div>

          <input
            type="url"
            required
            value={workerUrlInput}
            onChange={(e) => setWorkerUrlInput(e.target.value)}
            placeholder="https://cs-api.sabaksentral.com"
            className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
          />

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cocoa-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-cocoa-800"
          >
            <Plug className="h-3.5 w-3.5" />
            Simpan &amp; Uji Koneksi
          </button>
        </form>

        {/* Kesiapan Migrasi VPS (PM2) */}
        <section className="space-y-3 rounded-2xl border border-sand-300/70 bg-cream-100/70 p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cocoa-800 text-gold-400">
              <Server className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-cocoa-900">
                Kesiapan Migrasi VPS Linux (PM2)
              </h2>
              <p className="text-xs text-cocoa-600">
                Struktur folder sesi &amp; konfigurasi PM2 siap dipindah langsung ke VPS produksi.
              </p>
            </div>
          </div>

          <div className="space-y-2 rounded-xl bg-white p-3.5 text-xs text-cocoa-800">
            <div>
              <p className="font-semibold text-cocoa-900">1. Folder Sesi Baileys per Tenant</p>
              <code className="mt-1 block break-all rounded-lg bg-cream-50 px-2.5 py-1.5 font-mono text-[11px] text-cocoa-900">
                worker/sessions/{subscription.tenantId}/&lt;accountId&gt;
              </code>
            </div>
            <div>
              <p className="font-semibold text-cocoa-900">2. Jalankan Worker 24/7 via PM2</p>
              <div className="mt-1 flex items-center gap-2 rounded-lg bg-cocoa-900 px-3 py-2 font-mono text-[11px] text-cream-50">
                <Terminal className="h-3.5 w-3.5 shrink-0 text-gold-400" />
                <code className="break-all">pm2 start ecosystem.config.cjs</code>
              </div>
              <p className="mt-1.5 text-[11px] text-cocoa-600">
                File <code className="font-mono">worker/ecosystem.config.cjs</code> telah disiapkan
                (port 3892, auto-restart, batas RAM 512M).
              </p>
            </div>
          </div>
        </section>
      </div>
      </div>
    </div>
  );
}
