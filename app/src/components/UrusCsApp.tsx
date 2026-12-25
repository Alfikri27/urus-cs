"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Bot,
  FlaskConical,
  Inbox,
  LayoutDashboard,
  RefreshCw,
  Settings,
  Smartphone,
  Wifi,
  WifiOff,
} from "lucide-react";
import type {
  ConfirmRequest,
  CorrectionRule,
  CsSettings,
  EscalationTicket,
  NavTab,
  OwnerCommandResponse,
  ProductFaq,
  ProductProfile,
  ReplyLog,
  SelfChatReferenceItem,
  SimulationResult,
  SubscriptionInfo,
  WaAccount,
} from "@/lib/types";
import {
  DEFAULT_WORKER_URL,
  getSavedWorkerUrl,
  setSavedWorkerUrl,
  workerApi,
} from "@/lib/api";
import {
  DEMO_ACCOUNTS,
  DEMO_CORRECTIONS,
  DEMO_LOGS,
  DEMO_PRODUCTS,
  DEMO_SELF_CHAT_REFERENCES,
  DEMO_SETTINGS,
  DEMO_SUBSCRIPTION,
  DEMO_TICKETS,
} from "@/lib/demo-data";
import { extractTriggerKeywords, simulateLocalReply } from "@/lib/cs-utils";
import { executeLocalOwnerCommand } from "@/lib/owner-commands";
import { executeLocalSelfChatReference } from "@/lib/self-chat-reference";
import ConfirmModal from "./ConfirmModal";
import OverviewSection from "./OverviewSection";
import SimulatorSection from "./SimulatorSection";
import AccountsSection from "./AccountsSection";
import ProductsSection from "./ProductsSection";
import TicketsLogsSection from "./TicketsLogsSection";
import SettingsSection from "./SettingsSection";

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Ringkasan", shortLabel: "Ringkas", icon: LayoutDashboard },
  { id: "simulator", label: "Simulator", shortLabel: "Simulasi", icon: FlaskConical },
  { id: "accounts", label: "Nomor WA", shortLabel: "WA", icon: Smartphone },
  { id: "products", label: "Skrip & FAQ", shortLabel: "Skrip", icon: BookOpen },
  { id: "tickets", label: "Konfirmasi & Log", shortLabel: "Tiket", icon: Inbox },
  { id: "settings", label: "Pengaturan", shortLabel: "Setelan", icon: Settings },
];

export default function UrusCsApp() {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [workerUrl, setWorkerUrl] = useState<string>(DEFAULT_WORKER_URL);
  const [workerOnline, setWorkerOnline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);

  const [subscription, setSubscription] = useState<SubscriptionInfo>(DEMO_SUBSCRIPTION);
  const [accounts, setAccounts] = useState<WaAccount[]>(DEMO_ACCOUNTS);
  const [products, setProducts] = useState<ProductProfile[]>(DEMO_PRODUCTS);
  const [corrections, setCorrections] = useState<CorrectionRule[]>(DEMO_CORRECTIONS);
  const [selfChatReferences, setSelfChatReferences] = useState<SelfChatReferenceItem[]>(
    DEMO_SELF_CHAT_REFERENCES
  );
  const [settings, setSettings] = useState<CsSettings>(DEMO_SETTINGS);
  const [tickets, setTickets] = useState<EscalationTicket[]>(DEMO_TICKETS);
  const [logs, setLogs] = useState<ReplyLog[]>(DEMO_LOGS);

  const [toast, setToast] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmRequest | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const showToast = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadAllFromWorker = useCallback(async (targetUrl: string) => {
    setLoading(true);
    try {
      const health = await workerApi.getHealth(targetUrl);
      const [subRes, accRes, prodRes, corrRes, tktRes, logRes, setRes, selfRefRes] =
        await Promise.all([
          workerApi.getSubscription(targetUrl),
          workerApi.getAccounts(targetUrl),
          workerApi.getProducts(targetUrl),
          workerApi.getCorrections(targetUrl),
          workerApi.getTickets(targetUrl),
          workerApi.getLogs(targetUrl),
          workerApi.getSettings(targetUrl),
          workerApi.getSelfChatReferences(targetUrl).catch(() => ({ ok: true, references: [] })),
        ]);
      setWorkerOnline(Boolean(health.ok));
      setHasGeminiKey(Boolean(setRes.hasGeminiKey ?? health.hasGeminiKey));
      if (subRes.subscription) setSubscription(subRes.subscription);
      setAccounts(accRes.accounts || []);
      setProducts(prodRes.products || []);
      setCorrections(corrRes.corrections || []);
      setTickets(tktRes.tickets || []);
      setLogs(logRes.logs || []);
      setSettings(setRes.settings || DEMO_SETTINGS);
      setSelfChatReferences(selfRefRes.references || []);
      return true;
    } catch {
      setWorkerOnline(false);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = getSavedWorkerUrl();
    setWorkerUrl(saved);
    void loadAllFromWorker(saved);
  }, [loadAllFromWorker]);

  // Poll accounts gently when any account is awaiting QR scan or connecting
  useEffect(() => {
    if (!workerOnline) return;
    const hasPendingQr = accounts.some(
      (a) => a.status === "qr" || a.status === "connecting"
    );
    if (!hasPendingQr) return;
    const timer = setInterval(async () => {
      try {
        const res = await workerApi.getAccounts(workerUrl);
        setAccounts(res.accounts || []);
      } catch {
        // Ignore transient polling error
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [workerOnline, accounts, workerUrl]);

  const requestConfirm = useCallback((req: ConfirmRequest) => {
    setConfirmState(req);
  }, []);

  async function handleConfirmExecute() {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal memproses tindakan.",
        "error"
      );
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  // --- Handlers (Real Worker + Local Preview fallback) ---

  async function handleSimulate(
    productId: string,
    message: string,
    strictProduct = false
  ): Promise<SimulationResult> {
    if (workerOnline) {
      const res = await workerApi.simulate(workerUrl, {
        productId,
        message,
        strictProduct,
      });
      const [subRes, prodRes, tktRes, logRes] = await Promise.all([
        workerApi.getSubscription(workerUrl),
        workerApi.getProducts(workerUrl),
        workerApi.getTickets(workerUrl),
        workerApi.getLogs(workerUrl),
      ]);
      if (subRes.subscription) setSubscription(subRes.subscription);
      setProducts(prodRes.products || []);
      setTickets(tktRes.tickets || []);
      setLogs(logRes.logs || []);
      return res.result;
    }

    const activeProducts = products.slice(0, subscription.maxProducts || 2);
    const primaryProduct =
      productId && productId !== "auto"
        ? products.find((p) => p.id === productId) || activeProducts[0]
        : activeProducts[0];
    if (!primaryProduct) throw new Error("Produk tidak ditemukan.");

    const candidateProducts = strictProduct ? [primaryProduct] : activeProducts;
    const nextNum =
      tickets.reduce((max, t) => Math.max(max, t.ticketNumber), 0) + 1;
    const sim = simulateLocalReply({
      product: primaryProduct,
      activeProducts: candidateProducts,
      customerMessage: message,
      waitingMessage: settings.waitingMessage,
      sendWaitingMessage: settings.sendWaitingMessage,
      nextTicketNumber: nextNum,
      quotaUsed: subscription.monthlyAiUsed,
      quotaLimit: subscription.monthlyAiQuota,
    });

    if (sim.matchedFaqId && sim.matchedProductId) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id !== sim.matchedProductId
            ? p
            : {
                ...p,
                autoReplies: p.autoReplies.map((f) =>
                  f.id === sim.matchedFaqId ? { ...f, hitCount: f.hitCount + 1 } : f
                ),
              }
        )
      );
    }

    if (sim.ticket) {
      setTickets((prev) => [sim.ticket!, ...prev]);
    }

    setLogs((prev) => [
      {
        id: `log-local-${Date.now()}`,
        accountId: "preview-local",
        productId: sim.matchedProductId || primaryProduct.id,
        customerName: "Simulasi Pelanggan",
        customerMessage: message,
        replyMessage: sim.reply || "(Dieskalasi ke owner tanpa pesan tunggu)",
        source: sim.source,
        replyType: sim.replyType,
        responseTimeMs: sim.responseTimeMs,
        costEstimate: sim.costEstimate,
        reason: sim.reason,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);

    return sim;
  }

  async function handleRunOwnerCommand(payload: {
    command: string;
    productId?: string;
    quotedText?: string;
  }): Promise<OwnerCommandResponse> {
    const trimmedCmd = payload.command.trim();
    const isHashCommand = trimmedCmd.startsWith("#");

    if (workerOnline) {
      if (!isHashCommand) {
        const res = await workerApi.simulateSelfChatReference(workerUrl, {
          text: trimmedCmd,
          productId: payload.productId,
          quotedText: payload.quotedText,
        });
        if (res.state) {
          setSubscription(res.state.subscription);
          setSettings(res.state.settings);
          setAccounts(res.state.accounts);
          setProducts(res.state.products);
          setCorrections(res.state.corrections);
          setSelfChatReferences(res.state.selfChatReferences || res.references || []);
        }
        const logRes = await workerApi.getLogs(workerUrl);
        setLogs(logRes.logs || []);
        return {
          ok: res.ok,
          handled: res.handled,
          commandType: res.action || res.kind || "self_chat",
          reply: res.reply,
          state: res.state,
        };
      }

      const res = await workerApi.executeOwnerCommand(workerUrl, {
        command: trimmedCmd,
        productId: payload.productId,
        quotedText: payload.quotedText,
        fromMe: true,
      });
      if (res.state) {
        setSubscription(res.state.subscription);
        setSettings(res.state.settings);
        setAccounts(res.state.accounts);
        setProducts(res.state.products);
        setCorrections(res.state.corrections);
      }
      const logRes = await workerApi.getLogs(workerUrl);
      setLogs(logRes.logs || []);
      return res;
    }

    if (!isHashCommand) {
      const localSelf = executeLocalSelfChatReference({
        state: {
          subscription,
          settings,
          accounts,
          products,
          corrections,
          selfChatReferences,
        },
        text: trimmedCmd,
        quotedText: payload.quotedText,
        productId: payload.productId,
      });

      setSubscription(localSelf.state.subscription);
      setSettings(localSelf.state.settings);
      setAccounts(localSelf.state.accounts);
      setProducts(localSelf.state.products);
      setCorrections(localSelf.state.corrections);
      setSelfChatReferences(localSelf.state.selfChatReferences);

      if (localSelf.handled) {
        setLogs((prev) => [
          {
            id: `log-self-chat-${Date.now()}`,
            accountId: "preview-self-chat",
            productId: payload.productId || products[0]?.id || "",
            customerName: "Pemilik (Self-Chat WA)",
            customerMessage: trimmedCmd,
            replyMessage: localSelf.reply,
            source: "owner_self_chat",
            replyType: "owner_command",
            reason: `Self-chat WA Pemilik (${localSelf.kind || "umum"}/${localSelf.action || "proses"})`,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }

      return {
        ok: localSelf.ok,
        handled: localSelf.handled,
        commandType: localSelf.action || localSelf.kind || "self_chat",
        reply: localSelf.reply,
        state: localSelf.state,
      };
    }

    const localRes = executeLocalOwnerCommand({
      state: {
        subscription,
        settings,
        accounts,
        products,
        corrections,
      },
      text: trimmedCmd,
      quotedText: payload.quotedText,
      productId: payload.productId,
    });

    setSubscription(localRes.state.subscription);
    setSettings(localRes.state.settings);
    setAccounts(localRes.state.accounts);
    setProducts(localRes.state.products);
    setCorrections(localRes.state.corrections);

    if (localRes.handled) {
      setLogs((prev) => [
        {
          id: `log-owner-cmd-${Date.now()}`,
          accountId: "preview-owner",
          productId: payload.productId || products[0]?.id || "",
          customerName: "Pemilik WA (Simulator)",
          customerMessage: trimmedCmd,
          replyMessage: localRes.reply,
          source: "owner_command",
          replyType: "owner_command",
          reason: `Perintah WA Pemilik (#${localRes.commandType})`,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    }

    return localRes;
  }

  async function handleCreateAccount(payload: {
    name: string;
    productId: string;
    phone?: string;
  }) {
    if (workerOnline) {
      const res = await workerApi.createAccount(workerUrl, payload);
      setAccounts((prev) => [...prev, res.account]);
    } else {
      if (accounts.length >= subscription.maxWaAccounts) {
        throw new Error(
          subscription.maxWaAccounts === 1
            ? "Batas paket tercapai: 1 akun langganan maksimal 1 nomor WhatsApp."
            : `Batas paket tercapai: 1 akun langganan maksimal ${subscription.maxWaAccounts} nomor WhatsApp.`
        );
      }
      const localAcc: WaAccount = {
        id: `wa-local-${Date.now()}`,
        name: payload.name,
        phone: (payload.phone || "").replace(/[^\d]/g, ""),
        productId: payload.productId,
        status: "disconnected",
        qrDataUrl: null,
        autoReplyEnabled: true,
        lastActiveAt: null,
        lastError: null,
      };
      setAccounts((prev) => [...prev, localAcc]);
    }
    showToast(`Akun WA "${payload.name}" berhasil ditambahkan.`);
  }

  async function handleUpdateAccount(id: string, patch: Partial<WaAccount>) {
    if (workerOnline) {
      const res = await workerApi.updateAccount(workerUrl, id, patch);
      setAccounts((prev) => prev.map((a) => (a.id === id ? res.account : a)));
    } else {
      setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    }
    showToast("Perubahan akun WA berhasil disimpan.");
  }

  async function handleDeleteAccount(id: string) {
    if (workerOnline) {
      await workerApi.deleteAccount(workerUrl, id);
    }
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    showToast("Akun WA berhasil dihapus.");
  }

  async function handleConnectAccount(id: string): Promise<WaAccount | null> {
    if (!workerOnline) return null;
    const res = await workerApi.connectAccount(workerUrl, id);
    setAccounts((prev) => prev.map((a) => (a.id === id ? res.account : a)));
    return res.account;
  }

  async function handleDisconnectAccount(id: string) {
    if (workerOnline) {
      const res = await workerApi.disconnectAccount(workerUrl, id);
      setAccounts((prev) => prev.map((a) => (a.id === id ? res.account : a)));
    } else {
      setAccounts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: "disconnected", qrDataUrl: null } : a))
      );
    }
    showToast("Koneksi akun WA diputuskan.");
  }

  async function handleRefreshAccounts() {
    if (!workerOnline) return;
    const res = await workerApi.getAccounts(workerUrl);
    setAccounts(res.accounts || []);
  }

  async function handleCreateProduct(payload: {
    name: string;
    description: string;
    systemPrompt: string;
    productReference: string;
  }): Promise<ProductProfile | null> {
    if (workerOnline) {
      const res = await workerApi.createProduct(workerUrl, payload);
      setProducts((prev) => [...prev, res.product]);
      showToast(`Produk "${res.product.name}" berhasil ditambahkan.`);
      return res.product;
    }
    if (products.length >= subscription.maxProducts) {
      throw new Error(
        subscription.maxProducts === 2
          ? "Batas paket tercapai: maksimal 2 produk/brand fokus per langganan."
          : `Batas paket tercapai: maksimal ${subscription.maxProducts} produk/brand fokus per langganan.`
      );
    }
    const localProd: ProductProfile = {
      id: payload.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString().slice(-3),
      name: payload.name,
      description: payload.description,
      systemPrompt: payload.systemPrompt,
      productReference: payload.productReference,
      autoReplies: [],
      updatedAt: new Date().toISOString(),
    };
    setProducts((prev) => [...prev, localProd]);
    showToast(`Produk "${localProd.name}" berhasil ditambahkan (pratinjau).`);
    return localProd;
  }

  async function handleUpdateProduct(id: string, patch: Partial<ProductProfile>) {
    if (workerOnline) {
      const res = await workerApi.updateProduct(workerUrl, id, patch);
      setProducts((prev) => prev.map((p) => (p.id === id ? res.product : p)));
    } else {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
        )
      );
    }
    showToast("Skrip dan referensi produk berhasil disimpan.");
  }

  async function handleDeleteProduct(id: string) {
    if (workerOnline) {
      await workerApi.deleteProduct(workerUrl, id);
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
    showToast("Produk berhasil dihapus.");
  }

  async function handleAddFaq(
    productId: string,
    payload: { question: string; answer: string; triggerKeywords: string[] }
  ) {
    const keywords =
      payload.triggerKeywords.length > 0
        ? payload.triggerKeywords
        : extractTriggerKeywords(payload.question);

    if (workerOnline) {
      const res = await workerApi.addFaq(workerUrl, productId, {
        ...payload,
        triggerKeywords: keywords,
      });
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId ? { ...p, autoReplies: [res.faq, ...p.autoReplies] } : p
        )
      );
    } else {
      const localFaq: ProductFaq = {
        id: `faq-local-${Date.now()}`,
        question: payload.question,
        answer: payload.answer,
        triggerKeywords: keywords,
        source: "manual",
        enabled: true,
        hitCount: 0,
        updatedAt: new Date().toISOString(),
      };
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId ? { ...p, autoReplies: [localFaq, ...p.autoReplies] } : p
        )
      );
    }
    showToast("FAQ baru berhasil disimpan.");
  }

  async function handleUpdateFaq(
    productId: string,
    faqId: string,
    patch: Partial<ProductFaq>
  ) {
    if (workerOnline) {
      const res = await workerApi.updateFaq(workerUrl, productId, faqId, patch);
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? {
                ...p,
                autoReplies: p.autoReplies.map((f) => (f.id === faqId ? res.faq : f)),
              }
            : p
        )
      );
    } else {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? {
                ...p,
                autoReplies: p.autoReplies.map((f) =>
                  f.id === faqId ? { ...f, ...patch, updatedAt: new Date().toISOString() } : f
                ),
              }
            : p
        )
      );
    }
    showToast("Perubahan FAQ berhasil disimpan.");
  }

  async function handleDeleteFaq(productId: string, faqId: string) {
    if (workerOnline) {
      await workerApi.deleteFaq(workerUrl, productId, faqId);
    }
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? { ...p, autoReplies: p.autoReplies.filter((f) => f.id !== faqId) }
          : p
      )
    );
    showToast("FAQ berhasil dihapus.");
  }

  async function handleCreateCorrection(payload: {
    rule: string;
    quotedContext?: string;
    productId?: string;
  }) {
    if (workerOnline) {
      const res = await workerApi.createCorrection(workerUrl, {
        ...payload,
        source: "manual",
      });
      setCorrections((prev) => [res.correction, ...prev]);
    } else {
      const now = new Date().toISOString();
      const localItem: CorrectionRule = {
        id: `cor-local-${Date.now()}`,
        rule: payload.rule,
        quotedContext: payload.quotedContext || "",
        source: "manual",
        ...(payload.productId ? { productId: payload.productId } : {}),
        createdAt: now,
        updatedAt: now,
      };
      setCorrections((prev) => [localItem, ...prev]);
    }
    showToast("Aturan koreksi owner berhasil disimpan.");
  }

  async function handleUpdateCorrection(id: string, patch: Partial<CorrectionRule>) {
    if (workerOnline) {
      const res = await workerApi.updateCorrection(workerUrl, id, patch);
      setCorrections((prev) => prev.map((c) => (c.id === id ? res.correction : c)));
    } else {
      setCorrections((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c
        )
      );
    }
    showToast("Perubahan aturan koreksi berhasil disimpan.");
  }

  async function handleDeleteCorrection(id: string) {
    if (workerOnline) {
      await workerApi.deleteCorrection(workerUrl, id);
    }
    setCorrections((prev) => prev.filter((c) => c.id !== id));
    showToast("Aturan koreksi berhasil dihapus.");
  }

  async function handleSaveSubscription(patch: Partial<SubscriptionInfo>) {
    if (workerOnline) {
      const res = await workerApi.updateSubscription(workerUrl, patch);
      setSubscription(res.subscription);
    } else {
      setSubscription((prev) => ({ ...prev, ...patch }));
    }
    showToast("Pengaturan paket langganan & kuota berhasil disimpan.");
  }

  async function handleReplyTicket(ticketId: string, answer: string, saveToFaq: boolean) {
    if (workerOnline) {
      const res = await workerApi.replyTicket(workerUrl, ticketId, { answer, saveToFaq });
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? res.ticket : t)));
      if (res.savedFaq) {
        const prodRes = await workerApi.getProducts(workerUrl);
        setProducts(prodRes.products || []);
      }
      const logRes = await workerApi.getLogs(workerUrl);
      setLogs(logRes.logs || []);
    } else {
      const target = tickets.find((t) => t.id === ticketId);
      if (target) {
        const now = new Date().toISOString();
        setTickets((prev) =>
          prev.map((t) =>
            t.id === ticketId
              ? {
                  ...t,
                  status: "answered",
                  ownerAnswer: answer,
                  savedToFaq: saveToFaq,
                  answeredAt: now,
                }
              : t
          )
        );
        if (saveToFaq) {
          const newFaq: ProductFaq = {
            id: `faq-learned-${Date.now()}`,
            question: target.customerQuestion,
            answer,
            triggerKeywords: extractTriggerKeywords(target.customerQuestion),
            source: "learned_wa",
            enabled: true,
            hitCount: 0,
            updatedAt: now,
          };
          setProducts((prev) =>
            prev.map((p) =>
              p.id === target.productId
                ? { ...p, autoReplies: [newFaq, ...p.autoReplies] }
                : p
            )
          );
        }
        setLogs((prev) => [
          {
            id: `log-owner-${Date.now()}`,
            accountId: target.accountId,
            productId: target.productId,
            customerName: target.customerName,
            customerMessage: target.customerQuestion,
            replyMessage: answer,
            source: "owner_reply",
            reason: `Dijawab dari dashboard web (tiket #${target.ticketNumber})`,
            createdAt: now,
          },
          ...prev,
        ]);
      }
    }
    showToast(
      saveToFaq
        ? "Jawaban terkirim & otomatis disimpan ke FAQ produk."
        : "Jawaban terkirim ke pelanggan."
    );
  }

  async function handleDismissTicket(ticketId: string) {
    if (workerOnline) {
      const res = await workerApi.dismissTicket(workerUrl, ticketId);
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? res.ticket : t)));
    } else {
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? { ...t, status: "dismissed", answeredAt: new Date().toISOString() }
            : t
        )
      );
    }
    showToast("Tiket ditandai diabaikan.");
  }

  async function handleClearLogs() {
    if (workerOnline) {
      await workerApi.clearLogs(workerUrl);
    }
    setLogs([]);
    showToast("Riwayat balasan berhasil dibersihkan.");
  }

  async function handleSaveSettings(patch: Partial<CsSettings>) {
    if (workerOnline) {
      const res = await workerApi.saveSettings(workerUrl, patch);
      setSettings(res.settings);
      setHasGeminiKey(Boolean(res.hasGeminiKey));
    } else {
      setSettings((prev) => ({ ...prev, ...patch }));
    }
    showToast("Pengaturan Urus CS berhasil disimpan.");
  }

  async function handleSaveGeminiKey(apiKey: string) {
    if (!workerOnline) {
      showToast("Hubungkan ke Worker lokal terlebih dahulu untuk menyimpan API Key.", "error");
      return;
    }
    const res = await workerApi.saveGeminiKey(workerUrl, apiKey);
    setHasGeminiKey(Boolean(res.hasGeminiKey));
    showToast("Gemini API Key tersimpan aman di server Worker.");
  }

  async function handleDeleteGeminiKey() {
    if (!workerOnline) return;
    const res = await workerApi.deleteGeminiKey(workerUrl);
    setHasGeminiKey(Boolean(res.hasGeminiKey));
    showToast("Gemini API Key telah dihapus dari server Worker.");
  }

  async function handleSaveWorkerUrl(nextUrl: string) {
    const saved = setSavedWorkerUrl(nextUrl);
    setWorkerUrl(saved);
    const online = await loadAllFromWorker(saved);
    showToast(
      online
        ? "Berhasil terhubung ke server Worker Urus CS."
        : "URL disimpan, namun server Worker belum merespons (Mode Pratinjau Lokal).",
      online ? "ok" : "error"
    );
  }

  const pendingCount = tickets.filter((t) => t.status === "pending").length;
  const activeMeta = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-cream-50 text-cocoa-800">
      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-cream-200 bg-white lg:flex">
        <div className="flex items-center gap-3 border-b border-cream-100 px-5 py-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-urus-cs.svg"
            alt="Logo Urus CS"
            className="h-10 w-10 shrink-0 rounded-xl shadow-xs"
          />
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-cocoa-900">
              Urus CS
            </h1>
            <p className="truncate text-xs text-cocoa-600">Multi-WA &amp; AI Gemini</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 px-3 py-4" aria-label="Menu utama Urus CS">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-cocoa-600 text-white shadow-xs"
                    : "text-cocoa-800 hover:bg-cream-100"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === "tickets" && pendingCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      active ? "bg-white/20 text-white" : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-cream-100 p-4 text-xs">
          <div
            className={`flex items-center justify-between rounded-xl px-3 py-2 font-medium ${
              workerOnline
                ? "bg-emerald-50 text-emerald-800"
                : "bg-cream-100 text-cocoa-700"
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              {workerOnline ? (
                <Wifi className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">
                {workerOnline ? "Worker Online" : "Pratinjau Lokal"}
              </span>
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-cream-50 px-3 py-2 text-cocoa-800">
            <span className="flex items-center gap-1.5 truncate">
              <Bot className="h-3.5 w-3.5 shrink-0 text-caramel-600" />
              <span className="truncate">{settings.aiModel}</span>
            </span>
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                settings.aiEnabled ? "bg-emerald-500" : "bg-sand-300"
              }`}
            />
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex min-h-screen flex-col pb-20 lg:pb-0 lg:pl-64">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-cream-200 bg-cream-50/90 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:py-4">
            <div className="flex min-w-0 items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-urus-cs.svg"
                alt="Urus CS"
                className="h-8 w-8 shrink-0 rounded-lg lg:hidden"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-cocoa-900 lg:text-lg">
                  <span className="lg:hidden">Urus CS · </span>
                  {activeMeta.label}
                </p>
                <p className="hidden text-xs text-cocoa-600 sm:block">
                  Asisten Customer Service Multi-WhatsApp &amp; AI Gemini
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  workerOnline
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-cream-200 text-cocoa-800"
                }`}
              >
                {workerOnline ? (
                  <Wifi className="h-3 w-3" />
                ) : (
                  <WifiOff className="h-3 w-3" />
                )}
                <span className="hidden sm:inline">
                  {workerOnline ? "Worker Online" : "Mode Pratinjau Lokal · Worker Offline"}
                </span>
                <span className="sm:hidden">{workerOnline ? "Online" : "Pratinjau"}</span>
              </span>

              <button
                type="button"
                onClick={() => void loadAllFromWorker(workerUrl)}
                aria-label="Muat ulang data"
                className="rounded-xl border border-cream-200 bg-white p-2 text-cocoa-800 transition hover:bg-cream-100"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
        </header>

        {/* Preview Banner when offline */}
        {!workerOnline && !loading && (
          <div className="border-b border-sand-300/60 bg-cream-100 px-4 py-2 text-center text-xs text-cocoa-800 sm:px-6">
            <strong>Mode Pratinjau Lokal · Worker Offline</strong> — Menampilkan paket{" "}
            {subscription.planName} (1 WA · 2 Brand Fokus) dengan Simulator 2 Mode interaktif.
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="pointer-events-none fixed right-4 bottom-20 z-40 max-w-sm lg:bottom-6">
            <div
              className={`rounded-xl px-4 py-3 text-xs font-semibold shadow-lg ${
                toast.tone === "error"
                  ? "bg-red-700 text-white"
                  : "bg-cocoa-900 text-cream-50"
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}

        {/* Active Page Section */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 lg:py-6">
          {activeTab === "overview" && (
            <OverviewSection
              subscription={subscription}
              accounts={accounts}
              products={products}
              corrections={corrections}
              tickets={tickets}
              settings={settings}
              workerOnline={workerOnline}
              hasGeminiKey={hasGeminiKey}
              onSimulate={handleSimulate}
              onNavigateTickets={() => setActiveTab("tickets")}
              onNavigateSimulator={() => setActiveTab("simulator")}
            />
          )}

          {activeTab === "simulator" && (
            <SimulatorSection
              subscription={subscription}
              accounts={accounts}
              products={products}
              corrections={corrections}
              settings={settings}
              workerOnline={workerOnline}
              onSimulateCustomer={handleSimulate}
              onRunOwnerCommand={handleRunOwnerCommand}
              onNavigateProducts={() => setActiveTab("products")}
            />
          )}

          {activeTab === "accounts" && (
            <AccountsSection
              subscription={subscription}
              accounts={accounts}
              products={products}
              workerOnline={workerOnline}
              requestConfirm={requestConfirm}
              onCreateAccount={handleCreateAccount}
              onUpdateAccount={handleUpdateAccount}
              onDeleteAccount={handleDeleteAccount}
              onConnectAccount={handleConnectAccount}
              onDisconnectAccount={handleDisconnectAccount}
              onRefreshAccounts={handleRefreshAccounts}
            />
          )}

          {activeTab === "products" && (
            <ProductsSection
              subscription={subscription}
              accountCount={accounts.length}
              products={products}
              corrections={corrections}
              selfChatReferences={selfChatReferences}
              workerOnline={workerOnline}
              requestConfirm={requestConfirm}
              onCreateProduct={handleCreateProduct}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
              onAddFaq={handleAddFaq}
              onUpdateFaq={handleUpdateFaq}
              onDeleteFaq={handleDeleteFaq}
              onCreateCorrection={handleCreateCorrection}
              onUpdateCorrection={handleUpdateCorrection}
              onDeleteCorrection={handleDeleteCorrection}
            />
          )}

          {activeTab === "tickets" && (
            <TicketsLogsSection
              tickets={tickets}
              logs={logs}
              products={products}
              requestConfirm={requestConfirm}
              onReplyTicket={handleReplyTicket}
              onDismissTicket={handleDismissTicket}
              onClearLogs={handleClearLogs}
            />
          )}

          {activeTab === "settings" && (
            <SettingsSection
              subscription={subscription}
              accountCount={accounts.length}
              productCount={products.length}
              settings={settings}
              selfChatReferences={selfChatReferences}
              hasGeminiKey={hasGeminiKey}
              workerUrl={workerUrl}
              workerOnline={workerOnline}
              requestConfirm={requestConfirm}
              onSaveSettings={handleSaveSettings}
              onSaveSubscription={handleSaveSubscription}
              onSaveGeminiKey={handleSaveGeminiKey}
              onDeleteGeminiKey={handleDeleteGeminiKey}
              onSaveWorkerUrl={handleSaveWorkerUrl}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (6 compact tabs, zero horizontal overflow on 360px & 390px) */}
      <nav
        aria-label="Navigasi bawah Urus CS"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-cream-200 bg-white/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-6">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-medium transition ${
                  active ? "text-cocoa-900" : "text-cocoa-600"
                }`}
              >
                <span
                  className={`flex h-6 w-9 items-center justify-center rounded-full transition ${
                    active ? "bg-cream-200 text-cocoa-900" : ""
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="max-w-full truncate px-0.5">{item.shortLabel}</span>
                {item.id === "tickets" && pendingCount > 0 && (
                  <span className="absolute top-1 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 text-[9px] font-bold text-white">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mandatory ConfirmModal across entire app */}
      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ""}
        message={confirmState?.message || ""}
        confirmLabel={confirmState?.confirmLabel}
        cancelLabel={confirmState?.cancelLabel}
        variant={confirmState?.variant || "primary"}
        busy={confirmBusy}
        onConfirm={handleConfirmExecute}
        onCancel={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
      />
    </div>
  );
}
