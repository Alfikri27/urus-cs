"use client";

import React, { useCallback, useEffect, useState } from "react";
import { LayoutDashboard, MessagesSquare, LogOut, RefreshCw, Settings } from "lucide-react";
import type { Category, ConfirmRequest, EscalationTicket, ProductProfile } from "@/lib/types";
import { api } from "@/lib/client";
import { mergeFolders, type CsStats } from "@/lib/folders";
import { waitingBadgeCount } from "@/lib/inbox-counts";
import { useInboxData } from "@/lib/use-inbox-data";
import { formatShortTime } from "@/lib/cs-utils";
import ConfirmModal from "./ConfirmModal";
import ChatFab from "./ChatFab";
import FolderSection from "./FolderSection";
import WhatsAppConnectCard from "./WhatsAppConnectCard";
import GeminiStatusChip from "./GeminiStatusChip";
import Inbox from "./Inbox";
import SimpleSettings, { type DashboardSettings, type SettingsForm } from "./SimpleSettings";
import { useKeepSession } from "@/lib/use-session";

type Tab = "home" | "tickets" | "settings";

const NAV = [
  { id: "home", label: "Beranda", icon: LayoutDashboard },
  { id: "tickets", label: "Chat", icon: MessagesSquare },
  { id: "settings", label: "Pengaturan", icon: Settings },
] as const;

interface DashboardData {
  products: ProductProfile[];
  categories: Category[];
  tickets: EscalationTicket[];
  settings: DashboardSettings;
}

type StatsState = { available: true; stats: CsStats } | { available: false; reason: string };

async function loadData(): Promise<DashboardData> {
  const [p, t, s] = await Promise.all([
    api<{ products: ProductProfile[]; categories?: Category[] }>("/api/data/products"),
    api<{ tickets: EscalationTicket[] }>("/api/data/tickets"),
    api<{ settings: DashboardSettings }>("/api/data/settings"),
  ]);
  return { products: p.products, categories: p.categories || [], tickets: t.tickets, settings: s.settings };
}

export default function UrusCsApp() {
  const [tab, setTab] = useState<Tab>("home");
  const [chatId, setChatId] = useState<string | null>(null);
  // undefined = sedang dimuat, null = tidak terhubung. Tidak pernah diisi data contoh.
  const [data, setData] = useState<DashboardData | null | undefined>(undefined);
  const [dataError, setDataError] = useState("");
  const [cs, setCs] = useState<StatsState | undefined>(undefined);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);
  const [inboxTick, setInboxTick] = useState(0);
  const inbox = useInboxData(tab === "tickets", inboxTick);

  useKeepSession();

  const reload = useCallback(() => {
    void loadData()
      .then((next) => {
        setData(next);
        setDataError("");
      })
      .catch((err: Error) => {
        setData(null);
        setDataError(err.message);
      });
    void api<StatsState>("/api/cs-stats")
      .then(setCs)
      .catch((err: Error) => setCs({ available: false, reason: err.message }));
    setInboxTick((n) => n + 1);
  }, []);

  useEffect(() => {
    reload();
    const timer = setInterval(reload, 60_000);
    return () => clearInterval(timer);
  }, [reload]);

  useEffect(() => {
    if (!toast) return;
    // Pesan gagal lebih panjang dan penting, jadi tampil lebih lama.
    const timer = setTimeout(() => setToast(null), toast.ok ? 4000 : 10000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function runConfirm() {
    if (!confirm) return;
    setBusy(true);
    try {
      await confirm.onConfirm();
    } catch (err) {
      setToast({ text: err instanceof Error ? err.message : "Gagal memproses.", ok: false });
    }
    setConfirm(null);
    setBusy(false);
  }

  async function replyTicket(ticket: EscalationTicket, answer: string, saveToFaq: boolean) {
    await api(`/api/data/tickets/${encodeURIComponent(ticket.id)}/reply`, { answer, saveToFaq });
    setToast({ text: "Catatan disimpan. Tidak ada pesan yang dikirim.", ok: true });
    reload();
  }

  // Gagal = lempar error (tampil sebagai toast); tiket tetap menunggu dan draf tidak hilang.
  async function sendTicket(ticket: EscalationTicket, answer: string, saveToFaq: boolean) {
    try {
      await api(
        `/api/data/tickets/${encodeURIComponent(ticket.id)}/send`,
        { answer, saveToFaq, confirmResend: ticket.sendState === "unverified" },
        65_000
      );
      setToast({ text: "Balasan terkirim ke pelanggan lewat WhatsApp.", ok: true });
    } finally {
      reload();
    }
  }

  async function dismissTicket(ticket: EscalationTicket) {
    await api(`/api/data/tickets/${encodeURIComponent(ticket.id)}/dismiss`, {});
    setToast({ text: "Tiket diabaikan.", ok: true });
    reload();
  }

  async function folderAction(path: string, body: object, done: string) {
    const result = await api<{ duplicate?: boolean }>(`/api/data/${path}`, body);
    setToast({ text: result.duplicate ? "Bahan yang sama sudah ada, jadi tidak ditambahkan lagi." : done, ok: true });
    reload();
  }

  async function saveSettings(form: SettingsForm) {
    await api("/api/data/settings", form);
    setToast({ text: "Pengaturan tersimpan.", ok: true });
    reload();
  }

  async function logout() {
    await api("/api/auth/logout", {});
    window.location.reload();
  }

  const stats = cs?.available ? cs.stats : null;
  const folders = mergeFolders(data?.products ?? null, stats);
  const pending = waitingBadgeCount(inbox.chats);

  const connected = stats?.whatsapp.connected;
  const waTitle =
    cs === undefined
      ? "Memeriksa WhatsApp..."
      : connected === true
        ? "WhatsApp terhubung"
        : connected === false
          ? "WhatsApp terputus"
          : "Status WhatsApp belum tersedia";
  const waDetail = !cs
    ? ""
    : !cs.available
      ? cs.reason
      : cs.stats.whatsapp.listenerActive === false
        ? "CS otomatis (Airin) sedang tidak berjalan."
        : `CS Airin · diperbarui ${formatShortTime(cs.stats.generatedAt)}`;
  const waTone =
    connected === true && stats?.whatsapp.listenerActive !== false
      ? "bg-emerald-600"
      : connected === false
        ? "bg-red-600"
        : "bg-amber-500";

  const navButton = (item: (typeof NAV)[number], mobile: boolean) => {
    const Icon = item.icon;
    const active = tab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        aria-current={active ? "page" : undefined}
        onClick={() => setTab(item.id)}
        className={
          mobile
            ? `relative flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${active ? "text-cocoa-900" : "text-cocoa-600/70"}`
            : `flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${active ? "bg-cocoa-600 text-white" : "text-cocoa-800 hover:bg-cream-100"}`
        }
      >
        {mobile ? (
          <span className={`relative grid h-7 w-12 place-items-center rounded-full ${active ? "bg-cream-100" : ""}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
            {item.id === "tickets" && pending > 0 && (
              <span
                data-testid="ticket-badge"
                aria-label={`${pending} chat menunggu jawaban`}
                className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-[1.5px] border-white bg-[#fde68a] px-1 text-[10px] leading-none font-bold text-[#451a03]"
              >
                {pending > 99 ? "99+" : pending}
              </span>
            )}
          </span>
        ) : (
          <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        )}
        <span>{item.label}</span>
        {!mobile && item.id === "tickets" && pending > 0 && (
          <span
            data-testid="ticket-badge"
            aria-label={`${pending} chat menunggu jawaban`}
            className="ml-auto flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-[1.5px] border-white bg-[#fde68a] px-1 text-[10px] leading-none font-bold text-[#451a03]"
          >
            {pending > 99 ? "99+" : pending}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-cream-50 text-cocoa-800">
      <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-cream-200 bg-white p-3 lg:flex">
        <p className="px-3 py-3 text-base font-bold text-cocoa-900">Urus CS</p>
        <nav className="space-y-1.5" aria-label="Menu utama">{NAV.map((item) => navButton(item, false))}</nav>
      </aside>

      <header className="border-b border-cream-200 bg-white lg:pl-56">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-4">
          <div className="flex shrink-0 items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-urus-cs.svg" alt="" className="h-9 w-9 shrink-0 rounded-xl lg:hidden" />
            <h1 className="text-base font-bold text-cocoa-900">{NAV.find((n) => n.id === tab)?.label}</h1>
          </div>
          <div className="flex min-w-0 items-center gap-1">
            <GeminiStatusChip refreshKey={inboxTick} />
            <button type="button" onClick={reload} aria-label="Muat ulang" className="shrink-0 rounded-xl p-2.5 text-cocoa-600 hover:bg-cream-100">
              <RefreshCw className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => void logout()} aria-label="Keluar" className="shrink-0 rounded-xl p-2.5 text-cocoa-600 hover:bg-cream-100">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main
        className={`lg:pr-20 lg:pl-56 ${
          tab === "tickets"
            ? "flex min-h-[calc(100dvh-57px)] flex-col pb-[calc(144px+env(safe-area-inset-bottom,0px))] lg:min-h-[calc(100dvh-61px)] lg:pb-20"
            : "pb-36 lg:pb-24"
        }`}
      >
        <div className={`mx-auto w-full max-w-5xl px-4 ${tab === "tickets" ? "flex min-h-0 flex-1 flex-col gap-2 py-2" : "space-y-4 py-4"}`}>
          {data === null && (
            <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-bold text-red-800">Data CS Airin tidak terbaca</p>
              <p className="mt-1 text-xs break-words text-red-800">
                {dataError} Folder bahan belajar, tiket, dan pengaturan tidak bisa ditampilkan sampai tersambung lagi.
              </p>
            </div>
          )}
          {data === undefined && <p className="text-sm text-cocoa-600">Memuat data...</p>}

          {tab === "home" && (
            <>
              <WhatsAppConnectCard
                onConnected={reload}
                statsConnected={connected}
                fallback={
                  <section className="flex items-center gap-2.5 rounded-xl border border-cream-200 bg-white px-3 py-2" data-testid="wa-status">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${waTone}`} />
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                      <p className="text-sm font-bold text-cocoa-900">{waTitle}</p>
                      {waDetail && <p className="text-xs break-words text-cocoa-600">{waDetail}</p>}
                    </div>
                  </section>
                }
              />
              <FolderSection folders={folders} categories={data?.categories || []} requestConfirm={setConfirm} onAction={folderAction} />
              {stats && (
                <p className="text-xs text-cocoa-600">
                  Angka chat dari CS Airin, tanpa chat nomor pemilik. Balasan dihitung dari log
                  {stats.logSince ? ` sejak ${formatShortTime(stats.logSince)}` : ""}
                  {stats.repliesUnlabeled ? `; ${stats.repliesUnlabeled} balasan tidak berlabel produk` : ""}.
                </p>
              )}
            </>
          )}

          {tab === "tickets" && (
            <Inbox
              selectedId={chatId}
              onSelect={setChatId}
              requestConfirm={setConfirm}
              tickets={data?.tickets || []}
              products={data?.products || []}
              chats={inbox.chats}
              ticketsWithoutChat={inbox.ticketsWithoutChat}
              folders={inbox.folders}
              loadError={inbox.error}
              onReloadChats={inbox.reload}
              onChatsChange={inbox.setChats}
              onReply={replyTicket}
              onSend={sendTicket}
              onDismiss={dismissTicket}
            />
          )}

          {data && tab === "settings" && (
            <SimpleSettings
              key={JSON.stringify({ ...data.settings.airin, listenerNeedsRestart: null })}
              settings={data.settings}
              requestConfirm={setConfirm}
              onSave={saveSettings}
            />
          )}
        </div>
      </main>

      <nav
        aria-label="Menu bawah"
        data-testid="bottom-nav"
        className="fixed inset-x-0 bottom-0 z-20 flex h-[calc(64px+env(safe-area-inset-bottom,0px))] items-stretch border-t border-cream-200 bg-white pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
      >
        {NAV.map((item) => navButton(item, true))}
      </nav>

      <ChatFab requestConfirm={setConfirm} onSaved={reload} />

      {toast && (
        <div role="status" className={`fixed inset-x-4 top-3 z-[60] mx-auto max-w-sm rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${toast.ok ? "bg-emerald-700" : "bg-red-700"}`}>
          {toast.text}
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.title || ""}
        message={confirm?.message || ""}
        confirmLabel={confirm?.confirmLabel}
        cancelLabel={confirm?.cancelLabel}
        variant={confirm?.variant}
        busy={busy}
        onConfirm={() => void runConfirm()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
