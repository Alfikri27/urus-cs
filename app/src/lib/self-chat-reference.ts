import type {
  CorrectionRule,
  CsSettings,
  OwnerCommandStateSnapshot,
  ProductFaq,
  ProductProfile,
  SelfChatReferenceAction,
  SelfChatReferenceItem,
  SelfChatReferenceKind,
  SelfChatSimulateResponse,
} from "./types";

export const BOT_CONFIRMATION_PREFIX = "🤖 Urus CS:";

export function isBotConfirmationMessage(text: string): boolean {
  const trimmed = String(text || "").trim();
  if (!trimmed) return false;
  return trimmed.startsWith("🤖 Urus CS") || /^\[Urus CS\]/i.test(trimmed);
}

export function formatBotConfirmation(text: string): string {
  const trimmed = String(text || "").trim();
  if (!trimmed) return "";
  if (isBotConfirmationMessage(trimmed)) return trimmed;
  return `${BOT_CONFIRMATION_PREFIX} ${trimmed}`;
}

export type ParsedSelfChatCommand =
  | { type: "empty"; raw: string; error?: string }
  | { type: "bantuan"; raw: string; error?: string }
  | { type: "daftar"; raw: string; error?: string }
  | { type: "tambah_referensi"; brandSelector: string | null; content: string; raw: string; error?: string }
  | { type: "fallback_referensi"; brandSelector: null; content: string; raw: string; error?: string }
  | {
      type: "update_referensi";
      brandSelector: string | null;
      oldText: string;
      newText: string;
      raw: string;
      error?: string;
    }
  | { type: "hapus_referensi"; brandSelector: string | null; query: string; raw: string; error?: string }
  | {
      type: "kata_kunci";
      brandSelector: string | null;
      rawKeywords: string;
      keywords: string[];
      answer: string;
      raw: string;
      error?: string;
    }
  | { type: "hapus_kata_kunci"; brandSelector: string | null; query: string; raw: string; error?: string }
  | { type: "koreksi"; rule: string; raw: string; error?: string }
  | { type: "hapus_koreksi"; query: string; raw: string; error?: string };

function splitBrandAndBody(rest: string): { brandSelector: string | null; body: string } {
  const trimmed = String(rest || "").trim();
  if (!trimmed) return { brandSelector: null, body: "" };

  const pipeNum = trimmed.match(/^(\d+)\s*\|\s*([\s\S]+)$/);
  if (pipeNum) {
    return { brandSelector: pipeNum[1].trim(), body: pipeNum[2].trim() };
  }

  const colonNum = trimmed.match(/^(\d+)\s*:\s*([\s\S]+)$/);
  if (colonNum) {
    return { brandSelector: colonNum[1].trim(), body: colonNum[2].trim() };
  }

  const colonIdx = trimmed.indexOf(":");
  if (colonIdx > 0 && colonIdx <= 40) {
    const left = trimmed.slice(0, colonIdx).trim();
    const right = trimmed.slice(colonIdx + 1).trim();
    if (left && right && !left.includes("=") && !left.includes("=>") && !left.includes("->")) {
      return { brandSelector: left, body: right };
    }
  }

  return { brandSelector: null, body: trimmed };
}

export function parseSelfChatCommand(text: string): ParsedSelfChatCommand {
  const raw = String(text || "").trim();
  if (!raw) return { type: "empty", raw: "" };

  const lower = raw.toLowerCase();
  if (lower === "bantuan" || lower === "help" || lower === "panduan") {
    return { type: "bantuan", raw };
  }
  if (
    lower === "daftar" ||
    lower === "daftar referensi" ||
    lower === "lihat referensi" ||
    lower === "list referensi"
  ) {
    return { type: "daftar", raw };
  }

  const delRefMatch = raw.match(/^hapus\s+referensi(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i);
  if (delRefMatch) {
    const { brandSelector, body } = splitBrandAndBody(delRefMatch[1]);
    return { type: "hapus_referensi", brandSelector, query: body, raw };
  }

  const updRefMatch = raw.match(/^(?:update|ganti|ubah)\s+referensi(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i);
  if (updRefMatch) {
    const { brandSelector, body } = splitBrandAndBody(updRefMatch[1]);
    const arrowMatch = body.match(/^([\s\S]+?)\s*(?:=>|->|\bmenjadi\b)\s*([\s\S]+)$/i);
    if (!arrowMatch) {
      return {
        type: "update_referensi",
        brandSelector,
        oldText: "",
        newText: "",
        error:
          "Format update referensi belum lengkap. Gunakan: update referensi: <teks lama> => <teks baru>",
        raw,
      };
    }
    const oldText = arrowMatch[1].trim();
    const newText = arrowMatch[2].trim();
    if (!oldText || !newText) {
      return {
        type: "update_referensi",
        brandSelector,
        oldText,
        newText,
        error:
          "Teks lama dan teks baru tidak boleh kosong. Contoh: update referensi: 08.00-17.00 => 08.00-20.00",
        raw,
      };
    }
    return { type: "update_referensi", brandSelector, oldText, newText, raw };
  }

  const delKwMatch = raw.match(/^hapus\s+(?:kata\s+kunci|faq)(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i);
  if (delKwMatch) {
    const { brandSelector, body } = splitBrandAndBody(delKwMatch[1]);
    return { type: "hapus_kata_kunci", brandSelector, query: body, raw };
  }

  const kwMatch = raw.match(
    /^(?:(?:tambah|update|ubah)\s+)?(?:kata\s+kunci|faq)(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i
  );
  if (kwMatch) {
    const rest = kwMatch[1].trim();
    let brandSelector: string | null = null;
    let body = rest;

    const pipeNum = rest.match(/^(\d+)\s*\|\s*([\s\S]+)$/);
    const colonNum = rest.match(/^(\d+)\s*:\s*([\s\S]+)$/);
    if (pipeNum) {
      brandSelector = pipeNum[1].trim();
      body = pipeNum[2].trim();
    } else if (colonNum) {
      brandSelector = colonNum[1].trim();
      body = colonNum[2].trim();
    } else {
      const colonIdx = rest.indexOf(":");
      const eqIdxCheck = rest.indexOf("=");
      if (colonIdx > 0 && (eqIdxCheck === -1 || colonIdx < eqIdxCheck) && colonIdx <= 35) {
        brandSelector = rest.slice(0, colonIdx).trim();
        body = rest.slice(colonIdx + 1).trim();
      }
    }

    const eqIdx = body.indexOf("=");
    if (eqIdx === -1) {
      return {
        type: "kata_kunci",
        brandSelector,
        rawKeywords: "",
        keywords: [],
        answer: "",
        error: "Format kata kunci belum lengkap. Gunakan: kata kunci: ongkir, kirim = Gratis ongkir.",
        raw,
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
        type: "kata_kunci",
        brandSelector,
        rawKeywords,
        keywords,
        answer,
        error: "Kata kunci dan jawaban tidak boleh kosong. Contoh: kata kunci: ongkir = Gratis ongkir.",
        raw,
      };
    }

    return { type: "kata_kunci", brandSelector, rawKeywords, keywords, answer, raw };
  }

  const delCorMatch = raw.match(/^hapus\s+koreksi(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i);
  if (delCorMatch) {
    return { type: "hapus_koreksi", query: delCorMatch[1].trim(), raw };
  }

  const addCorMatch = raw.match(/^(?:tambah\s+)?koreksi(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i);
  if (addCorMatch) {
    const rule = addCorMatch[1].trim();
    if (!rule) {
      return {
        type: "koreksi",
        rule: "",
        error: "Isi aturan koreksi belum ditulis. Contoh: koreksi: Jangan janjikan diskon tambahan.",
        raw,
      };
    }
    return { type: "koreksi", rule, raw };
  }

  const addRefMatch = raw.match(
    /^(?:tambah\s+referensi|referensi)(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i
  );
  if (addRefMatch) {
    const { brandSelector, body } = splitBrandAndBody(addRefMatch[1]);
    return { type: "tambah_referensi", brandSelector, content: body, raw };
  }

  const infoColonMatch = raw.match(/^info\s*:\s*([\s\S]+)$/i);
  if (infoColonMatch) {
    const { brandSelector, body } = splitBrandAndBody(infoColonMatch[1]);
    return { type: "tambah_referensi", brandSelector, content: body, raw };
  }

  const infoNumMatch = raw.match(/^info\s+(\d+)(?:\s*[:|\-]\s*|\s+)([\s\S]+)$/i);
  if (infoNumMatch) {
    return {
      type: "tambah_referensi",
      brandSelector: infoNumMatch[1].trim(),
      content: infoNumMatch[2].trim(),
      raw,
    };
  }

  return { type: "fallback_referensi", brandSelector: null, content: raw, raw };
}

function getBrandTokens(product: ProductProfile): string[] {
  const tokens = new Set<string>();
  const name = product.name.trim().toLowerCase();
  const id = product.id.trim().toLowerCase();
  if (name) {
    tokens.add(name);
    const baseName = name.split(/[·|-]/)[0].trim();
    if (baseName.length >= 3) tokens.add(baseName);
  }
  if (id) {
    tokens.add(id);
    tokens.add(id.replace(/-/g, " "));
  }
  return Array.from(tokens).filter(Boolean);
}

function stripReferenceTag(line: string): string {
  return String(line || "")
    .trim()
    .replace(/^[-•*]\s*/, "")
    .replace(/^\[(?:Self-chat WA [^\]]+|Info Owner)\]\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function formatDateYmd(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function executeLocalSelfChatReference(params: {
  state: OwnerCommandStateSnapshot & { selfChatReferences: SelfChatReferenceItem[] };
  text: string;
  quotedText?: string;
  productId?: string;
  date?: Date;
}): SelfChatSimulateResponse {
  const { state, text, quotedText = "", productId = "", date = new Date() } = params;
  const parsed = parseSelfChatCommand(text);
  const subscription = { ...state.subscription };
  const maxProducts = subscription.maxProducts || 2;
  const products = state.products.map((p) => ({
    ...p,
    autoReplies: p.autoReplies.map((f) => ({ ...f, triggerKeywords: [...f.triggerKeywords] })),
  }));
  const accounts = state.accounts.map((a) => ({ ...a }));
  const settings: CsSettings = { ...state.settings };
  const corrections: CorrectionRule[] = state.corrections.map((c) => ({ ...c }));
  const selfChatReferences: SelfChatReferenceItem[] = state.selfChatReferences.map((r) => ({ ...r }));
  const activeProducts = products.slice(0, maxProducts);

  const makeSnapshot = () => ({
    subscription,
    settings,
    accounts,
    products,
    corrections,
    selfChatReferences,
  });

  const addMeta = (
    prodId: string,
    prodName: string,
    kind: SelfChatReferenceKind,
    action: SelfChatReferenceAction,
    summaryText: string
  ): SelfChatReferenceItem => {
    const item: SelfChatReferenceItem = {
      id: `scr-local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      productId: prodId,
      productName: prodName,
      kind,
      action,
      text: summaryText.slice(0, 240),
      createdAt: date.toISOString(),
    };
    selfChatReferences.unshift(item);
    if (selfChatReferences.length > 200) selfChatReferences.length = 200;
    return item;
  };

  const resolveBrand = (
    brandSelector: string | null,
    contentText: string
  ): { product: ProductProfile | null; unmatchedSelector?: string; error?: string } => {
    if (activeProducts.length === 0) {
      return { product: null, error: "Belum ada produk/brand aktif di Urus CS." };
    }
    if (brandSelector) {
      const sel = brandSelector.trim();
      if (/^\d+$/.test(sel)) {
        const idx = Number(sel);
        if (idx < 1 || idx > maxProducts) {
          return {
            product: null,
            error: `Nomor brand ${idx} melebihi batas paket. Batas paket saat ini maksimal ${maxProducts} produk/brand fokus (gunakan 1 atau 2).`,
          };
        }
        const prod = activeProducts[idx - 1] || null;
        if (!prod) {
          return { product: null, error: `Brand nomor ${idx} belum dibuat.` };
        }
        return { product: prod };
      }
      const lowerSel = sel.toLowerCase();
      const matched = activeProducts.find((p) =>
        getBrandTokens(p).some((t) => t === lowerSel || t.includes(lowerSel) || lowerSel.includes(t))
      );
      if (matched) return { product: matched };
      return { product: null, unmatchedSelector: sel };
    }

    const lowerText = contentText.toLowerCase();
    for (const p of activeProducts) {
      if (getBrandTokens(p).some((t) => t.length >= 4 && lowerText.includes(t))) {
        return { product: p };
      }
    }
    if (productId && productId !== "auto") {
      const found = activeProducts.find((p) => p.id === productId);
      if (found) return { product: found };
    }
    return { product: activeProducts[0] };
  };

  if (parsed.type === "empty") {
    return {
      ok: false,
      handled: false,
      kind: null,
      action: null,
      reply: "",
      reference: null,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  if (parsed.error) {
    return {
      ok: false,
      handled: true,
      kind: parsed.type.includes("kata") ? "kata_kunci" : parsed.type.includes("koreksi") ? "koreksi" : "referensi",
      action: null,
      reply: formatBotConfirmation(parsed.error),
      reference: null,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "bantuan") {
    return {
      ok: true,
      handled: true,
      kind: null,
      action: "bantuan",
      reply: formatBotConfirmation(
        [
          "Panduan Input Referensi via Self-Chat WA Pemilik:",
          "• Kirim teks bebas apa saja -> otomatis masuk ke referensi brand",
          "• tambah referensi: <isi> atau referensi 2: <isi>",
          "• update referensi: <teks lama> => <teks baru>",
          "• hapus referensi: <teks atau nomor baris>",
          "• kata kunci: ongkir, kirim = Gratis ongkir seluruh kota",
          "• hapus kata kunci: <kata kunci atau nomor>",
          "• koreksi: <aturan prioritas tertinggi Gemini>",
          "• hapus koreksi: <teks atau nomor>",
          "• daftar referensi — lihat ringkasan referensi, kata kunci & koreksi",
        ].join("\n")
      ),
      reference: null,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "daftar") {
    const brandLines = activeProducts.map((p, idx) => {
      const refLines = p.productReference
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const kwCount = p.autoReplies.filter((f) => f.enabled !== false).length;
      return `${idx + 1}. ${p.name} — ${refLines.length} baris referensi, ${kwCount} kata kunci aktif`;
    });
    return {
      ok: true,
      handled: true,
      kind: "referensi",
      action: "daftar",
      reply: formatBotConfirmation(["Daftar Referensi CS:", ...brandLines].join("\n")),
      reference: null,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "tambah_referensi" || parsed.type === "fallback_referensi") {
    let resolved = resolveBrand(parsed.brandSelector, parsed.content);
    let finalContent = parsed.content;
    if (resolved.unmatchedSelector) {
      finalContent = `${resolved.unmatchedSelector}: ${parsed.content}`;
      resolved = resolveBrand(null, finalContent);
    }
    if (resolved.error || !resolved.product) {
      return {
        ok: false,
        handled: true,
        kind: "referensi",
        action: "tambah",
        reply: formatBotConfirmation(resolved.error || "Brand tidak ditemukan."),
        reference: null,
        references: selfChatReferences,
        state: makeSnapshot(),
      };
    }

    const target = resolved.product;
    const cleaned = finalContent.trim();
    const existingLines = target.productReference
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const normalizedNew = stripReferenceTag(cleaned);
    if (existingLines.some((line) => stripReferenceTag(line) === normalizedNew)) {
      return {
        ok: true,
        handled: true,
        kind: "referensi",
        action: "tambah",
        reply: formatBotConfirmation(
          `Referensi tersebut sudah ada di brand "${target.name}", tidak diduplikasi.`
        ),
        reference: null,
        references: selfChatReferences,
        state: makeSnapshot(),
      };
    }

    const dateStr = formatDateYmd(date);
    const taggedLine = `- [Self-chat WA ${dateStr}] ${cleaned}`;
    target.productReference = target.productReference.trim()
      ? `${target.productReference.trim()}\n${taggedLine}`
      : taggedLine;
    target.updatedAt = date.toISOString();
    const meta = addMeta(target.id, target.name, "referensi", "tambah", cleaned);

    return {
      ok: true,
      handled: true,
      kind: "referensi",
      action: "tambah",
      reply: formatBotConfirmation(
        `Referensi baru ditambahkan ke brand "${target.name}" (${dateStr}).`
      ),
      reference: meta,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "update_referensi") {
    const resolved = resolveBrand(parsed.brandSelector, `${parsed.oldText} ${parsed.newText}`);
    if (resolved.unmatchedSelector || resolved.error || !resolved.product) {
      return {
        ok: false,
        handled: true,
        kind: "referensi",
        action: "update",
        reply: formatBotConfirmation(
          resolved.error || `Brand "${resolved.unmatchedSelector}" tidak ditemukan.`
        ),
        reference: null,
        references: selfChatReferences,
        state: makeSnapshot(),
      };
    }

    const candidates = parsed.brandSelector
      ? [resolved.product]
      : [resolved.product, ...activeProducts.filter((p) => p.id !== resolved.product!.id)];
    const needleLower = parsed.oldText.toLowerCase();

    for (const candidate of candidates) {
      const idx = candidate.productReference.toLowerCase().indexOf(needleLower);
      if (idx !== -1) {
        candidate.productReference =
          candidate.productReference.slice(0, idx) +
          parsed.newText +
          candidate.productReference.slice(idx + parsed.oldText.length);
        candidate.updatedAt = date.toISOString();
        const meta = addMeta(
          candidate.id,
          candidate.name,
          "referensi",
          "update",
          `${parsed.oldText} => ${parsed.newText}`
        );
        return {
          ok: true,
          handled: true,
          kind: "referensi",
          action: "update",
          reply: formatBotConfirmation(
            `Referensi di brand "${candidate.name}" berhasil diperbarui ("${parsed.oldText}" => "${parsed.newText}").`
          ),
          reference: meta,
          references: selfChatReferences,
          state: makeSnapshot(),
        };
      }
    }

    return {
      ok: false,
      handled: true,
      kind: "referensi",
      action: "update",
      reply: formatBotConfirmation(
        `Teks referensi "${parsed.oldText}" tidak ditemukan.`
      ),
      reference: null,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "hapus_referensi") {
    const resolved = resolveBrand(parsed.brandSelector, parsed.query);
    if (resolved.unmatchedSelector || resolved.error || !resolved.product) {
      return {
        ok: false,
        handled: true,
        kind: "referensi",
        action: "hapus",
        reply: formatBotConfirmation(
          resolved.error || `Brand "${resolved.unmatchedSelector}" tidak ditemukan.`
        ),
        reference: null,
        references: selfChatReferences,
        state: makeSnapshot(),
      };
    }

    const query = parsed.query.trim();
    if (/^\d+$/.test(query)) {
      const lineNum = Number(query);
      const target = resolved.product;
      const lines = target.productReference
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lineNum < 1 || lineNum > lines.length) {
        return {
          ok: false,
          handled: true,
          kind: "referensi",
          action: "hapus",
          reply: formatBotConfirmation(`Nomor referensi ${lineNum} tidak ditemukan.`),
          reference: null,
          references: selfChatReferences,
          state: makeSnapshot(),
        };
      }
      const [removed] = lines.splice(lineNum - 1, 1);
      target.productReference = lines.join("\n");
      target.updatedAt = date.toISOString();
      const meta = addMeta(target.id, target.name, "referensi", "hapus", removed);
      return {
        ok: true,
        handled: true,
        kind: "referensi",
        action: "hapus",
        reply: formatBotConfirmation(
          `Referensi baris #${lineNum} di brand "${target.name}" berhasil dihapus.`
        ),
        reference: meta,
        references: selfChatReferences,
        state: makeSnapshot(),
      };
    }

    const candidates = parsed.brandSelector
      ? [resolved.product]
      : [resolved.product, ...activeProducts.filter((p) => p.id !== resolved.product!.id)];
    const qLower = query.toLowerCase();
    for (const candidate of candidates) {
      const lines = candidate.productReference
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const removed = lines.filter((l) => l.toLowerCase().includes(qLower));
      if (removed.length > 0) {
        candidate.productReference = lines
          .filter((l) => !l.toLowerCase().includes(qLower))
          .join("\n");
        candidate.updatedAt = date.toISOString();
        const meta = addMeta(candidate.id, candidate.name, "referensi", "hapus", removed[0]);
        return {
          ok: true,
          handled: true,
          kind: "referensi",
          action: "hapus",
          reply: formatBotConfirmation(
            `${removed.length} baris referensi yang cocok "${query}" dihapus dari brand "${candidate.name}".`
          ),
          reference: meta,
          references: selfChatReferences,
          state: makeSnapshot(),
        };
      }
    }

    return {
      ok: false,
      handled: true,
      kind: "referensi",
      action: "hapus",
      reply: formatBotConfirmation(`Referensi "${query}" tidak ditemukan.`),
      reference: null,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "kata_kunci") {
    const resolved = resolveBrand(parsed.brandSelector, `${parsed.rawKeywords} ${parsed.answer}`);
    if (resolved.unmatchedSelector || resolved.error || !resolved.product) {
      return {
        ok: false,
        handled: true,
        kind: "kata_kunci",
        action: "tambah",
        reply: formatBotConfirmation(
          resolved.error || `Brand "${resolved.unmatchedSelector}" tidak ditemukan.`
        ),
        reference: null,
        references: selfChatReferences,
        state: makeSnapshot(),
      };
    }

    const target = resolved.product;
    const primaryLower = parsed.keywords[0].toLowerCase();
    const existing = target.autoReplies.find((f) =>
      f.triggerKeywords.some((k) => k.trim().toLowerCase() === primaryLower)
    );
    const nowIso = date.toISOString();
    if (existing) {
      existing.answer = parsed.answer;
      existing.triggerKeywords = Array.from(new Set([...existing.triggerKeywords, ...parsed.keywords]));
      existing.enabled = true;
      existing.source = "learned_wa";
      existing.updatedAt = nowIso;
      target.updatedAt = nowIso;
      const meta = addMeta(
        target.id,
        target.name,
        "kata_kunci",
        "update",
        `${parsed.rawKeywords} = ${parsed.answer}`
      );
      return {
        ok: true,
        handled: true,
        kind: "kata_kunci",
        action: "update",
        reply: formatBotConfirmation(
          `Kata kunci "${parsed.rawKeywords}" diperbarui di brand "${target.name}" (Lapis 1 · Rp 0).`
        ),
        reference: meta,
        references: selfChatReferences,
        state: makeSnapshot(),
      };
    }

    const newFaq: ProductFaq = {
      id: `faq-self-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      question: `Kata kunci: ${parsed.rawKeywords}`,
      answer: parsed.answer,
      triggerKeywords: parsed.keywords,
      source: "learned_wa",
      enabled: true,
      hitCount: 0,
      updatedAt: nowIso,
    };
    target.autoReplies.unshift(newFaq);
    target.updatedAt = nowIso;
    const meta = addMeta(
      target.id,
      target.name,
      "kata_kunci",
      "tambah",
      `${parsed.rawKeywords} = ${parsed.answer}`
    );
    return {
      ok: true,
      handled: true,
      kind: "kata_kunci",
      action: "tambah",
      reply: formatBotConfirmation(
        `Kata kunci "${parsed.rawKeywords}" ditambahkan ke brand "${target.name}" (Lapis 1 · Rp 0).`
      ),
      reference: meta,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "hapus_kata_kunci") {
    const resolved = resolveBrand(parsed.brandSelector, parsed.query);
    if (resolved.unmatchedSelector || resolved.error || !resolved.product) {
      return {
        ok: false,
        handled: true,
        kind: "kata_kunci",
        action: "hapus",
        reply: formatBotConfirmation(
          resolved.error || `Brand "${resolved.unmatchedSelector}" tidak ditemukan.`
        ),
        reference: null,
        references: selfChatReferences,
        state: makeSnapshot(),
      };
    }

    const query = parsed.query.trim();
    const candidates = parsed.brandSelector
      ? [resolved.product]
      : [resolved.product, ...activeProducts.filter((p) => p.id !== resolved.product!.id)];
    const qLower = query.toLowerCase();

    for (const candidate of candidates) {
      const idx = /^\d+$/.test(query)
        ? Number(query) - 1
        : candidate.autoReplies.findIndex(
            (f) =>
              f.triggerKeywords.some((k) => k.toLowerCase().includes(qLower)) ||
              f.question.toLowerCase().includes(qLower)
          );
      if (idx >= 0 && idx < candidate.autoReplies.length) {
        const [removed] = candidate.autoReplies.splice(idx, 1);
        candidate.updatedAt = date.toISOString();
        const meta = addMeta(
          candidate.id,
          candidate.name,
          "kata_kunci",
          "hapus",
          removed.triggerKeywords.join(", ") || removed.question
        );
        return {
          ok: true,
          handled: true,
          kind: "kata_kunci",
          action: "hapus",
          reply: formatBotConfirmation(
            `Kata kunci "${query}" berhasil dihapus dari brand "${candidate.name}".`
          ),
          reference: meta,
          references: selfChatReferences,
          state: makeSnapshot(),
        };
      }
    }

    return {
      ok: false,
      handled: true,
      kind: "kata_kunci",
      action: "hapus",
      reply: formatBotConfirmation(`Kata kunci "${query}" tidak ditemukan.`),
      reference: null,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "koreksi") {
    const nowIso = date.toISOString();
    const newRule: CorrectionRule = {
      id: `cor-self-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      rule: parsed.rule,
      quotedContext: quotedText.trim(),
      source: "owner_wa",
      ...(productId && productId !== "auto" ? { productId } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    corrections.unshift(newRule);
    const meta = addMeta(
      productId && productId !== "auto" ? productId : activeProducts[0]?.id || "",
      activeProducts.find((p) => p.id === productId)?.name || "Semua Brand",
      "koreksi",
      "tambah",
      parsed.rule
    );
    return {
      ok: true,
      handled: true,
      kind: "koreksi",
      action: "tambah",
      reply: formatBotConfirmation("Aturan koreksi disimpan sebagai prioritas tertinggi AI Gemini."),
      reference: meta,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  if (parsed.type === "hapus_koreksi") {
    const query = parsed.query.trim();
    const idx = /^\d+$/.test(query)
      ? Number(query) - 1
      : corrections.findIndex((c) => c.rule.toLowerCase().includes(query.toLowerCase()));
    if (idx < 0 || idx >= corrections.length) {
      return {
        ok: false,
        handled: true,
        kind: "koreksi",
        action: "hapus",
        reply: formatBotConfirmation(`Aturan koreksi "${query}" tidak ditemukan.`),
        reference: null,
        references: selfChatReferences,
        state: makeSnapshot(),
      };
    }
    const [removed] = corrections.splice(idx, 1);
    const meta = addMeta(
      removed.productId || "",
      activeProducts.find((p) => p.id === removed.productId)?.name || "Semua Brand",
      "koreksi",
      "hapus",
      removed.rule
    );
    return {
      ok: true,
      handled: true,
      kind: "koreksi",
      action: "hapus",
      reply: formatBotConfirmation(`Aturan koreksi "${removed.rule.slice(0, 80)}" berhasil dihapus.`),
      reference: meta,
      references: selfChatReferences,
      state: makeSnapshot(),
    };
  }

  return {
    ok: false,
    handled: false,
    kind: null,
    action: null,
    reply: "",
    reference: null,
    references: selfChatReferences,
    state: makeSnapshot(),
  };
}
