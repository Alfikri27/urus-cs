const STOP_WORDS = new Set([
  "yang", "dan", "di", "ke", "dari", "ini", "itu", "ada", "untuk", "dengan",
  "pada", "adalah", "atau", "juga", "sudah", "belum", "tidak", "bukan", "bisa",
  "mau", "ingin", "tanya", "tolong", "mohon", "halo", "hai", "selamat", "pagi",
  "siang", "sore", "malam", "kak", "kakak", "min", "admin", "bang", "mas", "mbak",
  "pak", "bu", "saya", "aku", "gue", "gw", "kamu", "anda", "kita", "kami", "nya",
  "ya", "yah", "dong", "deh", "sih", "kok", "kan", "nih", "tuh", "lah", "apa",
  "apakah", "gimana", "bagaimana", "kenapa", "mengapa", "kalau", "kalo", "jika",
  "bila", "saat", "ketika", "lagi", "aja", "saja", "banget", "sekali", "dong",
  "gak", "ga", "nggak", "engga", "gk", "tdk", "yg", "dg", "dgn", "utk", "tp", "tapi",
]);

export function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeMeaningful(text) {
  const norm = normalizeText(text);
  if (!norm) return [];
  return norm
    .split(" ")
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function extractTriggerKeywords(question) {
  const tokens = tokenizeMeaningful(question);
  const unique = [];
  for (const t of tokens) {
    if (t.length >= 3 && !unique.includes(t)) {
      unique.push(t);
    }
  }
  const phrases = [];
  for (let i = 0; i < tokens.length - 1 && phrases.length < 3; i += 1) {
    const bigram = `${tokens[i]} ${tokens[i + 1]}`;
    if (!phrases.includes(bigram)) phrases.push(bigram);
  }
  const combined = [...phrases, ...unique].slice(0, 6);
  if (combined.length > 0) return combined;
  const fallback = normalizeText(question);
  return fallback ? [fallback.slice(0, 48)] : [];
}

export function parseSekaliPrefix(text) {
  const raw = String(text || "").trim();
  const match = raw.match(/^sekali\s*:\s*([\s\S]*)$/i);
  if (match) {
    return {
      isOnceOnly: true,
      cleanedAnswer: match[1].trim(),
    };
  }
  return {
    isOnceOnly: false,
    cleanedAnswer: raw,
  };
}

export function formatEscalationMessage(ticket, product) {
  const productName = product?.name || ticket.productId || "Produk";
  return (
    `[CS #${ticket.ticketNumber} · ${productName}]\n` +
    `Dari: ${ticket.customerName}\n` +
    `Tanya: "${ticket.customerQuestion}"\n\n` +
    `Balas (reply) pesan ini dengan jawaban yang benar untuk diteruskan ke pelanggan & disimpan ke FAQ. (Awali "sekali:" jika tidak perlu disimpan ke FAQ)`
  );
}

/**
 * Layer 1 — Local Template / FAQ matching (0 AI credits)
 */
export function matchLocalFaq(product, customerMessage) {
  if (!product || !Array.isArray(product.autoReplies)) return null;
  const normMsg = normalizeText(customerMessage);
  if (!normMsg) return null;
  const paddedMsg = ` ${normMsg} `;
  const msgTokens = tokenizeMeaningful(normMsg);
  const msgTokenSet = new Set(msgTokens);

  let best = null;

  for (const faq of product.autoReplies) {
    if (!faq || faq.enabled === false || !faq.answer) continue;

    // Respect optional excludeKeywords
    const excludes = Array.isArray(faq.excludeKeywords) ? faq.excludeKeywords : [];
    const excluded = excludes.some((ek) => {
      const normEk = normalizeText(ek);
      return normEk && paddedMsg.includes(` ${normEk} `);
    });
    if (excluded) continue;

    let score = 0;
    let matchReason = "";

    // 1. Trigger keyword match
    const keywords = Array.isArray(faq.triggerKeywords) ? faq.triggerKeywords : [];
    for (const kw of keywords) {
      const normKw = normalizeText(kw);
      if (!normKw) continue;
      const wholeBoundary = paddedMsg.includes(` ${normKw} `);
      const subMatch = normKw.length >= 4 && normMsg.includes(normKw);
      if (wholeBoundary || subMatch) {
        const wordCount = normKw.split(" ").length;
        const kwScore = (wholeBoundary ? 100 : 85) + wordCount * 20 + Math.min(normKw.length, 30);
        if (kwScore > score) {
          score = kwScore;
          matchReason = `Cocok kata kunci "${kw}"`;
        }
      }
    }

    // 2. Question token similarity match
    if (faq.question && msgTokens.length >= 2) {
      const qTokens = tokenizeMeaningful(faq.question);
      if (qTokens.length >= 2) {
        const qSet = new Set(qTokens);
        let overlap = 0;
        for (const t of qSet) {
          if (msgTokenSet.has(t)) overlap += 1;
        }
        const union = new Set([...qSet, ...msgTokenSet]).size || 1;
        const jaccard = overlap / union;
        const coverage = overlap / qSet.size;
        if (overlap >= 2 && (jaccard >= 0.45 || coverage >= 0.65)) {
          const simScore = Math.round(70 + Math.max(jaccard, coverage) * 50);
          if (simScore > score) {
            score = simScore;
            matchReason = `Kemiripan pertanyaan FAQ (${Math.round(Math.max(jaccard, coverage) * 100)}%)`;
          }
        }
      }
    }

    if (score >= 85 && (!best || score > best.score)) {
      best = {
        score,
        faq,
        reason: matchReason,
      };
    }
  }

  if (!best) return null;

  return {
    source: "template_local",
    confident: true,
    reply: best.faq.answer,
    matchedFaqId: best.faq.id,
    matchedQuestion: best.faq.question,
    reason: best.reason || "Cocok FAQ lokal (0 kredit)",
  };
}

function parseJsonFromGeminiText(rawText) {
  const cleaned = String(rawText || "").trim();
  if (!cleaned) return null;
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function buildCompactFaqContext(product) {
  const faqs = Array.isArray(product?.autoReplies)
    ? product.autoReplies.filter((f) => f.enabled !== false).slice(0, 15)
    : [];
  if (faqs.length === 0) return "(Belum ada FAQ tambahan)";
  return faqs
    .map((f, idx) => `${idx + 1}. Q: ${f.question}\n   A: ${f.answer}`)
    .join("\n");
}

/**
 * Layer 2 — Gemini AI with fallback model & strict JSON output
 */
export async function callGeminiLayer({
  product,
  customerMessage,
  history = [],
  settings = {},
  apiKey,
  fetchImpl = globalThis.fetch,
}) {
  if (!apiKey) {
    return {
      source: "gemini_ai",
      confident: false,
      reply: "",
      model: settings.aiModel || "gemini-3.5-flash-lite",
      reason: "API key Gemini belum dikonfigurasi",
    };
  }
  if (typeof fetchImpl !== "function") {
    return {
      source: "gemini_ai",
      confident: false,
      reply: "",
      model: settings.aiModel || "gemini-3.5-flash-lite",
      reason: "Fetch tidak tersedia di runtime",
    };
  }

  const primaryModel = settings.aiModel || "gemini-3.5-flash-lite";
  const fallbackModel =
    primaryModel === "gemini-3.5-flash" ? "gemini-3.5-flash-lite" : "gemini-3.5-flash";
  const modelsToTry = [primaryModel, fallbackModel];

  const productRef = String(product?.productReference || "").slice(0, 4000);
  const systemText = [
    product?.systemPrompt ||
      `Kamu adalah asisten Customer Service ramah untuk ${product?.name || "produk kami"}.`,
    "",
    "=== REFERENSI PRODUK ===",
    productRef || "(Tidak ada referensi tambahan)",
    "",
    "=== RINGKASAN FAQ PRODUK ===",
    buildCompactFaqContext(product),
    "",
    "=== ATURAN OUTPUT JSON KETAT ===",
    "Jawab HANYA dengan JSON valid tanpa teks tambahan di luar JSON:",
    '{ "confident": boolean, "reply": string, "reason": string }',
    "- Set confident = true HANYA jika jawaban jelas didukung referensi produk atau FAQ di atas.",
    "- Set confident = false jika pertanyaan butuh cek transaksi/data pribadi, kebijakan khusus, promo baru, atau tidak ada di referensi. Jangan mengarang!",
    "- Jika confident = false, kosongkan reply atau isi ringkasan alasan di reason.",
  ].join("\n");

  const recentHistory = Array.isArray(history) ? history.slice(-8) : [];
  const contents = recentHistory.map((item) => ({
    role: item.role === "assistant" || item.role === "model" ? "model" : "user",
    parts: [{ text: String(item.text || item.content || "") }],
  }));
  contents.push({
    role: "user",
    parts: [{ text: String(customerMessage || "") }],
  });

  let lastErrorReason = "Gagal menghubungi Gemini API";

  for (const model of modelsToTry) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    try {
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemText }],
          },
          contents,
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!response || !response.ok) {
        const status = response ? response.status : 0;
        lastErrorReason = `Gemini model ${model} merespons HTTP ${status}`;
        continue;
      }

      const data = await response.json();
      const candidateText =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("\n")
          .trim() || "";

      const parsed = parseJsonFromGeminiText(candidateText);
      if (!parsed || typeof parsed.confident !== "boolean") {
        lastErrorReason = `Respons JSON dari ${model} tidak sesuai format`;
        continue;
      }

      const reply = String(parsed.reply || "").trim();
      const reason = String(parsed.reason || "").trim() || `Dijawab oleh ${model}`;

      if (parsed.confident && reply) {
        return {
          source: "gemini_ai",
          confident: true,
          reply,
          model,
          reason,
        };
      }

      return {
        source: "gemini_ai",
        confident: false,
        reply: "",
        model,
        reason: reason || `AI (${model}) belum yakin menjawab pertanyaan ini`,
      };
    } catch (err) {
      lastErrorReason = `Kesalahan jaringan ke ${model}: ${err?.message || "unknown"}`;
    }
  }

  return {
    source: "gemini_ai",
    confident: false,
    reply: "",
    model: primaryModel,
    reason: lastErrorReason,
  };
}

/**
 * Orchestrates 2-layer customer reply + escalation when uncertain
 */
export async function processCustomerMessage({
  store,
  accountId = "",
  productId,
  customerJid = "simulasi@s.whatsapp.net",
  customerName = "Pelanggan",
  customerMessage,
  history = [],
  apiKey = "",
  fetchImpl = globalThis.fetch,
  recordLogs = true,
  createEscalationTicket = true,
}) {
  const product = store.getProduct(productId);
  if (!product) {
    throw new Error(`Produk "${productId}" tidak ditemukan.`);
  }
  const settings = store.getSettings();
  const message = String(customerMessage || "").trim();
  if (!message) {
    throw new Error("Pesan pelanggan tidak boleh kosong.");
  }

  // Layer 1: Template / Local FAQ (0 credits)
  const localMatch = matchLocalFaq(product, message);
  if (localMatch && localMatch.confident) {
    store.incrementFaqHit(product.id, localMatch.matchedFaqId);
    if (recordLogs) {
      store.addLog({
        accountId,
        productId: product.id,
        customerName,
        customerMessage: message,
        replyMessage: localMatch.reply,
        source: "template_local",
        reason: localMatch.reason,
      });
    }
    return {
      source: "template_local",
      confident: true,
      reply: localMatch.reply,
      matchedFaqId: localMatch.matchedFaqId,
      reason: localMatch.reason,
      escalated: false,
      ticket: null,
      escalationMessage: null,
    };
  }

  // Layer 2: Gemini AI
  let aiReason = "AI Gemini dinonaktifkan di pengaturan";
  let usedModel = settings.aiModel || "gemini-3.5-flash-lite";

  if (settings.aiEnabled) {
    const aiResult = await callGeminiLayer({
      product,
      customerMessage: message,
      history,
      settings,
      apiKey,
      fetchImpl,
    });
    usedModel = aiResult.model || usedModel;
    aiReason = aiResult.reason || aiReason;

    if (aiResult.confident && aiResult.reply) {
      if (recordLogs) {
        store.addLog({
          accountId,
          productId: product.id,
          customerName,
          customerMessage: message,
          replyMessage: aiResult.reply,
          source: "gemini_ai",
          reason: `${aiResult.reason} (${usedModel})`,
        });
      }
      return {
        source: "gemini_ai",
        confident: true,
        reply: aiResult.reply,
        model: usedModel,
        reason: aiResult.reason,
        escalated: false,
        ticket: null,
        escalationMessage: null,
      };
    }
  }

  // Escalation when uncertain
  let ticket = null;
  let escalationMessage = null;

  if (createEscalationTicket) {
    ticket = store.createTicket({
      accountId,
      productId: product.id,
      customerJid,
      customerName,
      customerQuestion: message,
    });
    escalationMessage = formatEscalationMessage(ticket, product);
  } else {
    escalationMessage = formatEscalationMessage(
      { ticketNumber: 0, productId: product.id, customerName, customerQuestion: message },
      product
    );
  }

  const waitingReply = settings.sendWaitingMessage ? settings.waitingMessage : "";

  if (recordLogs) {
    store.addLog({
      accountId,
      productId: product.id,
      customerName,
      customerMessage: message,
      replyMessage: waitingReply || "(Tidak mengirim pesan tunggu; dieskalasi ke owner)",
      source: "waiting_escalation",
      reason: aiReason,
    });
  }

  return {
    source: "waiting_escalation",
    confident: false,
    reply: waitingReply,
    model: usedModel,
    reason: aiReason,
    escalated: true,
    ticket,
    escalationMessage,
  };
}

/**
 * Handles incoming WA messages from the owner:
 * 1) Direct command: `#tambah-faq <nama-produk>: <pertanyaan> | <jawaban>`
 * 2) Swipe-reply to an escalation message `[CS #<num>]` (supports `sekali:` prefix)
 */
export function handleOwnerMessage({
  store,
  text,
  quotedMessageId = null,
  quotedText = "",
}) {
  const rawText = String(text || "").trim();
  if (!rawText) {
    return { handled: false, reason: "Pesan kosong" };
  }

  // 1. Direct command: #tambah-faq <produk>: <pertanyaan> | <jawaban>
  const addFaqMatch = rawText.match(/^#tambah-faq\s+([^:]+):\s*([^|]+)\|\s*([\s\S]+)$/i);
  if (addFaqMatch) {
    const productQuery = addFaqMatch[1].trim();
    const question = addFaqMatch[2].trim();
    const answer = addFaqMatch[3].trim();
    const product = store.findProductByNameOrId(productQuery);
    if (!product) {
      return {
        handled: true,
        action: "add_faq_error",
        ownerConfirmation: `Produk "${productQuery}" tidak ditemukan. Cek nama/ID produk di dashboard Urus CS.`,
      };
    }
    const savedFaq = store.addFaq(product.id, {
      question,
      answer,
      triggerKeywords: extractTriggerKeywords(question),
      source: "learned_wa",
      enabled: true,
    });
    return {
      handled: true,
      action: "add_faq",
      product,
      savedFaq,
      ownerConfirmation: `FAQ baru berhasil disimpan ke produk "${product.name}" (source: belajar dari WA).`,
    };
  }

  // 2. Swipe-reply to escalation ticket
  let ticket = null;
  if (quotedMessageId) {
    ticket = store.findTicketByOwnerMessageId(quotedMessageId);
  }
  if (!ticket && quotedText) {
    const numMatch = String(quotedText).match(/\[CS\s*#(\d+)/i);
    if (numMatch) {
      ticket = store.findTicketByNumber(Number(numMatch[1]));
    }
  }
  let answerBody = rawText;
  if (!ticket) {
    const inlineMatch = rawText.match(/^(?:\[)?CS\s*#(\d+)(?:\])?\s*[:\-]?\s*([\s\S]+)$/i);
    if (inlineMatch) {
      ticket = store.findTicketByNumber(Number(inlineMatch[1]));
      answerBody = inlineMatch[2].trim();
    }
  }

  if (!ticket) {
    return { handled: false, reason: "Bukan balasan tiket eskalasi atau perintah #tambah-faq" };
  }

  const settings = store.getSettings();
  const { isOnceOnly, cleanedAnswer } = parseSekaliPrefix(answerBody);
  if (!cleanedAnswer) {
    return {
      handled: true,
      action: "ticket_reply_error",
      ticket,
      ownerConfirmation: `Jawaban untuk tiket #${ticket.ticketNumber} masih kosong.`,
    };
  }

  const shouldSaveToFaq = !isOnceOnly && Boolean(settings.autoLearnFromOwnerReply);
  return completeTicketReply({
    store,
    ticket,
    answer: cleanedAnswer,
    saveToFaq: shouldSaveToFaq,
    reason: isOnceOnly
      ? `Balasan owner WA tiket #${ticket.ticketNumber} (sekali pakai, tidak disimpan ke FAQ)`
      : `Balasan owner WA tiket #${ticket.ticketNumber}`,
  });
}

export function completeTicketReply({
  store,
  ticket,
  answer,
  saveToFaq = true,
  reason = "",
}) {
  const cleanedAnswer = String(answer || "").trim();
  if (!cleanedAnswer) {
    throw new Error("Jawaban tidak boleh kosong.");
  }

  let savedFaq = null;
  const product = store.getProduct(ticket.productId);
  if (saveToFaq && product) {
    savedFaq = store.addFaq(product.id, {
      question: ticket.customerQuestion,
      answer: cleanedAnswer,
      triggerKeywords: extractTriggerKeywords(ticket.customerQuestion),
      source: "learned_wa",
      enabled: true,
    });
  }

  const updatedTicket = store.updateTicket(ticket.id, {
    status: "answered",
    ownerAnswer: cleanedAnswer,
    savedToFaq: Boolean(savedFaq),
    answeredAt: new Date().toISOString(),
  });

  store.addLog({
    accountId: ticket.accountId,
    productId: ticket.productId,
    customerName: ticket.customerName,
    customerMessage: ticket.customerQuestion,
    replyMessage: cleanedAnswer,
    source: "owner_reply",
    reason: reason || `Balasan owner tiket #${ticket.ticketNumber}`,
  });

  return {
    handled: true,
    action: "ticket_reply",
    ticket: updatedTicket,
    customerJid: ticket.customerJid,
    customerReply: cleanedAnswer,
    savedFaq,
    savedToFaq: Boolean(savedFaq),
    ownerConfirmation: savedFaq
      ? `Tiket #${ticket.ticketNumber} telah diteruskan ke ${ticket.customerName} & otomatis disimpan ke FAQ "${product?.name || ticket.productId}".`
      : `Tiket #${ticket.ticketNumber} telah diteruskan ke ${ticket.customerName} (tanpa disimpan ke FAQ).`,
  };
}
