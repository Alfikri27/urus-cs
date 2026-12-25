import type { EscalationTicket, ProductFaq, ProductProfile, SimulationResult } from "./types";

const STOP_WORDS = new Set([
  "yang", "dan", "di", "ke", "dari", "ini", "itu", "ada", "untuk", "dengan",
  "pada", "adalah", "atau", "juga", "sudah", "belum", "tidak", "bukan", "bisa",
  "mau", "ingin", "tanya", "tolong", "mohon", "halo", "hai", "selamat", "pagi",
  "siang", "sore", "malam", "kak", "kakak", "min", "admin", "bang", "mas", "mbak",
  "pak", "bu", "saya", "aku", "gue", "gw", "kamu", "anda", "kita", "kami", "nya",
  "ya", "yah", "dong", "deh", "sih", "kok", "kan", "nih", "tuh", "lah", "apa",
  "apakah", "gimana", "bagaimana", "kenapa", "mengapa", "kalau", "kalo", "jika",
  "bila", "saat", "ketika", "lagi", "aja", "saja", "banget", "sekali",
  "gak", "ga", "nggak", "engga", "gk", "tdk", "yg", "dg", "dgn", "utk", "tp", "tapi",
]);

export function normalizeText(text: string): string {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeMeaningful(text: string): string[] {
  const norm = normalizeText(text);
  if (!norm) return [];
  return norm.split(" ").filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
}

export function extractTriggerKeywords(question: string): string[] {
  const tokens = tokenizeMeaningful(question);
  const unique: string[] = [];
  for (const token of tokens) {
    if (token.length >= 3 && !unique.includes(token)) unique.push(token);
  }
  const phrases: string[] = [];
  for (let i = 0; i < tokens.length - 1 && phrases.length < 3; i += 1) {
    const bigram = `${tokens[i]} ${tokens[i + 1]}`;
    if (!phrases.includes(bigram)) phrases.push(bigram);
  }
  const combined = [...phrases, ...unique].slice(0, 6);
  if (combined.length > 0) return combined;
  const fallback = normalizeText(question);
  return fallback ? [fallback.slice(0, 48)] : [];
}

export function normalizeWaNumber(input: string): string {
  let digits = String(input || "").replace(/[^\d]/g, "");
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  }
  return digits;
}

export function validateWaNumber(input: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = String(input || "").trim();
  if (!trimmed) {
    return { valid: true, normalized: "" };
  }
  const normalized = normalizeWaNumber(trimmed);
  if (!/^628\d{7,12}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Gunakan format nomor WhatsApp Indonesia (contoh: 6281234567890).",
    };
  }
  return { valid: true, normalized };
}

export function parseSekaliPrefix(text: string): {
  isOnceOnly: boolean;
  cleanedAnswer: string;
} {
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

export function formatTicketEscalation(
  ticket: Pick<EscalationTicket, "ticketNumber" | "customerName" | "customerQuestion">,
  productName: string
): string {
  return (
    `[CS #${ticket.ticketNumber} · ${productName}]\n` +
    `Dari: ${ticket.customerName}\n` +
    `Tanya: "${ticket.customerQuestion}"\n\n` +
    `Balas (reply) pesan ini dengan jawaban yang benar untuk diteruskan ke pelanggan & disimpan ke FAQ. (Awali "sekali:" jika tidak perlu disimpan ke FAQ)`
  );
}

export interface LocalFaqMatch {
  faq: ProductFaq;
  score: number;
  reason: string;
}

export function matchLocalTemplate(
  product: Pick<ProductProfile, "autoReplies">,
  customerMessage: string
): LocalFaqMatch | null {
  const normMsg = normalizeText(customerMessage);
  if (!normMsg) return null;
  const paddedMsg = ` ${normMsg} `;
  const msgTokens = tokenizeMeaningful(normMsg);
  const msgTokenSet = new Set(msgTokens);

  let best: LocalFaqMatch | null = null;

  for (const faq of product.autoReplies || []) {
    if (!faq.enabled || !faq.answer) continue;

    const excludes = faq.excludeKeywords || [];
    const excluded = excludes.some((ek) => {
      const normEk = normalizeText(ek);
      return Boolean(normEk) && paddedMsg.includes(` ${normEk} `);
    });
    if (excluded) continue;

    let score = 0;
    let reason = "";

    for (const kw of faq.triggerKeywords || []) {
      const normKw = normalizeText(kw);
      if (!normKw) continue;
      const wholeBoundary = paddedMsg.includes(` ${normKw} `);
      const subMatch = normKw.length >= 4 && normMsg.includes(normKw);
      if (wholeBoundary || subMatch) {
        const words = normKw.split(" ").length;
        const kwScore = (wholeBoundary ? 100 : 85) + words * 20 + Math.min(normKw.length, 30);
        if (kwScore > score) {
          score = kwScore;
          reason = `Cocok kata kunci "${kw}"`;
        }
      }
    }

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
            reason = `Kemiripan pertanyaan FAQ (${Math.round(Math.max(jaccard, coverage) * 100)}%)`;
          }
        }
      }
    }

    if (score >= 85 && (!best || score > best.score)) {
      best = { faq, score, reason };
    }
  }

  return best;
}

export function matchLocalTemplateAcrossProducts(
  products: ProductProfile[],
  customerMessage: string,
  primaryProductId = ""
): (LocalFaqMatch & { matchedProduct: ProductProfile }) | null {
  let best: (LocalFaqMatch & { matchedProduct: ProductProfile; adjustedScore: number }) | null = null;
  for (const prod of products) {
    const m = matchLocalTemplate(prod, customerMessage);
    if (!m) continue;
    const adjustedScore = m.score + (prod.id === primaryProductId ? 1 : 0);
    if (!best || adjustedScore > best.adjustedScore) {
      best = { ...m, matchedProduct: prod, adjustedScore };
    }
  }
  if (!best) return null;
  return {
    faq: best.faq,
    score: best.score,
    reason: best.reason,
    matchedProduct: best.matchedProduct,
  };
}

export function simulateLocalReply(params: {
  product: ProductProfile;
  activeProducts?: ProductProfile[];
  customerMessage: string;
  customerName?: string;
  waitingMessage: string;
  sendWaitingMessage: boolean;
  nextTicketNumber: number;
  quotaUsed?: number;
  quotaLimit?: number;
}): SimulationResult {
  const startedAt = Date.now();
  const {
    product,
    activeProducts,
    customerMessage,
    waitingMessage,
    sendWaitingMessage,
    nextTicketNumber,
    quotaUsed = 0,
    quotaLimit = 3000,
  } = params;
  const customerName = params.customerName || "Simulasi Pelanggan";
  const candidates =
    activeProducts && activeProducts.length > 0 ? activeProducts : [product];
  const matched = matchLocalTemplateAcrossProducts(
    candidates,
    customerMessage,
    product.id
  );

  if (matched) {
    return {
      source: "template_local",
      replyType: "keyword",
      costEstimate: "Rp 0",
      responseTimeMs: Math.max(1, Date.now() - startedAt),
      quotaUsed,
      quotaLimit,
      confident: true,
      reply: matched.faq.answer,
      matchedFaqId: matched.faq.id,
      matchedProductId: matched.matchedProduct.id,
      reason: matched.reason,
      escalated: false,
      ticket: null,
      escalationMessage: null,
    };
  }

  const now = new Date().toISOString();
  const ticket: EscalationTicket = {
    id: `tkt-local-${Date.now()}`,
    ticketNumber: nextTicketNumber,
    accountId: "preview-local",
    productId: product.id,
    customerJid: "simulasi@s.whatsapp.net",
    customerName,
    customerQuestion: customerMessage.trim(),
    ownerMessageId: null,
    status: "pending",
    ownerAnswer: "",
    savedToFaq: false,
    createdAt: now,
    answeredAt: null,
  };

  return {
    source: "waiting_escalation",
    replyType: "fallback",
    costEstimate: "Rp 0",
    responseTimeMs: Math.max(1, Date.now() - startedAt),
    quotaUsed,
    quotaLimit,
    confident: false,
    reply: sendWaitingMessage ? waitingMessage : "",
    matchedProductId: product.id,
    reason:
      "Mode Pratinjau Lokal (Worker offline): tidak cocok kata kunci Lapis 1 sehingga masuk fallback & eskalasi owner.",
    escalated: true,
    ticket,
    escalationMessage: formatTicketEscalation(ticket, product.name),
  };
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return "—";
  }
}
