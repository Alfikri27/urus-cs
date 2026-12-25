export type AccountStatus = "disconnected" | "qr" | "connecting" | "connected";

export interface WaAccount {
  id: string;
  name: string;
  phone: string;
  productId: string;
  status: AccountStatus;
  qrDataUrl: string | null;
  autoReplyEnabled: boolean;
  lastActiveAt: string | null;
  lastError: string | null;
}

export type FaqSource = "manual" | "learned_wa";

export interface ProductFaq {
  id: string;
  triggerKeywords: string[];
  excludeKeywords?: string[];
  question: string;
  answer: string;
  source: FaqSource;
  enabled: boolean;
  hitCount: number;
  updatedAt: string;
}

export interface ProductProfile {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  productReference: string;
  autoReplies: ProductFaq[];
  updatedAt: string;
}

export interface CsSettings {
  ownerWaNumber: string;
  aiEnabled: boolean;
  aiModel: string;
  waitingMessage: string;
  sendWaitingMessage: boolean;
  autoLearnFromOwnerReply: boolean;
}

export type TicketStatus = "pending" | "answered" | "dismissed";

export interface EscalationTicket {
  id: string;
  ticketNumber: number;
  accountId: string;
  productId: string;
  customerJid: string;
  customerName: string;
  customerQuestion: string;
  ownerMessageId: string | null;
  status: TicketStatus;
  ownerAnswer: string;
  savedToFaq: boolean;
  createdAt: string;
  answeredAt: string | null;
}

export type ReplySource =
  | "template_local"
  | "gemini_ai"
  | "owner_reply"
  | "waiting_escalation";

export interface ReplyLog {
  id: string;
  accountId: string;
  productId: string;
  customerName: string;
  customerMessage: string;
  replyMessage: string;
  source: ReplySource;
  reason: string;
  createdAt: string;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  port: number;
  hasGeminiKey: boolean;
  aiModel: string;
  aiEnabled: boolean;
  connectedAccounts: number;
  totalAccounts: number;
  totalProducts: number;
  totalFaqs: number;
  pendingTickets: number;
}

export interface SimulationResult {
  source: ReplySource;
  confident: boolean;
  reply: string;
  matchedFaqId?: string;
  model?: string;
  reason: string;
  escalated: boolean;
  ticket: EscalationTicket | null;
  escalationMessage: string | null;
}

export type NavTab = "overview" | "accounts" | "products" | "tickets" | "settings";

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "danger";
  onConfirm: () => Promise<void> | void;
}
