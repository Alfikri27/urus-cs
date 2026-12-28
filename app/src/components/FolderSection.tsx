"use client";

import React, { useEffect, useState } from "react";
import { Archive, ArchiveRestore, ArrowLeft, Folder as FolderIcon, Pencil, Plus, Tags, Trash2, X } from "lucide-react";
import { defaultFolderCategory, folderCategoryTabs, foldersInCategory, type Folder } from "@/lib/folders";
import { splitReferences } from "@/lib/references";
import { formatShortTime } from "@/lib/cs-utils";
import type { Category, ConfirmRequest, ProductProfile } from "@/lib/types";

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

/** Akibat memindahkan folder, sama dengan aturan di bridge (moveFolder). */
function moveMessage(folder: Folder, target: Category): string {
  const product = folder.product!;
  const lead = `"${folder.name}" dipindah ke kategori ${target.name}.`;
  if (target.id === "internal") {
    return product.visibility === "public"
      ? `${lead} Produk jadi INTERNAL: CS Airin BERHENTI menawarkan dan melayaninya ke pelanggan, dan bahannya tidak dipakai menjawab. Bahan tidak dihapus.`
      : `${lead} Bahannya tidak dipakai menjawab pelanggan, dan folder ini tidak bisa diaktifkan selama internal.`;
  }
  if (target.id === "jualan" && product.hiddenByDashboard) {
    return `${lead} Produk dibuka kembali: CS Airin akan MELAYANI produk ini dan memakai bahannya untuk menjawab pelanggan.`;
  }
  if (product.visibility === "internal") {
    return target.id === "jualan" && product.airinId
      ? `${lead} Produk ini tetap internal dan tetap tidak ditampilkan ke pelanggan.`
      : target.id === "jualan"
        ? `${lead} Folder bisa diaktifkan lagi lewat chat Gemini; sebelum dicentang, tidak ada yang dipakai untuk pelanggan.`
        : `${lead} Status internal tidak berubah; bahannya tetap tidak dipakai menjawab pelanggan.`;
  }
  return `${lead} Cara CS Airin melayani pelanggan tidak berubah.`;
}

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

export default function FolderSection({ folders, categories, requestConfirm, onAction }: { folders: Folder[]; categories: Category[] } & Actions) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [manageCategories, setManageCategories] = useState(false);
  const [newCategory, setNewCategory] = useState("jualan");
  const [newName, setNewName] = useState<string | null>(null);
  const [pickedCategory, setPickedCategory] = useState<string | null>(null);
  const open = folders.find((f) => f.key === openKey) || null;
  // Kelola folder butuh bridge yang sudah memuat fitur ini.
  const canManage = folders.every((f) => !f.product || f.product.blocks !== undefined);

  // Kosong pada bridge lama: tampil satu daftar seperti sebelumnya.
  const grouped = categories.length > 0;
  const archived = folders.filter((f) => f.product?.archived);
  const active = folders.filter((f) => !f.product?.archived);
  const tabs = grouped ? folderCategoryTabs(categories) : [];
  const counts = Object.fromEntries(tabs.map((tab) => [tab.id, foldersInCategory(active, tab.id, categories).length]));
  const selectedId =
    pickedCategory && tabs.some((tab) => tab.id === pickedCategory) ? pickedCategory : defaultFolderCategory(tabs, counts);
  const selectedItems = grouped ? foldersInCategory(active, selectedId, categories) : active;
  const groups = showArchive
    ? [{ id: "arsip", name: "", items: archived }]
    : [{ id: grouped ? selectedId : "semua", name: "", items: selectedItems }].filter((g) => g.items.length > 0);

  const row = (folder: Folder) => (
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
  );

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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-cocoa-900">{showArchive ? "Arsip folder" : "Folder Produk"}</h2>
        <div className="flex flex-wrap gap-1.5">
          {showArchive ? (
            <button type="button" onClick={() => setShowArchive(false)} className={secondary}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Kembali
            </button>
          ) : (
            <>
              {canManage && newName === null && (
                <button type="button" onClick={() => setNewName("")} className={secondary}>
                  <Plus className="h-4 w-4" aria-hidden="true" /> Folder baru
                </button>
              )}
              {grouped && (
                <>
                  <button type="button" onClick={() => setManageCategories((v) => !v)} aria-expanded={manageCategories} className={secondary}>
                    <Tags className="h-4 w-4" aria-hidden="true" /> Kategori
                  </button>
                  <button type="button" onClick={() => setShowArchive(true)} data-testid="open-archive" className={secondary}>
                    <Archive className="h-4 w-4" aria-hidden="true" /> Arsip ({archived.length})
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
      {showArchive && (
        <p className="mt-1 text-xs text-cocoa-600">Arsip hanya menyembunyikan folder. CS Airin tetap memakai bahan produk yang dilayaninya.</p>
      )}
      {!showArchive && newName !== null && (
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = newName.trim();
            const category = categories.find((c) => c.id === newCategory);
            requestConfirm({
              title: "Buat folder baru?",
              message: `Folder "${name}" dibuat di dashboard${category ? ` dalam kategori ${category.name}` : ""}. ${category?.id === "internal" ? "Folder internal tidak dipakai menjawab pelanggan." : "CS Airin belum melayani produk ini sampai Anda mengaktifkannya saat menyimpan bahan lewat chat."}`,
              confirmLabel: "Buat",
              onConfirm: async () => {
                await onAction("folders", { name, categoryId: category?.id }, "Folder dibuat.");
                setNewName(null);
              },
            });
          }}
        >
          <input autoFocus value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} placeholder="Nama folder produk" aria-label="Nama folder baru" className={`${field} flex-1 basis-40`} />
          {grouped && (
            <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} aria-label="Kategori folder baru" className={`${field} !w-auto max-w-full`}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
          <button type="button" onClick={() => setNewName(null)} className={secondary}>Batal</button>
          <button type="submit" disabled={newName.trim().length < 2} className={primary}>Buat</button>
        </form>
      )}
      {!showArchive && manageCategories && <CategoryManager categories={categories} requestConfirm={requestConfirm} onAction={onAction} />}
      {!showArchive && grouped && (
        <div className="mt-2 flex max-w-full flex-wrap gap-1.5" role="tablist" aria-label="Kategori folder">
          {tabs.map((tab) => {
            const selected = tab.id === selectedId;
            const count = counts[tab.id] || 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-pressed={selected}
                data-testid={`folder-category-${tab.id}`}
                onClick={() => setPickedCategory(tab.id)}
                className={`max-w-full rounded-full border px-3 py-1.5 text-left text-xs font-semibold break-words ${
                  selected ? "border-cocoa-600 bg-cocoa-600 text-white" : "border-cream-200 bg-white text-cocoa-800"
                }`}
              >
                {tab.name} ({count})
              </button>
            );
          })}
        </div>
      )}
      {folders.length === 0 && (
        <p className="mt-3 rounded-2xl border border-cream-200 bg-white p-5 text-sm text-cocoa-600">
          Belum ada data produk yang bisa dibaca.
        </p>
      )}
      {showArchive && archived.length === 0 && <p className="mt-2 text-sm text-cocoa-600">Arsip kosong.</p>}
      {!showArchive && grouped && folders.length > 0 && selectedItems.length === 0 && (
        <p className="mt-2 text-sm text-cocoa-600">Tidak ada folder di kategori ini.</p>
      )}
      {groups.map(
        (group) =>
          group.items.length > 0 && (
            <div key={group.id} className="mt-2" data-testid="folder-group" role={grouped && !showArchive ? "tabpanel" : undefined}>
              <ul className="divide-y divide-cream-200 overflow-hidden rounded-2xl border border-cream-200 bg-white">{group.items.map(row)}</ul>
            </div>
          )
      )}
      {open && <FolderDetail key={open.key} folder={open} categories={categories} onClose={() => setOpenKey(null)} requestConfirm={requestConfirm} onAction={onAction} />}
    </section>
  );
}

interface Material {
  id: string;
  title: string;
  text: string;
  meta: string;
}

function CategoryManager({ categories, requestConfirm, onAction }: { categories: Category[] } & Actions) {
  // id "" = kategori baru
  const [draft, setDraft] = useState<{ id: string; name: string } | null>(null);
  const icon = "rounded-lg border border-cream-200 bg-white p-2 text-cocoa-800";
  return (
    <div className="mt-2 rounded-2xl border border-cream-200 bg-cream-100 p-3" data-testid="category-manager">
      <ul className="space-y-1.5">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-sm font-semibold break-words text-cocoa-900">{c.name}</span>
            <button type="button" onClick={() => setDraft({ id: c.id, name: c.name })} aria-label={`Ganti nama kategori ${c.name}`} className={icon}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {!c.system && (
              <button
                type="button"
                aria-label={`Hapus kategori ${c.name}`}
                className={`${icon} !text-red-700`}
                onClick={() =>
                  requestConfirm({
                    title: `Hapus kategori ${c.name}?`,
                    message: "Folder di dalamnya kembali ke kategori bawaan (Jualan atau Internal). Folder, bahan, dan status publik/internalnya tidak berubah.",
                    confirmLabel: "Hapus kategori",
                    variant: "danger",
                    onConfirm: () => onAction(`categories/${c.id}/delete`, {}, "Kategori dihapus."),
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {draft ? (
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = draft.name.trim();
            requestConfirm({
              title: draft.id ? "Ganti nama kategori?" : "Buat kategori baru?",
              message: draft.id
                ? `Kategori menjadi "${name}". Hanya nama di dashboard yang berubah.`
                : `Kategori "${name}" dibuat. Kategori buatan sendiri tidak mengubah status publik/internal produk.`,
              confirmLabel: "Simpan",
              onConfirm: async () => {
                await onAction(draft.id ? `categories/${draft.id}/rename` : "categories", { name }, "Kategori tersimpan.");
                setDraft(null);
              },
            });
          }}
        >
          <input autoFocus value={draft.name} maxLength={30} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Nama kategori" aria-label="Nama kategori" className={`${field} flex-1 basis-40`} />
          <button type="button" onClick={() => setDraft(null)} className={secondary}>Batal</button>
          <button type="submit" disabled={draft.name.trim().length < 2} className={primary}>Simpan</button>
        </form>
      ) : (
        <button type="button" onClick={() => setDraft({ id: "", name: "" })} className={`mt-2 ${secondary}`}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Kategori baru
        </button>
      )}
    </div>
  );
}

function FolderDetail({ folder, categories, onClose, requestConfirm, onAction }: { folder: Folder; categories: Category[]; onClose: () => void } & Actions) {
  const { base } = splitReferences(folder.product?.productReference || "");
  const faqs = folder.product?.autoReplies || [];
  const airinFaqs = folder.product?.airinFaqs || [];
  const visibility = folder.product?.visibility;
  const served = visibility === "public";
  const isArchived = folder.product?.archived === true;
  // Folder terarsip hanya bisa dibaca dan dipulihkan.
  const manage = folder.product?.blocks !== undefined && !isArchived;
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
      ? `CS Airin BERHENTI mengenali dan melayani produk ini. ${total} bahan belajar dipindah ke sampah dan tidak dibaca lagi.`
      : visibility === "internal"
        ? `Folder hilang dari dashboard dan ${total} bahan dipindah ke sampah. Produk tetap dianggap internal dan tidak ditampilkan ke pelanggan.`
        : `Folder hilang dari dashboard dan ${total} bahan dipindah ke sampah.`;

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
                  message: `"${item.title}" dipindah ke sampah dan tidak dipakai lagi. Tidak ada tombol pemulihan di dashboard.`,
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
              {folder.product.categoryId !== undefined && (
                <div className="flex flex-wrap items-center gap-2">
                  {!isArchived && (
                    <label className="flex min-w-0 items-center gap-2 text-xs font-semibold text-cocoa-800">
                      Kategori
                      <select
                        value={folder.product.categoryId}
                        aria-label="Pindahkan ke kategori"
                        onChange={(e) => {
                          const target = categories.find((c) => c.id === e.target.value)!;
                          requestConfirm({
                            title: "Pindah kategori?",
                            message: moveMessage(folder, target),
                            confirmLabel: "Pindahkan",
                            variant: target.id === "internal" || folder.product?.hiddenByDashboard ? "danger" : "primary",
                            onConfirm: () => onAction(`${path}/move`, { categoryId: target.id }, "Folder dipindah."),
                          });
                        }}
                        className={`${field} !w-auto max-w-full`}
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button
                    type="button"
                    className={secondary}
                    onClick={() =>
                      requestConfirm({
                        title: isArchived ? `Pulihkan ${folder.name}?` : `Arsipkan ${folder.name}?`,
                        message: isArchived
                          ? "Folder kembali tampil di Beranda. Cara CS Airin melayani pelanggan tidak berubah."
                          : `Folder hanya disembunyikan dari tampilan aktif; tidak ada yang dihapus dan bisa dipulihkan dari Arsip. ${served ? "CS Airin TETAP melayani produk ini dan memakai bahannya." : "Cara CS Airin melayani pelanggan tidak berubah."}`,
                        confirmLabel: isArchived ? "Pulihkan" : "Arsipkan",
                        onConfirm: async () => {
                          await onAction(`${path}/${isArchived ? "restore" : "archive"}`, {}, isArchived ? "Folder dipulihkan." : "Folder diarsipkan.");
                          onClose();
                        },
                      })
                    }
                  >
                    {isArchived ? <ArchiveRestore className="h-4 w-4" aria-hidden="true" /> : <Archive className="h-4 w-4" aria-hidden="true" />}
                    {isArchived ? "Pulihkan" : "Arsipkan"}
                  </button>
                </div>
              )}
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
              {(served || used.length > 0) && (
                <div>
                  <h4 className="text-sm font-semibold text-cocoa-900">{served ? "Dipakai CS Airin" : "Bahan CS Airin (tidak dipakai saat ini)"} ({used.length})</h4>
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
