"use client";

import React, { useEffect, useState } from "react";
import { Folder as FolderIcon, X } from "lucide-react";
import type { Folder } from "@/lib/folders";
import { splitReferences } from "@/lib/references";
import { formatShortTime } from "@/lib/cs-utils";
import type { ProductProfile } from "@/lib/types";

const value = (n: number | null | undefined) =>
  typeof n === "number" ? (
    <span className="text-xl font-bold text-cocoa-900">{n}</span>
  ) : (
    <span className="text-xs font-medium text-cocoa-600">belum tersedia</span>
  );

const badge = (folder: Folder) =>
  folder.product?.visibility === "internal"
    ? "Internal · tidak dipakai ke pelanggan"
    : folder.kind === "unsupported" || folder.product?.visibility === "unsupported"
      ? "Belum dilayani CS Airin"
      : "";

const materialCount = (product: ProductProfile) =>
  (product.learned?.length || 0) + splitReferences(product.productReference).blocks.length;

export default function FolderSection({ folders }: { folders: Folder[] }) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const open = folders.find((f) => f.key === openKey) || null;

  useEffect(() => {
    if (!openKey) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpenKey(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [openKey]);

  return (
    <section>
      <h2 className="text-base font-bold text-cocoa-900">Folder Produk</h2>
      {folders.length === 0 && (
        <p className="mt-3 rounded-2xl border border-cream-200 bg-white p-5 text-sm text-cocoa-600">
          Belum ada data produk yang bisa dibaca.
        </p>
      )}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {folders.map((folder) => (
          <button
            key={folder.key}
            type="button"
            data-testid="folder-card"
            onClick={() => setOpenKey(folder.key)}
            className="min-w-0 rounded-2xl border border-cream-200 bg-white p-4 text-left shadow-2xs transition hover:border-sand-300 hover:bg-cream-50"
          >
            <span className="flex items-start gap-2.5">
              <FolderIcon className="mt-0.5 h-5 w-5 shrink-0 text-caramel-600" />
              <span className="min-w-0">
                <span className="block break-words text-sm font-semibold text-cocoa-900">{folder.name}</span>
                {badge(folder) && (
                  <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                    {badge(folder)}
                  </span>
                )}
              </span>
            </span>
            <span className="mt-3 grid grid-cols-3 gap-2">
              {(
                [
                  ["Chat", folder.stats?.chats],
                  ["Belum dibalas", folder.stats?.unanswered],
                  ["Tunggu Anda", folder.stats?.waitingOwner],
                ] as const
              ).map(([label, n]) => (
                <span key={label} className="min-w-0 rounded-xl bg-cream-50 px-2 py-2">
                  <span className="block min-h-7 leading-tight">{value(n)}</span>
                  <span className="block text-[11px] leading-tight text-cocoa-600">{label}</span>
                </span>
              ))}
            </span>
            {folder.product && (
              <span className="mt-2 block text-xs text-cocoa-800">
                FAQ Airin {folder.product.airinFaqs?.length || 0} · FAQ arsip {folder.product.autoReplies.length} · Bahan
                belajar {materialCount(folder.product)}
              </span>
            )}
            <span className="mt-1 block text-xs text-cocoa-600">
              Aktivitas terakhir:{" "}
              {folder.stats?.lastActivityAt ? formatShortTime(folder.stats.lastActivityAt) : "belum tersedia"}
            </span>
          </button>
        ))}
      </div>
      {open && <FolderDetail folder={open} onClose={() => setOpenKey(null)} />}
    </section>
  );
}

function FolderDetail({ folder, onClose }: { folder: Folder; onClose: () => void }) {
  const { base, blocks } = splitReferences(folder.product?.productReference || "");
  const faqs = folder.product?.autoReplies || [];
  const airinFaqs = folder.product?.airinFaqs || [];
  const learned = folder.product?.learned || [];
  const served = folder.product?.visibility === "public";
  const text = "whitespace-pre-wrap break-words text-sm leading-relaxed text-cocoa-800";

  return (
    <div role="dialog" aria-modal="true" aria-label={folder.name} className="fixed inset-0 z-40 flex items-end justify-center bg-cocoa-900/55 sm:items-center sm:p-4" onClick={onClose}>
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-t-2xl bg-cream-50 shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-cream-200 p-4">
          <div className="min-w-0">
            <h3 className="break-words text-base font-bold text-cocoa-900">{folder.name}</h3>
            <p className="text-xs text-cocoa-600">
              Balasan CS tercatat di log: {typeof folder.stats?.replies === "number" ? folder.stats.replies : "belum tersedia"}
            </p>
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
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                {served
                  ? "CS Airin memakai bahan belajar dan FAQ Airin di bawah. Arsip worker lama disimpan, tetapi tidak dibaca CS Airin."
                  : folder.product.visibility === "internal"
                    ? "Produk internal: bahan disimpan, tetapi tidak dipakai menjawab pelanggan."
                    : "CS Airin belum melayani produk ini. Bahan hanya disimpan di data dashboard."}
              </p>
              {served && (
                <div>
                  <h4 className="text-sm font-semibold text-cocoa-900">Dipakai CS Airin ({learned.length})</h4>
                  {learned.length === 0 && <p className="mt-1 text-sm text-cocoa-600">Belum ada. Tambah lewat chat.</p>}
                  {learned.map((item) => (
                    <article key={item.id} className="mt-2 rounded-xl border border-cream-200 bg-white p-3">
                      <p className="break-words text-sm font-semibold text-cocoa-900">{item.title}</p>
                      {item.createdAt && <p className="text-[11px] text-cocoa-600">{formatShortTime(item.createdAt)}</p>}
                      <p className={`mt-2 ${text}`}>{item.text}</p>
                    </article>
                  ))}
                </div>
              )}
              {(!served || blocks.length > 0) && (
                <div>
                  <h4 className="text-sm font-semibold text-cocoa-900">Disimpan di dashboard saja ({blocks.length})</h4>
                  {blocks.length === 0 && <p className="mt-1 text-sm text-cocoa-600">Belum ada.</p>}
                  {blocks.map((block, i) => (
                    <article key={i} className="mt-2 rounded-xl border border-cream-200 bg-white p-3">
                      <p className="break-words text-sm font-semibold text-cocoa-900">{block.title}</p>
                      <p className="break-all text-[11px] text-cocoa-600">{block.meta}</p>
                      <p className={`mt-2 ${text}`}>{block.text}</p>
                    </article>
                  ))}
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
