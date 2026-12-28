export type AccountStatus = "disconnected" | "qr" | "connecting" | "connected";

export type LicenseStatus = "active" | "paused" | "expired";

export interface SubscriptionInfo {
  tenantId: string;
  planName: string;
  licenseStatus: LicenseStatus;
  licenseKey: string;
  maxWaAccounts: number;
  maxProducts: number;
  monthlyAiQuota: number;
  monthlyAiUsed: number;
  quotaPeriod: string;
}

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
  // Diisi bridge CS Airin.
  visibility?: "public" | "internal" | "unsupported";
  airinId?: string | null;
  airinFaqs?: Array<{ id: string; question: string; answer: string }>;
  learned?: Array<{ id: string; title: string; text: string; body?: string; createdAt: string | null }>;
  // Bahan yang hanya disimpan di dashboard. Tidak ada pada bridge lama (kelola folder belum tersedia).
  blocks?: Array<{ id: string; title: string; meta: string; text: string }>;
  // Metadata dashboard. Tidak ada pada bridge lama (kategori/arsip belum tersedia).
  categoryId?: string;
  archived?: boolean;
  /** Ditutup dari pelanggan lewat pemindahan ke Internal; bisa dibuka lagi dengan memindah ke Jualan. */
  hiddenByDashboard?: boolean;
}

export interface Category {
  id: string;
  name: string;
  system: boolean;
}

export type CorrectionSource = "owner_wa" | "manual";

export interface CorrectionRule {
  id: string;
  rule: string;
  quotedContext: string;
  source: CorrectionSource;
  productId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CsSettings {
  ownerWaNumber: string;
  allowNoteToSelfCommands: boolean;
  autoReplyPaused: boolean;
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
  source?: "worker" | "airin" | "jadwal";
  folderId?: string;
  folderName?: string;
  reason?: string;
  // Diisi bridge; tidak ada pada bridge lama (dianggap belum bisa mengirim).
  canSend?: boolean;
  sendBlockedReason?: string;
  sendState?: "sending" | "unverified";
}

export type ReplySource =
  | "template_local"
  | "gemini_ai"
  | "owner_reply"
  | "waiting_escalation"
  | "fallback"
  | "owner_command"
  | "owner_self_chat";

export type ReplyType = "keyword" | "gemini" | "fallback" | "owner_command";

export interface ReplyLog {
  id: string;
  accountId: string;
  productId: string;
  customerName: string;
  customerMessage: string;
  replyMessage: string;
  source: ReplySource;
  replyType?: ReplyType;
  responseTimeMs?: number;
  costEstimate?: string;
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
  autoReplyPaused?: boolean;
  connectedAccounts: number;
  totalAccounts: number;
  totalProducts: number;
  totalCorrections?: number;
  totalFaqs: number;
  pendingTickets: number;
  subscription?: SubscriptionInfo;
}

export interface SimulationResult {
  source: ReplySource;
  replyType: "keyword" | "gemini" | "fallback";
  costEstimate: string;
  responseTimeMs: number;
  quotaUsed: number;
  quotaLimit: number;
  confident: boolean;
  reply: string;
  matchedFaqId?: string;
  matchedProductId?: string;
  model?: string;
  reason: string;
  escalated: boolean;
  ticket: EscalationTicket | null;
  escalationMessage: string | null;
}

export type SelfChatReferenceKind = "referensi" | "kata_kunci" | "koreksi";

export type SelfChatReferenceAction = "tambah" | "update" | "hapus";

export interface SelfChatReferenceItem {
  id: string;
  productId: string;
  productName: string;
  kind: SelfChatReferenceKind;
  action: SelfChatReferenceAction;
  text: string;
  createdAt: string;
}

export interface SelfChatSimulateResponse {
  ok: boolean;
  handled: boolean;
  kind: SelfChatReferenceKind | null;
  action: string | null;
  reply: string;
  reference: SelfChatReferenceItem | null;
  references: SelfChatReferenceItem[];
  state: OwnerCommandStateSnapshot & {
    selfChatReferences: SelfChatReferenceItem[];
  };
}

export interface OwnerCommandStateSnapshot {
  subscription: SubscriptionInfo;
  settings: CsSettings;
  accounts: WaAccount[];
  products: ProductProfile[];
  corrections: CorrectionRule[];
}

export interface OwnerCommandResponse {
  ok: boolean;
  handled: boolean;
  commandType: string;
  reply: string;
  state: OwnerCommandStateSnapshot;
}

export type NavTab =
  | "overview"
  | "simulator"
  | "accounts"
  | "products"
  | "tickets"
  | "settings";

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "danger";
  onConfirm: () => Promise<void> | void;
}

/** Chat WhatsApp CS Airin untuk inbox pemilik. id buram, bukan nomor. */
export interface InboxChat {
  id: string;
  name: string;
  phone: string;
  isGroup: boolean;
  avatar: string;
  canSend: boolean;
  sendBlockedReason?: string;
  unread: number;
  markedUnread: boolean;
  ts: number;
  preview: string;
  lastFromMe: boolean;
  lastAck: number | null;
  /** Diarsipkan di dashboard saja (bukan status arsip WhatsApp). Tidak ada pada bridge lama. */
  dashArchived?: boolean;
  /** Tiket yang menunggu jawaban pemilik di chat ini. */
  waiting?: EscalationTicket[];
  folderId?: string;
  folderName?: string;
}

export interface InboxMessage {
  id: string;
  dir: "in" | "out";
  ts: number;
  label: string;
  text: string;
  ack: number | null;
  from?: string;
  fileName?: string;
  thumb?: string;
}
