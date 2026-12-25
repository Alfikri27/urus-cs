"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Link2,
  Plus,
  QrCode,
  RefreshCw,
  Smartphone,
  Trash2,
  Unplug,
  X,
} from "lucide-react";
import type {
  ConfirmRequest,
  ProductProfile,
  SubscriptionInfo,
  WaAccount,
} from "@/lib/types";
import { formatShortTime } from "@/lib/cs-utils";
import SubscriptionMeter from "./SubscriptionMeter";

interface AccountsSectionProps {
  subscription: SubscriptionInfo;
  accounts: WaAccount[];
  products: ProductProfile[];
  workerOnline: boolean;
  requestConfirm: (req: ConfirmRequest) => void;
  onCreateAccount: (payload: { name: string; productId: string; phone?: string }) => Promise<void>;
  onUpdateAccount: (id: string, patch: Partial<WaAccount>) => Promise<void>;
  onDeleteAccount: (id: string) => Promise<void>;
  onConnectAccount: (id: string) => Promise<WaAccount | null>;
  onDisconnectAccount: (id: string) => Promise<void>;
  onRefreshAccounts: () => Promise<void>;
}

export default function AccountsSection({
  subscription,
  accounts,
  products,
  workerOnline,
  requestConfirm,
  onCreateAccount,
  onUpdateAccount,
  onDeleteAccount,
  onConnectAccount,
  onDisconnectAccount,
  onRefreshAccounts,
}: AccountsSectionProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newProductId, setNewProductId] = useState(products[0]?.id || "");
  const [qrAccountId, setQrAccountId] = useState<string | null>(null);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState("");

  const maxWaReached = accounts.length >= subscription.maxWaAccounts;
  const qrAccount = qrAccountId ? accounts.find((a) => a.id === qrAccountId) || null : null;

  function handleSubmitAdd(e: React.FormEvent) {
    e.preventDefault();
    const cleanedName = newName.trim();
    if (!cleanedName) return;
    const prodId = newProductId || products[0]?.id || "";
    requestConfirm({
      title: "Tambah Nomor WhatsApp Baru?",
      message: `Apakah Anda yakin ingin menambahkan akun "${cleanedName}" ke daftar multi-WhatsApp Urus CS?`,
      confirmLabel: "Simpan Akun WA",
      variant: "primary",
      onConfirm: async () => {
        await onCreateAccount({
          name: cleanedName,
          phone: newPhone.trim(),
          productId: prodId,
        });
        setNewName("");
        setNewPhone("");
        setShowAddForm(false);
      },
    });
  }

  async function handleOpenQr(account: WaAccount) {
    setQrAccountId(account.id);
    if (!workerOnline) return;
    setConnectingId(account.id);
    try {
      await onConnectAccount(account.id);
    } finally {
      setConnectingId(null);
    }
  }

  function handleChangeProduct(account: WaAccount, nextProductId: string) {
    if (nextProductId === account.productId) return;
    const nextProd = products.find((p) => p.id === nextProductId);
    requestConfirm({
      title: "Ubah Produk Terhubung?",
      message: `Apakah Anda yakin ingin menghubungkan "${account.name}" ke skrip produk "${nextProd?.name || nextProductId}"?`,
      confirmLabel: "Simpan Perubahan",
      variant: "primary",
      onConfirm: () => onUpdateAccount(account.id, { productId: nextProductId }),
    });
  }

  function handleToggleAutoReply(account: WaAccount) {
    const nextValue = !account.autoReplyEnabled;
    requestConfirm({
      title: nextValue ? "Aktifkan Auto-Reply?" : "Nonaktifkan Auto-Reply?",
      message: `Apakah Anda yakin ingin ${nextValue ? "mengaktifkan" : "menonaktifkan"} balasan otomatis untuk "${account.name}"?`,
      confirmLabel: "Simpan Perubahan",
      variant: "primary",
      onConfirm: () => onUpdateAccount(account.id, { autoReplyEnabled: nextValue }),
    });
  }

  function handleDisconnect(account: WaAccount) {
    requestConfirm({
      title: "Putuskan Koneksi WhatsApp?",
      message: `Apakah Anda yakin ingin memutuskan koneksi aktif akun "${account.name}"?`,
      confirmLabel: "Putuskan",
      variant: "danger",
      onConfirm: () => onDisconnectAccount(account.id),
    });
  }

  function handleDelete(account: WaAccount) {
    requestConfirm({
      title: "Hapus Nomor WhatsApp?",
      message: `Apakah Anda yakin ingin menghapus akun "${account.name}" beserta sesi lokalnya? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: "Hapus Akun",
      variant: "danger",
      onConfirm: () => onDeleteAccount(account.id),
    });
  }

  return (
    <div className="space-y-5">
      <SubscriptionMeter
        subscription={subscription}
        accountCount={accounts.length}
        productCount={products.length}
        compact
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-cocoa-900">
            Nomor WhatsApp ({accounts.length}/{subscription.maxWaAccounts})
          </h2>
          <p className="text-xs text-cocoa-600">
            Sesi Baileys tersimpan terisolasi di{" "}
            <code className="rounded bg-cream-100 px-1 py-0.5 font-mono text-[11px]">
              worker/sessions/{subscription.tenantId}/&lt;accountId&gt;
            </code>
            .
          </p>
        </div>
        <div className="flex items-center gap-2">
          {workerOnline && (
            <button
              type="button"
              onClick={onRefreshAccounts}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cream-200 bg-white px-3 py-2 text-xs font-medium text-cocoa-800 transition hover:bg-cream-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Muat Ulang
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (maxWaReached) {
                setLimitNotice(
                  subscription.maxWaAccounts === 1
                    ? "Batas paket tercapai: 1 akun langganan maksimal 1 nomor WhatsApp."
                    : `Batas paket tercapai: 1 akun langganan maksimal ${subscription.maxWaAccounts} nomor WhatsApp.`
                );
                return;
              }
              setLimitNotice("");
              setShowAddForm((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              maxWaReached
                ? "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                : "bg-cocoa-600 text-white hover:bg-cocoa-800"
            }`}
          >
            <Plus className="h-4 w-4" />
            {maxWaReached
              ? `Batas WA Tercapai (${accounts.length}/${subscription.maxWaAccounts})`
              : "Tambah Nomor WA"}
          </button>
        </div>
      </div>

      {(limitNotice || maxWaReached) && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p>
            {limitNotice ||
              (subscription.maxWaAccounts === 1
                ? "Batas paket tercapai: 1 akun langganan maksimal 1 nomor WhatsApp. Hapus akun lama atau ubah batas paket di menu Pengaturan untuk menambah nomor baru."
                : `Batas paket tercapai: 1 akun langganan maksimal ${subscription.maxWaAccounts} nomor WhatsApp.`)}
          </p>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleSubmitAdd}
          className="rounded-2xl border border-sand-300 bg-white p-4 shadow-2xs"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-cocoa-900">Tambah Akun WhatsApp Baru</h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg p-1 text-cocoa-600 hover:bg-cream-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-cocoa-800">Nama Akun CS</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Contoh: CS Sabak Sentral"
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-cocoa-800">
                Nomor HP (Opsional)
              </label>
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="6281234567890"
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-cocoa-800">Produk Terhubung</label>
              <select
                value={newProductId || products[0]?.id || ""}
                onChange={(e) => setNewProductId(e.target.value)}
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl border border-cream-200 px-3.5 py-2 text-xs font-medium text-cocoa-800 hover:bg-cream-100"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-xl bg-cocoa-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cocoa-800"
            >
              Simpan Akun
            </button>
          </div>
        </form>
      )}

      {accounts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sand-300 bg-white p-8 text-center">
          <Smartphone className="mx-auto h-8 w-8 text-caramel-500" />
          <p className="mt-3 text-sm font-medium text-cocoa-900">Belum ada nomor WhatsApp</p>
          <p className="mt-1 text-xs text-cocoa-600">
            Klik tombol &ldquo;+ Tambah Nomor WA&rdquo; untuk mulai menghubungkan akun CS Anda.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {accounts.map((account) => (
            <article
              key={account.id}
              className="flex flex-col justify-between rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-cocoa-900">
                      {account.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-cocoa-600">
                      {account.phone ? `+${account.phone}` : "Belum terhubung nomor"} · Aktif:{" "}
                      {formatShortTime(account.lastActiveAt)}
                    </p>
                  </div>
                  <StatusBadge status={account.status} />
                </div>

                {account.lastError && (
                  <p className="mt-2.5 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {account.lastError}
                  </p>
                )}

                <div className="mt-4 space-y-3">
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-cocoa-800">
                      <Link2 className="h-3.5 w-3.5 text-caramel-600" />
                      Skrip Produk Terhubung
                    </label>
                    <select
                      value={account.productId}
                      onChange={(e) => handleChangeProduct(account, e.target.value)}
                      className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-cream-50 px-3.5 py-2.5">
                    <div>
                      <p className="text-xs font-semibold text-cocoa-900">Auto-Reply CS</p>
                      <p className="text-[11px] text-cocoa-600">
                        Balas pesan masuk otomatis dengan 2 lapis
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={account.autoReplyEnabled}
                      onClick={() => handleToggleAutoReply(account)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                        account.autoReplyEnabled ? "bg-cocoa-600" : "bg-cream-200"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                          account.autoReplyEnabled ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-cream-100 pt-4">
                <button
                  type="button"
                  onClick={() => handleOpenQr(account)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-cocoa-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-cocoa-800"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  {account.status === "connected" ? "Lihat Status" : "Hubungkan / Scan QR"}
                </button>
                <button
                  type="button"
                  disabled={account.status === "disconnected"}
                  onClick={() => handleDisconnect(account)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cream-200 bg-white px-3 py-2 text-xs font-medium text-cocoa-800 transition hover:bg-cream-100 disabled:opacity-45"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  Putuskan
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(account)}
                  aria-label={`Hapus ${account.name}`}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 transition hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* QR Code Modal */}
      {qrAccount && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-cocoa-900/55 p-4 backdrop-blur-xs"
          onClick={() => setQrAccountId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-cream-200 bg-cream-50 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-cocoa-900">{qrAccount.name}</h3>
                <p className="text-xs text-cocoa-600">Tautkan Perangkat WhatsApp</p>
              </div>
              <button
                type="button"
                onClick={() => setQrAccountId(null)}
                className="rounded-lg p-1.5 text-cocoa-600 hover:bg-cream-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-col items-center rounded-2xl border border-cream-200 bg-white p-5 text-center">
              {!workerOnline ? (
                <div className="py-6 text-xs leading-relaxed text-cocoa-600">
                  <QrCode className="mx-auto mb-3 h-10 w-10 text-sand-300" />
                  Worker lokal sedang offline (Mode Pratinjau). Jalankan{" "}
                  <code className="rounded bg-cream-100 px-1.5 py-0.5 font-mono text-cocoa-900">
                    worker/start-worker.ps1
                  </code>{" "}
                  di komputer Anda lalu atur URL Worker di menu Pengaturan untuk menampilkan QR Code asli.
                </div>
              ) : qrAccount.status === "connected" ? (
                <div className="py-6">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Smartphone className="h-6 w-6" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-emerald-800">
                    WhatsApp Sudah Terhubung
                  </p>
                  <p className="mt-1 text-xs text-cocoa-600">
                    {qrAccount.phone ? `Nomor aktif: +${qrAccount.phone}` : "Sesi aktif siap melayani pelanggan."}
                  </p>
                </div>
              ) : qrAccount.qrDataUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrAccount.qrDataUrl}
                    alt={`QR Code WhatsApp ${qrAccount.name}`}
                    className="h-56 w-56 rounded-xl border border-cream-200"
                  />
                  <p className="mt-3 text-xs text-cocoa-600">
                    Buka WhatsApp di HP → Perangkat Tertaut → Tautkan Perangkat, lalu pindai kode di atas.
                  </p>
                </>
              ) : (
                <div className="py-8 text-xs text-cocoa-600">
                  <RefreshCw className="mx-auto mb-3 h-8 w-8 animate-spin text-caramel-500" />
                  {connectingId === qrAccount.id
                    ? "Meminta QR Code dari Worker..."
                    : "Menunggu QR Code siap. Tekan Muat Ulang QR bila perlu."}
                </div>
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              {workerOnline && qrAccount.status !== "connected" && (
                <button
                  type="button"
                  onClick={onRefreshAccounts}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cream-200 bg-white px-3.5 py-2 text-xs font-medium text-cocoa-800 hover:bg-cream-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Muat Ulang QR
                </button>
              )}
              <button
                type="button"
                onClick={() => setQrAccountId(null)}
                className="rounded-xl bg-cocoa-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cocoa-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: WaAccount["status"] }) {
  if (status === "connected") {
    return (
      <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
        Terhubung
      </span>
    );
  }
  if (status === "qr") {
    return (
      <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
        Siap Scan QR
      </span>
    );
  }
  if (status === "connecting") {
    return (
      <span className="shrink-0 rounded-full bg-cream-200 px-2.5 py-1 text-xs font-semibold text-cocoa-800">
        Menghubungkan...
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-cream-100 px-2.5 py-1 text-xs font-medium text-cocoa-600">
      Terputus
    </span>
  );
}
