"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Crown,
  Edit3,
  MessageSquarePlus,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  ConfirmRequest,
  CorrectionRule,
  ProductFaq,
  ProductProfile,
  SelfChatReferenceItem,
  SubscriptionInfo,
} from "@/lib/types";
import { formatShortTime } from "@/lib/cs-utils";
import SubscriptionMeter from "./SubscriptionMeter";

interface ProductsSectionProps {
  subscription: SubscriptionInfo;
  accountCount: number;
  products: ProductProfile[];
  corrections: CorrectionRule[];
  selfChatReferences: SelfChatReferenceItem[];
  workerOnline: boolean;
  requestConfirm: (req: ConfirmRequest) => void;
  onCreateProduct: (payload: {
    name: string;
    description: string;
    systemPrompt: string;
    productReference: string;
  }) => Promise<ProductProfile | null>;
  onUpdateProduct: (id: string, patch: Partial<ProductProfile>) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onAddFaq: (
    productId: string,
    payload: { question: string; answer: string; triggerKeywords: string[] }
  ) => Promise<void>;
  onUpdateFaq: (
    productId: string,
    faqId: string,
    patch: Partial<ProductFaq>
  ) => Promise<void>;
  onDeleteFaq: (productId: string, faqId: string) => Promise<void>;
  onCreateCorrection: (payload: {
    rule: string;
    quotedContext?: string;
    productId?: string;
  }) => Promise<void>;
  onUpdateCorrection: (id: string, patch: Partial<CorrectionRule>) => Promise<void>;
  onDeleteCorrection: (id: string) => Promise<void>;
}

export default function ProductsSection({
  subscription,
  accountCount,
  products,
  corrections,
  selfChatReferences,
  workerOnline,
  requestConfirm,
  onCreateProduct,
  onUpdateProduct,
  onDeleteProduct,
  onAddFaq,
  onUpdateFaq,
  onDeleteFaq,
  onCreateCorrection,
  onUpdateCorrection,
  onDeleteCorrection,
}: ProductsSectionProps) {
  const [selectedId, setSelectedId] = useState<string>(products[0]?.id || "");
  const activeProduct =
    products.find((p) => p.id === selectedId) || products[0] || null;
  const maxProductsReached = products.length >= subscription.maxProducts;
  const [limitNotice, setLimitNotice] = useState("");

  // Product editor state
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editPrompt, setEditPrompt] = useState("");
  const [editRef, setEditRef] = useState("");

  // New product form
  const [showNewProduct, setShowNewProduct] = useState(false);
  const [newProdName, setNewProdName] = useState("");
  const [newProdDesc, setNewProdDesc] = useState("");

  // FAQ search & editor state
  const [faqSearch, setFaqSearch] = useState("");
  const [showFaqForm, setShowFaqForm] = useState(false);
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [faqQuestion, setFaqQuestion] = useState("");
  const [faqAnswer, setFaqAnswer] = useState("");
  const [faqKeywords, setFaqKeywords] = useState("");

  // Correction Rules editor state
  const [showCorrForm, setShowCorrForm] = useState(false);
  const [editingCorrId, setEditingCorrId] = useState<string | null>(null);
  const [corrRule, setCorrRule] = useState("");
  const [corrQuoted, setCorrQuoted] = useState("");
  const [corrProductId, setCorrProductId] = useState("");

  useEffect(() => {
    if (!activeProduct) return;
    setEditName(activeProduct.name);
    setEditDesc(activeProduct.description);
    setEditPrompt(activeProduct.systemPrompt);
    setEditRef(activeProduct.productReference);
    setShowFaqForm(false);
    setEditingFaqId(null);
  }, [activeProduct]);

  function openAddFaq() {
    setEditingFaqId(null);
    setFaqQuestion("");
    setFaqAnswer("");
    setFaqKeywords("");
    setShowFaqForm(true);
  }

  function openEditFaq(faq: ProductFaq) {
    setEditingFaqId(faq.id);
    setFaqQuestion(faq.question);
    setFaqAnswer(faq.answer);
    setFaqKeywords(faq.triggerKeywords.join(", "));
    setShowFaqForm(true);
  }

  function handleSaveProductScript(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProduct || !editName.trim()) return;
    requestConfirm({
      title: "Simpan Perubahan Skrip Produk?",
      message: `Apakah Anda yakin ingin menyimpan perubahan nama, gaya bahasa, dan referensi untuk "${editName.trim()}"?`,
      confirmLabel: "Simpan Skrip",
      variant: "primary",
      onConfirm: () =>
        onUpdateProduct(activeProduct.id, {
          name: editName.trim(),
          description: editDesc.trim(),
          systemPrompt: editPrompt.trim(),
          productReference: editRef.trim(),
        }),
    });
  }

  function handleCreateNewProduct(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = newProdName.trim();
    if (!cleaned) return;
    requestConfirm({
      title: "Buat Produk Baru?",
      message: `Apakah Anda yakin ingin menambahkan profil produk "${cleaned}" ke Urus CS?`,
      confirmLabel: "Tambah Produk",
      variant: "primary",
      onConfirm: async () => {
        const created = await onCreateProduct({
          name: cleaned,
          description: newProdDesc.trim(),
          systemPrompt: `Kamu adalah CS ramah untuk ${cleaned}. Jawab singkat, sopan, dan akurat berdasarkan referensi produk. Jika tidak yakin, set confident ke false.`,
          productReference: "",
        });
        if (created) setSelectedId(created.id);
        setNewProdName("");
        setNewProdDesc("");
        setShowNewProduct(false);
      },
    });
  }

  function handleDeleteActiveProduct() {
    if (!activeProduct) return;
    requestConfirm({
      title: "Hapus Produk & Semua FAQ?",
      message: `Apakah Anda yakin ingin menghapus produk "${activeProduct.name}" beserta ${activeProduct.autoReplies.length} FAQ di dalamnya?`,
      confirmLabel: "Hapus Produk",
      variant: "danger",
      onConfirm: async () => {
        await onDeleteProduct(activeProduct.id);
        const remaining = products.filter((p) => p.id !== activeProduct.id);
        setSelectedId(remaining[0]?.id || "");
      },
    });
  }

  function handleSaveFaq(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProduct || !faqQuestion.trim() || !faqAnswer.trim()) return;
    const keywords = faqKeywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    if (editingFaqId) {
      requestConfirm({
        title: "Simpan Perubahan FAQ?",
        message: "Apakah Anda yakin ingin menyimpan perubahan pada item FAQ ini?",
        confirmLabel: "Simpan FAQ",
        variant: "primary",
        onConfirm: async () => {
          await onUpdateFaq(activeProduct.id, editingFaqId, {
            question: faqQuestion.trim(),
            answer: faqAnswer.trim(),
            triggerKeywords: keywords,
          });
          setShowFaqForm(false);
          setEditingFaqId(null);
        },
      });
    } else {
      requestConfirm({
        title: "Tambah FAQ Baru?",
        message: `Apakah Anda yakin ingin menambahkan FAQ ini ke produk "${activeProduct.name}"?`,
        confirmLabel: "Simpan FAQ",
        variant: "primary",
        onConfirm: async () => {
          await onAddFaq(activeProduct.id, {
            question: faqQuestion.trim(),
            answer: faqAnswer.trim(),
            triggerKeywords: keywords,
          });
          setShowFaqForm(false);
          setFaqQuestion("");
          setFaqAnswer("");
          setFaqKeywords("");
        },
      });
    }
  }

  function handleDeleteFaqItem(faq: ProductFaq) {
    if (!activeProduct) return;
    requestConfirm({
      title: "Hapus FAQ Ini?",
      message: `Apakah Anda yakin ingin menghapus FAQ "${faq.question}"?`,
      confirmLabel: "Hapus FAQ",
      variant: "danger",
      onConfirm: () => onDeleteFaq(activeProduct.id, faq.id),
    });
  }

  function handleToggleFaq(faq: ProductFaq) {
    if (!activeProduct) return;
    const nextEnabled = !faq.enabled;
    requestConfirm({
      title: nextEnabled ? "Aktifkan FAQ?" : "Nonaktifkan FAQ?",
      message: `Apakah Anda yakin ingin ${nextEnabled ? "mengaktifkan" : "menonaktifkan"} balasan otomatis untuk "${faq.question}"?`,
      confirmLabel: "Simpan Perubahan",
      variant: "primary",
      onConfirm: () => onUpdateFaq(activeProduct.id, faq.id, { enabled: nextEnabled }),
    });
  }

  function openAddCorrection() {
    setEditingCorrId(null);
    setCorrRule("");
    setCorrQuoted("");
    setCorrProductId("");
    setShowCorrForm(true);
  }

  function openEditCorrection(item: CorrectionRule) {
    setEditingCorrId(item.id);
    setCorrRule(item.rule);
    setCorrQuoted(item.quotedContext || "");
    setCorrProductId(item.productId || "");
    setShowCorrForm(true);
  }

  function handleSaveCorrection(e: React.FormEvent) {
    e.preventDefault();
    const cleanedRule = corrRule.trim();
    if (!cleanedRule) return;
    if (editingCorrId) {
      requestConfirm({
        title: "Simpan Perubahan Aturan Koreksi?",
        message:
          "Aturan koreksi ini menjadi prioritas tertinggi pada prompt AI Gemini. Simpan perubahan?",
        confirmLabel: "Simpan Koreksi",
        variant: "primary",
        onConfirm: async () => {
          await onUpdateCorrection(editingCorrId, {
            rule: cleanedRule,
            quotedContext: corrQuoted.trim(),
            productId: corrProductId || undefined,
          });
          setShowCorrForm(false);
          setEditingCorrId(null);
        },
      });
    } else {
      requestConfirm({
        title: "Tambah Aturan Koreksi Owner?",
        message:
          "Aturan koreksi baru akan ditempatkan di prioritas tertinggi prompt AI Gemini. Lanjutkan?",
        confirmLabel: "Tambah Koreksi",
        variant: "primary",
        onConfirm: async () => {
          await onCreateCorrection({
            rule: cleanedRule,
            quotedContext: corrQuoted.trim(),
            productId: corrProductId || undefined,
          });
          setShowCorrForm(false);
          setCorrRule("");
          setCorrQuoted("");
          setCorrProductId("");
        },
      });
    }
  }

  function handleDeleteCorrectionItem(item: CorrectionRule) {
    requestConfirm({
      title: "Hapus Aturan Koreksi?",
      message: `Apakah Anda yakin ingin menghapus aturan koreksi "${item.rule.slice(0, 80)}"?`,
      confirmLabel: "Hapus Koreksi",
      variant: "danger",
      onConfirm: () => onDeleteCorrection(item.id),
    });
  }

  const filteredFaqs = (activeProduct?.autoReplies || []).filter((faq) => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      faq.question.toLowerCase().includes(q) ||
      faq.answer.toLowerCase().includes(q) ||
      faq.triggerKeywords.some((k) => k.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-5">
      <SubscriptionMeter
        subscription={subscription}
        accountCount={accountCount}
        productCount={products.length}
        compact
      />

      {/* Product switcher bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {products.map((product, idx) => {
            const active = product.id === activeProduct?.id;
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => setSelectedId(product.id)}
                className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-cocoa-600 text-white shadow-xs"
                    : "border border-cream-200 bg-white text-cocoa-800 hover:bg-cream-100"
                }`}
              >
                <span className="mr-1 opacity-75">#{idx + 1}</span>
                {product.name}
                <span
                  className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? "bg-white/20 text-white" : "bg-cream-100 text-cocoa-600"
                  }`}
                >
                  {product.autoReplies.length}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (maxProductsReached) {
                setLimitNotice(
                  subscription.maxProducts === 2
                    ? "Batas paket tercapai: maksimal 2 produk/brand fokus per langganan."
                    : `Batas paket tercapai: maksimal ${subscription.maxProducts} produk/brand fokus per langganan.`
                );
                return;
              }
              setLimitNotice("");
              setShowNewProduct((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              maxProductsReached
                ? "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                : "bg-cocoa-600 text-white hover:bg-cocoa-800"
            }`}
          >
            <Plus className="h-4 w-4" />
            {maxProductsReached
              ? `Batas Brand (${products.length}/${subscription.maxProducts})`
              : "Produk Baru"}
          </button>
          {activeProduct && products.length > 1 && (
            <button
              type="button"
              onClick={handleDeleteActiveProduct}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 transition hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus Produk
            </button>
          )}
        </div>
      </div>

      {(limitNotice || maxProductsReached) && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p>
            {limitNotice ||
              (subscription.maxProducts === 2
                ? "Batas paket tercapai: maksimal 2 produk/brand fokus per langganan. Edit brand yang ada atau ubah batas paket di menu Pengaturan."
                : `Batas paket tercapai: maksimal ${subscription.maxProducts} produk/brand fokus per langganan.`)}
          </p>
        </div>
      )}

      {showNewProduct && (
        <form
          onSubmit={handleCreateNewProduct}
          className="rounded-2xl border border-sand-300 bg-white p-4 shadow-2xs"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-cocoa-900">Buat Skrip Produk Baru</h3>
            <button
              type="button"
              onClick={() => setShowNewProduct(false)}
              className="rounded-lg p-1 text-cocoa-600 hover:bg-cream-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-cocoa-800">Nama Produk</label>
              <input
                type="text"
                required
                value={newProdName}
                onChange={(e) => setNewProdName(e.target.value)}
                placeholder="Contoh: Kopi Sidiq Roastery"
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-cocoa-800">Deskripsi Singkat</label>
              <input
                type="text"
                value={newProdDesc}
                onChange={(e) => setNewProdDesc(e.target.value)}
                placeholder="CS pemesanan, katalog, dan pengiriman"
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewProduct(false)}
              className="rounded-xl border border-cream-200 px-3.5 py-2 text-xs font-medium text-cocoa-800 hover:bg-cream-100"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-xl bg-cocoa-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cocoa-800"
            >
              Simpan Produk
            </button>
          </div>
        </form>
      )}

      {!activeProduct ? (
        <div className="rounded-2xl border border-dashed border-sand-300 bg-white p-8 text-center text-sm text-cocoa-600">
          Belum ada produk. Tambahkan produk baru terlebih dahulu.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Skrip & Referensi Produk */}
          <form
            onSubmit={handleSaveProductScript}
            className="space-y-4 rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs xl:col-span-5"
          >
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-caramel-600" />
              <h3 className="text-sm font-semibold text-cocoa-900">
                Skrip &amp; Referensi Produk
              </h3>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-cocoa-800">Nama Produk</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-cocoa-800">Deskripsi</label>
              <input
                type="text"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-cocoa-800">
                Aturan Gaya Bahasa (System Prompt AI)
              </label>
              <textarea
                rows={4}
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-sm leading-relaxed text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-medium text-cocoa-800">
                <span>Referensi Produk (Knowledge Base)</span>
                <span className="font-normal text-cocoa-600">{editRef.length} karakter</span>
              </label>
              <textarea
                rows={7}
                value={editRef}
                onChange={(e) => setEditRef(e.target.value)}
                placeholder="Tulis info lengkap produk, harga, cara pakai, jam operasional, dan ketentuan agar AI Gemini menjawab akurat..."
                className="w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-sm leading-relaxed text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cocoa-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cocoa-800"
            >
              <Save className="h-4 w-4" />
              Simpan Skrip
            </button>
          </form>

          {/* Daftar FAQ / Balasan Otomatis */}
          <section className="space-y-4 rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-cocoa-900">
                  Balasan Otomatis &amp; FAQ ({activeProduct.autoReplies.length})
                </h3>
                <p className="text-xs text-cocoa-600">
                  Lapis 1 (0 kredit AI). FAQ baru dari swipe-reply WA otomatis muncul di sini.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddFaq}
                className="inline-flex items-center gap-1.5 rounded-xl bg-caramel-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-caramel-600"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah FAQ
              </button>
            </div>

            {/* Search FAQ */}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-cocoa-600/60" />
              <input
                type="text"
                value={faqSearch}
                onChange={(e) => setFaqSearch(e.target.value)}
                placeholder="Cari pertanyaan, jawaban, atau kata kunci..."
                className="w-full rounded-xl border border-cream-200 bg-cream-50 py-2.5 pr-3.5 pl-10 text-sm text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white"
              />
            </div>

            {showFaqForm && (
              <form
                onSubmit={handleSaveFaq}
                className="space-y-3 rounded-2xl border border-sand-300 bg-cream-50 p-4"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-cocoa-900">
                    {editingFaqId ? "Edit FAQ" : "Tambah FAQ Baru"}
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFaqForm(false);
                      setEditingFaqId(null);
                    }}
                    className="rounded-lg p-1 text-cocoa-600 hover:bg-cream-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-cocoa-800">
                    Pertanyaan Umum
                  </label>
                  <input
                    type="text"
                    required
                    value={faqQuestion}
                    onChange={(e) => setFaqQuestion(e.target.value)}
                    placeholder="Contoh: Apakah bisa cicilan tanpa kartu kredit?"
                    className="w-full rounded-xl border border-cream-200 bg-white px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-cocoa-800">
                    Kata Kunci Pemicu (pisahkan dengan koma)
                  </label>
                  <input
                    type="text"
                    value={faqKeywords}
                    onChange={(e) => setFaqKeywords(e.target.value)}
                    placeholder="cicilan, kredit, angsuran, bayar bertahap"
                    className="w-full rounded-xl border border-cream-200 bg-white px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-cocoa-800">
                    Jawaban Otomatis CS
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={faqAnswer}
                    onChange={(e) => setFaqAnswer(e.target.value)}
                    placeholder="Tulis balasan yang hangat dan informatif..."
                    className="w-full rounded-xl border border-cream-200 bg-white px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowFaqForm(false);
                      setEditingFaqId(null);
                    }}
                    className="rounded-xl border border-cream-200 bg-white px-3.5 py-2 text-xs font-medium text-cocoa-800 hover:bg-cream-100"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-cocoa-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cocoa-800"
                  >
                    {editingFaqId ? "Simpan Perubahan" : "Simpan FAQ"}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {filteredFaqs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-cream-200 py-8 text-center text-xs text-cocoa-600">
                  Tidak ada FAQ yang cocok dengan pencarian Anda.
                </div>
              ) : (
                filteredFaqs.map((faq) => (
                  <article
                    key={faq.id}
                    className={`rounded-2xl border p-4 transition ${
                      faq.enabled
                        ? "border-cream-200 bg-cream-50/70"
                        : "border-cream-200/70 bg-cream-50/30 opacity-65"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              faq.source === "learned_wa"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-cream-200 text-cocoa-800"
                            }`}
                          >
                            {faq.source === "learned_wa" && <Sparkles className="h-3 w-3" />}
                            {faq.source === "learned_wa" ? "Belajar dari WA" : "Manual"}
                          </span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-cocoa-600">
                            Dipakai {faq.hitCount}x
                          </span>
                        </div>
                        <h4 className="mt-2 text-sm font-semibold text-cocoa-900">
                          {faq.question}
                        </h4>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleFaq(faq)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                            faq.enabled
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-cream-200 text-cocoa-600 hover:bg-sand-300/40"
                          }`}
                        >
                          {faq.enabled ? "Aktif" : "Nonaktif"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditFaq(faq)}
                          aria-label="Edit FAQ"
                          className="rounded-lg border border-cream-200 bg-white p-1.5 text-cocoa-800 transition hover:bg-cream-100"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFaqItem(faq)}
                          aria-label="Hapus FAQ"
                          className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 transition hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-cocoa-800">
                      {faq.answer}
                    </p>

                    {faq.triggerKeywords.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {faq.triggerKeywords.slice(0, 8).map((kw) => (
                          <span
                            key={kw}
                            className="rounded-md bg-white px-2 py-0.5 text-[11px] text-cocoa-600 ring-1 ring-cream-200"
                          >
                            {kw}
                          </span>
                        ))}
                        {faq.triggerKeywords.length > 8 && (
                          <span className="px-1.5 py-0.5 text-[11px] text-cocoa-600">
                            +{faq.triggerKeywords.length - 8} lagi
                          </span>
                        )}
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Panel Aturan Koreksi Owner (Prioritas Tertinggi Gemini) */}
      <section className="space-y-4 rounded-2xl border border-sand-300/80 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cocoa-800 text-gold-400">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-cocoa-900">
                Aturan Koreksi Owner — Prioritas Tertinggi Gemini ({corrections.length})
              </h3>
              <p className="text-xs text-cocoa-600">
                Selalu disisipkan di bagian paling atas system prompt Gemini. Bisa ditambah manual
                atau langsung via WA Pemilik dengan perintah{" "}
                <code className="rounded bg-cream-100 px-1 font-mono">#koreksi</code>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openAddCorrection}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cocoa-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-cocoa-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Aturan Koreksi
          </button>
        </div>

        {showCorrForm && (
          <form
            onSubmit={handleSaveCorrection}
            className="space-y-3 rounded-2xl border border-sand-300 bg-cream-50 p-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-cocoa-900">
                {editingCorrId ? "Edit Aturan Koreksi" : "Tambah Aturan Koreksi Baru"}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setShowCorrForm(false);
                  setEditingCorrId(null);
                }}
                className="rounded-lg p-1 text-cocoa-600 hover:bg-cream-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-cocoa-800">
                Aturan / Jawaban Benar (Wajib Diikuti Gemini)
              </label>
              <textarea
                rows={3}
                required
                value={corrRule}
                onChange={(e) => setCorrRule(e.target.value)}
                placeholder="Contoh: Jangan janjikan diskon tambahan tanpa konfirmasi admin. Sebutkan harga resmi sekali bayar."
                className="w-full rounded-xl border border-cream-200 bg-white px-3 py-2 text-sm text-cocoa-900 outline-none focus:border-caramel-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-cocoa-800">
                  Konteks Pesan Sebelumnya (Opsional)
                </label>
                <input
                  type="text"
                  value={corrQuoted}
                  onChange={(e) => setCorrQuoted(e.target.value)}
                  placeholder="Teks jawaban sebelumnya yang dikoreksi..."
                  className="w-full rounded-xl border border-cream-200 bg-white px-3 py-2 text-xs text-cocoa-900 outline-none focus:border-caramel-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-cocoa-800">
                  Cakupan Brand (Opsional)
                </label>
                <select
                  value={corrProductId}
                  onChange={(e) => setCorrProductId(e.target.value)}
                  className="w-full rounded-xl border border-cream-200 bg-white px-3 py-2 text-xs text-cocoa-900 outline-none focus:border-caramel-500"
                >
                  <option value="">Berlaku untuk semua brand aktif</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowCorrForm(false);
                  setEditingCorrId(null);
                }}
                className="rounded-xl border border-cream-200 bg-white px-3.5 py-2 text-xs font-medium text-cocoa-800 hover:bg-cream-100"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-cocoa-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cocoa-800"
              >
                {editingCorrId ? "Simpan Perubahan" : "Simpan Koreksi"}
              </button>
            </div>
          </form>
        )}

        {corrections.length === 0 ? (
          <div className="rounded-xl border border-dashed border-cream-200 py-6 text-center text-xs text-cocoa-600">
            Belum ada aturan koreksi owner. Tambahkan di sini atau kirim perintah{" "}
            <code className="font-mono">#koreksi</code> dari WhatsApp Pemilik.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {corrections.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-cream-200 bg-cream-50/70 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        item.source === "owner_wa"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-cream-200 text-cocoa-800"
                      }`}
                    >
                      {item.source === "owner_wa" && <Crown className="h-3 w-3" />}
                      {item.source === "owner_wa" ? "WA Pemilik" : "Manual"}
                    </span>
                    <span className="text-[11px] text-cocoa-600">
                      {formatShortTime(item.updatedAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditCorrection(item)}
                      aria-label="Edit aturan koreksi"
                      className="rounded-lg border border-cream-200 bg-white p-1.5 text-cocoa-800 hover:bg-cream-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCorrectionItem(item)}
                      aria-label="Hapus aturan koreksi"
                      className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-xs font-medium leading-relaxed text-cocoa-900">
                  {item.rule}
                </p>
                {item.quotedContext && (
                  <p className="mt-2 rounded-lg border-l-2 border-caramel-500 bg-white px-2.5 py-1.5 text-[11px] text-cocoa-600">
                    Konteks di-reply: &ldquo;{item.quotedContext}&rdquo;
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Referensi dari Self-Chat WA Pemilik */}
      <section className="space-y-3 rounded-2xl border border-cream-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cream-100 text-caramel-600">
              <MessageSquarePlus className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-cocoa-900">
                Referensi dari Self-Chat WhatsApp Pemilik ({selfChatReferences.length})
              </h3>
              <p className="text-xs text-cocoa-600">
                Kirim bahan ke nomor WA Anda sendiri (chat ke diri sendiri) untuk menambah atau
                memperbarui referensi brand di atas secara otomatis.
              </p>
            </div>
          </div>
          {!workerOnline && (
            <span className="rounded-full bg-cream-100 px-2.5 py-0.5 text-[11px] font-medium text-cocoa-700">
              Data Pratinjau
            </span>
          )}
        </div>

        {selfChatReferences.length === 0 ? (
          <div className="rounded-xl border border-dashed border-cream-200 py-5 text-center text-xs text-cocoa-600">
            Belum ada pembaruan referensi dari self-chat WA pemilik.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {selfChatReferences.slice(0, 6).map((ref) => (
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
                      <span className="max-w-[150px] truncate text-[11px] font-medium text-cocoa-700">
                        {ref.productName}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-cocoa-600">
                    {formatShortTime(ref.createdAt)}
                  </span>
                </div>
                <p className="mt-1.5 break-words leading-relaxed text-cocoa-900">{ref.text}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
