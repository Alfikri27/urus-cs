import type {
  CorrectionRule,
  CsSettings,
  EscalationTicket,
  HealthResponse,
  OwnerCommandResponse,
  ProductFaq,
  ProductProfile,
  ReplyLog,
  SelfChatReferenceItem,
  SelfChatSimulateResponse,
  SimulationResult,
  SubscriptionInfo,
  WaAccount,
} from "./types";

const WORKER_URL_STORAGE_KEY = "urus_cs_worker_url";

export const DEFAULT_WORKER_URL =
  process.env.NEXT_PUBLIC_WORKER_URL || "https://cs-api.sabaksentral.com";

export function getSavedWorkerUrl(): string {
  if (typeof window === "undefined") return DEFAULT_WORKER_URL;
  try {
    const saved = window.localStorage.getItem(WORKER_URL_STORAGE_KEY);
    return saved && saved.trim() ? saved.trim().replace(/\/+$/, "") : DEFAULT_WORKER_URL;
  } catch {
    return DEFAULT_WORKER_URL;
  }
}

export function setSavedWorkerUrl(url: string): string {
  const cleaned = String(url || "").trim().replace(/\/+$/, "") || DEFAULT_WORKER_URL;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(WORKER_URL_STORAGE_KEY, cleaned);
    } catch {
      // Ignore storage quota issues
    }
  }
  return cleaned;
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: RequestInit = {},
  timeoutMs = 7000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, "")}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export const workerApi = {
  getHealth: (baseUrl: string) => requestJson<HealthResponse>(baseUrl, "/api/health"),

  getSubscription: (baseUrl: string) =>
    requestJson<{ ok: boolean; subscription: SubscriptionInfo }>(baseUrl, "/api/subscription"),

  updateSubscription: (baseUrl: string, patch: Partial<SubscriptionInfo>) =>
    requestJson<{ ok: boolean; subscription: SubscriptionInfo }>(baseUrl, "/api/subscription", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  getCorrections: (baseUrl: string) =>
    requestJson<{ ok: boolean; corrections: CorrectionRule[] }>(baseUrl, "/api/corrections"),

  createCorrection: (
    baseUrl: string,
    payload: { rule: string; quotedContext?: string; source?: "owner_wa" | "manual"; productId?: string }
  ) =>
    requestJson<{ ok: boolean; correction: CorrectionRule }>(baseUrl, "/api/corrections", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateCorrection: (baseUrl: string, id: string, patch: Partial<CorrectionRule>) =>
    requestJson<{ ok: boolean; correction: CorrectionRule }>(
      baseUrl,
      `/api/corrections/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch),
      }
    ),

  deleteCorrection: (baseUrl: string, id: string) =>
    requestJson<{ ok: boolean }>(baseUrl, `/api/corrections/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  executeOwnerCommand: (
    baseUrl: string,
    payload: {
      command: string;
      productId?: string;
      quotedText?: string;
      senderPhone?: string;
      fromMe?: boolean;
    }
  ) =>
    requestJson<OwnerCommandResponse>(baseUrl, "/api/owner-command", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getSelfChatReferences: (baseUrl: string) =>
    requestJson<{ ok: boolean; references: SelfChatReferenceItem[] }>(
      baseUrl,
      "/api/self-chat-references"
    ),

  simulateSelfChatReference: (
    baseUrl: string,
    payload: {
      text: string;
      productId?: string;
      quotedText?: string;
    }
  ) =>
    requestJson<SelfChatSimulateResponse>(baseUrl, "/api/self-chat-references/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getAccounts: (baseUrl: string) =>
    requestJson<{ ok: boolean; accounts: WaAccount[] }>(baseUrl, "/api/accounts"),

  createAccount: (
    baseUrl: string,
    payload: { name: string; productId: string; phone?: string; autoReplyEnabled?: boolean }
  ) =>
    requestJson<{ ok: boolean; account: WaAccount }>(baseUrl, "/api/accounts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateAccount: (baseUrl: string, id: string, patch: Partial<WaAccount>) =>
    requestJson<{ ok: boolean; account: WaAccount }>(
      baseUrl,
      `/api/accounts/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch),
      }
    ),

  deleteAccount: (baseUrl: string, id: string) =>
    requestJson<{ ok: boolean }>(baseUrl, `/api/accounts/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  connectAccount: (baseUrl: string, id: string) =>
    requestJson<{ ok: boolean; account: WaAccount }>(
      baseUrl,
      `/api/accounts/${encodeURIComponent(id)}/connect`,
      { method: "POST" }
    ),

  disconnectAccount: (baseUrl: string, id: string) =>
    requestJson<{ ok: boolean; account: WaAccount }>(
      baseUrl,
      `/api/accounts/${encodeURIComponent(id)}/disconnect`,
      { method: "POST" }
    ),

  getProducts: (baseUrl: string) =>
    requestJson<{ ok: boolean; products: ProductProfile[] }>(baseUrl, "/api/products"),

  createProduct: (
    baseUrl: string,
    payload: {
      name: string;
      description?: string;
      systemPrompt?: string;
      productReference?: string;
    }
  ) =>
    requestJson<{ ok: boolean; product: ProductProfile }>(baseUrl, "/api/products", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateProduct: (baseUrl: string, id: string, patch: Partial<ProductProfile>) =>
    requestJson<{ ok: boolean; product: ProductProfile }>(
      baseUrl,
      `/api/products/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch),
      }
    ),

  deleteProduct: (baseUrl: string, id: string) =>
    requestJson<{ ok: boolean }>(baseUrl, `/api/products/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  addFaq: (
    baseUrl: string,
    productId: string,
    payload: {
      question: string;
      answer: string;
      triggerKeywords: string[];
      enabled?: boolean;
    }
  ) =>
    requestJson<{ ok: boolean; faq: ProductFaq }>(
      baseUrl,
      `/api/products/${encodeURIComponent(productId)}/faqs`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  updateFaq: (
    baseUrl: string,
    productId: string,
    faqId: string,
    patch: Partial<ProductFaq>
  ) =>
    requestJson<{ ok: boolean; faq: ProductFaq }>(
      baseUrl,
      `/api/products/${encodeURIComponent(productId)}/faqs/${encodeURIComponent(faqId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch),
      }
    ),

  deleteFaq: (baseUrl: string, productId: string, faqId: string) =>
    requestJson<{ ok: boolean }>(
      baseUrl,
      `/api/products/${encodeURIComponent(productId)}/faqs/${encodeURIComponent(faqId)}`,
      { method: "DELETE" }
    ),

  getTickets: (baseUrl: string) =>
    requestJson<{ ok: boolean; tickets: EscalationTicket[] }>(baseUrl, "/api/tickets"),

  replyTicket: (baseUrl: string, id: string, payload: { answer: string; saveToFaq: boolean }) =>
    requestJson<{
      ok: boolean;
      ticket: EscalationTicket;
      savedFaq: ProductFaq | null;
      savedToFaq: boolean;
    }>(baseUrl, `/api/tickets/${encodeURIComponent(id)}/reply`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  dismissTicket: (baseUrl: string, id: string) =>
    requestJson<{ ok: boolean; ticket: EscalationTicket }>(
      baseUrl,
      `/api/tickets/${encodeURIComponent(id)}/dismiss`,
      { method: "POST" }
    ),

  getLogs: (baseUrl: string) =>
    requestJson<{ ok: boolean; logs: ReplyLog[] }>(baseUrl, "/api/logs"),

  clearLogs: (baseUrl: string) =>
    requestJson<{ ok: boolean }>(baseUrl, "/api/logs", { method: "DELETE" }),

  getSettings: (baseUrl: string) =>
    requestJson<{ ok: boolean; settings: CsSettings; hasGeminiKey: boolean }>(
      baseUrl,
      "/api/settings"
    ),

  saveSettings: (baseUrl: string, patch: Partial<CsSettings>) =>
    requestJson<{ ok: boolean; settings: CsSettings; hasGeminiKey: boolean }>(
      baseUrl,
      "/api/settings",
      {
        method: "POST",
        body: JSON.stringify(patch),
      }
    ),

  saveGeminiKey: (baseUrl: string, apiKey: string) =>
    requestJson<{ ok: boolean; hasGeminiKey: boolean }>(
      baseUrl,
      "/api/settings/gemini-key",
      {
        method: "POST",
        body: JSON.stringify({ apiKey }),
      }
    ),

  deleteGeminiKey: (baseUrl: string) =>
    requestJson<{ ok: boolean; hasGeminiKey: boolean }>(
      baseUrl,
      "/api/settings/gemini-key",
      { method: "DELETE" }
    ),

  simulate: (
    baseUrl: string,
    payload: {
      productId: string;
      message: string;
      customerName?: string;
      strictProduct?: boolean;
    }
  ) =>
    requestJson<{ ok: boolean; result: SimulationResult }>(
      baseUrl,
      "/api/simulate",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      15000
    ),
};
