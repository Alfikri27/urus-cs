import http from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  deleteGeminiApiKey,
  getGeminiApiKey,
  hasGeminiKey,
  saveGeminiApiKey,
} from "./env.mjs";
import { createStore } from "./store.mjs";
import {
  completeTicketReply,
  handleOwnerMessage,
  processCustomerMessage,
} from "./ai-engine.mjs";
import { executeOwnerCommand } from "./owner-commands.mjs";
import {
  executeSelfChatReference,
  formatBotConfirmation,
} from "./self-chat-reference.mjs";
import { createWaManager } from "./wa-manager.mjs";

const DEFAULT_PORT = Number(process.env.PORT || 3892);

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function hasValidToken(req, expected) {
  const match = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || "");
  const digest = (value) => createHash("sha256").update(value).digest();
  return Boolean(match) && timingSafeEqual(digest(match[1].trim()), digest(expected));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > 2 * 1024 * 1024) {
        reject(new Error("Payload terlalu besar (maks 2 MB)."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Body JSON tidak valid."));
      }
    });
    req.on("error", reject);
  });
}

export function createServer(options = {}) {
  const port = Number(options.port || DEFAULT_PORT);
  const envFilePath = options.envFilePath;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  // Opsional: bila diisi, semua endpoint selain health wajib Bearer token.
  const apiToken = String(options.apiToken ?? process.env.URUS_CS_WORKER_TOKEN ?? "").trim();

  const store =
    options.store ||
    createStore({
      storePath: options.storePath,
      readMcpSeed: options.readMcpSeed,
    });

  const getKey = () =>
    typeof options.getGeminiApiKey === "function"
      ? options.getGeminiApiKey()
      : getGeminiApiKey(envFilePath);

  const checkHasKey = () =>
    typeof options.hasGeminiKey === "function"
      ? options.hasGeminiKey()
      : hasGeminiKey(envFilePath);

  const waManager =
    options.waManager ||
    createWaManager({
      store,
      getApiKey: getKey,
      sessionsDir: options.sessionsDir,
    });

  const server = http.createServer(async (req, res) => {
    setCorsHeaders(res);

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    const method = req.method || "GET";

    if (apiToken && pathname !== "/health" && pathname !== "/api/health" && !hasValidToken(req, apiToken)) {
      return sendJson(res, 401, { ok: false, error: "unauthorized" });
    }

    try {
      // Health & Summary
      if (method === "GET" && (pathname === "/health" || pathname === "/api/health")) {
        const summary = store.getSummary(checkHasKey());
        return sendJson(res, 200, {
          ok: true,
          service: "urus-cs-worker",
          port,
          hasGeminiKey: summary.hasGeminiKey,
          aiModel: summary.aiModel,
          aiEnabled: summary.aiEnabled,
          autoReplyPaused: summary.autoReplyPaused,
          connectedAccounts: summary.connectedAccounts,
          totalAccounts: summary.totalAccounts,
          totalProducts: summary.totalProducts,
          totalCorrections: summary.totalCorrections,
          totalFaqs: summary.totalFaqs,
          pendingTickets: summary.pendingTickets,
          subscription: summary.subscription,
        });
      }

      if (method === "GET" && pathname === "/api/summary") {
        return sendJson(res, 200, {
          ok: true,
          summary: store.getSummary(checkHasKey()),
        });
      }

      // Subscription & Plan Limits
      if (method === "GET" && pathname === "/api/subscription") {
        return sendJson(res, 200, {
          ok: true,
          subscription: store.getSubscription(),
        });
      }

      if (method === "PATCH" && pathname === "/api/subscription") {
        const body = await readJsonBody(req);
        const subscription = store.updateSubscription(body);
        return sendJson(res, 200, {
          ok: true,
          subscription,
        });
      }

      // Correction Rules (Owner Highest Priority Rules for Gemini)
      if (method === "GET" && pathname === "/api/corrections") {
        return sendJson(res, 200, {
          ok: true,
          corrections: store.listCorrections(),
        });
      }

      if (method === "POST" && pathname === "/api/corrections") {
        const body = await readJsonBody(req);
        const correction = store.addCorrection(body);
        return sendJson(res, 201, {
          ok: true,
          correction,
        });
      }

      const correctionMatch = pathname.match(/^\/api\/corrections\/([^/]+)$/);
      if (correctionMatch) {
        const id = decodeURIComponent(correctionMatch[1]);
        if (method === "PATCH") {
          const body = await readJsonBody(req);
          const correction = store.updateCorrection(id, body);
          if (!correction) {
            return sendJson(res, 404, { ok: false, error: "Aturan koreksi tidak ditemukan." });
          }
          return sendJson(res, 200, { ok: true, correction });
        }
        if (method === "DELETE") {
          const deleted = store.deleteCorrection(id);
          if (!deleted) {
            return sendJson(res, 404, { ok: false, error: "Aturan koreksi tidak ditemukan." });
          }
          return sendJson(res, 200, { ok: true });
        }
      }

      // Self-Chat References (Metadata + Local Simulator without sending WA)
      if (method === "GET" && pathname === "/api/self-chat-references") {
        const limitParam = Number(url.searchParams.get("limit") || 0);
        return sendJson(res, 200, {
          ok: true,
          references: store.listSelfChatReferences(limitParam > 0 ? limitParam : undefined),
        });
      }

      if (method === "POST" && pathname === "/api/self-chat-references/simulate") {
        const body = await readJsonBody(req);
        const inputText = String(body.text ?? body.message ?? body.command ?? "").trim();
        if (!inputText) {
          return sendJson(res, 400, {
            ok: false,
            error: "Teks pesan self-chat wajib diisi.",
          });
        }

        const productId = String(body.productId || "");
        const quotedText = String(body.quotedText || "");

        let result;
        if (inputText.startsWith("#")) {
          const cmdRes = executeOwnerCommand({
            store,
            text: inputText,
            quotedText,
            productId,
          });
          const confirmReply = formatBotConfirmation(cmdRes.reply || "(Perintah owner diproses)");
          let meta = null;
          if (cmdRes.ok && ["info", "kata", "koreksi"].includes(cmdRes.commandType)) {
            const kindMap = { info: "referensi", kata: "kata_kunci", koreksi: "koreksi" };
            meta = store.addSelfChatReference({
              productId: productId || store.listProducts()[0]?.id || "",
              productName: store.getProduct(productId || store.listProducts()[0]?.id || "")?.name || "",
              kind: kindMap[cmdRes.commandType],
              action: "tambah",
              text: inputText.slice(0, 240),
            });
          }
          result = {
            ok: cmdRes.ok,
            handled: cmdRes.handled,
            kind: ["info", "kata", "koreksi"].includes(cmdRes.commandType)
              ? { info: "referensi", kata: "kata_kunci", koreksi: "koreksi" }[cmdRes.commandType]
              : null,
            action: cmdRes.commandType,
            reply: confirmReply,
            reference: meta,
          };
        } else {
          result = executeSelfChatReference({
            store,
            text: inputText,
            quotedText,
            productId,
          });
        }

        if (result.handled) {
          store.addLog({
            accountId: "simulator-self-chat",
            productId: result.productId || productId || store.listProducts()[0]?.id || "",
            customerName: "Pemilik (Self-Chat WA)",
            customerMessage: inputText,
            replyMessage: result.reply || "(Referensi self-chat diproses)",
            source: "owner_self_chat",
            replyType: "owner_command",
            reason: `Simulasi Self-chat WA (${result.kind || "umum"}/${result.action || "proses"})`,
          });
        }

        return sendJson(res, 200, {
          ok: result.ok,
          handled: result.handled,
          kind: result.kind,
          action: result.action,
          reply: result.reply,
          reference: result.reference || null,
          references: store.listSelfChatReferences(),
          state: {
            subscription: store.getSubscription(),
            settings: store.getSettings(),
            accounts: store.listAccounts(),
            products: store.listProducts(),
            corrections: store.listCorrections(),
            selfChatReferences: store.listSelfChatReferences(),
          },
        });
      }

      // Owner WA Command Executor (Real store mutation + snapshot return)
      if (method === "POST" && pathname === "/api/owner-command") {
        const body = await readJsonBody(req);
        const commandText = String(body.command ?? body.text ?? "").trim();
        if (!commandText) {
          return sendJson(res, 400, {
            ok: false,
            error: "Perintah owner wajib diisi (contoh: #daftar atau #bantuan).",
          });
        }

        const cmdResult = executeOwnerCommand({
          store,
          text: commandText,
          quotedText: String(body.quotedText || ""),
          productId: String(body.productId || ""),
        });

        if (cmdResult.handled) {
          store.addLog({
            accountId: "simulator-owner",
            productId: String(body.productId || store.listProducts()[0]?.id || ""),
            customerName: body.fromMe ? "Pemilik (Note-to-Self)" : "Pemilik WA",
            customerMessage: commandText,
            replyMessage: cmdResult.reply || "(Perintah owner diproses)",
            source: "owner_command",
            replyType: "owner_command",
            reason: `Perintah WA Pemilik (#${cmdResult.commandType})`,
          });
        }

        return sendJson(res, 200, {
          ok: cmdResult.ok,
          handled: cmdResult.handled,
          commandType: cmdResult.commandType,
          reply: cmdResult.reply,
          state: {
            subscription: store.getSubscription(),
            settings: store.getSettings(),
            accounts: store.listAccounts(),
            products: store.listProducts(),
            corrections: store.listCorrections(),
          },
        });
      }

      // Accounts
      if (method === "GET" && pathname === "/api/accounts") {
        return sendJson(res, 200, { ok: true, accounts: store.listAccounts() });
      }

      if (method === "POST" && pathname === "/api/accounts") {
        const body = await readJsonBody(req);
        const account = store.createAccount(body);
        return sendJson(res, 201, { ok: true, account });
      }

      const accountActionMatch = pathname.match(/^\/api\/accounts\/([^/]+)\/(connect|disconnect)$/);
      if (method === "POST" && accountActionMatch) {
        const id = decodeURIComponent(accountActionMatch[1]);
        const action = accountActionMatch[2];
        if (!store.getAccount(id)) {
          return sendJson(res, 404, { ok: false, error: "Akun WA tidak ditemukan." });
        }
        const account =
          action === "connect"
            ? await waManager.connectAccount(id)
            : await waManager.disconnectAccount(id);
        return sendJson(res, 200, { ok: true, account });
      }

      const accountMatch = pathname.match(/^\/api\/accounts\/([^/]+)$/);
      if (accountMatch) {
        const id = decodeURIComponent(accountMatch[1]);
        if (method === "PATCH") {
          const body = await readJsonBody(req);
          const account = store.updateAccount(id, body);
          if (!account) return sendJson(res, 404, { ok: false, error: "Akun WA tidak ditemukan." });
          return sendJson(res, 200, { ok: true, account });
        }
        if (method === "DELETE") {
          await waManager.disconnectAccount(id, true);
          const deleted = store.deleteAccount(id);
          if (!deleted) return sendJson(res, 404, { ok: false, error: "Akun WA tidak ditemukan." });
          return sendJson(res, 200, { ok: true });
        }
      }

      // Products
      if (method === "GET" && pathname === "/api/products") {
        return sendJson(res, 200, { ok: true, products: store.listProducts() });
      }

      if (method === "POST" && pathname === "/api/products") {
        const body = await readJsonBody(req);
        const product = store.createProduct(body);
        return sendJson(res, 201, { ok: true, product });
      }

      const productFaqItemMatch = pathname.match(/^\/api\/products\/([^/]+)\/faqs\/([^/]+)$/);
      if (productFaqItemMatch) {
        const productId = decodeURIComponent(productFaqItemMatch[1]);
        const faqId = decodeURIComponent(productFaqItemMatch[2]);
        if (method === "PATCH") {
          const body = await readJsonBody(req);
          const faq = store.updateFaq(productId, faqId, body);
          if (!faq) return sendJson(res, 404, { ok: false, error: "FAQ atau produk tidak ditemukan." });
          return sendJson(res, 200, { ok: true, faq });
        }
        if (method === "DELETE") {
          const deleted = store.deleteFaq(productId, faqId);
          if (!deleted) {
            return sendJson(res, 404, { ok: false, error: "FAQ atau produk tidak ditemukan." });
          }
          return sendJson(res, 200, { ok: true });
        }
      }

      const productFaqsMatch = pathname.match(/^\/api\/products\/([^/]+)\/faqs$/);
      if (method === "POST" && productFaqsMatch) {
        const productId = decodeURIComponent(productFaqsMatch[1]);
        const body = await readJsonBody(req);
        const faq = store.addFaq(productId, body);
        if (!faq) return sendJson(res, 404, { ok: false, error: "Produk tidak ditemukan." });
        return sendJson(res, 201, { ok: true, faq });
      }

      const productMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
      if (productMatch) {
        const id = decodeURIComponent(productMatch[1]);
        if (method === "PATCH") {
          const body = await readJsonBody(req);
          const product = store.updateProduct(id, body);
          if (!product) return sendJson(res, 404, { ok: false, error: "Produk tidak ditemukan." });
          return sendJson(res, 200, { ok: true, product });
        }
        if (method === "DELETE") {
          const deleted = store.deleteProduct(id);
          if (!deleted) return sendJson(res, 404, { ok: false, error: "Produk tidak ditemukan." });
          return sendJson(res, 200, { ok: true });
        }
      }

      // Tickets
      if (method === "GET" && pathname === "/api/tickets") {
        const status = url.searchParams.get("status") || "all";
        return sendJson(res, 200, { ok: true, tickets: store.listTickets(status) });
      }

      const ticketActionMatch = pathname.match(/^\/api\/tickets\/([^/]+)\/(reply|dismiss)$/);
      if (method === "POST" && ticketActionMatch) {
        const id = decodeURIComponent(ticketActionMatch[1]);
        const action = ticketActionMatch[2];
        const ticket = store.getTicket(id);
        if (!ticket) return sendJson(res, 404, { ok: false, error: "Tiket tidak ditemukan." });

        if (action === "dismiss") {
          const updated = store.updateTicket(id, {
            status: "dismissed",
            answeredAt: new Date().toISOString(),
          });
          return sendJson(res, 200, { ok: true, ticket: updated });
        }

        const body = await readJsonBody(req);
        const answer = String(body.answer || "").trim();
        const saveToFaq = body.saveToFaq !== false;
        const result = completeTicketReply({
          store,
          ticket,
          answer,
          saveToFaq,
          reason: `Dijawab dari dashboard web (tiket #${ticket.ticketNumber})`,
        });

        // Forward to WA only if account is actively connected and JID is not simulated
        if (
          ticket.accountId &&
          ticket.customerJid &&
          !ticket.customerJid.startsWith("simulasi") &&
          waManager.isConnected(ticket.accountId)
        ) {
          await waManager.sendText(ticket.accountId, ticket.customerJid, result.customerReply);
        }

        return sendJson(res, 200, {
          ok: true,
          ticket: result.ticket,
          savedFaq: result.savedFaq,
          savedToFaq: result.savedToFaq,
        });
      }

      // Logs
      if (method === "GET" && pathname === "/api/logs") {
        const source = url.searchParams.get("source") || "all";
        return sendJson(res, 200, { ok: true, logs: store.listLogs(source) });
      }

      if (method === "DELETE" && pathname === "/api/logs") {
        store.clearLogs();
        return sendJson(res, 200, { ok: true });
      }

      // Settings & Gemini Key (NEVER return raw API key!)
      if (method === "GET" && pathname === "/api/settings") {
        return sendJson(res, 200, {
          ok: true,
          settings: store.getSettings(),
          hasGeminiKey: checkHasKey(),
        });
      }

      if (method === "POST" && pathname === "/api/settings") {
        const body = await readJsonBody(req);
        const settings = store.updateSettings(body);
        return sendJson(res, 200, {
          ok: true,
          settings,
          hasGeminiKey: checkHasKey(),
        });
      }

      if (method === "POST" && pathname === "/api/settings/gemini-key") {
        const body = await readJsonBody(req);
        const key = body.apiKey || body.key || "";
        const result = saveGeminiApiKey(key, envFilePath);
        return sendJson(res, 200, {
          ok: true,
          hasGeminiKey: result.hasGeminiKey,
        });
      }

      if (method === "DELETE" && pathname === "/api/settings/gemini-key") {
        const result = deleteGeminiApiKey(envFilePath);
        return sendJson(res, 200, {
          ok: true,
          hasGeminiKey: result.hasGeminiKey,
        });
      }

      // Local Simulator (no real WhatsApp message sent!)
      if (method === "POST" && pathname === "/api/simulate") {
        const body = await readJsonBody(req);

        // Optional owner swipe-reply simulation
        if (body.mode === "owner_reply") {
          const ownerResult = handleOwnerMessage({
            store,
            text: body.message || body.text || "",
            quotedMessageId: body.quotedMessageId || null,
            quotedText: body.quotedText || "",
          });
          return sendJson(res, 200, { ok: true, simulation: ownerResult });
        }

        const productId = body.productId || "auto";
        const message = String(body.message || "").trim();
        if (!message) {
          return sendJson(res, 400, {
            ok: false,
            error: "message wajib diisi.",
          });
        }

        const result = await processCustomerMessage({
          store,
          accountId: body.accountId || "simulator",
          productId,
          strictProduct: Boolean(body.strictProduct),
          customerJid: "simulasi@s.whatsapp.net",
          customerName: String(body.customerName || "Simulasi Pelanggan"),
          customerMessage: message,
          history: Array.isArray(body.history) ? body.history : [],
          apiKey: getKey(),
          fetchImpl,
          recordLogs: body.recordLogs !== false,
          createEscalationTicket: body.createTicket !== false,
        });

        return sendJson(res, 200, {
          ok: true,
          result,
        });
      }

      return sendJson(res, 404, { ok: false, error: `Endpoint ${method} ${pathname} tidak ditemukan.` });
    } catch (err) {
      return sendJson(res, 400, {
        ok: false,
        error: err?.message || "Terjadi kesalahan pada server worker.",
      });
    }
  });

  server.store = store;
  server.waManager = waManager;
  return server;
}

export function isDirectRunProcess(
  env = process.env,
  argv = process.argv,
  moduleUrl = import.meta.url
) {
  return Boolean(
    Boolean(env?.pm_id) ||
      (argv?.[1] && fileURLToPath(moduleUrl).toLowerCase() === argv[1].toLowerCase())
  );
}

const isDirectRun =
  Boolean(process.env.pm_id) ||
  (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase());

if (isDirectRun) {
  const port = DEFAULT_PORT;
  const server = createServer({ port });
  server.listen(port, () => {
    console.log(`[urus-cs-worker] aktif di http://localhost:${port}`);
  });

  const gracefulStop = async () => {
    await server.waManager.shutdownAll();
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", gracefulStop);
  process.on("SIGTERM", gracefulStop);
}
