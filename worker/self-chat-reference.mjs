export const BOT_CONFIRMATION_PREFIX = "🤖 Urus CS:";

export function normalizePhone(input) {
  let digits = String(input || "").replace(/[^\d]/g, "");
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  }
  return digits;
}

/**
 * Strips WhatsApp multi-device suffix (e.g. `:12`) before `@` and lowercases domain.
 */
export function normalizeJid(jid) {
  const raw = String(jid || "").trim();
  if (!raw) return "";
  const atIdx = raw.indexOf("@");
  if (atIdx === -1) return raw.split(":")[0].trim().toLowerCase();
  const userPart = raw.slice(0, atIdx).split(":")[0].trim();
  const domainPart = raw.slice(atIdx + 1).trim().toLowerCase();
  return userPart && domainPart ? `${userPart}@${domainPart}` : "";
}

export function extractPhoneFromJid(jid) {
  const norm = normalizeJid(jid);
  if (!norm) return "";
  if (norm.endsWith("@lid") || norm.endsWith("@g.us") || norm === "status@broadcast") {
    return "";
  }
  const userPart = norm.includes("@") ? norm.split("@")[0] : norm;
  return normalizePhone(userPart);
}

export function extractLidFromJid(jid) {
  const norm = normalizeJid(jid);
  if (!norm || !norm.endsWith("@lid")) return "";
  return norm.toLowerCase();
}

export function isBotConfirmationMessage(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith("🤖 Urus CS") ||
    /^\[Urus CS\]/i.test(trimmed)
  );
}

export function formatBotConfirmation(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return "";
  if (isBotConfirmationMessage(trimmed)) return trimmed;
  return `${BOT_CONFIRMATION_PREFIX} ${trimmed}`;
}

/**
 * Safely detects whether a Baileys message is from the owner's own Self-Chat (Message Yourself).
 * Messages with fromMe=true sent to OTHER chats (customers/groups/separate owner number) MUST return false.
 * Own identity is derived ONLY from sockUser.id, sockUser.lid, and accountPhone.
 */
export function isOwnerSelfChatMessage({
  msg,
  sockUser = null,
  accountPhone = "",
  ownerWaNumber = "",
} = {}) {
  if (!msg || !msg.key || msg.key.fromMe !== true) return false;

  const remoteJid = String(msg.key.remoteJid || "").trim();
  if (!remoteJid || remoteJid === "status@broadcast" || remoteJid.endsWith("@g.us")) {
    return false;
  }

  const ownPhones = new Set();
  const ownLids = new Set();

  const addOwnPhone = (val) => {
    const p = normalizePhone(val);
    if (p && p.length >= 8) ownPhones.add(p);
  };
  const addOwnJid = (val) => {
    if (!val) return;
    const phone = extractPhoneFromJid(val);
    if (phone && phone.length >= 8) ownPhones.add(phone);
    const lid = extractLidFromJid(val);
    if (lid) ownLids.add(lid);
  };

  addOwnJid(sockUser?.id);
  addOwnJid(sockUser?.lid);
  addOwnPhone(accountPhone);

  // If we have no known own identity at all, never guess from ownerWaNumber.
  if (ownPhones.size === 0 && ownLids.size === 0) {
    return false;
  }

  // ownerWaNumber is only considered own identity when it matches the logged-in account phone.
  const normalizedOwner = normalizePhone(ownerWaNumber);
  if (normalizedOwner && ownPhones.has(normalizedOwner)) {
    ownPhones.add(normalizedOwner);
  }

  // Chat target candidates (remoteJid and Baileys 6.7+ remoteJidAlt)
  const targetCandidates = [remoteJid, msg.key.remoteJidAlt].filter(Boolean);

  for (const cand of targetCandidates) {
    const targetPhone = extractPhoneFromJid(cand);
    if (targetPhone && ownPhones.has(targetPhone)) {
      return true;
    }
    const targetLid = extractLidFromJid(cand);
    if (targetLid && ownLids.has(targetLid)) {
      return true;
    }
  }

  // Fallback for LID self-chat when sockUser.lid is unavailable:
  // Only allowed when ownLids is empty, ownPhones is known, remoteJidAlt does not point
  // to another phone number, and senderLid matches remoteLid.
  // Never fall back to msg.key.participant because on 1:1 fromMe messages participant
  // can contain the peer's LID on some WhatsApp/Baileys versions.
  const remoteLid = extractLidFromJid(remoteJid);
  if (remoteLid && ownLids.size === 0 && ownPhones.size > 0) {
    const altPhone = extractPhoneFromJid(msg.key.remoteJidAlt);
    if (!altPhone) {
      const senderLid = extractLidFromJid(msg.key.senderLid);
      if (senderLid && senderLid === remoteLid) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Unwraps ephemeral/viewOnce/documentWithCaption wrappers and extracts text/caption/fileName.
 */
export function extractSelfChatMessageText(message) {
  if (!message || typeof message !== "object") return "";
  let current = message;
  for (let depth = 0; depth < 4; depth++) {
    if (current.ephemeralMessage?.message) {
      current = current.ephemeralMessage.message;
      continue;
    }
    if (current.viewOnceMessage?.message) {
      current = current.viewOnceMessage.message;
      continue;
    }
    if (current.viewOnceMessageV2?.message) {
      current = current.viewOnceMessageV2.message;
      continue;
    }
    if (current.documentWithCaptionMessage?.message) {
      current = current.documentWithCaptionMessage.message;
      continue;
    }
    break;
  }

  if (typeof current.conversation === "string" && current.conversation.trim()) {
    return current.conversation.trim();
  }
  if (typeof current.extendedTextMessage?.text === "string" && current.extendedTextMessage.text.trim()) {
    return current.extendedTextMessage.text.trim();
  }
  if (typeof current.imageMessage?.caption === "string" && current.imageMessage.caption.trim()) {
    return current.imageMessage.caption.trim();
  }
  if (typeof current.videoMessage?.caption === "string" && current.videoMessage.caption.trim()) {
    return current.videoMessage.caption.trim();
  }
  if (current.documentMessage) {
    const caption = String(current.documentMessage.caption || "").trim();
    const fileName = String(current.documentMessage.fileName || "").trim();
    if (caption && fileName) {
      return caption.toLowerCase().includes(fileName.toLowerCase())
        ? caption
        : `${caption} (Dokumen: ${fileName})`;
    }
    if (caption) return caption;
    if (fileName) return `Dokumen: ${fileName}`;
  }
  if (
    typeof current.buttonsResponseMessage?.selectedDisplayText === "string" &&
    current.buttonsResponseMessage.selectedDisplayText.trim()
  ) {
    return current.buttonsResponseMessage.selectedDisplayText.trim();
  }
  return "";
}

export function extractMessageTimestampMs(msg) {
  const raw = msg?.messageTimestamp;
  if (raw === undefined || raw === null) return null;
  let num = NaN;
  if (typeof raw === "number") {
    num = raw;
  } else if (typeof raw === "string") {
    num = Number(raw);
  } else if (typeof raw === "object") {
    if (typeof raw.toNumber === "function") {
      num = raw.toNumber();
    } else if (typeof raw.low === "number") {
      num = raw.low;
    }
  }
  if (!Number.isFinite(num) || num <= 0) return null;
  return num < 1e12 ? num * 1000 : num;
}

export function isRecentSelfChatMessage(
  msg,
  { workerStartedAtMs = 0, nowMs = Date.now(), maxAgeMs = 10 * 60 * 1000 } = {}
) {
  const tsMs = extractMessageTimestampMs(msg);
  if (tsMs === null) return true;
  if (workerStartedAtMs > 0 && tsMs < workerStartedAtMs - 5000) {
    return false;
  }
  if (nowMs - tsMs > maxAgeMs) {
    return false;
  }
  return true;
}

export function buildSelfChatHelpText() {
  return formatBotConfirmation(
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
      "• Perintah '#' lama (#kata, #info, #koreksi, #daftar, #jeda, #lanjut) tetap aktif.",
    ].join("\n")
  );
}

function splitBrandAndBody(rest) {
  const trimmed = String(rest || "").trim();
  if (!trimmed) return { brandSelector: null, body: "" };

  // Pattern: "1 | ..." or "2 | ..."
  const pipeNum = trimmed.match(/^(\d+)\s*\|\s*([\s\S]+)$/);
  if (pipeNum) {
    return { brandSelector: pipeNum[1].trim(), body: pipeNum[2].trim() };
  }

  // Pattern: "1: ..." or "2: ..."
  const colonNum = trimmed.match(/^(\d+)\s*:\s*([\s\S]+)$/);
  if (colonNum) {
    return { brandSelector: colonNum[1].trim(), body: colonNum[2].trim() };
  }

  // Pattern: "<brand name>: <content>" (only if left side is short and has no '=')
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

/**
 * Parses natural Indonesian commands (without '#') from owner self-chat.
 */
export function parseSelfChatCommand(text) {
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

  // Hapus referensi
  const delRefMatch = raw.match(/^hapus\s+referensi(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i);
  if (delRefMatch) {
    const { brandSelector, body } = splitBrandAndBody(delRefMatch[1]);
    return {
      type: "hapus_referensi",
      brandSelector,
      query: body,
      raw,
    };
  }

  // Update / ganti / ubah referensi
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
    return {
      type: "update_referensi",
      brandSelector,
      oldText,
      newText,
      raw,
    };
  }

  // Hapus kata kunci / FAQ
  const delKwMatch = raw.match(/^hapus\s+(?:kata\s+kunci|faq)(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i);
  if (delKwMatch) {
    const { brandSelector, body } = splitBrandAndBody(delKwMatch[1]);
    return {
      type: "hapus_kata_kunci",
      brandSelector,
      query: body,
      raw,
    };
  }

  // Tambah / update kata kunci
  const kwMatch = raw.match(
    /^(?:(?:tambah|update|ubah)\s+)?(?:kata\s+kunci|faq)(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i
  );
  if (kwMatch) {
    const rest = kwMatch[1].trim();
    let brandSelector = null;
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
        error:
          "Format kata kunci belum lengkap. Gunakan: kata kunci: ongkir, kirim = Gratis ongkir.",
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

    return {
      type: "kata_kunci",
      brandSelector,
      rawKeywords,
      keywords,
      answer,
      raw,
    };
  }

  // Hapus koreksi
  const delCorMatch = raw.match(/^hapus\s+koreksi(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i);
  if (delCorMatch) {
    return {
      type: "hapus_koreksi",
      query: delCorMatch[1].trim(),
      raw,
    };
  }

  // Tambah koreksi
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
    return {
      type: "koreksi",
      rule,
      raw,
    };
  }

  // Tambah referensi / referensi: / info:
  const addRefMatch = raw.match(
    /^(?:tambah\s+referensi|referensi)(?:\s*[:\-]\s*|\s+)([\s\S]+)$/i
  );
  if (addRefMatch) {
    const { brandSelector, body } = splitBrandAndBody(addRefMatch[1]);
    return {
      type: "tambah_referensi",
      brandSelector,
      content: body,
      raw,
    };
  }

  const infoColonMatch = raw.match(/^info\s*:\s*([\s\S]+)$/i);
  if (infoColonMatch) {
    const { brandSelector, body } = splitBrandAndBody(infoColonMatch[1]);
    return {
      type: "tambah_referensi",
      brandSelector,
      content: body,
      raw,
    };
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

  // Fallback otomatis: teks bebas dianggap bahan referensi baru
  return {
    type: "fallback_referensi",
    brandSelector: null,
    content: raw,
    raw,
  };
}

function getBrandMatchTokens(product) {
  const tokens = new Set();
  const name = String(product?.name || "").trim().toLowerCase();
  const id = String(product?.id || "").trim().toLowerCase();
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

function resolveTargetBrand({ products, maxProducts, brandSelector, contentText = "", defaultProductId = "" }) {
  const activeProducts = products.slice(0, maxProducts);
  if (activeProducts.length === 0) {
    return { error: "Belum ada produk/brand aktif di Urus CS." };
  }

  if (brandSelector) {
    const sel = String(brandSelector).trim();
    if (/^\d+$/.test(sel)) {
      const idx = Number(sel);
      if (idx < 1 || idx > maxProducts) {
        return {
          error: `Nomor brand ${idx} melebihi batas paket. Batas paket saat ini maksimal ${maxProducts} produk/brand fokus (gunakan 1 atau 2).`,
        };
      }
      const product = activeProducts[idx - 1];
      if (!product) {
        return {
          error: `Brand nomor ${idx} belum dibuat. Saat ini tersedia ${activeProducts.length} brand aktif.`,
        };
      }
      return { product, explicit: true };
    }

    const lowerSel = sel.toLowerCase();
    const matched = activeProducts.find((p) => {
      const tokens = getBrandMatchTokens(p);
      return tokens.some((t) => t === lowerSel || t.includes(lowerSel) || lowerSel.includes(t));
    });
    if (matched) {
      return { product: matched, explicit: true };
    }
    // If selector wasn't a brand name (e.g. a colon inside normal text like "Jam buka: 08.00"),
    // caller can treat it as part of content when not numeric.
    return { product: null, unmatchedSelector: sel };
  }

  // Auto-detect brand mentioned in content text
  const lowerText = String(contentText || "").toLowerCase();
  if (lowerText) {
    for (const p of activeProducts) {
      const tokens = getBrandMatchTokens(p);
      if (tokens.some((t) => t.length >= 4 && lowerText.includes(t))) {
        return { product: p, explicit: false };
      }
    }
  }

  if (defaultProductId && defaultProductId !== "auto") {
    const found = activeProducts.find((p) => p.id === defaultProductId);
    if (found) return { product: found, explicit: false };
  }

  return { product: activeProducts[0], explicit: false };
}

function stripReferenceTag(line) {
  return String(line || "")
    .trim()
    .replace(/^[-•*]\s*/, "")
    .replace(/^\[(?:Self-chat WA [^\]]+|Info Owner)\]\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function formatDateYmd(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function recordSelfChatMeta(store, entry) {
  if (typeof store.addSelfChatReference === "function") {
    return store.addSelfChatReference(entry);
  }
  return null;
}

/**
 * Executes a natural self-chat message against the Urus CS store.
 */
export function executeSelfChatReference({
  store,
  text,
  quotedText = "",
  productId = "",
  date = new Date(),
} = {}) {
  const parsed = parseSelfChatCommand(text);
  const subscription = store.getSubscription();
  const maxProducts = subscription.maxProducts || 2;
  const products = store.listProducts();
  const activeProducts = products.slice(0, maxProducts);

  if (parsed.type === "empty") {
    return { ok: false, handled: false, kind: null, action: null, reply: "" };
  }

  if (parsed.error) {
    return {
      ok: false,
      handled: true,
      kind: parsed.type.includes("kata") ? "kata_kunci" : parsed.type.includes("koreksi") ? "koreksi" : "referensi",
      action: null,
      reply: formatBotConfirmation(parsed.error),
    };
  }

  if (parsed.type === "bantuan") {
    return {
      ok: true,
      handled: true,
      kind: null,
      action: "bantuan",
      reply: buildSelfChatHelpText(),
    };
  }

  if (parsed.type === "daftar") {
    const brandLines = activeProducts.map((p, idx) => {
      const refLines = String(p.productReference || "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const kwCount = (p.autoReplies || []).filter((f) => f.enabled !== false).length;
      return `${idx + 1}. ${p.name} — ${refLines.length} baris referensi, ${kwCount} kata kunci aktif`;
    });
    const corrections = store.listCorrections().slice(0, 3);
    const corrLines =
      corrections.length > 0
        ? corrections.map((c, i) => `  ${i + 1}. ${c.rule}`)
        : ["  (Belum ada aturan koreksi)"];
    const recentRefs =
      typeof store.listSelfChatReferences === "function"
        ? store.listSelfChatReferences().slice(0, 3)
        : [];
    const recentLines =
      recentRefs.length > 0
        ? recentRefs.map((r, i) => `  ${i + 1}. [${r.kind}/${r.action}] ${r.text}`)
        : ["  (Belum ada riwayat self-chat)"];

    return {
      ok: true,
      handled: true,
      kind: "referensi",
      action: "daftar",
      reply: formatBotConfirmation(
        [
          "Daftar Referensi CS:",
          ...brandLines,
          "Koreksi Terbaru:",
          ...corrLines,
          "Self-Chat Terbaru:",
          ...recentLines,
        ].join("\n")
      ),
    };
  }

  if (parsed.type === "tambah_referensi" || parsed.type === "fallback_referensi") {
    let resolved = resolveTargetBrand({
      products,
      maxProducts,
      brandSelector: parsed.brandSelector,
      contentText: parsed.content,
      defaultProductId: productId,
    });

    let finalContent = parsed.content;
    if (resolved.unmatchedSelector) {
      // Colon was part of normal text (e.g. "Jam buka: 08.00-17.00"), not a brand selector
      finalContent = `${resolved.unmatchedSelector}: ${parsed.content}`;
      resolved = resolveTargetBrand({
        products,
        maxProducts,
        brandSelector: null,
        contentText: finalContent,
        defaultProductId: productId,
      });
    }

    if (resolved.error || !resolved.product) {
      return {
        ok: false,
        handled: true,
        kind: "referensi",
        action: "tambah",
        reply: formatBotConfirmation(resolved.error || "Brand tidak ditemukan."),
      };
    }

    const targetProduct = resolved.product;
    const cleanedContent = String(finalContent || "").trim();
    if (!cleanedContent) {
      return {
        ok: false,
        handled: true,
        kind: "referensi",
        action: "tambah",
        reply: formatBotConfirmation("Isi referensi tidak boleh kosong."),
      };
    }

    const existingLines = String(targetProduct.productReference || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const normalizedNew = stripReferenceTag(cleanedContent);
    const isDuplicate = existingLines.some((line) => stripReferenceTag(line) === normalizedNew);

    if (isDuplicate) {
      return {
        ok: true,
        handled: true,
        duplicate: true,
        kind: "referensi",
        action: "tambah",
        productId: targetProduct.id,
        reply: formatBotConfirmation(
          `Referensi tersebut sudah ada di brand "${targetProduct.name}", tidak diduplikasi.`
        ),
      };
    }

    const dateStr = formatDateYmd(date);
    const taggedLine = `- [Self-chat WA ${dateStr}] ${cleanedContent}`;
    const prevRef = String(targetProduct.productReference || "").trim();
    const nextRef = prevRef ? `${prevRef}\n${taggedLine}` : taggedLine;
    store.updateProduct(targetProduct.id, { productReference: nextRef });

    const meta = recordSelfChatMeta(store, {
      productId: targetProduct.id,
      productName: targetProduct.name,
      kind: "referensi",
      action: "tambah",
      text: cleanedContent.slice(0, 240),
    });

    return {
      ok: true,
      handled: true,
      duplicate: false,
      kind: "referensi",
      action: "tambah",
      productId: targetProduct.id,
      reference: meta,
      reply: formatBotConfirmation(
        `Referensi baru ditambahkan ke brand "${targetProduct.name}" (${dateStr}).`
      ),
    };
  }

  if (parsed.type === "update_referensi") {
    let resolved = resolveTargetBrand({
      products,
      maxProducts,
      brandSelector: parsed.brandSelector,
      contentText: `${parsed.oldText} ${parsed.newText}`,
      defaultProductId: productId,
    });
    if (resolved.unmatchedSelector) {
      return {
        ok: false,
        handled: true,
        kind: "referensi",
        action: "update",
        reply: formatBotConfirmation(`Brand "${resolved.unmatchedSelector}" tidak ditemukan.`),
      };
    }
    if (resolved.error || !resolved.product) {
      return {
        ok: false,
        handled: true,
        kind: "referensi",
        action: "update",
        reply: formatBotConfirmation(resolved.error || "Brand tidak ditemukan."),
      };
    }

    const candidates = parsed.brandSelector ? [resolved.product] : [resolved.product, ...activeProducts.filter((p) => p.id !== resolved.product.id)];
    const needleLower = parsed.oldText.toLowerCase();

    for (const candidate of candidates) {
      const currentRef = String(candidate.productReference || "");
      const idx = currentRef.toLowerCase().indexOf(needleLower);
      if (idx !== -1) {
        const updatedRef =
          currentRef.slice(0, idx) +
          parsed.newText +
          currentRef.slice(idx + parsed.oldText.length);
        store.updateProduct(candidate.id, { productReference: updatedRef });
        const meta = recordSelfChatMeta(store, {
          productId: candidate.id,
          productName: candidate.name,
          kind: "referensi",
          action: "update",
          text: `${parsed.oldText} => ${parsed.newText}`.slice(0, 240),
        });
        return {
          ok: true,
          handled: true,
          kind: "referensi",
          action: "update",
          productId: candidate.id,
          reference: meta,
          reply: formatBotConfirmation(
            `Referensi di brand "${candidate.name}" berhasil diperbarui ("${parsed.oldText}" => "${parsed.newText}").`
          ),
        };
      }
    }

    return {
      ok: false,
      handled: true,
      kind: "referensi",
      action: "update",
      reply: formatBotConfirmation(
        `Teks referensi "${parsed.oldText}" tidak ditemukan. Cek dengan perintah "daftar referensi".`
      ),
    };
  }

  if (parsed.type === "hapus_referensi") {
    let resolved = resolveTargetBrand({
      products,
      maxProducts,
      brandSelector: parsed.brandSelector,
      contentText: parsed.query,
      defaultProductId: productId,
    });
    if (resolved.unmatchedSelector) {
      return {
        ok: false,
        handled: true,
        kind: "referensi",
        action: "hapus",
        reply: formatBotConfirmation(`Brand "${resolved.unmatchedSelector}" tidak ditemukan.`),
      };
    }
    if (resolved.error || !resolved.product) {
      return {
        ok: false,
        handled: true,
        kind: "referensi",
        action: "hapus",
        reply: formatBotConfirmation(resolved.error || "Brand tidak ditemukan."),
      };
    }

    const query = String(parsed.query || "").trim();
    if (!query) {
      return {
        ok: false,
        handled: true,
        kind: "referensi",
        action: "hapus",
        reply: formatBotConfirmation("Sebutkan teks atau nomor baris referensi yang ingin dihapus."),
      };
    }

    // Numeric line deletion on target brand
    if (/^\d+$/.test(query)) {
      const lineNum = Number(query);
      const target = resolved.product;
      const lines = String(target.productReference || "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lineNum < 1 || lineNum > lines.length) {
        return {
          ok: false,
          handled: true,
          kind: "referensi",
          action: "hapus",
          reply: formatBotConfirmation(
            `Nomor referensi ${lineNum} tidak ditemukan di brand "${target.name}" (total ${lines.length} baris).`
          ),
        };
      }
      const [removed] = lines.splice(lineNum - 1, 1);
      store.updateProduct(target.id, { productReference: lines.join("\n") });
      const meta = recordSelfChatMeta(store, {
        productId: target.id,
        productName: target.name,
        kind: "referensi",
        action: "hapus",
        text: removed.slice(0, 240),
      });
      return {
        ok: true,
        handled: true,
        kind: "referensi",
        action: "hapus",
        productId: target.id,
        reference: meta,
        reply: formatBotConfirmation(
          `Referensi baris #${lineNum} di brand "${target.name}" berhasil dihapus.`
        ),
      };
    }

    const candidates = parsed.brandSelector ? [resolved.product] : [resolved.product, ...activeProducts.filter((p) => p.id !== resolved.product.id)];
    const queryLower = query.toLowerCase();

    for (const candidate of candidates) {
      const lines = String(candidate.productReference || "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const removedLines = [];
      const keptLines = [];
      for (const line of lines) {
        if (line.toLowerCase().includes(queryLower)) {
          removedLines.push(line);
        } else {
          keptLines.push(line);
        }
      }
      if (removedLines.length > 0) {
        store.updateProduct(candidate.id, { productReference: keptLines.join("\n") });
        const meta = recordSelfChatMeta(store, {
          productId: candidate.id,
          productName: candidate.name,
          kind: "referensi",
          action: "hapus",
          text: removedLines[0].slice(0, 240),
        });
        return {
          ok: true,
          handled: true,
          kind: "referensi",
          action: "hapus",
          productId: candidate.id,
          reference: meta,
          reply: formatBotConfirmation(
            `${removedLines.length} baris referensi yang cocok "${query}" dihapus dari brand "${candidate.name}".`
          ),
        };
      }
    }

    return {
      ok: false,
      handled: true,
      kind: "referensi",
      action: "hapus",
      reply: formatBotConfirmation(`Referensi "${query}" tidak ditemukan.`),
    };
  }

  if (parsed.type === "kata_kunci") {
    let resolved = resolveTargetBrand({
      products,
      maxProducts,
      brandSelector: parsed.brandSelector,
      contentText: `${parsed.rawKeywords} ${parsed.answer}`,
      defaultProductId: productId,
    });
    if (resolved.unmatchedSelector) {
      return {
        ok: false,
        handled: true,
        kind: "kata_kunci",
        action: "tambah",
        reply: formatBotConfirmation(`Brand "${resolved.unmatchedSelector}" tidak ditemukan.`),
      };
    }
    if (resolved.error || !resolved.product) {
      return {
        ok: false,
        handled: true,
        kind: "kata_kunci",
        action: "tambah",
        reply: formatBotConfirmation(resolved.error || "Brand tidak ditemukan."),
      };
    }

    const targetProduct = resolved.product;
    const primaryLower = parsed.keywords[0].toLowerCase();
    const existingFaq = (targetProduct.autoReplies || []).find((faq) =>
      (faq.triggerKeywords || []).some((k) => String(k || "").trim().toLowerCase() === primaryLower)
    );

    if (existingFaq) {
      const mergedKeywords = Array.from(
        new Set([...(existingFaq.triggerKeywords || []), ...parsed.keywords])
      );
      store.updateFaq(targetProduct.id, existingFaq.id, {
        answer: parsed.answer,
        triggerKeywords: mergedKeywords,
        enabled: true,
        source: "learned_wa",
      });
      const meta = recordSelfChatMeta(store, {
        productId: targetProduct.id,
        productName: targetProduct.name,
        kind: "kata_kunci",
        action: "update",
        text: `${parsed.rawKeywords} = ${parsed.answer}`.slice(0, 240),
      });
      return {
        ok: true,
        handled: true,
        kind: "kata_kunci",
        action: "update",
        productId: targetProduct.id,
        reference: meta,
        reply: formatBotConfirmation(
          `Kata kunci "${parsed.rawKeywords}" diperbarui di brand "${targetProduct.name}" (Lapis 1 · Rp 0).`
        ),
      };
    }

    store.addFaq(targetProduct.id, {
      question: `Kata kunci: ${parsed.rawKeywords}`,
      answer: parsed.answer,
      triggerKeywords: parsed.keywords,
      source: "learned_wa",
      enabled: true,
    });
    const meta = recordSelfChatMeta(store, {
      productId: targetProduct.id,
      productName: targetProduct.name,
      kind: "kata_kunci",
      action: "tambah",
      text: `${parsed.rawKeywords} = ${parsed.answer}`.slice(0, 240),
    });
    return {
      ok: true,
      handled: true,
      kind: "kata_kunci",
      action: "tambah",
      productId: targetProduct.id,
      reference: meta,
      reply: formatBotConfirmation(
        `Kata kunci "${parsed.rawKeywords}" ditambahkan ke brand "${targetProduct.name}" (Lapis 1 · Rp 0).`
      ),
    };
  }

  if (parsed.type === "hapus_kata_kunci") {
    let resolved = resolveTargetBrand({
      products,
      maxProducts,
      brandSelector: parsed.brandSelector,
      contentText: parsed.query,
      defaultProductId: productId,
    });
    if (resolved.unmatchedSelector) {
      return {
        ok: false,
        handled: true,
        kind: "kata_kunci",
        action: "hapus",
        reply: formatBotConfirmation(`Brand "${resolved.unmatchedSelector}" tidak ditemukan.`),
      };
    }
    if (resolved.error || !resolved.product) {
      return {
        ok: false,
        handled: true,
        kind: "kata_kunci",
        action: "hapus",
        reply: formatBotConfirmation(resolved.error || "Brand tidak ditemukan."),
      };
    }

    const query = String(parsed.query || "").trim();
    if (!query) {
      return {
        ok: false,
        handled: true,
        kind: "kata_kunci",
        action: "hapus",
        reply: formatBotConfirmation("Sebutkan kata kunci atau nomor FAQ yang ingin dihapus."),
      };
    }

    if (/^\d+$/.test(query)) {
      const idx = Number(query);
      const target = resolved.product;
      const faqs = target.autoReplies || [];
      if (idx < 1 || idx > faqs.length) {
        return {
          ok: false,
          handled: true,
          kind: "kata_kunci",
          action: "hapus",
          reply: formatBotConfirmation(
            `Kata kunci nomor ${idx} tidak ditemukan di brand "${target.name}".`
          ),
        };
      }
      const faq = faqs[idx - 1];
      store.deleteFaq(target.id, faq.id);
      const meta = recordSelfChatMeta(store, {
        productId: target.id,
        productName: target.name,
        kind: "kata_kunci",
        action: "hapus",
        text: `${(faq.triggerKeywords || []).join(", ") || faq.question}`.slice(0, 240),
      });
      return {
        ok: true,
        handled: true,
        kind: "kata_kunci",
        action: "hapus",
        productId: target.id,
        reference: meta,
        reply: formatBotConfirmation(
          `Kata kunci #${idx} ("${faq.question}") dihapus dari brand "${target.name}".`
        ),
      };
    }

    const candidates = parsed.brandSelector ? [resolved.product] : [resolved.product, ...activeProducts.filter((p) => p.id !== resolved.product.id)];
    const queryLower = query.toLowerCase();

    for (const candidate of candidates) {
      const faq = (candidate.autoReplies || []).find((f) => {
        const kws = Array.isArray(f.triggerKeywords) ? f.triggerKeywords : [];
        return (
          kws.some((k) => String(k || "").toLowerCase() === queryLower || String(k || "").toLowerCase().includes(queryLower)) ||
          String(f.question || "").toLowerCase().includes(queryLower)
        );
      });
      if (faq) {
        store.deleteFaq(candidate.id, faq.id);
        const meta = recordSelfChatMeta(store, {
          productId: candidate.id,
          productName: candidate.name,
          kind: "kata_kunci",
          action: "hapus",
          text: `${(faq.triggerKeywords || []).join(", ") || faq.question}`.slice(0, 240),
        });
        return {
          ok: true,
          handled: true,
          kind: "kata_kunci",
          action: "hapus",
          productId: candidate.id,
          reference: meta,
          reply: formatBotConfirmation(
            `Kata kunci "${query}" berhasil dihapus dari brand "${candidate.name}".`
          ),
        };
      }
    }

    return {
      ok: false,
      handled: true,
      kind: "kata_kunci",
      action: "hapus",
      reply: formatBotConfirmation(`Kata kunci "${query}" tidak ditemukan.`),
    };
  }

  if (parsed.type === "koreksi") {
    const cleanedQuoted = String(quotedText || "").trim();
    const correction = store.addCorrection({
      rule: parsed.rule,
      quotedContext: cleanedQuoted,
      source: "owner_wa",
      productId: productId && productId !== "auto" ? productId : undefined,
    });
    const meta = recordSelfChatMeta(store, {
      productId: productId && productId !== "auto" ? productId : activeProducts[0]?.id || "",
      productName: activeProducts.find((p) => p.id === productId)?.name || "Semua Brand",
      kind: "koreksi",
      action: "tambah",
      text: parsed.rule.slice(0, 240),
    });
    return {
      ok: true,
      handled: true,
      kind: "koreksi",
      action: "tambah",
      correction,
      reference: meta,
      reply: formatBotConfirmation(
        cleanedQuoted
          ? "Aturan koreksi disimpan (prioritas tertinggi Gemini) beserta konteks pesan yang di-reply."
          : "Aturan koreksi disimpan sebagai prioritas tertinggi AI Gemini."
      ),
    };
  }

  if (parsed.type === "hapus_koreksi") {
    const query = String(parsed.query || "").trim();
    const corrections = store.listCorrections();
    if (!query) {
      return {
        ok: false,
        handled: true,
        kind: "koreksi",
        action: "hapus",
        reply: formatBotConfirmation("Sebutkan nomor atau teks aturan koreksi yang ingin dihapus."),
      };
    }

    let target = null;
    if (/^\d+$/.test(query)) {
      const idx = Number(query);
      if (idx >= 1 && idx <= corrections.length) {
        target = corrections[idx - 1];
      }
    } else {
      const qLower = query.toLowerCase();
      target = corrections.find((c) => String(c.rule || "").toLowerCase().includes(qLower)) || null;
    }

    if (!target) {
      return {
        ok: false,
        handled: true,
        kind: "koreksi",
        action: "hapus",
        reply: formatBotConfirmation(`Aturan koreksi "${query}" tidak ditemukan.`),
      };
    }

    store.deleteCorrection(target.id);
    const meta = recordSelfChatMeta(store, {
      productId: target.productId || "",
      productName: activeProducts.find((p) => p.id === target.productId)?.name || "Semua Brand",
      kind: "koreksi",
      action: "hapus",
      text: target.rule.slice(0, 240),
    });
    return {
      ok: true,
      handled: true,
      kind: "koreksi",
      action: "hapus",
      reference: meta,
      reply: formatBotConfirmation(
        `Aturan koreksi "${target.rule.slice(0, 80)}" berhasil dihapus.`
      ),
    };
  }

  return {
    ok: false,
    handled: false,
    kind: null,
    action: null,
    reply: "",
  };
}
