// Hitungan dan pengelompokan inbox: angka filter = chat aktif yang menunggu jawaban.
import type { EscalationTicket, InboxChat } from "./types";

export const LAINNYA_FOLDER_ID = "lainnya";

export type InboxView = "all" | "waiting" | "archive";

export interface InboxFolderMeta {
  id: string;
  name: string;
}

export interface FolderChip {
  id: string;
  name: string;
  waitingChats: number;
  looseTickets: number;
}

export interface WaitingGroup {
  id: string;
  name: string;
  waitingChats: number;
  chats: InboxChat[];
}

type ChatLike = Pick<InboxChat, "dashArchived" | "waiting" | "folderId" | "folderName" | "name" | "preview" | "phone">;
type TicketLike = Pick<EscalationTicket, "folderId" | "productId" | "folderName" | "customerName" | "customerQuestion" | "customerJid">;

export const isWaitingChat = (chat: Pick<ChatLike, "waiting">) => Boolean(chat.waiting?.length);

export const isActiveChat = (chat: Pick<ChatLike, "dashArchived">) => !chat.dashArchived;

export function knownFolderIds(folders: InboxFolderMeta[]): Set<string> {
  return new Set(folders.map((folder) => folder.id).filter((id) => id && id !== LAINNYA_FOLDER_ID));
}

/** Folder kosong, tidak dikenal, atau arsip masuk Lainnya agar setiap chat hanya muncul sekali. */
export function resolveFolderId(folderId: string | undefined, known: Set<string>): string {
  if (!folderId || folderId === LAINNYA_FOLDER_ID || !known.has(folderId)) return LAINNYA_FOLDER_ID;
  return folderId;
}

export function ticketFolderId(ticket: TicketLike, known: Set<string>): string {
  return resolveFolderId(ticket.folderId || ticket.productId, known);
}

export function chatMatchesQuery(chat: Pick<ChatLike, "name" | "preview" | "phone">, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const qDigits = /^[\d\s+()-]+$/.test(q) ? q.replace(/\D/g, "").replace(/^0/, "62") : "";
  return chat.name.toLowerCase().includes(q) || chat.preview.toLowerCase().includes(q) || Boolean(qDigits && chat.phone.includes(qDigits));
}

export function ticketMatchesQuery(ticket: TicketLike, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = `${ticket.customerName || ""} ${ticket.customerQuestion || ""} ${ticket.customerJid || ""}`.toLowerCase();
  return hay.includes(q);
}

export function waitingBadgeCount(chats: ChatLike[] | null | undefined): number {
  return (chats || []).filter((chat) => isActiveChat(chat) && isWaitingChat(chat)).length;
}

export function countActiveChats(chats: ChatLike[], query = ""): number {
  return chats.filter((chat) => isActiveChat(chat) && chatMatchesQuery(chat, query)).length;
}

export function countArchivedChats(chats: ChatLike[], query = ""): number {
  return chats.filter((chat) => chat.dashArchived && chatMatchesQuery(chat, query)).length;
}

export function countArchivedWaiting(chats: ChatLike[], query = ""): number {
  return chats.filter((chat) => chat.dashArchived && isWaitingChat(chat) && chatMatchesQuery(chat, query)).length;
}

/** Chip "Menunggu jawaban": jika folder dipilih, sama dengan jumlah chat yang tampil. */
export function waitingChipCount(
  chats: ChatLike[],
  options: { folderFilter?: string; query?: string; known: Set<string> }
): number {
  const folderFilter = options.folderFilter || "";
  const query = options.query || "";
  return chats.filter((chat) => {
    if (!isActiveChat(chat) || !isWaitingChat(chat) || !chatMatchesQuery(chat, query)) return false;
    if (folderFilter && resolveFolderId(chat.folderId, options.known) !== folderFilter) return false;
    return true;
  }).length;
}

function folderNameOf(id: string, folders: InboxFolderMeta[], fallback?: string): string {
  if (id === LAINNYA_FOLDER_ID) return "Lainnya";
  return folders.find((folder) => folder.id === id)?.name || fallback || id;
}

export function buildFolderChips(input: {
  chats: ChatLike[];
  ticketsWithoutChat: TicketLike[];
  folders: InboxFolderMeta[];
  query?: string;
}): FolderChip[] {
  const known = knownFolderIds(input.folders);
  const query = input.query || "";
  const chips = new Map<string, FolderChip>();

  const ensure = (id: string, fallback?: string) => {
    const current = chips.get(id);
    if (current) return current;
    const next = { id, name: folderNameOf(id, input.folders, fallback), waitingChats: 0, looseTickets: 0 };
    chips.set(id, next);
    return next;
  };

  for (const chat of input.chats) {
    if (!isActiveChat(chat) || !isWaitingChat(chat) || !chatMatchesQuery(chat, query)) continue;
    const id = resolveFolderId(chat.folderId, known);
    ensure(id, chat.folderName).waitingChats += 1;
  }

  for (const ticket of input.ticketsWithoutChat) {
    if (!ticketMatchesQuery(ticket, query)) continue;
    const id = ticketFolderId(ticket, known);
    ensure(id, ticket.folderName).looseTickets += 1;
  }

  const order = new Map(input.folders.map((folder, index) => [folder.id, index]));
  return [...chips.values()].sort((a, b) => {
    const aWait = a.waitingChats > 0 ? 0 : 1;
    const bWait = b.waitingChats > 0 ? 0 : 1;
    if (aWait !== bWait) return aWait - bWait;
    if (a.id === LAINNYA_FOLDER_ID) return 1;
    if (b.id === LAINNYA_FOLDER_ID) return -1;
    return (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999);
  });
}

export function availableFolderFilter(folderFilter: string, chips: FolderChip[]): string {
  if (!folderFilter) return "";
  return chips.some((chip) => chip.id === folderFilter) ? folderFilter : "";
}

export function filterInboxChats(
  chats: InboxChat[],
  options: { view: InboxView; folderFilter?: string; query?: string; known: Set<string> }
): InboxChat[] {
  const query = options.query || "";
  const folderFilter = options.folderFilter || "";
  const source = options.view === "archive" ? chats.filter((chat) => chat.dashArchived) : chats.filter(isActiveChat);
  return source.filter((chat) => {
    if (options.view === "waiting" && !isWaitingChat(chat)) return false;
    if (options.view === "waiting" && folderFilter && resolveFolderId(chat.folderId, options.known) !== folderFilter) return false;
    return chatMatchesQuery(chat, query);
  });
}

export function groupWaitingChats(
  chats: InboxChat[],
  options: { folders: InboxFolderMeta[]; folderFilter?: string; query?: string }
): WaitingGroup[] {
  const known = knownFolderIds(options.folders);
  const visible = filterInboxChats(chats, { view: "waiting", folderFilter: options.folderFilter, query: options.query, known });
  const chips = buildFolderChips({
    chats,
    ticketsWithoutChat: [],
    folders: options.folders,
    query: options.query,
  });
  const selected = options.folderFilter ? chips.filter((chip) => chip.id === options.folderFilter) : chips;
  const seen = new Set<string>();
  return selected
    .map((chip) => {
      const groupChats = visible.filter((chat) => {
        if (seen.has(chat.id) || resolveFolderId(chat.folderId, known) !== chip.id) return false;
        seen.add(chat.id);
        return true;
      });
      return { id: chip.id, name: chip.name, waitingChats: groupChats.length, chats: groupChats };
    })
    .filter((group) => group.chats.length > 0);
}

export function filterLooseTickets(
  tickets: EscalationTicket[],
  options: { view: InboxView; folderFilter?: string; query?: string; known: Set<string> }
): EscalationTicket[] {
  const folderFilter = options.folderFilter || "";
  const query = options.query || "";
  return tickets.filter((ticket) => {
    if (options.view === "waiting" && folderFilter && ticketFolderId(ticket, options.known) !== folderFilter) return false;
    return ticketMatchesQuery(ticket, query);
  });
}

export function emptyWaitingMessage(options: {
  query: string;
  folderFilter: string;
  folderName: string;
  looseTickets: number;
}): { title: string; detail: string } {
  if (options.query.trim()) {
    return {
      title: options.folderFilter ? `Tidak ada chat yang cocok di folder ${options.folderName}.` : "Tidak ada chat yang cocok.",
      detail: options.looseTickets > 0 ? `Ada ${options.looseTickets} tiket tanpa chat di bawah.` : "",
    };
  }
  if (options.folderFilter) {
    return {
      title: `Tidak ada chat menunggu jawaban di folder ${options.folderName}.`,
      detail: options.looseTickets > 0 ? `Ada ${options.looseTickets} tiket tanpa chat di folder ini.` : "",
    };
  }
  return {
    title: "Tidak ada chat yang menunggu jawaban Anda.",
    detail: options.looseTickets > 0 ? `Ada ${options.looseTickets} tiket tanpa chat di bawah.` : "",
  };
}
