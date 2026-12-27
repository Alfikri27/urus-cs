"use client";

import React, { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { api, apiStream, ApiError } from "@/lib/client";
import type { ConfirmRequest } from "@/lib/types";

interface Draft {
  title: string;
  summary: string;
  productId: string | null;
  newProductName?: string | null;
  sources: string[];
}

type ProductOption = { id: string; name: string; visibility: string };

const NEW_FOLDER = "__baru__";

const unusedNote = (visibility: string, activate: boolean) =>
  visibility === "internal"
    ? "Produk internal: bahan disimpan, tetapi TIDAK dipakai menjawab pelanggan."
    : visibility === "public"
      ? ""
      : activate
        ? "CS Airin akan mengenali produk ini dan memakai bahan ini untuk menjawab pelanggan."
        : "CS Airin belum melayani produk ini: bahan hanya disimpan di foldernya.";

const targetOf = (m: Message): ProductOption | undefined =>
  m.draft?.productId === NEW_FOLDER
    ? { id: NEW_FOLDER, name: (m.draft.newProductName || "").trim(), visibility: "unsupported" }
    : m.products?.find((p) => p.id === m.draft?.productId);

// Folder baru diaktifkan secara bawaan; folder lama yang belum dilayani harus dicentang sendiri.
const willActivate = (m: Message) =>
  targetOf(m)?.visibility === "unsupported" && (m.activate ?? m.draft?.productId === NEW_FOLDER);

interface Message {
  id: number;
  role: "user" | "assistant";
  text: string;
  failures?: Array<{ url: string; reason: string }>;
  notes?: string[];
  draft?: Draft | null;
  products?: ProductOption[] | null;
  status?: "saved" | "cancelled";
  links?: LinkResult[];
  activate?: boolean;
}

type LinkResult = { url: string; ok: boolean; detail: string };

interface ChatResponse {
  reply: string;
  draft: Draft | null;
  failures: Array<{ url: string; reason: string }>;
  notes: string[];
  products: ProductOption[] | null;
  links?: LinkResult[];
}

const WELCOME: Message = {
  id: 0,
  role: "assistant",
  text: "Kirim bahan untuk dipelajari CS: teks biasa, link landing page, GitHub publik, atau media sosial. Saya rangkum dulu, lalu Anda pilih simpan atau batal.",
};

export default function ChatFab({
  requestConfirm,
  onSaved,
}: {
  requestConfirm: (req: ConfirmRequest) => void;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [stage, setStage] = useState("");
  const nextId = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: "end" });
  }, [open, messages.length, sending, stage]);

  const add = (message: Omit<Message, "id">) => setMessages((all) => [...all, { ...message, id: nextId.current++ }]);
  const patch = (id: number, change: Partial<Message>) =>
    setMessages((all) => all.map((m) => (m.id === id ? { ...m, ...change } : m)));

  async function send() {
    const text = input.trim();
    if (!text || sending) return;
    const pending = [...messages].reverse().find((m) => m.draft && !m.status);
    const history = messages.slice(1).slice(-8).map((m) => ({ role: m.role, text: m.text }));
    add({ role: "user", text });
    setInput("");
    setSending(true);
    setStage(/https?:\/\//i.test(text) ? "reading" : "");
    const linkLog = messages.flatMap((m) => m.links || []).slice(-5);
    const draft = pending?.draft ? { ...pending.draft, productId: pending.draft.productId === NEW_FOLDER ? null : pending.draft.productId } : null;
    try {
      const data = await apiStream<ChatResponse>("/api/chat", { message: text, history, draft, linkLog }, setStage);
      // Draf baru menggantikan draf lama yang belum disimpan.
      if (data.draft && pending) patch(pending.id, { status: "cancelled" });
      // Produk baru yang disebut draf langsung terpilih sebagai folder baru.
      const next = data.draft && !data.draft.productId && data.draft.newProductName ? { ...data.draft, productId: NEW_FOLDER } : data.draft;
      add({ role: "assistant", text: data.reply, failures: data.failures, notes: data.notes, draft: next, products: data.products, links: data.links });
    } catch (err) {
      const links = err instanceof ApiError ? (err.data.links as LinkResult[] | undefined) : undefined;
      add({ role: "assistant", text: err instanceof Error ? err.message : "Gagal memproses.", links });
      setInput(text);
    } finally {
      setSending(false);
    }
  }

  async function save(message: Message, allowOverLimit = false) {
    const draft = message.draft!;
    try {
      const activate = willActivate(message);
      const data = await api<{ duplicate?: boolean; registered?: boolean; productName: string; visibility: string; usedByAirin: boolean }>("/api/chat/save", {
        ...draft,
        productId: draft.productId === NEW_FOLDER ? "" : draft.productId,
        newProductName: draft.productId === NEW_FOLDER ? draft.newProductName : "",
        allowOverLimit,
        activate,
      });
      patch(message.id, { status: "saved" });
      add({
        role: "assistant",
        text: data.duplicate
          ? `Bahan yang sama sudah ada di folder "${data.productName}", jadi tidak ditambahkan lagi.`
          : data.registered
            ? `Tersimpan. CS Airin sekarang mengenali "${data.productName}" dan memakai bahan ini saat pelanggan menanyakannya.`
            : data.usedByAirin
              ? `Tersimpan di folder "${data.productName}" dan sudah masuk referensi CS Airin untuk produk ini (dipakai saat AI menjawab; FAQ otomatis tetap didahulukan).`
              : activate
                ? `Tersimpan di folder "${data.productName}", tetapi belum diaktifkan untuk pelanggan (program di komputer CS perlu dimulai ulang). Setelah itu simpan lagi.`
                : `Tersimpan di folder "${data.productName}". ${unusedNote(data.visibility, false)}`,
      });
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.data.overLimit) {
        // Konfirmasi kedua setelah modal pertama tertutup.
        setTimeout(() =>
          requestConfirm({
            title: "Folder sudah penuh",
            message: `${err.message} Tetap simpan?`,
            confirmLabel: "Tetap simpan",
            variant: "danger",
            onConfirm: () => save(message, true),
          })
        );
        return;
      }
      add({ role: "assistant", text: err instanceof Error ? err.message : "Gagal menyimpan." });
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        data-testid="fab-chat-gemini"
        aria-label="Chat Gemini"
        onClick={() => setOpen(true)}
        className="fixed right-2 bottom-[calc(5px+env(safe-area-inset-bottom,0px))] z-30 grid h-12 w-12 place-items-center rounded-full bg-[#6b4423] text-[#fffaf1] shadow-lg lg:right-6 lg:bottom-6"
      >
        <MessageCircle className="h-6 w-6" aria-hidden="true" />
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Chat Gemini"
      data-testid="chat-panel"
      className="fixed inset-0 z-40 flex h-dvh flex-col bg-cream-50 sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(640px,calc(100dvh-48px))] sm:w-[420px] sm:rounded-2xl sm:border sm:border-cream-200 sm:shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 rounded-t-none bg-[#6b4423] px-4 py-3 text-[#fffaf1] sm:rounded-t-2xl">
        <div>
          <h2 className="text-sm font-bold">Ajari CS dengan Gemini</h2>
          <p className="text-xs opacity-80">Hanya pemilik yang bisa memakai</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Tutup chat" className="rounded-lg p-2 hover:bg-white/10">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={`max-w-[92%] min-w-0 rounded-2xl px-3.5 py-2.5 text-sm ${m.role === "user" ? "bg-cocoa-600 text-white" : "border border-cream-200 bg-white text-cocoa-900"}`}>
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
              {m.failures?.map((f) => (
                <p key={f.url} className="mt-2 rounded-lg bg-red-50 p-2 text-xs break-all text-red-800">
                  Tidak terbaca: {f.url} — {f.reason}
                </p>
              ))}
              {m.notes?.map((note) => (
                <p key={note} className="mt-2 text-xs break-all text-amber-800">{note}</p>
              ))}
              {m.draft && (
                <div className="mt-2 rounded-xl border border-sand-300 bg-cream-50 p-3">
                  <p className="text-[11px] font-semibold text-cocoa-600 uppercase">Yang dipelajari</p>
                  <p className="font-semibold break-words">{m.draft.title}</p>
                  <p className="mt-1 max-h-52 overflow-y-auto text-[13px] whitespace-pre-wrap break-words">{m.draft.summary}</p>
                  {m.status ? (
                    <p className="mt-2 text-xs font-semibold text-cocoa-600">{m.status === "saved" ? "Sudah disimpan." : "Draf tidak dipakai."}</p>
                  ) : (
                    <>
                      {!m.products?.length ? (
                        <p className="mt-2 text-xs text-red-800">CS Airin tidak terhubung; draf belum bisa disimpan.</p>
                      ) : (
                        <>
                          <p className="mt-2 text-xs font-semibold">Simpan ke folder mana?</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {[...m.products, { id: NEW_FOLDER, name: "+ Folder baru", visibility: "unsupported" }].map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                aria-pressed={m.draft!.productId === p.id}
                                onClick={() => patch(m.id, { draft: { ...m.draft!, productId: p.id }, activate: undefined })}
                                className={`rounded-full border px-3 py-1.5 text-left text-xs ${m.draft!.productId === p.id ? "border-cocoa-600 bg-cocoa-600 text-white" : "border-cream-200 bg-white"}`}
                              >
                                {p.name}
                              </button>
                            ))}
                          </div>
                          {m.draft.productId === NEW_FOLDER && (
                            <input
                              type="text"
                              value={m.draft.newProductName || ""}
                              maxLength={60}
                              onChange={(e) => patch(m.id, { draft: { ...m.draft!, newProductName: e.target.value } })}
                              placeholder="Nama produk baru"
                              aria-label="Nama produk baru"
                              className="mt-2 w-full rounded-xl border border-cream-200 bg-white px-3 py-2 text-base outline-none focus:border-caramel-500 sm:text-sm"
                            />
                          )}
                          {targetOf(m)?.visibility === "unsupported" && (
                            <label className="mt-2 flex items-center gap-2 text-xs font-medium">
                              <input type="checkbox" checked={willActivate(m)} onChange={(e) => patch(m.id, { activate: e.target.checked })} />
                              Layani pelanggan untuk produk ini
                            </label>
                          )}
                          {targetOf(m) && unusedNote(targetOf(m)!.visibility, willActivate(m)) && (
                            <p className="mt-2 text-xs text-amber-800">{unusedNote(targetOf(m)!.visibility, willActivate(m))}</p>
                          )}
                        </>
                      )}
                      <div className="mt-3 flex justify-end gap-2">
                        <button type="button" onClick={() => patch(m.id, { status: "cancelled" })} className="rounded-xl border border-cream-200 bg-white px-3 py-2 text-xs font-medium">
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={!targetOf(m)?.name}
                          onClick={() =>
                            requestConfirm({
                              title: "Simpan bahan belajar?",
                              message: `"${m.draft!.title}" ditambahkan ke folder "${targetOf(m)!.name}". Referensi dan FAQ lama tetap ada. ${unusedNote(targetOf(m)!.visibility, willActivate(m))}`,
                              confirmLabel: "Simpan",
                              onConfirm: () => save(m),
                            })
                          }
                          className="rounded-xl bg-cocoa-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Simpan
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        {sending && (
          <p role="status" data-testid="chat-progress" className="animate-pulse text-xs font-semibold text-cocoa-600">
            {stage === "reading" ? "Membaca link..." : stage === "summarizing" ? "Merangkum..." : "Memproses..."}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex items-end gap-2 border-t border-cream-200 bg-white p-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] sm:rounded-b-2xl"
      >
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
              e.preventDefault();
              void send();
            }
          }}
          placeholder="Tulis info atau tempel link..."
          aria-label="Pesan untuk Gemini"
          className="min-w-0 flex-1 resize-none rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-base outline-none focus:border-caramel-500 sm:text-sm"
        />
        <button type="submit" disabled={!input.trim() || sending} aria-label="Kirim" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#6b4423] text-[#fffaf1] disabled:opacity-50">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
