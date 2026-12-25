"use client";

import React, { useEffect, useState } from "react";
import {
  Bot,
  CheckCircle2,
  KeyRound,
  Plug,
  Save,
  ShieldCheck,
  Trash2,
  UserCog,
} from "lucide-react";
import type { ConfirmRequest, CsSettings } from "@/lib/types";
import { validateWaNumber } from "@/lib/cs-utils";

interface SettingsSectionProps {
  settings: CsSettings;
  hasGeminiKey: boolean;
  workerUrl: string;
  workerOnline: boolean;
  requestConfirm: (req: ConfirmRequest) => void;
  onSaveSettings: (patch: Partial<CsSettings>) => Promise<void>;
  onSaveGeminiKey: (apiKey: string) => Promise<void>;
  onDeleteGeminiKey: () => Promise<void>;
  onSaveWorkerUrl: (url: string) => Promise<void>;
}

export default function SettingsSection({
  settings,
  hasGeminiKey,
  workerUrl,
  workerOnline,
  requestConfirm,
  onSaveSettings,
  onSaveGeminiKey,
  onDeleteGeminiKey,
  onSaveWorkerUrl,
}: SettingsSectionProps) {
  const [ownerWa, setOwnerWa] = useState(settings.ownerWaNumber);
  const [waitingMsg, setWaitingMsg] = useState(settings.waitingMessage);
  const [sendWaiting, setSendWaiting] = useState(settings.sendWaitingMessage);
  const [autoLearn, setAutoLearn] = useState(settings.autoLearnFromOwnerReply);
  const [waError, setWaError] = useState("");

  const [aiEnabled, setAiEnabled] = useState(settings.aiEnabled);
  const [aiModel, setAiModel] = useState(settings.aiModel);
  const [apiKeyInput, setApiKeyInput] = useState("");

  const [workerUrlInput, setWorkerUrlInput] = useState(workerUrl);

  useEffect(() => {
    setOwnerWa(settings.ownerWaNumber);
    setWaitingMsg(settings.waitingMessage);
    setSendWaiting(settings.sendWaitingMessage);
    setAutoLearn(settings.autoLearnFromOwnerReply);
    setAiEnabled(settings.aiEnabled);
    setAiModel(settings.aiModel);
  }, [settings]);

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
      title: "Simpan Pengaturan CS & Eskalasi?",
      message:
        "Apakah Anda yakin ingin menyimpan pengaturan nomor WA pribadi tujuan konfirmasi, pesan tunggu, dan auto-learn?",
      confirmLabel: "Simpan Pengaturan",
      variant: "primary",
      onConfirm: () =>
        onSaveSettings({
          ownerWaNumber: check.normalized,
          waitingMessage: waitingMsg.trim(),
          sendWaitingMessage: sendWaiting,
          autoLearnFromOwnerReply: autoLearn,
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
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Pengaturan Eskalasi & WA Owner */}
      <form
        onSubmit={handleSaveGeneral}
        className="space-y-4 rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs xl:col-span-6"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cream-100 text-cocoa-600">
            <UserCog className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-cocoa-900">
              Eskalasi WA Pribadi &amp; Belajar Otomatis
            </h2>
            <p className="text-xs text-cocoa-600">
              Atur tujuan konfirmasi ketika AI ragu dan perilaku pesan tunggu.
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="owner-wa" className="mb-1 block text-xs font-medium text-cocoa-800">
            Nomor WA Pribadi Tujuan Konfirmasi (628...)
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
            Pesan Tunggu Default ke Pelanggan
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
              className="h-4 w-4 accent-cocoa-600"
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
              className="h-4 w-4 accent-cocoa-600"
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

      {/* Right Column: AI Gemini + Worker Connection */}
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
      </div>
    </div>
  );
}
