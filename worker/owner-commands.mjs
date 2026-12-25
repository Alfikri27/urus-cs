export function normalizeOwnerPhone(input) {
  let digits = String(input || "").replace(/[^\d]/g, "");
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  }
  return digits;
}

/**
 * Checks whether an incoming or Note-to-Self WA message is an owner `#` command.
 */
export function isOwnerCommandMessage({
  text,
  senderPhone = "",
  ownerWaNumber = "",
  fromMe = false,
  allowNoteToSelfCommands = true,
  isSelfChat = true,
} = {}) {
  const trimmed = String(text || "").trim();
  if (!trimmed.startsWith("#")) return false;

  if (fromMe === true) {
    return allowNoteToSelfCommands === true && isSelfChat === true;
  }

  const normSender = normalizeOwnerPhone(senderPhone);
  const normOwner = normalizeOwnerPhone(ownerWaNumber);
  if (!normSender || !normOwner) return false;
  return normSender === normOwner;
}

/**
 * Parses a `#` owner command into a structured object.
 */
export function parseOwnerCommand(text) {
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
        error:
          "Format salah. Gunakan: #kata <kunci> = <jawaban> atau #kata <1|2> | <kunci> = <jawaban>",
      };
    }

    let brandSelector = null;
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
        error:
          "Format salah. Gunakan tanda '=' untuk memisahkan kata kunci dan jawaban.",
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
        error: "Format salah. Gunakan: #info <1|2|nama_brand> <isi referensi>",
      };
    }

    const firstSpace = rest.search(/\s/);
    if (firstSpace === -1) {
      return {
        type: "info",
        error: "Isi referensi belum ditulis. Contoh: #info 1 Promo berlaku sampai akhir bulan.",
      };
    }

    const target = rest.slice(0, firstSpace).trim();
    const content = rest.slice(firstSpace + 1).trim();
    if (!target || !content) {
      return {
        type: "info",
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

function resolveBrandForInfo(products, maxProducts, parsed) {
  const activeProducts = products.slice(0, maxProducts);
  const { target, content, rawArgs } = parsed;

  // Numeric selector (1, 2, 3, ...)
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

  // Exact or partial match on brand id / name (also support multi-word brand names at start of rawArgs)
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

  const brandList = activeProducts
    .map((p, i) => `${i + 1}) ${p.name}`)
    .join(", ");
  return {
    error: `Brand "${target}" tidak ditemukan. Batas paket maksimal ${maxProducts} produk/brand fokus. Brand aktif: ${brandList || "(belum ada)"}.`,
  };
}

export function buildOwnerHelpText() {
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

/**
 * Executes an owner `#` command against the Urus CS store.
 */
export function executeOwnerCommand({
  store,
  text,
  quotedText = "",
  productId = "",
}) {
  const parsed = parseOwnerCommand(text);
  const subscription = store.getSubscription();
  const maxProducts = subscription.maxProducts || 2;
  const products = store.listProducts();
  const activeProducts = products.slice(0, maxProducts);

  if (parsed.type === "none") {
    return {
      ok: false,
      handled: false,
      commandType: "none",
      reply: "",
    };
  }

  if (parsed.error) {
    return {
      ok: false,
      handled: true,
      commandType: parsed.type,
      reply: parsed.error,
    };
  }

  if (parsed.type === "bantuan") {
    return {
      ok: true,
      handled: true,
      commandType: "bantuan",
      reply: buildOwnerHelpText(),
    };
  }

  if (parsed.type === "jeda") {
    store.updateSettings({ autoReplyPaused: true });
    for (const acc of store.listAccounts()) {
      store.updateAccount(acc.id, { autoReplyEnabled: false });
    }
    return {
      ok: true,
      handled: true,
      commandType: "jeda",
      reply:
        "Auto-reply CS berhasil DIJEDA. Bot tidak akan membalas pelanggan sementara waktu. Ketik #lanjut untuk mengaktifkan kembali.",
    };
  }

  if (parsed.type === "lanjut") {
    store.updateSettings({ autoReplyPaused: false });
    for (const acc of store.listAccounts()) {
      store.updateAccount(acc.id, { autoReplyEnabled: true });
    }
    return {
      ok: true,
      handled: true,
      commandType: "lanjut",
      reply:
        "Auto-reply CS AKTIF kembali dan siap melayani pesan pelanggan dengan alur Hybrid 2 Lapis.",
    };
  }

  if (parsed.type === "daftar") {
    const settings = store.getSettings();
    const accounts = store.listAccounts();
    const isPaused =
      Boolean(settings.autoReplyPaused) ||
      (accounts.length > 0 && accounts.every((a) => !a.autoReplyEnabled));
    const totalActiveKeywords = activeProducts.reduce(
      (sum, p) =>
        sum + (Array.isArray(p.autoReplies) ? p.autoReplies.filter((f) => f.enabled !== false).length : 0),
      0
    );
    const brandLines =
      activeProducts.length > 0
        ? activeProducts.map((p, idx) => {
            const activeCount = (p.autoReplies || []).filter((f) => f.enabled !== false).length;
            return `${idx + 1}. ${p.name} (${activeCount} kata kunci aktif)`;
          })
        : ["(Belum ada brand aktif)"];

    const corrections = store.listCorrections().slice(0, 3);
    const corrLines =
      corrections.length > 0
        ? corrections.map((c, idx) => `${idx + 1}. ${c.rule}`)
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
    };
  }

  if (parsed.type === "kata") {
    let targetProduct = null;
    if (parsed.brandSelector) {
      const idx = Number(parsed.brandSelector);
      if (!Number.isFinite(idx) || idx < 1 || idx > maxProducts) {
        return {
          ok: false,
          handled: true,
          commandType: "kata",
          reply: `Nomor brand ${parsed.brandSelector} tidak valid. Batas paket maksimal ${maxProducts} produk/brand fokus (gunakan 1 atau 2).`,
        };
      }
      targetProduct = activeProducts[idx - 1] || null;
    } else if (productId && productId !== "auto") {
      targetProduct = store.getProduct(productId);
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
      };
    }

    const primaryKeyLower = parsed.keywords[0].toLowerCase();
    const existingFaq = (targetProduct.autoReplies || []).find((faq) => {
      const kws = Array.isArray(faq.triggerKeywords) ? faq.triggerKeywords : [];
      return kws.some((k) => String(k || "").trim().toLowerCase() === primaryKeyLower);
    });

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
      return {
        ok: true,
        handled: true,
        commandType: "kata",
        reply: `Kata kunci "${parsed.rawKeywords}" diperbarui di brand "${targetProduct.name}" (Lapis 1 · Rp 0).`,
      };
    }

    store.addFaq(targetProduct.id, {
      question: `Kata kunci: ${parsed.rawKeywords}`,
      answer: parsed.answer,
      triggerKeywords: parsed.keywords,
      source: "learned_wa",
      enabled: true,
    });
    return {
      ok: true,
      handled: true,
      commandType: "kata",
      reply: `Kata kunci "${parsed.rawKeywords}" ditambahkan ke brand "${targetProduct.name}" (Lapis 1 · Rp 0).`,
    };
  }

  if (parsed.type === "info") {
    const resolved = resolveBrandForInfo(products, maxProducts, parsed);
    if (resolved.error) {
      return {
        ok: false,
        handled: true,
        commandType: "info",
        reply: resolved.error,
      };
    }
    const { product, infoContent } = resolved;
    if (!infoContent) {
      return {
        ok: false,
        handled: true,
        commandType: "info",
        reply: "Isi referensi tidak boleh kosong.",
      };
    }
    const prevRef = String(product.productReference || "").trim();
    const nextRef = prevRef
      ? `${prevRef}\n- [Info Owner] ${infoContent}`
      : `- [Info Owner] ${infoContent}`;
    store.updateProduct(product.id, { productReference: nextRef });
    return {
      ok: true,
      handled: true,
      commandType: "info",
      reply: `Referensi baru berhasil ditambahkan ke brand "${product.name}". AI Gemini akan langsung memakainya.`,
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
    return {
      ok: true,
      handled: true,
      commandType: "koreksi",
      correction,
      reply: cleanedQuoted
        ? `Aturan koreksi disimpan (prioritas tertinggi Gemini) lengkap dengan konteks pesan yang di-reply.`
        : `Aturan koreksi disimpan sebagai prioritas tertinggi AI Gemini.`,
    };
  }

  return {
    ok: false,
    handled: true,
    commandType: "unknown",
    reply: `Perintah "${parsed.command}" tidak dikenal. Ketik #bantuan untuk melihat daftar perintah WA pemilik.`,
  };
}
