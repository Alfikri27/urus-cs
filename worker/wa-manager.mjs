import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import QRCode from "qrcode";
import pino from "pino";
import { handleOwnerMessage, processCustomerMessage } from "./ai-engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SESSIONS_DIR = path.resolve(__dirname, "sessions");

function normalizePhone(input) {
  let digits = String(input || "").replace(/[^\d]/g, "");
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  }
  return digits;
}

function phoneToJid(phone) {
  const digits = normalizePhone(phone);
  return digits ? `${digits}@s.whatsapp.net` : "";
}

function jidToPhone(jid) {
  return String(jid || "").split("@")[0].split(":")[0].replace(/[^\d]/g, "");
}

function extractMessageText(message) {
  if (!message) return "";
  if (message.conversation) return message.conversation;
  if (message.extendedTextMessage?.text) return message.extendedTextMessage.text;
  if (message.imageMessage?.caption) return message.imageMessage.caption;
  if (message.videoMessage?.caption) return message.videoMessage.caption;
  if (message.buttonsResponseMessage?.selectedDisplayText) {
    return message.buttonsResponseMessage.selectedDisplayText;
  }
  return "";
}

function extractQuotedContext(message) {
  const ctx = message?.extendedTextMessage?.contextInfo;
  if (!ctx) return { quotedMessageId: null, quotedText: "" };
  const quotedText = extractMessageText(ctx.quotedMessage);
  return {
    quotedMessageId: ctx.stanzaId || null,
    quotedText,
  };
}

export function createWaManager({ store, getApiKey, sessionsDir = DEFAULT_SESSIONS_DIR }) {
  const sockets = new Map();
  const chatHistories = new Map();
  const logger = pino({ level: "silent" });

  function getHistory(key) {
    return chatHistories.get(key) || [];
  }

  function pushHistory(key, role, text) {
    const list = chatHistories.get(key) || [];
    list.push({ role, text: String(text || "").slice(0, 1000) });
    if (list.length > 8) list.splice(0, list.length - 8);
    chatHistories.set(key, list);
  }

  async function sendText(accountId, jidOrPhone, text) {
    const sock = sockets.get(accountId);
    if (!sock) return null;
    const targetJid = String(jidOrPhone || "").includes("@")
      ? String(jidOrPhone)
      : phoneToJid(jidOrPhone);
    if (!targetJid || !text) return null;
    try {
      return await sock.sendMessage(targetJid, { text: String(text) });
    } catch (err) {
      store.updateAccount(accountId, {
        lastError: `Gagal kirim pesan: ${err?.message || "unknown"}`,
      });
      return null;
    }
  }

  async function connectAccount(accountId) {
    const account = store.getAccount(accountId);
    if (!account) throw new Error("Akun WA tidak ditemukan.");

    if (sockets.has(accountId)) {
      return store.getAccount(accountId);
    }

    const sessionPath = path.join(sessionsDir, accountId);
    fs.mkdirSync(sessionPath, { recursive: true });

    store.updateAccount(accountId, {
      status: "connecting",
      qrDataUrl: null,
      lastError: null,
    });

    try {
      const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
      let version;
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest?.version;
      } catch {
        version = undefined;
      }

      const sock = makeWASocket({
        ...(version ? { version } : {}),
        auth: state,
        logger,
        printQRInTerminal: false,
        browser: ["Urus CS", "Chrome", "1.0.0"],
        syncFullHistory: false,
      });

      sockets.set(accountId, sock);

      sock.ev.on("creds.update", async () => {
        try {
          await saveCreds();
        } catch {
          // Ignore transient credential write error
        }
      });

      sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update;
        try {
          if (qr) {
            const qrDataUrl = await QRCode.toDataURL(qr, {
              margin: 2,
              width: 320,
              color: { dark: "#241713", light: "#FBF8F4" },
            });
            store.updateAccount(accountId, {
              status: "qr",
              qrDataUrl,
              lastError: null,
            });
          }

          if (connection === "open") {
            const phone = jidToPhone(sock.user?.id || "");
            store.updateAccount(accountId, {
              status: "connected",
              phone: phone || store.getAccount(accountId)?.phone || "",
              qrDataUrl: null,
              lastActiveAt: new Date().toISOString(),
              lastError: null,
            });
          } else if (connection === "close") {
            sockets.delete(accountId);
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const loggedOut = statusCode === DisconnectReason.loggedOut;
            store.updateAccount(accountId, {
              status: "disconnected",
              qrDataUrl: null,
              lastError: loggedOut
                ? "Sesi WA keluar (logout). Silakan scan QR ulang."
                : lastDisconnect?.error?.message || null,
            });
            if (loggedOut) {
              try {
                fs.rmSync(sessionPath, { recursive: true, force: true });
              } catch {
                // Ignore cleanup failure
              }
            }
          }
        } catch (err) {
          store.updateAccount(accountId, {
            lastError: err?.message || "Kesalahan pembaruan koneksi WA",
          });
        }
      });

      sock.ev.on("messages.upsert", async ({ messages, type }) => {
        if (type !== "notify" || !Array.isArray(messages)) return;
        for (const msg of messages) {
          try {
            await handleIncomingMessage(accountId, msg);
          } catch (err) {
            store.updateAccount(accountId, {
              lastError: `Error memproses pesan: ${err?.message || "unknown"}`,
            });
          }
        }
      });

      return store.getAccount(accountId);
    } catch (err) {
      sockets.delete(accountId);
      store.updateAccount(accountId, {
        status: "disconnected",
        qrDataUrl: null,
        lastError: err?.message || "Gagal memulai sesi WA",
      });
      return store.getAccount(accountId);
    }
  }

  async function handleIncomingMessage(accountId, msg) {
    if (!msg?.message || msg.key?.fromMe) return;
    const remoteJid = msg.key?.remoteJid || "";
    if (!remoteJid || remoteJid === "status@broadcast" || remoteJid.endsWith("@g.us")) return;

    const text = extractMessageText(msg.message).trim();
    if (!text) return;

    const currentAccount = store.getAccount(accountId);
    if (!currentAccount) return;

    store.updateAccount(accountId, { lastActiveAt: new Date().toISOString() });

    const settings = store.getSettings();
    const senderPhone = jidToPhone(remoteJid);
    const ownerPhone = normalizePhone(settings.ownerWaNumber);

    // Check if message comes from owner WA
    if (ownerPhone && senderPhone && senderPhone === ownerPhone) {
      const { quotedMessageId, quotedText } = extractQuotedContext(msg.message);
      const ownerResult = handleOwnerMessage({
        store,
        text,
        quotedMessageId,
        quotedText,
      });

      if (ownerResult.handled) {
        if (ownerResult.action === "ticket_reply" && ownerResult.customerJid && ownerResult.customerReply) {
          const targetAccountId = ownerResult.ticket?.accountId || accountId;
          await sendText(targetAccountId, ownerResult.customerJid, ownerResult.customerReply);
        }
        if (ownerResult.ownerConfirmation) {
          await sendText(accountId, remoteJid, ownerResult.ownerConfirmation);
        }
      }
      return;
    }

    // Customer incoming message
    if (!currentAccount.autoReplyEnabled) return;
    if (!currentAccount.productId || !store.getProduct(currentAccount.productId)) return;

    const customerName = msg.pushName || senderPhone || "Pelanggan";
    const historyKey = `${accountId}:${remoteJid}`;
    const history = getHistory(historyKey);

    const result = await processCustomerMessage({
      store,
      accountId,
      productId: currentAccount.productId,
      customerJid: remoteJid,
      customerName,
      customerMessage: text,
      history,
      apiKey: typeof getApiKey === "function" ? getApiKey() : "",
    });

    pushHistory(historyKey, "user", text);

    if (result.reply) {
      await sendText(accountId, remoteJid, result.reply);
      pushHistory(historyKey, "assistant", result.reply);
    }

    if (result.escalated && result.ticket && result.escalationMessage && ownerPhone) {
      const sent = await sendText(accountId, ownerPhone, result.escalationMessage);
      const sentId = sent?.key?.id || null;
      if (sentId) {
        store.updateTicket(result.ticket.id, { ownerMessageId: sentId });
      }
    }
  }

  async function disconnectAccount(accountId, clearSession = false) {
    const sock = sockets.get(accountId);
    if (sock) {
      sockets.delete(accountId);
      try {
        sock.end(undefined);
      } catch {
        // Best-effort socket close
      }
    }
    if (clearSession) {
      const sessionPath = path.join(sessionsDir, accountId);
      try {
        fs.rmSync(sessionPath, { recursive: true, force: true });
      } catch {
        // Ignore
      }
    }
    return store.updateAccount(accountId, {
      status: "disconnected",
      qrDataUrl: null,
      lastError: null,
    });
  }

  async function shutdownAll() {
    for (const [id, sock] of sockets.entries()) {
      sockets.delete(id);
      try {
        sock.end(undefined);
      } catch {
        // Ignore
      }
    }
  }

  return {
    connectAccount,
    disconnectAccount,
    sendText,
    shutdownAll,
    isConnected: (accountId) => sockets.has(accountId),
  };
}
