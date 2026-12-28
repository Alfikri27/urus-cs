"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, Archive, ArchiveRestore, ArrowLeft, Check, CheckCheck, Clock, Search, Send, Users } from "lucide-react";
import { api, ApiError } from "@/lib/client";
import type { ConfirmRequest, EscalationTicket, InboxChat, InboxMessage, ProductProfile } from "@/lib/types";
import { useViewportStyle } from "@/lib/use-viewport";
import SimpleTickets from "./SimpleTickets";

const LIST_POLL_MS = 20_000;
const CHAT_POLL_MS = 10_000;
const PAGE = 50;
const MAX_MESSAGES = 200;
const TZ = "Asia/Jakarta";

const clock = (ts: number) => new Date(ts * 1000).toLocaleTimeString("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dayKey = (ts: number) => new Date(ts * 1000).toLocaleDateString("id-ID", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });

function dayLabel(ts: number, short = false): string {
  if (!ts) return "";
  const now = Date.now() / 1000;
  if (dayKey(ts) === dayKey(now)) return short ? clock(ts) : "Hari ini";
  if (dayKey(ts) === dayKey(now - 86_400)) return "Kemarin";
  return dayKey(ts);
}

// Memuat berkala hanya saat halaman terlihat, tanpa permintaan bertumpuk.
function usePoll(load: () => Promise<void>, ms: number, active: boolean) {
  useEffect(() => {
    if (!active) return;
    let busy = false;
    const run = () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      void load().finally(() => {
        busy = false;
      });
    };
    void load();
    const timer = setInterval(run, ms);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [load, ms, active]);
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Gagal memuat.");

function Avatar({ chat }: { chat: Pick<InboxChat, "name" | "avatar" | "isGroup"> }) {
  const [broken, setBroken] = useState("");
  const initials = chat.name.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-cream-200 text-sm font-bold text-cocoa-800">
      {chat.avatar && broken !== chat.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={chat.avatar} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(chat.avatar)} className="h-full w-full object-cover" />
      ) : chat.isGroup ? (
        <Users className="h-5 w-5" aria-hidden="true" />
      ) : (
        initials || "?"
      )}
    </span>
  );
}

function Ack({ ack }: { ack: number }) {
  const [Icon, label, tone] =
    ack < 0 ? [AlertCircle, "Gagal terkirim", "text-red-700"]
      : ack === 0 ? [Clock, "Menunggu terkirim", ""]
        : ack === 1 ? [Check, "Terkirim", ""]
          : ack === 2 ? [CheckCheck, "Sampai", ""]
            : [CheckCheck, "Dibaca", "text-sky-600"];
  return <Icon role="img" aria-label={label} className={`inline h-3.5 w-3.5 shrink-0 ${tone}`} />;
}

interface Outbox {
  drafts: Record<string, string>;
  sending: Record<string, boolean>;
  errors: Record<string, string>;
  sentCount: number;
  setDraft: (id: string, text: string) => void;
  send: (chat: InboxChat | { id: string; name: string; isGroup: boolean }, text: string) => void;
  /** Jalankan aksi tiket untuk sebuah chat dengan kunci anti kirim ganda yang sama. */
  run: (id: string, action: () => Promise<void>, clearsDraft: boolean) => Promise<void>;
}

interface TicketActions {
  onSend: (ticket: EscalationTicket, answer: string, saveToFaq: boolean) => Promise<void>;
  onDismiss: (ticket: EscalationTicket) => Promise<void>;
}

function useOutbox(requestConfirm: (req: ConfirmRequest) => void): Outbox {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sentCount, setSentCount] = useState(0);
  const inFlight = useRef(new Set<string>()); // menahan klik ganda sebelum layar sempat diperbarui

  async function deliver(id: string, name: string, message: string, confirmResend: boolean): Promise<void> {
    if (inFlight.current.has(id)) return;
    inFlight.current.add(id);
    setSending((p) => ({ ...p, [id]: true }));
    setErrors((p) => ({ ...p, [id]: "" }));
    try {
      await api(`/api/data/chats/${id}/send`, { message, confirmResend }, 65_000);
      setDrafts((p) => ({ ...p, [id]: (p[id] || "").trim() === message ? "" : p[id] }));
    } catch (err) {
      setErrors((p) => ({ ...p, [id]: errorText(err) }));
      // 409 duplicate/unverified = ditahan server; boleh dikirim lagi hanya setelah pemilik mengonfirmasi.
      if (!confirmResend && err instanceof ApiError && err.status === 409 && (err.data.duplicate || err.data.unverified)) {
        requestConfirm({
          title: `Kirim ulang ke ${name}?`,
          message: `${err.message} Pelanggan bisa menerima pesan yang sama dua kali.`,
          confirmLabel: "Kirim ulang",
          variant: "danger",
          onConfirm: () => deliver(id, name, message, true),
        });
      }
    } finally {
      inFlight.current.delete(id);
      setSending((p) => ({ ...p, [id]: false }));
      setSentCount((n) => n + 1);
    }
  }

  async function run(id: string, action: () => Promise<void>, clearsDraft: boolean) {
    if (inFlight.current.has(id)) return;
    inFlight.current.add(id);
    setSending((p) => ({ ...p, [id]: true }));
    setErrors((p) => ({ ...p, [id]: "" }));
    try {
      await action();
      if (clearsDraft) setDrafts((p) => ({ ...p, [id]: "" }));
    } catch (err) {
      setErrors((p) => ({ ...p, [id]: errorText(err) }));
    } finally {
      inFlight.current.delete(id);
      setSending((p) => ({ ...p, [id]: false }));
      setSentCount((n) => n + 1);
    }
  }

  return {
    run,
    drafts,
    sending,
    errors,
    sentCount,
    setDraft: (id, text) => setDrafts((p) => ({ ...p, [id]: text })),
    send: (chat, text) => {
      if (text.trim()) void deliver(chat.id, chat.name, text.trim(), false);
    },
  };
}

function Bubble({ message, showSender }: { message: InboxMessage; showSender: boolean }) {
  const out = message.dir === "out";
  return (
    <div className={`flex ${out ? "justify-end" : "justify-start"}`} data-testid="bubble">
      <div className={`max-w-[85%] min-w-0 rounded-2xl px-3 py-1.5 text-sm text-cocoa-900 shadow-xs ${out ? "rounded-br-sm bg-cream-200" : "rounded-bl-sm bg-white"}`}>
        {showSender && message.from && <p className="text-xs font-bold break-words text-caramel-600">{message.from}</p>}
        {message.thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`data:image/jpeg;base64,${message.thumb}`} alt="" className="my-1 w-40 max-w-full rounded-lg" />
        )}
        {message.label && (
          <p className="text-xs font-semibold break-words text-cocoa-600">
            {message.label}
            {message.fileName ? ` ${message.fileName}` : ""}
          </p>
        )}
        {message.text && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.text}</p>}
        <p className="flex items-center justify-end gap-1 text-[10px] text-cocoa-600">
          {message.ts ? clock(message.ts) : ""}
          {out && message.ack !== null && <Ack ack={message.ack} />}
        </p>
      </div>
    </div>
  );
}

interface ChatData {
  chat: InboxChat;
  messages: InboxMessage[];
  hasMore: boolean;
}

function Conversation({
  id,
  outbox,
  waiting,
  archived,
  requestConfirm,
  onSend,
  onDismiss,
  onBack,
  onArchive,
  onRead,
}: {
  id: string;
  outbox: Outbox;
  waiting: EscalationTicket[];
  /** undefined = arsip belum tersedia (bridge lama). */
  archived: boolean | undefined;
  requestConfirm: (req: ConfirmRequest) => void;
  onBack: () => void;
  onArchive: (id: string, archived: boolean) => Promise<void>;
  onRead?: () => void;
} & TicketActions) {
  const [skipFaq, setSkipFaq] = useState(false);
  const [data, setData] = useState<ChatData | null>(null);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const { sentCount } = outbox;

  const load = useCallback(async () => {
    try {
      setData(await api<ChatData>(`/api/data/chats/${id}?limit=${limit}`));
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
    // sentCount ikut agar riwayat segera dimuat ulang setelah mengirim.
  }, [id, limit, sentCount]); // eslint-disable-line react-hooks/exhaustive-deps
  usePoll(load, CHAT_POLL_MS, true);

  useEffect(() => {
    // Status baca hanya di dashboard Urus CS, tidak mengubah WhatsApp.
    void api(`/api/data/chats/${id}/read`, {})
      .then(() => onRead?.())
      .catch(() => {});
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const ticket = waiting[0];
  // Tiket yang bisa dikirim: tombol kirim menjawab tiket (dengan konfirmasi). Selain itu chat biasa.
  const answering = ticket?.canSend === true ? ticket : null;
  const unverified = answering?.sendState === "unverified";
  const saveToFaq = Boolean(answering) && answering!.source !== "airin" && !skipFaq;

  const lastId = data?.messages.at(-1)?.id;
  // Status kirim/galat di bawah memperkecil area pesan, jadi posisi bawah disesuaikan juga.
  const footerState = `${outbox.errors[id] || ""}|${outbox.sending[id] ? 1 : 0}`;
  useLayoutEffect(() => {
    if (stick.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [lastId, footerState]);

  const chat = data?.chat;
  const draft = outbox.drafts[id] || "";
  const sending = Boolean(outbox.sending[id]);
  const submit = () => {
    if (!chat || sending || !draft.trim()) return;
    stick.current = true;
    if (!answering) return outbox.send(chat, draft);
    const answer = draft.trim();
    requestConfirm({
      title: `${unverified ? "Kirim ulang" : "Kirim"} balasan ke ${chat.name}?`,
      message: `${unverified ? "PERHATIAN: kiriman sebelumnya mungkin sudah sampai. " : ""}Balasan AKAN dikirim ke pelanggan via WhatsApp CS Airin dan tidak bisa ditarik dari sini. Tiket ditandai terjawab bila WhatsApp mengonfirmasi.${saveToFaq ? " Juga ditambahkan ke FAQ dashboard." : ""}`,
      confirmLabel: "Kirim",
      onConfirm: () => outbox.run(id, () => onSend(answering, answer, saveToFaq), true),
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-cream-100" data-testid="conversation">
      <div className="flex shrink-0 items-center gap-2 border-b border-cream-200 bg-white px-2 py-2">
        <button type="button" onClick={onBack} aria-label="Kembali ke daftar chat" className="rounded-xl p-2 text-cocoa-800 hover:bg-cream-100 lg:hidden">
          <ArrowLeft className="h-5 w-5" />
        </button>
        {chat && <Avatar chat={chat} />}
        <div className="min-w-0">
          <p className="text-sm font-bold break-words text-cocoa-900">{chat?.name || "Memuat chat..."}</p>
          {chat?.isGroup && <p className="text-xs text-cocoa-600">Grup</p>}
        </div>
        {chat && archived !== undefined && (
          <button
            type="button"
            data-testid="archive-chat"
            aria-label={archived ? "Pulihkan chat" : "Arsipkan chat"}
            title={archived ? "Pulihkan chat" : "Arsipkan chat"}
            className="ml-auto shrink-0 rounded-xl p-2 text-cocoa-800 hover:bg-cream-100"
            onClick={() =>
              requestConfirm({
                title: archived ? `Pulihkan chat ${chat.name}?` : `Arsipkan chat ${chat.name}?`,
                message: archived
                  ? "Chat kembali ke daftar aktif. Tidak ada pesan yang dikirim."
                  : `Chat disembunyikan dari daftar aktif di dashboard ini saja; WhatsApp tidak diubah, tidak ada pesan dikirim, dan CS Airin tetap membalas seperti biasa. Bila ada pesan baru, chat otomatis kembali ke daftar aktif.${ticket ? " Chat ini masih menunggu jawaban Anda." : ""}`,
                confirmLabel: archived ? "Pulihkan" : "Arsipkan",
                onConfirm: () => onArchive(id, !archived),
              })
            }
          >
            {archived ? <ArchiveRestore className="h-5 w-5" aria-hidden="true" /> : <Archive className="h-5 w-5" aria-hidden="true" />}
          </button>
        )}
      </div>

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-3"
      >
        {error && <p role="alert" className="rounded-xl bg-red-50 p-2 text-xs break-words text-red-800">{error}</p>}
        {!data && !error && <p className="text-center text-xs text-cocoa-600">Memuat percakapan...</p>}
        {data?.hasMore && limit < MAX_MESSAGES && (
          <button
            type="button"
            onClick={() => {
              stick.current = false;
              setLimit((n) => Math.min(MAX_MESSAGES, n + PAGE));
            }}
            className="mx-auto block rounded-full border border-cream-200 bg-white px-3 py-1.5 text-xs font-medium text-cocoa-700"
          >
            Muat pesan sebelumnya
          </button>
        )}
        {data && data.messages.length === 0 && <p className="text-center text-xs text-cocoa-600">Belum ada pesan yang termuat di chat ini.</p>}
        {data?.messages.map((m, i) => (
          <React.Fragment key={m.id}>
            {(i === 0 || dayKey(data.messages[i - 1].ts) !== dayKey(m.ts)) && (
              <p className="mx-auto w-fit rounded-full bg-white px-3 py-1 text-[11px] font-medium text-cocoa-600">{dayLabel(m.ts)}</p>
            )}
            <Bubble message={m} showSender={Boolean(chat?.isGroup)} />
          </React.Fragment>
        ))}
      </div>

      <div className="max-h-[60%] shrink-0 overflow-y-auto border-t border-cream-200 bg-white px-2 pt-2 pb-[calc(8px+env(safe-area-inset-bottom,0px))]">
        {ticket && (
          <div className="mb-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950" data-testid="waiting-ticket">
            <p className="font-bold">
              Menunggu jawaban Anda{waiting.length > 1 ? ` (${waiting.length} pertanyaan)` : ""}
              {ticket.createdAt ? ` · ${dayLabel(Date.parse(ticket.createdAt) / 1000, true)}` : ""}
            </p>
            <div className="mt-0.5 max-h-28 space-y-1 overflow-y-auto">
              {waiting.map((item) => (
                <p key={item.id} className="break-words">{item.customerQuestion}</p>
              ))}
            </div>
            {!answering && <p className="mt-1 break-words">Tidak bisa dijawab sebagai tiket: {ticket.sendBlockedReason || "tidak bisa dikirim"}.</p>}
            {unverified && <p className="mt-1 font-semibold text-red-700">Kiriman sebelumnya belum terkonfirmasi. Cek chat sebelum mengirim ulang.</p>}
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              {answering && answering.source !== "airin" ? (
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={saveToFaq} onChange={(e) => setSkipFaq(!e.target.checked)} />
                  Simpan ke FAQ dashboard
                </label>
              ) : (
                <span>{answering ? "Tombol kirim di bawah menjawab pertanyaan ini." : ""}</span>
              )}
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  requestConfirm({
                    title: "Selesaikan tanpa mengirim?",
                    message: "Penanda menunggu dihapus dari chat ini. Tidak ada pesan yang dikirim; riwayat tiket tetap tersimpan.",
                    confirmLabel: "Selesaikan",
                    onConfirm: () => outbox.run(id, () => onDismiss(ticket), false),
                  })
                }
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-semibold disabled:opacity-50"
              >
                Selesai tanpa kirim
              </button>
            </div>
          </div>
        )}
        {outbox.errors[id] && <p role="alert" data-testid="send-error" className="mb-2 rounded-lg bg-red-50 p-2 text-xs break-words text-red-800">{outbox.errors[id]}</p>}
        {sending && <p role="status" className="mb-1 animate-pulse text-xs font-semibold text-cocoa-600">Mengirim, menunggu konfirmasi WhatsApp...</p>}
        {chat && !chat.canSend ? (
          <p className="py-2 text-center text-xs text-cocoa-600">{chat.sendBlockedReason || "Chat ini tidak bisa dibalas."}</p>
        ) : (
          <div className="flex items-end gap-2">
            <textarea
              rows={Math.min(5, draft.split("\n").length)}
              value={draft}
              readOnly={sending}
              maxLength={4000}
              onChange={(e) => outbox.setDraft(id, e.target.value)}
              onKeyDown={(e) => {
                // Di layar sentuh, Enter = baris baru seperti WhatsApp.
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !window.matchMedia("(pointer: coarse)").matches) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder="Ketik pesan"
              aria-label="Ketik pesan"
              className="min-w-0 flex-1 resize-none rounded-2xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-base text-cocoa-900 outline-none focus:border-caramel-500 sm:text-sm"
            />
            <button type="button" onClick={submit} disabled={!chat || !draft.trim() || sending} aria-label="Kirim" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-cocoa-600 text-white disabled:opacity-50">
              <Send className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ChatRow({ chat: c, selected, onSelect }: { chat: InboxChat; selected: boolean; onSelect: (id: string | null) => void }) {
  return (
    <li className="[contain-intrinsic-size:auto_68px] [content-visibility:auto]">
      <button
        type="button"
        data-testid="chat-row"
        onClick={() => {
          onSelect(c.id);
        }}
        aria-current={selected ? "true" : undefined}
        className={`flex w-full items-center gap-3 border-b border-cream-100 px-3 py-2.5 text-left ${selected ? "bg-cream-100" : "hover:bg-cream-50"}`}
      >
        <Avatar chat={c} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-bold break-words text-cocoa-900">{c.name}</span>
            <span className={`shrink-0 text-[11px] ${c.unread || c.markedUnread ? "font-bold text-caramel-600" : "text-cocoa-600"}`}>{dayLabel(c.ts, true)}</span>
          </span>
          <span className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1 text-xs text-cocoa-600">
              {c.lastFromMe && c.lastAck !== null && <Ack ack={c.lastAck} />}
              <span className="break-words">{c.preview}</span>
            </span>
            {(c.unread > 0 || c.markedUnread) && (
              <span aria-label={c.unread ? `${c.unread} belum dibaca` : "Ditandai belum dibaca"} className="min-w-5 shrink-0 rounded-full bg-caramel-600 px-1.5 text-center text-[11px] leading-5 font-bold text-white">
                {c.unread > 99 ? "99+" : c.unread || "•"}
              </span>
            )}
          </span>
          {Boolean(c.waiting?.length) && (
            <span data-testid="waiting-mark" className="mt-0.5 inline-block rounded-full bg-amber-200 px-2 text-[11px] leading-5 font-bold text-amber-950">
              Menunggu jawaban Anda
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

export default function Inbox({
  selectedId,
  onSelect,
  requestConfirm,
  tickets,
  products,
  onReply,
  onSend,
  onDismiss,
}: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  requestConfirm: (req: ConfirmRequest) => void;
  tickets: EscalationTicket[];
  products: ProductProfile[];
  onReply: (ticket: EscalationTicket, answer: string, saveToFaq: boolean) => Promise<void>;
} & TicketActions) {
  const [view, setView] = useState<"all" | "waiting" | "archive">("all");
  const [folderFilter, setFolderFilter] = useState("");
  const [withoutChat, setWithoutChat] = useState<EscalationTicket[]>([]);
  const viewport = useViewportStyle(1024, Boolean(selectedId));
  const [chats, setChats] = useState<InboxChat[] | null>(null);
  const [folderCounts, setFolderCounts] = useState<Array<{ id: string; name: string; waiting: number }>>([]);
  const [archiveSaved, setArchiveSaved] = useState(0);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const outbox = useOutbox(requestConfirm);
  const { sentCount } = outbox;

  const load = useCallback(async () => {
    try {
      const data = await api<{ chats: InboxChat[]; ticketsWithoutChat?: EscalationTicket[]; folders?: Array<{ id: string; name: string; waiting: number }> }>("/api/data/chats");
      setChats(data.chats);
      setWithoutChat(data.ticketsWithoutChat || []);
      setFolderCounts(data.folders || []);
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
  }, [sentCount, archiveSaved, selectedId]); // eslint-disable-line react-hooks/exhaustive-deps
  usePoll(load, LIST_POLL_MS, true);

  async function archiveChat(id: string, archived: boolean) {
    await api(`/api/data/chats/${id}/${archived ? "archive" : "unarchive"}`, {});
    setChats((all) => all && all.map((c) => (c.id === id ? { ...c, dashArchived: archived } : c)));
    setArchiveSaved((n) => n + 1);
    onSelect(null);
  }

  const q = query.trim().toLowerCase();
  const qDigits = /^[\d\s+()-]+$/.test(q) ? q.replace(/\D/g, "").replace(/^0/, "62") : "";
  const active = (chats || []).filter((c) => !c.dashArchived);
  const archivedChats = (chats || []).filter((c) => c.dashArchived);
  const canArchive = Boolean(chats?.some((c) => c.dashArchived !== undefined));
  const waitingCount = active.filter((c) => c.waiting?.length).length;
  const archivedWaiting = archivedChats.filter((c) => c.waiting?.length).length;
  const tabs = [
    ["all", `Semua${chats ? ` (${active.length})` : ""}`],
    ["waiting", `Menunggu jawaban (${waitingCount})`],
    ...(canArchive ? [["archive", `Arsip (${archivedChats.length})${archivedWaiting ? ` · ${archivedWaiting} menunggu` : ""}`]] : []),
  ] as Array<[typeof view, string]>;
  const visible = (view === "archive" ? archivedChats : active).filter(
    (c) =>
      (view !== "waiting" || c.waiting?.length) &&
      (view !== "waiting" || !folderFilter || (c.folderId || "lainnya") === folderFilter) &&
      (!q || c.name.toLowerCase().includes(q) || c.preview.toLowerCase().includes(q) || (qDigits && c.phone.includes(qDigits)))
  );
  const waitingFolders = [
    ...folderCounts.filter((f) => f.waiting > 0),
    ...(folderCounts.some((f) => f.id === "lainnya") ? [] : [{ id: "lainnya", name: "Lainnya", waiting: active.filter((c) => c.waiting?.length && !c.folderId).length + withoutChat.filter((t) => !t.productId).length }]),
  ].filter((f) => f.waiting > 0);
  const groupedWaiting = waitingFolders
    .map((folder) => ({
      ...folder,
      chats: visible.filter((c) => (c.folderId || "lainnya") === folder.id || (folder.id === "lainnya" && !c.folderId)),
    }))
    .filter((folder) => folder.chats.length > 0 || !folderFilter);
  // Bila chat WhatsApp tidak terbaca, semua tiket menunggu tetap bisa dijangkau dari sini.
  const looseTickets = (chats ? withoutChat : tickets.filter((t) => t.status === "pending")).filter(
    (t) => view !== "waiting" || !folderFilter || (t.productId || "lainnya") === folderFilter
  );

  return (
    <div className="flex h-[calc(100dvh-210px)] min-h-72 overflow-hidden rounded-2xl border border-cream-200 bg-white lg:h-[calc(100dvh-100px)]" data-testid="inbox">
      <div className="flex w-full min-w-0 flex-col lg:w-80 lg:shrink-0 lg:border-r lg:border-cream-200">
        <div className="border-b border-cream-200 p-2">
          <label className="flex items-center gap-2 rounded-xl bg-cream-100 px-3 py-2">
            <Search className="h-4 w-4 shrink-0 text-cocoa-600" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau pesan"
              aria-label="Cari chat"
              className="w-full min-w-0 bg-transparent text-base outline-none sm:text-sm"
            />
          </label>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Saring chat">
            {tabs.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${view === value ? "border-cocoa-600 bg-cocoa-600 text-white" : "border-cream-200 bg-white text-cocoa-800"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {view === "waiting" && waitingFolders.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Folder perlu jawaban">
              <button
                type="button"
                aria-pressed={!folderFilter}
                onClick={() => setFolderFilter("")}
                className={`rounded-full border px-3 py-1 text-xs font-semibold break-words ${!folderFilter ? "border-cocoa-600 bg-cocoa-600 text-white" : "border-cream-200 bg-white text-cocoa-800"}`}
              >
                Semua folder ({waitingCount})
              </button>
              {waitingFolders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  aria-pressed={folderFilter === folder.id}
                  onClick={() => setFolderFilter(folder.id)}
                  className={`max-w-full rounded-full border px-3 py-1 text-left text-xs font-semibold break-words ${folderFilter === folder.id ? "border-cocoa-600 bg-cocoa-600 text-white" : "border-cream-200 bg-white text-cocoa-800"}`}
                >
                  {folder.name} ({folder.waiting})
                </button>
              ))}
            </div>
          )}
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {error && <li role="alert" className="m-2 rounded-xl bg-red-50 p-3 text-xs break-words text-red-800">{error}</li>}
          {!chats && !error && <li className="p-3 text-sm text-cocoa-600">Memuat chat WhatsApp...</li>}
          {chats && visible.length === 0 && (
            <li className="p-3 text-sm text-cocoa-600">
              {q ? "Tidak ada chat yang cocok." : view === "waiting" ? "Tidak ada chat yang menunggu jawaban Anda." : view === "archive" ? "Arsip kosong." : "Belum ada chat."}
            </li>
          )}
          {(view === "waiting"
            ? groupedWaiting.flatMap((folder) => [
                <li key={`folder-${folder.id}`} className="bg-cream-50 px-3 py-1.5 text-xs font-bold break-words text-cocoa-800">
                  {folder.name} · {folder.waiting} perlu jawaban
                </li>,
                ...folder.chats.map((c) => (
                  <ChatRow key={c.id} chat={c} selected={c.id === selectedId} onSelect={onSelect} />
                )),
              ])
            : visible.map((c) => <ChatRow key={c.id} chat={c} selected={c.id === selectedId} onSelect={onSelect} />)
          )}
          {looseTickets.length > 0 && (
            <li className="p-2">
              <details className="rounded-xl border border-cream-200 bg-cream-50 p-2" data-testid="loose-tickets">
                <summary className="cursor-pointer text-xs font-semibold text-cocoa-800">
                  {chats ? "Tiket tanpa chat" : "Tiket menunggu (chat tidak terbaca)"} ({looseTickets.length})
                </summary>
                <div className="mt-2">
                  <SimpleTickets tickets={looseTickets} products={products} requestConfirm={requestConfirm} onReply={onReply} onSend={onSend} onDismiss={onDismiss} />
                </div>
              </details>
            </li>
          )}
        </ul>
      </div>

      {/* HP: percakapan layar penuh (menutupi menu dan tombol chat Gemini). Desktop: panel kanan. */}
      <div
        style={selectedId ? viewport : undefined}
        className={`min-w-0 flex-1 bg-cream-100 ${selectedId ? "fixed inset-0 z-40 lg:static lg:z-auto" : "hidden lg:block"}`}
      >
        {selectedId ? (
          <Conversation
            key={selectedId}
            id={selectedId}
            outbox={outbox}
            waiting={chats?.find((c) => c.id === selectedId)?.waiting || []}
            archived={chats?.find((c) => c.id === selectedId)?.dashArchived}
            onArchive={archiveChat}
            onRead={() => setArchiveSaved((n) => n + 1)}
            requestConfirm={requestConfirm}
            onSend={onSend}
            onDismiss={onDismiss}
            onBack={() => onSelect(null)}
          />
        ) : (
          <p className="grid h-full place-items-center p-6 text-center text-sm text-cocoa-600">Pilih chat untuk melihat dan membalas.</p>
        )}
      </div>
    </div>
  );
}
