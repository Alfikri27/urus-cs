import type {
  CorrectionRule,
  CsSettings,
  OwnerCommandResponse,
  OwnerCommandStateSnapshot,
  ProductFaq,
  ProductProfile,
} from "./types";

export function normalizeOwnerPhone(input: string): string {
  let digits = String(input || "").replace(/[^\d]/g, "");
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  }
  return digits;
}

export function isOwnerCommandMessage(params: {
  text: string;
  senderPhone?: string;
  ownerWaNumber?: string;
  fromMe?: boolean;
  allowNoteToSelfCommands?: boolean;
}): boolean {
  const trimmed = String(params.text || "").trim();
  if (!trimmed.startsWith("#")) return false;

  if (params.fromMe === true) {
    return params.allowNoteToSelfCommands === true;
  }

  const normSender = normalizeOwnerPhone(params.senderPhone || "");
  const normOwner = normalizeOwnerPhone(params.ownerWaNumber || "");
  if (!normSender || !normOwner) return false;
  return normSender === normOwner;
}

export type ParsedOwnerCommand =
  | { type: "none"; raw: string; error?: string }
  | { type: "bantuan"; raw: string; error?: string }
  | { type: "daftar"; raw: string; error?: string }
  | { type: "jeda"; raw: string; error?: string }
  | { type: "lanjut"; raw: string; error?: string }
  | { type: "koreksi"; rule: string; error?: string }
  | {
      type: "kata";
      brandSelector: string | null;
      rawKeywords: string;
      keywords: string[];
      answer: string;
      error?: string;
    }
  | {
      type: "info";
      target: string;
      content: string;
      rawArgs: string;
      error?: string;
    }
  | { type: "unknown"; command: string; raw: string; error?: string };

export function parseOwnerCommand(text: string): ParsedOwnerCommand {
  const raw = String(text || "").trim();
  if (!raw.startsWith("#")) {
    return { type: "none", raw };
  }

  const spaceIdx = raw.search(/\s/);
  const cmd = (spaceIdx === -1 ? raw : raw.slice(0, spaceIdx)).toLowerCase();
  const rest = spaceIdx === -1 ? "" : raw.slice(spaceIdx + 1).trim();

  if (cmd === "#bantuan" || cmd === "#help") {
    return { type: "bantuan", raw };
  }
  if (cmd === "#daftar") {
    return { type: "daftar", raw };
  }
  if (cmd === "#jeda") {
    return { type: "jeda", raw };
  }
  if (cmd === "#lanjut") {
    return { type: "lanjut", raw };
  }

  if (cmd === "#koreksi") {
    if (!rest) {
      return {
        type: "koreksi",
        rule: "",
        error: "Format salah. Gunakan: #koreksi <aturan atau jawaban yang benar>",
      };
    }
    return { type: "koreksi", rule: rest };
  }

  if (cmd === "#kata") {
    if (!rest || !rest.includes("=")) {
      return {
        type: "kata",
        brandSelector: null,
        rawKeywords: "",
        keywords: [],
        answer: "",
        error:
          "Format salah. Gunakan: #kata <kunci> = <jawaban> atau #kata <1|2> | <kunci> = <jawaban>",
      };
    }

    let brandSelector: string | null = null;
    let body = rest;
    const pipeMatch = rest.match(/^(\d+)\s*\|\s*([\s\S]+)$/);
    if (pipeMatch) {
      brandSelector = pipeMatch[1].trim();
      body = pipeMatch[2].trim();
    }

    const eqIdx = body.indexOf("=");
    if (eqIdx === -1) {
      return {
        type: "kata",
        brandSelector,
        rawKeywords: "",
        keywords: [],
        answer: "",
        error: "Format salah. Gunakan tanda '=' untuk memisahkan kata kunci dan jawaban.",
      };
    }

    const rawKeywords = body.slice(0, eqIdx).trim();
    const answer = body.slice(eqIdx + 1).trim();
    const keywords = rawKeywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    if (keywords.length === 0 || !answer) {
      return {
        type: "kata",
        brandSelector,
        rawKeywords,
        keywords,
        answer,
        error: "Kata kunci dan jawaban tidak boleh kosong. Contoh: #kata ongkir = Gratis ongkir.",
      };
    }

    return {
      type: "kata",
      brandSelector,
      rawKeywords,
      keywords,
      answer,
    };
  }

  if (cmd === "#info") {
    if (!rest) {
      return {
        type: "info",
        target: "",
        content: "",
        rawArgs: "",
        error: "Format salah. Gunakan: #info <1|2|nama_brand> <isi referensi>",
      };
    }

    const firstSpace = rest.search(/\s/);
    if (firstSpace === -1) {
      return {
        type: "info",
        target: rest,
        content: "",
        rawArgs: rest,
        error: "Isi referensi belum ditulis. Contoh: #info 1 Promo berlaku sampai akhir bulan.",
      };
    }

    const target = rest.slice(0, firstSpace).trim();
    const content = rest.slice(firstSpace + 1).trim();
    if (!target || !content) {
      return {
        type: "info",
        target,
        content,
        rawArgs: rest,
        error: "Format salah. Gunakan: #info <1|2|nama_brand> <isi referensi>",
      };
    }

    return {
      type: "info",
      target,
      content,
      rawArgs: rest,
    };
  }

  return { type: "unknown", command: cmd, raw };
}

export function buildOwnerHelpText(): string {
  return [
    "Panduan Perintah WA Pemilik Urus CS:",
    "• #kata <kunci> = <jawaban> — Tambah/update kata kunci instan (Rp 0)",
    "• #kata <1|2> | <kunci> = <jawaban> — Kata kunci khusus brand 1 atau 2",
    "• #info <1|2|nama_brand> <referensi> — Tambah info referensi brand untuk AI Gemini",
    "• #koreksi <aturan/jawaban benar> — Simpan aturan koreksi prioritas tertinggi (bisa sambil reply pesan)",
    "• #daftar — Ringkasan status CS, kuota AI, daftar brand & koreksi terbaru",
    "• #jeda — Jeda sementara auto-reply CS",
    "• #lanjut — Aktifkan kembali auto-reply CS",
    "• #bantuan — Tampilkan panduan ini",
  ].join("\n");
}

function resolveBrandForInfo(
  products: ProductProfile[],
  maxProducts: number,
  parsed: Extract<ParsedOwnerCommand, { type: "info" }>
): { product?: ProductProfile; infoContent?: string; error?: string } {
  const activeProducts = products.slice(0, maxProducts);
  const { target, content, rawArgs } = parsed;

  if (/^\d+$/.test(target)) {
    const idx = Number(target);
    if (idx < 1 || idx > maxProducts) {
      return {
        error: `Nomor brand ${idx} melebihi batas paket. Batas paket saat ini maksimal ${maxProducts} produk/brand fokus (gunakan 1 atau 2).`,
      };
    }
    const product = activeProducts[idx - 1];
    if (!product) {
      return {
        error: `Brand nomor ${idx} belum dibuat. Saat ini tersedia ${activeProducts.length} dari maksimal ${maxProducts} produk/brand fokus.`,
      };
    }
    return { product, infoContent: content };
  }

  const lowerArgs = rawArgs.toLowerCase();
  for (const p of activeProducts) {
    const pName = p.name.toLowerCase();
    const pId = p.id.toLowerCase();
    if (lowerArgs.startsWith(`${pName} `)) {
      return { product: p, infoContent: rawArgs.slice(p.name.length).trim() };
    }
    if (lowerArgs.startsWith(`${pId} `)) {
      return { product: p, infoContent: rawArgs.slice(p.id.length).trim() };
    }
  }

  const lowerTarget = target.toLowerCase();
  const matched = activeProducts.find(
    (p) =>
      p.id.toLowerCase() === lowerTarget ||
      p.name.toLowerCase() === lowerTarget ||
      p.id.toLowerCase().includes(lowerTarget) ||
      p.name.toLowerCase().includes(lowerTarget)
  );
  if (matched) {
    return { product: matched, infoContent: content };
  }

  const brandList = activeProducts.map((p, i) => `${i + 1}) ${p.name}`).join(", ");
  return {
    error: `Brand "${target}" tidak ditemukan. Batas paket maksimal ${maxProducts} produk/brand fokus. Brand aktif: ${brandList || "(belum ada)"}.`,
  };
}

/**
 * Pure immutable local executor for Browser / Vercel Preview Mode (100% consistent with worker/owner-commands.mjs).
 */
export function executeLocalOwnerCommand(params: {
  state: OwnerCommandStateSnapshot;
  text: string;
  quotedText?: string;
  productId?: string;
}): OwnerCommandResponse {
  const { state, text, quotedText = "", productId = "" } = params;
  const parsed = parseOwnerCommand(text);
  const subscription = { ...state.subscription };
  const maxProducts = subscription.maxProducts || 2;
  const products = state.products.map((p) => ({
    ...p,
    autoReplies: p.autoReplies.map((f) => ({ ...f, triggerKeywords: [...f.triggerKeywords] })),
  }));
  const accounts = state.accounts.map((a) => ({ ...a }));
  const settings: CsSettings = { ...state.settings };
  const corrections: CorrectionRule[] = state.corrections.map((c) => ({ ...c }));
  const activeProducts = products.slice(0, maxProducts);

  const makeSnapshot = (): OwnerCommandStateSnapshot => ({
    subscription,
    settings,
    accounts,
    products,
    corrections,
  });

  if (parsed.type === "none") {
    return {
      ok: false,
      handled: false,
      commandType: "none",
      reply: "",
      state: makeSnapshot(),
    };
  }

  if (parsed.error) {
    return {
      ok: false,
      handled: true,
      commandType: parsed.type,
      reply: parsed.error,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "bantuan") {
    return {
      ok: true,
      handled: true,
      commandType: "bantuan",
      reply: buildOwnerHelpText(),
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "jeda") {
    settings.autoReplyPaused = true;
    for (const acc of accounts) acc.autoReplyEnabled = false;
    return {
      ok: true,
      handled: true,
      commandType: "jeda",
      reply:
        "Auto-reply CS berhasil DIJEDA. Bot tidak akan membalas pelanggan sementara waktu. Ketik #lanjut untuk mengaktifkan kembali.",
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "lanjut") {
    settings.autoReplyPaused = false;
    for (const acc of accounts) acc.autoReplyEnabled = true;
    return {
      ok: true,
      handled: true,
      commandType: "lanjut",
      reply:
        "Auto-reply CS AKTIF kembali dan siap melayani pesan pelanggan dengan alur Hybrid 2 Lapis.",
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "daftar") {
    const isPaused =
      Boolean(settings.autoReplyPaused) ||
      (accounts.length > 0 && accounts.every((a) => !a.autoReplyEnabled));
    const totalActiveKeywords = activeProducts.reduce(
      (sum, p) => sum + p.autoReplies.filter((f) => f.enabled !== false).length,
      0
    );
    const brandLines =
      activeProducts.length > 0
        ? activeProducts.map((p, idx) => {
            const activeCount = p.autoReplies.filter((f) => f.enabled !== false).length;
            return `${idx + 1}. ${p.name} (${activeCount} kata kunci aktif)`;
          })
        : ["(Belum ada brand aktif)"];

    const corrLines =
      corrections.length > 0
        ? corrections.slice(0, 3).map((c, idx) => `${idx + 1}. ${c.rule}`)
        : ["(Belum ada aturan koreksi)"];

    const reply = [
      `Ringkasan Urus CS (${subscription.planName})`,
      `• Status CS: ${isPaused ? "Jeda" : "Aktif"}`,
      `• Kuota AI (${subscription.quotaPeriod}): ${subscription.monthlyAiUsed} / ${subscription.monthlyAiQuota}`,
      `• Brand Fokus (${activeProducts.length}/${maxProducts}):`,
      ...brandLines.map((l) => `  ${l}`),
      `• Total Kata Kunci Aktif: ${totalActiveKeywords}`,
      `• Aturan Koreksi Terbaru (maks 3):`,
      ...corrLines.map((l) => `  ${l}`),
    ].join("\n");

    return {
      ok: true,
      handled: true,
      commandType: "daftar",
      reply,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "kata") {
    let targetProduct: ProductProfile | null = null;
    if (parsed.brandSelector) {
      const idx = Number(parsed.brandSelector);
      if (!Number.isFinite(idx) || idx < 1 || idx > maxProducts) {
        return {
          ok: false,
          handled: true,
          commandType: "kata",
          reply: `Nomor brand ${parsed.brandSelector} tidak valid. Batas paket maksimal ${maxProducts} produk/brand fokus (gunakan 1 atau 2).`,
          state: makeSnapshot(),
        };
      }
      targetProduct = activeProducts[idx - 1] || null;
    } else if (productId && productId !== "auto") {
      targetProduct = products.find((p) => p.id === productId) || null;
    }
    if (!targetProduct) {
      targetProduct = activeProducts[0] || products[0] || null;
    }
    if (!targetProduct) {
      return {
        ok: false,
        handled: true,
        commandType: "kata",
        reply: "Belum ada produk/brand aktif untuk menyimpan kata kunci.",
        state: makeSnapshot(),
      };
    }

    const now = new Date().toISOString();
    const primaryKeyLower = parsed.keywords[0].toLowerCase();
    const existingFaq = targetProduct.autoReplies.find((faq) =>
      faq.triggerKeywords.some((k) => k.trim().toLowerCase() === primaryKeyLower)
    );

    if (existingFaq) {
      existingFaq.answer = parsed.answer;
      existingFaq.triggerKeywords = Array.from(
        new Set([...existingFaq.triggerKeywords, ...parsed.keywords])
      );
      existingFaq.enabled = true;
      existingFaq.source = "learned_wa";
      existingFaq.updatedAt = now;
      targetProduct.updatedAt = now;
      return {
        ok: true,
        handled: true,
        commandType: "kata",
        reply: `Kata kunci "${parsed.rawKeywords}" diperbarui di brand "${targetProduct.name}" (Lapis 1 · Rp 0).`,
        state: makeSnapshot(),
      };
    }

    const newFaq: ProductFaq = {
      id: `faq-owner-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      question: `Kata kunci: ${parsed.rawKeywords}`,
      answer: parsed.answer,
      triggerKeywords: parsed.keywords,
      source: "learned_wa",
      enabled: true,
      hitCount: 0,
      updatedAt: now,
    };
    targetProduct.autoReplies.unshift(newFaq);
    targetProduct.updatedAt = now;
    return {
      ok: true,
      handled: true,
      commandType: "kata",
      reply: `Kata kunci "${parsed.rawKeywords}" ditambahkan ke brand "${targetProduct.name}" (Lapis 1 · Rp 0).`,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "info") {
    const resolved = resolveBrandForInfo(products, maxProducts, parsed);
    if (resolved.error || !resolved.product || !resolved.infoContent) {
      return {
        ok: false,
        handled: true,
        commandType: "info",
        reply: resolved.error || "Isi referensi tidak boleh kosong.",
        state: makeSnapshot(),
      };
    }
    const prevRef = resolved.product.productReference.trim();
    resolved.product.productReference = prevRef
      ? `${prevRef}\n- [Info Owner] ${resolved.infoContent}`
      : `- [Info Owner] ${resolved.infoContent}`;
    resolved.product.updatedAt = new Date().toISOString();
    return {
      ok: true,
      handled: true,
      commandType: "info",
      reply: `Referensi baru berhasil ditambahkan ke brand "${resolved.product.name}". AI Gemini akan langsung memakainya.`,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "koreksi") {
    const now = new Date().toISOString();
    const cleanedQuoted = String(quotedText || "").trim();
    const newRule: CorrectionRule = {
      id: `cor-local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      rule: parsed.rule,
      quotedContext: cleanedQuoted,
      source: "owner_wa",
      ...(productId && productId !== "auto" ? { productId } : {}),
      createdAt: now,
      updatedAt: now,
    };
    corrections.unshift(newRule);
    return {
      ok: true,
      handled: true,
      commandType: "koreksi",
      reply: cleanedQuoted
        ? "Aturan koreksi disimpan (prioritas tertinggi Gemini) lengkap dengan konteks pesan yang di-reply."
        : "Aturan koreksi disimpan sebagai prioritas tertinggi AI Gemini.",
      state: makeSnapshot(),
    };
  }

  return {
    ok: false,
    handled: true,
    commandType: "unknown",
    reply: `Perintah "${parsed.command}" tidak dikenal. Ketik #bantuan untuk melihat daftar perintah WA pemilik.`,
    state: makeSnapshot(),
  };
}
