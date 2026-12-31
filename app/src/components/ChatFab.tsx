"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, FileText, ImagePlus, Send, Sparkles, X } from "lucide-react";
import { api, apiStream, ApiError } from "@/lib/client";
import type { Category, ConfirmRequest } from "@/lib/types";
import { compressImage, type PickedImage } from "@/lib/compress-image";
import { FILE_ACCEPT, readAttachment, type PickedFile } from "@/lib/attachments";
import { useViewportStyle } from "@/lib/use-viewport";
import GeminiUsagePanel from "./GeminiUsagePanel";

const MAX_IMAGES = 3;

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

const categoryOf = (m: Message) => m.categoryId || "jualan";

const targetOf = (m: Message): ProductOption | undefined =>
  m.draft?.productId === NEW_FOLDER
    ? { id: NEW_FOLDER, name: (m.draft.newProductName || "").trim(), visibility: categoryOf(m) === "internal" ? "internal" : "unsupported" }
    : m.products?.find((p) => p.id === m.draft?.productId);

// Hanya folder baru di Jualan yang diaktifkan secara bawaan; selain itu pemilik harus mencentang sendiri.
const willActivate = (m: Message) =>
  targetOf(m)?.visibility === "unsupported" && (m.activate ?? (m.draft?.productId === NEW_FOLDER && categoryOf(m) === "jualan"));

interface Message {
  id: number;
  role: "user" | "assistant";
  text: string;
  previews?: string[];
  files?: string[];
  failures?: Array<{ url: string; reason: string }>;
  notes?: string[];
  draft?: Draft | null;
  products?: ProductOption[] | null;
  status?: "saved" | "cancelled";
  links?: LinkResult[];
  activate?: boolean;
  categories?: Category[];
  categoryId?: string;
}

type LinkResult = { url: string; ok: boolean; detail: string };

interface ChatResponse {
  reply: string;
  draft: Draft | null;
  failures: Array<{ url: string; reason: string }>;
  notes: string[];
  products: ProductOption[] | null;
  links?: LinkResult[];
  categories?: Category[];
}

const WELCOME: Message = {
  id: 0,
  role: "assistant",
  text: "Kirim bahan untuk dipelajari CS: teks, link, tangkapan layar, foto, PDF, atau file teks/audio. Saya rangkum dulu, lalu Anda pilih simpan atau batal.",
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
  const [images, setImages] = useState<Array<PickedImage | PickedFile>>([]);
  const [imageError, setImageError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [usageRefresh, setUsageRefresh] = useState(0);
  const viewport = useViewportStyle(640, open);
  const nextId = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: "end" });
  }, [open, messages.length, sending, stage, images.length, viewport?.height]);

  // Halaman di belakang panel layar penuh tidak ikut bergeser saat keyboard terbuka.
  useEffect(() => {
    if (!open || window.innerWidth >= 640) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, [open]);

  async function addFiles(files: Iterable<File>) {
    const picked = [...files];
    if (!picked.length) return;
    setImageError(images.length + picked.length > MAX_IMAGES ? `Maksimal ${MAX_IMAGES} lampiran sekali kirim.` : "");
    try {
      // Hanya gambar yang dikompres; file lain dikirim utuh.
      const next = await Promise.all(picked.slice(0, MAX_IMAGES).map((f) => (f.type.startsWith("image/") ? compressImage(f) : readAttachment(f))));
      setImages((all) => [...all, ...next].slice(0, MAX_IMAGES));
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Lampiran gagal diproses.");
    }
  }

  const add = (message: Omit<Message, "id">) => setMessages((all) => [...all, { ...message, id: nextId.current++ }]);
  const patch = (id: number, change: Partial<Message>) =>
    setMessages((all) => all.map((m) => (m.id === id ? { ...m, ...change } : m)));

  async function send() {
    const text = input.trim();
    const attached = images;
    if ((!text && !attached.length) || sending) return;
    const pending = [...messages].reverse().find((m) => m.draft && !m.status);
    const history = messages.slice(1).slice(-8).map((m) => ({ role: m.role, text: m.text }));
    const previews = attached.flatMap((i) => (i.preview ? [i.preview] : []));
    const files = attached.flatMap((i) => ("name" in i ? [i.name] : []));
    add({ role: "user", text: text || `${attached.length} ${files.length ? "lampiran" : "gambar"}`, previews, files });
    setInput("");
    setImages([]);
    setImageError("");
    setSending(true);
    setStage(/https?:\/\//i.test(text) ? "reading" : "");
    const linkLog = messages.flatMap((m) => m.links || []).slice(-5);
    const draft = pending?.draft ? { ...pending.draft, productId: pending.draft.productId === NEW_FOLDER ? null : pending.draft.productId } : null;
    try {
      const data = await apiStream<ChatResponse>(
        "/api/chat",
        { message: text, history, draft, linkLog, images: attached.map((i) => ({ mimeType: i.mimeType, data: i.data, ...("name" in i ? { name: i.name } : {}) })) },
        setStage
      );
      // Draf baru menggantikan draf lama yang belum disimpan.
      if (data.draft && pending) patch(pending.id, { status: "cancelled" });
      // Produk baru yang disebut draf langsung terpilih sebagai folder baru.
      const next = data.draft && !data.draft.productId && data.draft.newProductName ? { ...data.draft, productId: NEW_FOLDER } : data.draft;
      add({ role: "assistant", text: data.reply, failures: data.failures, notes: data.notes, draft: next, products: data.products, categories: data.categories, links: data.links });
    } catch (err) {
      const links = err instanceof ApiError ? (err.data.links as LinkResult[] | undefined) : undefined;
      add({ role: "assistant", text: err instanceof Error ? err.message : "Gagal memproses.", links });
      setInput(text);
      setImages(attached);
    } finally {
      setSending(false);
      // Catatan token dikirim server setelah jawaban; muat ulang segera dan sekali lagi sebentar kemudian.
      setUsageRefresh((n) => n + 1);
      window.setTimeout(() => setUsageRefresh((n) => n + 1), 2500);
    }
  }

  async function save(message: Message, allowOverLimit = false) {
    const draft = message.draft!;
    try {
      const activate = willActivate(message);
      const data = await api<{ duplicate?: boolean; registered?: boolean; active?: boolean; productName: string; visibility: string; usedByAirin: boolean }>("/api/chat/save", {
        ...draft,
        productId: draft.productId === NEW_FOLDER ? "" : draft.productId,
        newProductName: draft.productId === NEW_FOLDER ? draft.newProductName : "",
        categoryId: draft.productId === NEW_FOLDER ? categoryOf(message) : "",
        allowOverLimit,
        activate,
      });
      patch(message.id, { status: "saved" });
      // Hanya klaim "aktif" bila bridge sudah memastikan program penjawab membaca bahan ini.
      const usage = data.active
        ? "Sudah aktif: CS Airin memakai bahan ini saat menjawab."
        : "CS Airin akan memakainya setelah sinkron; saat ini belum terkonfirmasi aktif.";
      add({
        role: "assistant",
        text: data.duplicate
          ? `Bahan yang sama sudah ada di folder "${data.productName}", jadi tidak ditambahkan lagi.`
          : data.registered
            ? `Tersimpan. "${data.productName}" didaftarkan sebagai produk CS Airin. ${usage}`
            : data.usedByAirin
              ? `Tersimpan di folder "${data.productName}". ${usage}`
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
        aria-label="Tanya Asisten"
        title="Tanya Asisten"
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-[calc(76px+env(safe-area-inset-bottom,0px))] z-30 inline-flex h-11 items-center gap-2 rounded-full bg-[#6B4423] py-0 pr-[18px] pl-4 text-[13px] font-medium text-white shadow-[0_4px_12px_#2417122e] lg:right-6 lg:bottom-6"
      >
        <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
        Tanya Asisten
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Chat Asisten"
      data-testid="chat-panel"
      style={viewport}
      onPaste={(e) => {
        const files = [...e.clipboardData.files];
        if (files.length) {
          e.preventDefault();
          void addFiles(files);
        }
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void addFiles([...e.dataTransfer.files]);
      }}
      className="fixed inset-0 z-40 flex h-dvh flex-col bg-cream-50 sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(640px,calc(100dvh-48px))] sm:w-[420px] sm:rounded-2xl sm:border sm:border-cream-200 sm:shadow-2xl"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-t-none bg-[#6b4423] px-4 py-3 text-[#fffaf1] sm:rounded-t-2xl">
        <div>
          <h2 className="text-sm font-bold">Ajari CS dengan Asisten</h2>
          <p className="text-xs opacity-80">Hanya pemilik yang bisa memakai</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Tutup chat" className="rounded-lg p-2 hover:bg-white/10">
          <X className="h-5 w-5" />
        </button>
      </div>

      <GeminiUsagePanel variant="fab" enabled={open} refreshKey={usageRefresh} />

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={`max-w-[92%] min-w-0 rounded-2xl px-3.5 py-2.5 text-sm ${m.role === "user" ? "bg-cocoa-600 text-white" : "border border-cream-200 bg-white text-cocoa-900"}`}>
              {Boolean(m.previews?.length) && (
                <div className="mb-1.5 flex flex-wrap gap-1.5">
                  {m.previews!.map((src, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={src} alt={`Gambar ${i + 1}`} className="h-24 max-w-full rounded-lg object-cover" />
                  ))}
                </div>
              )}
              {m.files?.map((name, i) => (
                <p key={i} className="mb-1.5 flex items-center gap-1.5 text-xs">
                  <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-all">{name}</span>
                </p>
              ))}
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
                          {m.draft.productId === NEW_FOLDER && Boolean(m.categories?.length) && (
                            <label className="mt-2 block text-xs font-medium">
                              Kategori
                              <select
                                value={categoryOf(m)}
                                onChange={(e) => patch(m.id, { categoryId: e.target.value, activate: undefined })}
                                className="mt-1 block w-full min-w-0 rounded-xl border border-cream-200 bg-white px-3 py-2 text-base sm:text-sm"
                              >
                                {m.categories!.map((c) => (
                                  <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                              </select>
                            </label>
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
                              message: `"${m.draft!.title}" ditambahkan ke folder "${targetOf(m)!.name}"${m.draft!.productId === NEW_FOLDER && m.categories?.length ? ` (kategori ${m.categories.find((c) => c.id === categoryOf(m))?.name})` : ""}. Referensi dan FAQ lama tetap ada. ${unusedNote(targetOf(m)!.visibility, willActivate(m))}`,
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
            {stage === "reading" ? "Membaca link..." : stage === "image" ? "Membaca lampiran..." : stage === "summarizing" ? "Merangkum..." : "Memproses..."}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="shrink-0 border-t border-cream-200 bg-white p-2 pb-[calc(8px+env(safe-area-inset-bottom,0px))] sm:rounded-b-2xl sm:p-3"
      >
        {dragging && <p className="mb-2 rounded-xl border-2 border-dashed border-caramel-500 p-3 text-center text-xs font-semibold">Lepas gambar atau file di sini</p>}
        {imageError && <p role="alert" className="mb-2 text-xs text-red-700">{imageError}</p>}
        {images.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2" data-testid="image-preview">
            {images.map((image, i) => (
              <span key={i} className="relative">
                {"name" in image ? (
                  <span title={image.name} className="flex h-16 max-w-44 items-center gap-1.5 rounded-lg border border-cream-200 bg-cream-50 px-2.5 text-xs">
                    <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{image.name}</span>
                  </span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image.preview} alt={`Pratinjau ${i + 1}`} className="h-16 w-16 rounded-lg border border-cream-200 object-cover" />
                )}
                <button
                  type="button"
                  onClick={() => setImages((all) => all.filter((_, n) => n !== i))}
                  aria-label={`Buang lampiran ${i + 1}`}
                  className="absolute -top-1.5 -right-1.5 grid h-6 w-6 place-items-center rounded-full bg-cocoa-800 text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end gap-1.5">
        {(["gallery", "camera"] as const).map((source) => (
          <label
            key={source}
            className={`grid h-11 w-9 shrink-0 cursor-pointer place-items-center rounded-xl text-cocoa-600 focus-within:ring-2 focus-within:ring-caramel-500 hover:bg-cream-100 ${source === "camera" ? "lg:hidden" : ""}`}
          >
            {source === "camera" ? <Camera className="h-5 w-5" aria-hidden="true" /> : <ImagePlus className="h-5 w-5" aria-hidden="true" />}
            <input
              type="file"
              accept={source === "camera" ? "image/*" : FILE_ACCEPT}
              {...(source === "camera" ? { capture: "environment" as const } : { multiple: true })}
              aria-label={source === "camera" ? "Ambil foto" : "Pilih gambar atau file"}
              className="sr-only"
              onChange={(e) => {
                const files = [...(e.target.files || [])];
                e.target.value = "";
                void addFiles(files);
              }}
            />
          </label>
        ))}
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
          placeholder="Info, link, file..."
          aria-label="Pesan untuk Asisten"
          className="min-w-0 flex-1 resize-none rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-base outline-none focus:border-caramel-500 sm:text-sm"
        />
        <button type="submit" disabled={(!input.trim() && !images.length) || sending} aria-label="Kirim" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#6b4423] text-[#fffaf1] disabled:opacity-50">
          <Send className="h-4 w-4" />
        </button>
        </div>
      </form>
    </div>
  );
}
