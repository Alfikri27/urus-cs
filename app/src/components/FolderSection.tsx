"use client";

import React, { useEffect, useState } from "react";
import { Folder as FolderIcon, Pencil, Plus, Trash2, X } from "lucide-react";
import type { Folder } from "@/lib/folders";
import { splitReferences } from "@/lib/references";
import { formatShortTime } from "@/lib/cs-utils";
import type { ConfirmRequest, ProductProfile } from "@/lib/types";

interface Actions {
  requestConfirm: (req: ConfirmRequest) => void;
  /** path relatif terhadap /api/data */
  onAction: (path: string, body: object, done: string) => Promise<void>;
}

const stat = (label: string, n: number | null | undefined) => (
  <span className="whitespace-nowrap">
    {label} <b className="text-cocoa-900">{typeof n === "number" ? n : "–"}</b>
  </span>
);

const badge = (folder: Folder) =>
  folder.product?.visibility === "internal"
    ? "Internal"
    : folder.kind === "unsupported" || folder.product?.visibility === "unsupported"
      ? "Belum dilayani"
      : "";

const materialCount = (product: ProductProfile) =>
  (product.learned?.length || 0) + (product.blocks ? product.blocks.length : splitReferences(product.productReference).blocks.length);

const field =
  "w-full min-w-0 rounded-xl border border-cream-200 bg-white px-3 py-2 text-base text-cocoa-900 outline-none focus:border-caramel-500 sm:text-sm";
const primary = "rounded-xl bg-cocoa-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const secondary = "inline-flex items-center gap-1.5 rounded-xl border border-cream-200 bg-white px-3 py-2 text-xs font-semibold text-cocoa-800";

export default function FolderSection({ folders, requestConfirm, onAction }: { folders: Folder[] } & Actions) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [newName, setNewName] = useState<string | null>(null);
  const open = folders.find((f) => f.key === openKey) || null;
  // Kelola folder butuh bridge yang sudah memuat fitur ini.
  const canManage = folders.every((f) => !f.product || f.product.blocks !== undefined);

  useEffect(() => {
    if (!openKey) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[data-testid="confirm-modal"]')) setOpenKey(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [openKey]);

  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-cocoa-900">Folder Produk</h2>
        {canManage && newName === null && (
          <button type="button" onClick={() => setNewName("")} className={secondary}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Folder baru
          </button>
        )}
      </div>
      {newName !== null && (
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = newName.trim();
            requestConfirm({
              title: "Buat folder baru?",
              message: `Folder "${name}" dibuat di dashboard. CS Airin belum melayani produk ini sampai Anda mengaktifkannya saat menyimpan bahan lewat chat.`,
              confirmLabel: "Buat",
              onConfirm: async () => {
                await onAction("folders", { name }, "Folder dibuat.");
                setNewName(null);
              },
            });
          }}
        >
          <input autoFocus value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} placeholder="Nama folder produk" aria-label="Nama folder baru" className={`${field} flex-1`} />
          <button type="button" onClick={() => setNewName(null)} className={secondary}>Batal</button>
          <button type="submit" disabled={newName.trim().length < 2} className={primary}>Buat</button>
        </form>
      )}
      {folders.length === 0 && (
        <p className="mt-3 rounded-2xl border border-cream-200 bg-white p-5 text-sm text-cocoa-600">
          Belum ada data produk yang bisa dibaca.
        </p>
      )}
      {folders.length > 0 && (
        <ul className="mt-2 divide-y divide-cream-200 overflow-hidden rounded-2xl border border-cream-200 bg-white">
          {folders.map((folder) => (
            <li key={folder.key}>
              <button
                type="button"
                data-testid="folder-card"
                onClick={() => setOpenKey(folder.key)}
                className="flex w-full min-w-0 items-start gap-2.5 px-3 py-2.5 text-left transition hover:bg-cream-50"
              >
                <FolderIcon className="mt-0.5 h-5 w-5 shrink-0 text-caramel-600" aria-hidden="true" />
                <span className="min-w-0 flex-1 md:flex md:items-center md:justify-between md:gap-4">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="min-w-0 break-words text-sm font-semibold text-cocoa-900">{folder.name}</span>
                    {badge(folder) && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-amber-900">
                        {badge(folder)}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 flex shrink-0 flex-wrap gap-x-3 text-xs text-cocoa-600 md:mt-0">
                    {stat("Chat", folder.stats?.chats)}
                    {stat("Belum dibalas", folder.stats?.unanswered)}
                    {stat("Tunggu Anda", folder.stats?.waitingOwner)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <FolderDetail key={open.key} folder={open} onClose={() => setOpenKey(null)} requestConfirm={requestConfirm} onAction={onAction} />}
    </section>
  );
}

interface Material {
  id: string;
  title: string;
  text: string;
  meta: string;
}

function FolderDetail({ folder, onClose, requestConfirm, onAction }: { folder: Folder; onClose: () => void } & Actions) {
  const { base } = splitReferences(folder.product?.productReference || "");
  const faqs = folder.product?.autoReplies || [];
  const airinFaqs = folder.product?.airinFaqs || [];
  const visibility = folder.product?.visibility;
  const served = visibility === "public";
  const manage = folder.product?.blocks !== undefined;
  const used: Material[] = (folder.product?.learned || []).map((item) => ({
    id: item.id,
    title: item.title,
    text: item.body ?? item.text,
    meta: item.createdAt ? formatShortTime(item.createdAt) : "",
  }));
  const stored: Material[] =
    folder.product?.blocks ||
    splitReferences(folder.product?.productReference || "").blocks.map((b, i) => ({ ...b, id: String(i) }));
  const total = used.length + stored.length;
  const [name, setName] = useState<string | null>(null);
  // id "" = bahan baru
  const [draft, setDraft] = useState<{ id: string; title: string; text: string } | null>(null);
  const text = "whitespace-pre-wrap break-words text-sm leading-relaxed text-cocoa-800";
  const path = `folders/${encodeURIComponent(folder.key)}`;

  const deleteMessage =
    visibility === "public"
      ? `CS Airin BERHENTI mengenali dan melayani produk ini. ${total} bahan belajar dipindah ke arsip dan tidak dibaca lagi.`
      : visibility === "internal"
        ? `Folder hilang dari dashboard dan ${total} bahan dipindah ke arsip. Produk tetap dianggap internal dan tidak ditampilkan ke pelanggan.`
        : `Folder hilang dari dashboard dan ${total} bahan dipindah ke arsip.`;

  function saveDraft(current: NonNullable<typeof draft>) {
    const body = { title: current.title.trim(), text: current.text.trim() };
    requestConfirm({
      title: current.id ? "Simpan perubahan bahan?" : "Tambah bahan belajar?",
      message: served
        ? "CS Airin akan memakai isi ini saat menjawab pelanggan."
        : "Bahan disimpan di dashboard saja dan tidak dipakai menjawab pelanggan.",
      confirmLabel: "Simpan",
      onConfirm: async () => {
        await onAction(current.id ? `${path}/materials/${current.id}/edit` : `${path}/materials`, body, "Bahan tersimpan.");
        setDraft(null);
      },
    });
  }

  const editor = draft && (
    <form
      className="mt-2 space-y-2 rounded-xl border border-sand-300 bg-cream-100 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        saveDraft(draft);
      }}
    >
      <input value={draft.title} maxLength={120} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Judul" aria-label="Judul bahan" className={field} />
      <textarea rows={6} value={draft.text} maxLength={4000} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder="Isi bahan belajar" aria-label="Isi bahan" className={field} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setDraft(null)} className={secondary}>Batal</button>
        <button type="submit" disabled={!draft.title.trim() || !draft.text.trim()} className={primary}>Simpan</button>
      </div>
    </form>
  );

  const material = (item: Material) =>
    draft?.id === item.id ? (
      <div key={item.id}>{editor}</div>
    ) : (
      <article key={item.id} className="mt-2 rounded-xl border border-cream-200 bg-white p-3">
        <p className="break-words text-sm font-semibold text-cocoa-900">{item.title}</p>
        {item.meta && <p className="break-all text-[11px] text-cocoa-600">{item.meta}</p>}
        <p className={`mt-2 ${text}`}>{item.text}</p>
        {manage && (
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setDraft({ id: item.id, title: item.title, text: item.text })} className={secondary}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Ubah
            </button>
            <button
              type="button"
              onClick={() =>
                requestConfirm({
                  title: "Hapus bahan ini?",
                  message: `"${item.title}" dipindah ke arsip dan tidak dipakai lagi. Tidak ada tombol pemulihan di dashboard.`,
                  confirmLabel: "Hapus",
                  variant: "danger",
                  onConfirm: () => onAction(`${path}/materials/${item.id}/delete`, {}, "Bahan dihapus."),
                })
              }
              className={`${secondary} text-red-700`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Hapus
            </button>
          </div>
        )}
      </article>
    );

  return (
    <div role="dialog" aria-modal="true" aria-label={folder.name} className="fixed inset-0 z-40 flex items-end justify-center bg-cocoa-900/55 sm:items-center sm:p-4" onClick={onClose}>
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-t-2xl bg-cream-50 shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-cream-200 p-4">
          <div className="min-w-0">
            <h3 className="break-words text-base font-bold text-cocoa-900">{folder.name}</h3>
            <p className="text-xs text-cocoa-600">
              Balasan CS tercatat di log: {typeof folder.stats?.replies === "number" ? folder.stats.replies : "belum tersedia"}
            </p>
            <p className="text-xs text-cocoa-600">
              Aktivitas terakhir: {folder.stats?.lastActivityAt ? formatShortTime(folder.stats.lastActivityAt) : "belum tersedia"}
            </p>
            {folder.product && (
              <p className="text-xs text-cocoa-800">
                FAQ Airin {airinFaqs.length} · FAQ arsip {faqs.length} · Bahan belajar {materialCount(folder.product)}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup folder" className="rounded-lg p-2 text-cocoa-600 hover:bg-cream-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4">
          {!folder.product ? (
            <p className="text-sm text-cocoa-600">
              {folder.kind === "unsupported"
                ? "Pelanggan menyebut produk ini, tetapi belum ada bahan belajarnya."
                : "Belum ada bahan belajar yang terbaca untuk folder ini."}
            </p>
          ) : (
            <>
              {manage && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setDraft({ id: "", title: "", text: "" })} className={secondary}>
                    <Plus className="h-4 w-4" aria-hidden="true" /> Tambah bahan
                  </button>
                  <button type="button" onClick={() => setName(folder.name)} className={secondary}>
                    <Pencil className="h-4 w-4" aria-hidden="true" /> Ganti nama
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      requestConfirm({
                        title: `Hapus folder ${folder.name}?`,
                        message: `${deleteMessage} Chat, tiket, dan berkas FAQ/pengetahuan di komputer CS tidak dihapus. Tidak ada tombol pemulihan di dashboard.`,
                        confirmLabel: "Hapus folder",
                        variant: "danger",
                        onConfirm: async () => {
                          await onAction(`${path}/delete`, {}, "Folder dihapus.");
                          onClose();
                        },
                      })
                    }
                    className={`${secondary} text-red-700`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" /> Hapus folder
                  </button>
                </div>
              )}
              {name !== null && (
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    requestConfirm({
                      title: "Ganti nama folder?",
                      message: folder.product?.airinId
                        ? `CS Airin akan memakai nama "${name.trim()}" (nama lama tetap dikenali). Teks FAQ dan pengetahuan yang sudah menulis nama lama tidak ikut diubah.`
                        : `Folder menjadi "${name.trim()}". Hanya berubah di dashboard.`,
                      confirmLabel: "Ganti nama",
                      onConfirm: async () => {
                        await onAction(`${path}/rename`, { name: name.trim() }, "Nama folder diganti.");
                        setName(null);
                      },
                    });
                  }}
                >
                  <input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label="Nama folder" className={`${field} flex-1`} />
                  <button type="button" onClick={() => setName(null)} className={secondary}>Batal</button>
                  <button type="submit" disabled={name.trim().length < 2 || name.trim() === folder.name} className={primary}>Simpan</button>
                </form>
              )}
              {draft?.id === "" && editor}
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                {served
                  ? "CS Airin memakai bahan belajar dan FAQ Airin di bawah. Arsip worker lama disimpan, tetapi tidak dibaca CS Airin."
                  : visibility === "internal"
                    ? "Produk internal: bahan disimpan, tetapi tidak dipakai menjawab pelanggan."
                    : "CS Airin belum melayani produk ini. Bahan hanya disimpan di data dashboard."}
              </p>
              {served && (
                <div>
                  <h4 className="text-sm font-semibold text-cocoa-900">Dipakai CS Airin ({used.length})</h4>
                  {used.length === 0 && <p className="mt-1 text-sm text-cocoa-600">Belum ada.</p>}
                  {used.map(material)}
                </div>
              )}
              {(!served || stored.length > 0) && (
                <div>
                  <h4 className="text-sm font-semibold text-cocoa-900">Disimpan di dashboard saja ({stored.length})</h4>
                  {stored.length === 0 && <p className="mt-1 text-sm text-cocoa-600">Belum ada.</p>}
                  {stored.map(material)}
                </div>
              )}
              <details className="rounded-xl border border-cream-200 bg-white p-3">
                <summary className="cursor-pointer text-sm font-semibold text-cocoa-900">FAQ CS Airin ({airinFaqs.length})</summary>
                {airinFaqs.map((faq, i) => (
                  <div key={faq.id || i} className="mt-3">
                    <p className="break-words text-sm font-semibold text-cocoa-900">{faq.question}</p>
                    <p className={text}>{faq.answer}</p>
                  </div>
                ))}
              </details>
              <details className="rounded-xl border border-cream-200 bg-white p-3">
                <summary className="cursor-pointer text-sm font-semibold text-cocoa-900">Referensi utama (arsip worker)</summary>
                <p className={`mt-2 ${text}`}>{base || "Belum ada."}</p>
              </details>
              <details className="rounded-xl border border-cream-200 bg-white p-3">
                <summary className="cursor-pointer text-sm font-semibold text-cocoa-900">FAQ arsip worker ({faqs.length})</summary>
                {faqs.map((faq) => (
                  <div key={faq.id} className="mt-3">
                    <p className="break-words text-sm font-semibold text-cocoa-900">{faq.question}</p>
                    <p className={text}>{faq.answer}</p>
                  </div>
                ))}
              </details>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
