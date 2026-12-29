import assert from "node:assert/strict";
import { test } from "node:test";
import type { EscalationTicket, InboxChat } from "./types";
import {
  availableFolderFilter,
  buildFolderChips,
  countActiveChats,
  emptyWaitingMessage,
  filterInboxChats,
  filterLooseTickets,
  groupWaitingChats,
  knownFolderIds,
  resolveFolderId,
  waitingBadgeCount,
  waitingChipCount,
} from "./inbox-counts";

const folders = [
  { id: "urus-absenku", name: "Urus Absenku" },
  { id: "sidiq", name: "Sidiq" },
];

const chat = (id: string, extra: Partial<InboxChat> = {}): InboxChat => ({
  id,
  name: extra.name || id,
  phone: extra.phone || "62811",
  isGroup: false,
  avatar: "",
  canSend: true,
  unread: 0,
  markedUnread: false,
  ts: 1,
  preview: extra.preview || "halo",
  lastFromMe: false,
  lastAck: null,
  ...extra,
});

const ticket = (id: string, extra: Partial<EscalationTicket> = {}): EscalationTicket => ({
  id,
  ticketNumber: 1,
  accountId: "simulator",
  productId: extra.productId || "urus-absenku",
  customerJid: extra.customerJid || "simulasi@s.whatsapp.net",
  customerName: extra.customerName || "Uji",
  customerQuestion: extra.customerQuestion || "tes",
  ownerMessageId: null,
  status: "pending",
  ownerAnswer: "",
  savedToFaq: false,
  createdAt: "",
  answeredAt: null,
  ...extra,
});

const liveChats: InboxChat[] = [
  ...Array.from({ length: 10 }, (_, i) => chat(`biasa-${i + 1}`)),
  chat("menunggu-lainnya", { waiting: [ticket("t-chat", { productId: "" })], folderId: "", folderName: "Lainnya", name: "Pelanggan", preview: "garansi" }),
];

const liveTickets = [
  ticket("sim-1", { productId: "urus-absenku", folderId: "urus-absenku", folderName: "Urus Absenku" }),
  ticket("sim-2", { productId: "urus-absenku", folderId: "urus-absenku", folderName: "Urus Absenku" }),
];

test("contoh live: angka filter menghitung chat menunggu, bukan tiket tanpa chat", () => {
  const known = knownFolderIds(folders);
  const chips = buildFolderChips({ chats: liveChats, ticketsWithoutChat: liveTickets, folders });
  assert.equal(countActiveChats(liveChats), 11);
  assert.equal(waitingChipCount(liveChats, { known }), 1);
  assert.equal(waitingBadgeCount(liveChats), 1);
  assert.deepEqual(
    chips.map((chip) => [chip.id, chip.name, chip.waitingChats, chip.looseTickets]),
    [
      ["lainnya", "Lainnya", 1, 0],
      ["urus-absenku", "Urus Absenku", 0, 2],
    ]
  );
});

test("folder terpilih menyamakan chip Menunggu jawaban dengan daftar, tiket 0 tetap tampil", () => {
  const known = knownFolderIds(folders);
  assert.equal(waitingChipCount(liveChats, { folderFilter: "urus-absenku", known }), 0);
  assert.equal(waitingChipCount(liveChats, { folderFilter: "lainnya", known }), 1);
  const empty = emptyWaitingMessage({ query: "", folderFilter: "urus-absenku", folderName: "Urus Absenku", looseTickets: 2 });
  assert.equal(empty.title, "Tidak ada chat menunggu jawaban di folder Urus Absenku.");
  assert.match(empty.detail, /2 tiket tanpa chat/);
});

test("setiap chat menunggu muncul tepat sekali; folder tak dikenal atau arsip masuk Lainnya", () => {
  const chats = [
    chat("a", { waiting: [ticket("ta")], folderId: "hilang", folderName: "Lama" }),
    chat("b", { waiting: [ticket("tb")], folderId: "sidiq", folderName: "Sidiq" }),
    chat("c", { waiting: [ticket("tc")], folderId: "", dashArchived: true }),
    chat("d", { folderId: "sidiq" }),
  ];
  assert.equal(resolveFolderId("hilang", knownFolderIds(folders)), "lainnya");
  const groups = groupWaitingChats(chats, { folders });
  assert.deepEqual(
    groups.map((group) => [group.id, group.chats.map((item) => item.id)]),
    [
      ["sidiq", ["b"]],
      ["lainnya", ["a"]],
    ]
  );
  assert.equal(groups.flatMap((group) => group.chats).length, 2);
  assert.equal(waitingBadgeCount(chats), 2);
});

test("pencarian menyelaraskan hitungan chip dan daftar aktif", () => {
  const known = knownFolderIds(folders);
  const query = "garansi";
  assert.equal(countActiveChats(liveChats, query), 1);
  assert.equal(waitingChipCount(liveChats, { query, known }), 1);
  assert.deepEqual(
    filterInboxChats(liveChats, { view: "waiting", query, known }).map((item) => item.id),
    ["menunggu-lainnya"]
  );
  const chips = buildFolderChips({ chats: liveChats, ticketsWithoutChat: liveTickets, folders, query });
  assert.deepEqual(
    chips.map((chip) => [chip.id, chip.waitingChats]),
    [["lainnya", 1]]
  );
});

test("reset filter folder yang sudah tidak tersedia; grup kosong tidak ditampilkan", () => {
  const chips = buildFolderChips({ chats: liveChats, ticketsWithoutChat: liveTickets, folders });
  assert.equal(availableFolderFilter("sidiq", chips), "");
  assert.equal(availableFolderFilter("urus-absenku", chips), "urus-absenku");
  const groups = groupWaitingChats(liveChats, { folders, folderFilter: "urus-absenku" });
  assert.deepEqual(groups, []);
});

test("tiket tanpa chat tetap terpisah dan mengikuti folder serta pencarian", () => {
  const known = knownFolderIds(folders);
  assert.equal(filterLooseTickets(liveTickets, { view: "waiting", folderFilter: "lainnya", known }).length, 0);
  assert.equal(filterLooseTickets(liveTickets, { view: "waiting", folderFilter: "urus-absenku", known }).length, 2);
  assert.equal(filterLooseTickets(liveTickets, { view: "all", query: "tidak-ada", known }).length, 0);
  assert.equal(waitingBadgeCount(liveChats), 1);
});
