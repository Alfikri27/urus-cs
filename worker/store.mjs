import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_STORE_PATH = path.resolve(__dirname, "data", "store.json");
const MCP_WA_ROOT = "C:\\kerja\\mcp-whatsapp";

export function getCurrentQuotaPeriod(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export const DEFAULT_SUBSCRIPTION = {
  tenantId: "tenant-utama",
  planName: "Paket Komersial UMKM",
  licenseStatus: "active",
  licenseKey: "URUSCS-UMKM-2026",
  maxWaAccounts: 1,
  maxProducts: 2,
  monthlyAiQuota: 3000,
  monthlyAiUsed: 0,
  quotaPeriod: getCurrentQuotaPeriod(),
};

export const DEFAULT_SETTINGS = {
  ownerWaNumber: "",
  allowNoteToSelfCommands: true,
  autoReplyPaused: false,
  aiEnabled: true,
  aiModel: "gemini-3.5-flash-lite",
  waitingMessage: "Sebentar ya kak, saya konfirmasi dulu ke tim kami ya.",
  sendWaitingMessage: true,
  autoLearnFromOwnerReply: true,
};

function nowIso() {
  return new Date().toISOString();
}

export function makeId(prefix = "id") {
  return `${prefix}-${crypto.randomBytes(4).toString("hex")}`;
}

export function slugify(text, fallback = "produk") {
  const slug = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || `${fallback}-${crypto.randomBytes(2).toString("hex")}`;
}

function humanizeFaqId(id, keywords = []) {
  if (id && typeof id === "string") {
    const cleaned = id
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned) {
      const title = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
      return `Pertanyaan seputar ${title}`;
    }
  }
  if (Array.isArray(keywords) && keywords.length > 0) {
    const sample = String(keywords[0]).trim();
    return sample.charAt(0).toUpperCase() + sample.slice(1) + "?";
  }
  return "Pertanyaan umum pelanggan";
}

function readJsonReadOnly(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function readTextReadOnly(filePath, maxChars = 12000) {
  try {
    if (!fs.existsSync(filePath)) return "";
    const text = fs.readFileSync(filePath, "utf8").trim();
    return text.length > maxChars ? text.slice(0, maxChars) : text;
  } catch {
    return "";
  }
}

function convertMcpFaqs(rawFaqs, maxItems = 20) {
  if (!Array.isArray(rawFaqs)) return [];
  const ts = nowIso();
  return rawFaqs
    .filter((item) => item && item.enabled !== false)
    .filter((item) => {
      const ans =
        typeof item.reply === "string" && item.reply.trim()
          ? item.reply.trim()
          : Array.isArray(item.replies) && item.replies[0]
          ? String(item.replies[0]).trim()
          : "";
      return Boolean(ans);
    })
    .slice(0, maxItems)
    .map((item, idx) => {
      const answer =
        typeof item.reply === "string" && item.reply.trim()
          ? item.reply.trim()
          : String(item.replies[0]).trim();
      const keywords = Array.isArray(item.keywords)
        ? item.keywords
            .map((k) => String(k || "").trim())
            .filter(Boolean)
            .slice(0, 24)
        : [];
      const excludeKeywords = Array.isArray(item.excludeKeywords)
        ? item.excludeKeywords.map((k) => String(k || "").trim()).filter(Boolean)
        : [];
      return {
        id: item.id ? String(item.id) : `faq-${idx + 1}`,
        triggerKeywords: keywords,
        excludeKeywords,
        question: item.question
          ? String(item.question).trim()
          : humanizeFaqId(item.id, keywords),
        answer,
        source: "manual",
        enabled: true,
        hitCount: 0,
        updatedAt: ts,
      };
    });
}

function getFallbackUrusAbsenkuFaqs(ts) {
  return [
    {
      id: "harga-urus-absenku",
      triggerKeywords: ["harga", "berapa", "biaya", "bayar", "langganan", "bulanan"],
      question: "Berapa harga aplikasi Urus Absenku?",
      answer:
        "Urus Absenku cukup sekali bayar tanpa biaya langganan bulanan ya Kak. Sudah termasuk fitur absen wajah, anti titip absen, rekap otomatis, dan pendampingan setup via WhatsApp.",
      source: "manual",
      enabled: true,
      hitCount: 0,
      updatedAt: ts,
    },
    {
      id: "demo-urus-absenku",
      triggerKeywords: ["demo", "coba", "tes", "lihat aplikasi", "trial"],
      question: "Apakah bisa coba demo Urus Absenku dulu?",
      answer:
        "Bisa banget Kak! Silakan coba dulu demo Urus Absenku agar Kakak bisa lihat langsung kecepatan scan wajah dan laporan rekap absensinya. Mau kami kirimkan link demonya sekarang?",
      source: "manual",
      enabled: true,
      hitCount: 0,
      updatedAt: ts,
    },
    {
      id: "minta-lisensi-sudah-order",
      triggerKeywords: ["sudah order", "sudah bayar", "sudah transfer", "minta lisensi", "kode lisensi"],
      question: "Sudah bayar dan menanyakan kode lisensi",
      answer:
        "Terima kasih sudah order Kak! Kode lisensi dikirim otomatis dalam 1-2 menit setelah pembayaran. Boleh kirimkan ID pembelian Kakak di sini agar langsung kami cek?",
      source: "manual",
      enabled: true,
      hitCount: 0,
      updatedAt: ts,
    },
  ];
}

function getFallbackAbsensiSidiqFaqs(ts) {
  return [
    {
      id: "pulang-terkunci-istirahat",
      triggerKeywords: ["tombol pulang", "pulang terkunci", "lupa istirahat", "tidak bisa pulang"],
      question: "Kenapa tombol absen pulang terkunci?",
      answer:
        "Untuk absen Pulang, urutannya wajib: Masuk -> Mulai Istirahat -> Selesai Istirahat -> Pulang. Tekan dulu Mulai Istirahat dan Selesai Istirahat, setelah itu tombol Pulang akan terbuka.",
      source: "manual",
      enabled: true,
      hitCount: 0,
      updatedAt: ts,
    },
    {
      id: "wajah-tidak-terbaca",
      triggerKeywords: ["wajah tidak terbaca", "gagal scan", "scan wajah", "kamera buram"],
      question: "Wajah tidak terbaca saat scan login",
      answer:
        "Pastikan izin kamera aktif, cahaya cukup dari depan, dan hanya ada 1 wajah dalam bingkai oval. Jika muncul wajah belum terdaftar, login dulu dengan email & kata sandi lalu daftarkan wajah di menu Profil.",
      source: "manual",
      enabled: true,
      hitCount: 0,
      updatedAt: ts,
    },
    {
      id: "izin-sakit-cuti",
      triggerKeywords: ["izin", "sakit", "cuti", "pengajuan"],
      question: "Bagaimana cara mengajukan izin, sakit, atau cuti?",
      answer:
        "Kakak bisa buka menu Pengajuan Izin/Sakit/Cuti di dalam aplikasi Absensi Sidiq, pilih tanggal dan alasan, lalu lampirkan surat pendukung bila diperlukan sebelum menekan Kirim.",
      source: "manual",
      enabled: true,
      hitCount: 0,
      updatedAt: ts,
    },
  ];
}

function buildSabakSentralProduct(ts) {
  return {
    id: "sabak-sentral-land",
    name: "Sabak Sentral Land",
    description: "CS resmi informasi kavling, lokasi, harga, dan jadwal survei Sabak Sentral Land.",
    systemPrompt:
      "Kamu adalah CS ramah dan profesional untuk Sabak Sentral Land. Jawab pertanyaan pelanggan soal lokasi, skema pembayaran, legalitas, dan jadwal survei dengan sopan dan jelas dalam Bahasa Indonesia. Jika ada informasi spesifik harga terbaru atau ketersediaan blok yang tidak tertulis di referensi, jangan mengarang—set confident ke false agar dieskalasi ke tim.",
    productReference:
      "Sabak Sentral Land adalah proyek properti kavling & hunian strategis di kawasan Sabak Sentral. Tersedia layanan survei lokasi terjadwal bersama tim marketing, skema pembayaran tunai maupun bertahap, serta pendampingan legalitas dokumen hingga serah terima.",
    autoReplies: [
      {
        id: "ssl-lokasi",
        triggerKeywords: ["lokasi", "alamat", "dimana", "di mana", "maps", "patokan"],
        question: "Di mana lokasi Sabak Sentral Land?",
        answer:
          "Sabak Sentral Land berlokasi di kawasan strategis Sabak Sentral dengan akses mudah ke jalan utama dan fasilitas umum. Mau kami kirimkan titik lokasi Google Maps serta jadwal survei bareng tim kami Kak?",
        source: "manual",
        enabled: true,
        hitCount: 0,
        updatedAt: ts,
      },
      {
        id: "ssl-survei",
        triggerKeywords: ["survei", "survey", "cek lokasi", "kunjungan", "lihat lokasi"],
        question: "Bagaimana cara jadwalkan survei lokasi?",
        answer:
          "Bisa banget Kak! Survei lokasi Sabak Sentral Land tersedia setiap hari dengan pendampingan tim marketing kami. Kakak rencananya nyaman survei hari apa dan jam berapa?",
        source: "manual",
        enabled: true,
        hitCount: 0,
        updatedAt: ts,
      },
      {
        id: "ssl-pembayaran",
        triggerKeywords: ["cicilan", "kredit", "angsuran", "dp", "cara bayar", "skema bayar"],
        question: "Apakah tersedia skema pembayaran bertahap atau cicilan?",
        answer:
          "Tersedia pilihan pembayaran tunai keras, tunai bertahap, dan skema cicilan yang fleksibel sesuai ketentuan proyek Sabak Sentral Land. Boleh infokan tipe/ukuran kavling yang diminati agar kami kirimkan simulasi rinciannya Kak?",
        source: "manual",
        enabled: true,
        hitCount: 0,
        updatedAt: ts,
      },
    ],
    updatedAt: ts,
  };
}

export function buildInitialSeed(options = {}) {
  const ts = nowIso();
  const useMcpSeed = options.readMcpSeed !== false;

  const urusAbsenkuRawFaqs = useMcpSeed
    ? readJsonReadOnly(path.join(MCP_WA_ROOT, "faq.json"))
    : null;
  const urusAbsenkuKnowledge = useMcpSeed
    ? readTextReadOnly(path.join(MCP_WA_ROOT, "knowledge-urusabsenku.md"))
    : "";
  const urusAbsenkuFaqs =
    convertMcpFaqs(urusAbsenkuRawFaqs, 20).length > 0
      ? convertMcpFaqs(urusAbsenkuRawFaqs, 20)
      : getFallbackUrusAbsenkuFaqs(ts);

  const absensiSidiqRawFaqs = useMcpSeed
    ? readJsonReadOnly(path.join(MCP_WA_ROOT, "cs-profiles", "absensi-sidiq", "faq.json"))
    : null;
  const absensiSidiqKnowledge = useMcpSeed
    ? readTextReadOnly(
        path.join(MCP_WA_ROOT, "cs-profiles", "absensi-sidiq", "knowledge-absensi-sidiq.md")
      )
    : "";
  const absensiSidiqFaqs =
    convertMcpFaqs(absensiSidiqRawFaqs, 20).length > 0
      ? convertMcpFaqs(absensiSidiqRawFaqs, 20)
      : getFallbackAbsensiSidiqFaqs(ts);

  const products = [
    {
      id: "urus-absenku",
      name: "Urus Absenku · Landing Page",
      description: "CS penjualan, demo, lisensi, dan pertanyaan umum calon pembeli Urus Absenku.",
      systemPrompt:
        "Kamu adalah CS ramah untuk Urus Absenku. Jawab singkat, sopan, hangat (sapaan 'Kak'), dan akurat berdasarkan referensi produk. Jangan pernah mengarang harga promo, janji fitur custom, atau status pembayaran. Jika tidak yakin atau butuh cek transaksi manual, set confident ke false.",
      productReference:
        urusAbsenkuKnowledge ||
        "Urus Absenku adalah aplikasi absensi wajah untuk UMKM, toko, kantor, dan tim lapangan. Cukup sekali bayar tanpa biaya langganan bulanan, ringan di HP Android standar, anti titip absen, dan dilengkapi rekap otomatis.",
      autoReplies: urusAbsenkuFaqs,
      updatedAt: ts,
    },
    {
      id: "absensi-sidiq",
      name: "Absensi Sidiq · Aplikasi",
      description: "Bantuan teknis pengguna aplikasi Absensi Sidiq (scan wajah, istirahat, GPS, izin).",
      systemPrompt:
        "Kamu adalah tim support teknis aplikasi Absensi Sidiq. Berikan langkah panduan yang jelas, urut, dan ramah dalam Bahasa Indonesia. Jika menyangkut koreksi data absensi admin atau bug spesifik akun tertentu, set confident ke false agar dieskalasi ke owner.",
      productReference:
        absensiSidiqKnowledge ||
        "Absensi Sidiq adalah aplikasi absensi pegawai dengan verifikasi scan wajah saat login, alur harian Masuk -> Mulai Istirahat -> Selesai Istirahat -> Pulang, validasi GPS, riwayat kehadiran, dan pengajuan izin/sakit/cuti.",
      autoReplies: absensiSidiqFaqs,
      updatedAt: ts,
    },
  ];

  const accounts = [
    {
      id: "wa-urus-absenku",
      name: "CS Utama UMKM",
      phone: "",
      productId: "urus-absenku",
      status: "disconnected",
      qrDataUrl: null,
      autoReplyEnabled: true,
      lastActiveAt: null,
      lastError: null,
    },
  ];

  return {
    subscription: {
      ...DEFAULT_SUBSCRIPTION,
      quotaPeriod: getCurrentQuotaPeriod(),
    },
    accounts,
    products,
    corrections: [],
    selfChatReferences: [],
    processedSelfChatIds: [],
    settings: { ...DEFAULT_SETTINGS },
    tickets: [],
    logs: [],
  };
}

export function createStore(options = {}) {
  const storePath = options.storePath
    ? path.resolve(options.storePath)
    : process.env.URUS_CS_STORE_PATH
    ? path.resolve(process.env.URUS_CS_STORE_PATH)
    : DEFAULT_STORE_PATH;

  function ensureLoaded() {
    if (fs.existsSync(storePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(storePath, "utf8"));
        return normalizeStore(parsed);
      } catch {
        // Fallback to fresh seed if corrupted
      }
    }
    const seeded = buildInitialSeed({ readMcpSeed: options.readMcpSeed });
    persist(seeded);
    return seeded;
  }

  function normalizeSubscription(rawSub) {
    const currentPeriod = getCurrentQuotaPeriod();
    const merged = {
      ...DEFAULT_SUBSCRIPTION,
      quotaPeriod: currentPeriod,
      ...(rawSub && typeof rawSub === "object" ? rawSub : {}),
    };
    const validStatus = ["active", "paused", "expired"].includes(merged.licenseStatus)
      ? merged.licenseStatus
      : "active";
    const quotaPeriod =
      typeof merged.quotaPeriod === "string" && /^\d{4}-\d{2}$/.test(merged.quotaPeriod)
        ? merged.quotaPeriod
        : currentPeriod;
    const isNewMonth = quotaPeriod !== currentPeriod;
    return {
      tenantId: String(merged.tenantId || "tenant-utama").trim() || "tenant-utama",
      planName: String(merged.planName || DEFAULT_SUBSCRIPTION.planName).trim() || DEFAULT_SUBSCRIPTION.planName,
      licenseStatus: validStatus,
      licenseKey: String(merged.licenseKey || DEFAULT_SUBSCRIPTION.licenseKey).trim() || DEFAULT_SUBSCRIPTION.licenseKey,
      maxWaAccounts: Math.max(1, Number(merged.maxWaAccounts) || 1),
      maxProducts: Math.max(1, Number(merged.maxProducts) || 2),
      monthlyAiQuota: Math.max(0, Number(merged.monthlyAiQuota ?? 3000)),
      monthlyAiUsed: isNewMonth ? 0 : Math.max(0, Number(merged.monthlyAiUsed) || 0),
      quotaPeriod: isNewMonth ? currentPeriod : quotaPeriod,
    };
  }

  function normalizeStore(raw) {
    const data = raw && typeof raw === "object" ? raw : {};
    return {
      subscription: normalizeSubscription(data.subscription),
      accounts: Array.isArray(data.accounts) ? data.accounts : [],
      products: Array.isArray(data.products) ? data.products : [],
      corrections: Array.isArray(data.corrections) ? data.corrections : [],
      selfChatReferences: Array.isArray(data.selfChatReferences)
        ? data.selfChatReferences.slice(0, 200)
        : [],
      processedSelfChatIds: Array.isArray(data.processedSelfChatIds)
        ? data.processedSelfChatIds.filter((id) => typeof id === "string" && id.trim()).slice(-300)
        : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(data.settings && typeof data.settings === "object" ? data.settings : {}),
      },
      tickets: Array.isArray(data.tickets) ? data.tickets : [],
      logs: Array.isArray(data.logs) ? data.logs : [],
    };
  }

  function persist(state) {
    const dir = path.dirname(storePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(storePath, JSON.stringify(state, null, 2), "utf8");
  }

  let state = ensureLoaded();

  function save() {
    persist(state);
    return state;
  }

  function getState() {
    return state;
  }

  function ensureQuotaPeriodCurrent(nowDate = new Date()) {
    const currentPeriod = getCurrentQuotaPeriod(nowDate);
    if (state.subscription.quotaPeriod !== currentPeriod) {
      state.subscription.quotaPeriod = currentPeriod;
      state.subscription.monthlyAiUsed = 0;
      save();
    }
    return state.subscription;
  }

  function getSubscription(nowDate) {
    ensureQuotaPeriodCurrent(nowDate);
    return { ...state.subscription };
  }

  function updateSubscription(patch = {}) {
    if (patch.tenantId !== undefined) {
      const cleaned = String(patch.tenantId).trim().replace(/[^a-zA-Z0-9_-]+/g, "-");
      if (cleaned) state.subscription.tenantId = cleaned;
    }
    if (patch.planName !== undefined) {
      const name = String(patch.planName).trim();
      if (name) state.subscription.planName = name;
    }
    if (patch.licenseStatus !== undefined) {
      if (!["active", "paused", "expired"].includes(patch.licenseStatus)) {
        throw new Error("Status lisensi harus active, paused, atau expired.");
      }
      state.subscription.licenseStatus = patch.licenseStatus;
    }
    if (patch.licenseKey !== undefined) {
      const key = String(patch.licenseKey).trim();
      if (key) state.subscription.licenseKey = key;
    }
    if (patch.maxWaAccounts !== undefined) {
      const val = Number(patch.maxWaAccounts);
      if (!Number.isFinite(val) || val < 1) {
        throw new Error("Batas maksimal nomor WA minimal 1.");
      }
      state.subscription.maxWaAccounts = Math.floor(val);
    }
    if (patch.maxProducts !== undefined) {
      const val = Number(patch.maxProducts);
      if (!Number.isFinite(val) || val < 1) {
        throw new Error("Batas maksimal produk/brand minimal 1.");
      }
      state.subscription.maxProducts = Math.floor(val);
    }
    if (patch.monthlyAiQuota !== undefined) {
      const val = Number(patch.monthlyAiQuota);
      if (!Number.isFinite(val) || val < 0) {
        throw new Error("Kuota AI bulanan tidak valid.");
      }
      state.subscription.monthlyAiQuota = Math.floor(val);
    }
    if (patch.monthlyAiUsed !== undefined) {
      const val = Number(patch.monthlyAiUsed);
      if (!Number.isFinite(val) || val < 0) {
        throw new Error("Pemakaian AI bulanan tidak valid.");
      }
      state.subscription.monthlyAiUsed = Math.floor(val);
    }
    if (patch.quotaPeriod !== undefined && /^\d{4}-\d{2}$/.test(String(patch.quotaPeriod))) {
      state.subscription.quotaPeriod = String(patch.quotaPeriod);
    }
    save();
    return { ...state.subscription };
  }

  function incrementAiUsage(amount = 1, nowDate = new Date()) {
    ensureQuotaPeriodCurrent(nowDate);
    state.subscription.monthlyAiUsed += Math.max(0, Number(amount) || 0);
    save();
    return { ...state.subscription };
  }

  function getSummary(hasGeminiKeyFlag = false) {
    ensureQuotaPeriodCurrent();
    const totalFaqs = state.products.reduce(
      (sum, p) => sum + (Array.isArray(p.autoReplies) ? p.autoReplies.length : 0),
      0
    );
    const learnedFaqs = state.products.reduce(
      (sum, p) =>
        sum +
        (Array.isArray(p.autoReplies)
          ? p.autoReplies.filter((f) => f.source === "learned_wa").length
          : 0),
      0
    );
    const connectedAccounts = state.accounts.filter((a) => a.status === "connected").length;
    const pendingTickets = state.tickets.filter((t) => t.status === "pending").length;
    const templateHits = state.logs.filter((l) => l.source === "template_local").length;
    const aiHits = state.logs.filter((l) => l.source === "gemini_ai").length;
    return {
      subscription: { ...state.subscription },
      connectedAccounts,
      totalAccounts: state.accounts.length,
      totalProducts: state.products.length,
      totalCorrections: state.corrections.length,
      totalFaqs,
      learnedFaqs,
      pendingTickets,
      totalTickets: state.tickets.length,
      totalLogs: state.logs.length,
      templateHits,
      aiHits,
      aiEnabled: Boolean(state.settings.aiEnabled),
      aiModel: state.settings.aiModel,
      autoReplyPaused: Boolean(state.settings.autoReplyPaused),
      hasGeminiKey: Boolean(hasGeminiKeyFlag),
      ownerWaNumberConfigured: Boolean(state.settings.ownerWaNumber),
    };
  }

  // Accounts CRUD
  function listAccounts() {
    return state.accounts;
  }

  function getAccount(id) {
    return state.accounts.find((a) => a.id === id) || null;
  }

  function createAccount(input = {}) {
    const maxWa = Number(state.subscription.maxWaAccounts) || 1;
    if (state.accounts.length >= maxWa) {
      throw new Error(
        maxWa === 1
          ? "Batas paket tercapai: 1 akun langganan maksimal 1 nomor WhatsApp."
          : `Batas paket tercapai: 1 akun langganan maksimal ${maxWa} nomor WhatsApp.`
      );
    }
    const name = String(input.name || "").trim();
    if (!name) throw new Error("Nama akun WA wajib diisi.");
    const defaultProductId = state.products[0]?.id || "";
    const account = {
      id: input.id ? slugify(input.id, "wa") : makeId("wa"),
      name,
      phone: String(input.phone || "").replace(/[^\d]/g, ""),
      productId: String(input.productId || defaultProductId),
      status: "disconnected",
      qrDataUrl: null,
      autoReplyEnabled: input.autoReplyEnabled !== false,
      lastActiveAt: null,
      lastError: null,
    };
    state.accounts.push(account);
    save();
    return account;
  }

  function updateAccount(id, patch = {}) {
    const account = getAccount(id);
    if (!account) return null;
    if (patch.name !== undefined) account.name = String(patch.name).trim() || account.name;
    if (patch.phone !== undefined) account.phone = String(patch.phone).replace(/[^\d]/g, "");
    if (patch.productId !== undefined) account.productId = String(patch.productId);
    if (patch.autoReplyEnabled !== undefined) account.autoReplyEnabled = Boolean(patch.autoReplyEnabled);
    if (patch.status !== undefined) account.status = patch.status;
    if (patch.qrDataUrl !== undefined) account.qrDataUrl = patch.qrDataUrl;
    if (patch.lastActiveAt !== undefined) account.lastActiveAt = patch.lastActiveAt;
    if (patch.lastError !== undefined) account.lastError = patch.lastError;
    save();
    return account;
  }

  function deleteAccount(id) {
    const idx = state.accounts.findIndex((a) => a.id === id);
    if (idx === -1) return false;
    state.accounts.splice(idx, 1);
    save();
    return true;
  }

  // Products CRUD
  function listProducts() {
    return state.products;
  }

  function getProduct(id) {
    return state.products.find((p) => p.id === id) || null;
  }

  function findProductByNameOrId(query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return null;
    const exact = state.products.find(
      (p) => p.id.toLowerCase() === q || p.name.toLowerCase() === q
    );
    if (exact) return exact;
    return (
      state.products.find(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          q.includes(p.id.toLowerCase())
      ) || null
    );
  }

  function createProduct(input = {}) {
    const maxProd = Number(state.subscription.maxProducts) || 2;
    if (state.products.length >= maxProd) {
      throw new Error(
        maxProd === 2
          ? "Batas paket tercapai: maksimal 2 produk/brand fokus per langganan."
          : `Batas paket tercapai: maksimal ${maxProd} produk/brand fokus per langganan.`
      );
    }
    const name = String(input.name || "").trim();
    if (!name) throw new Error("Nama produk wajib diisi.");
    let id = input.id ? slugify(input.id) : slugify(name);
    if (getProduct(id)) {
      id = `${id}-${crypto.randomBytes(2).toString("hex")}`;
    }
    const product = {
      id,
      name,
      description: String(input.description || "").trim(),
      systemPrompt:
        String(input.systemPrompt || "").trim() ||
        `Kamu adalah CS ramah untuk ${name}. Jawab pertanyaan pelanggan secara singkat, sopan, dan akurat sesuai referensi produk. Jika tidak yakin, set confident ke false.`,
      productReference: String(input.productReference || "").trim(),
      autoReplies: Array.isArray(input.autoReplies) ? input.autoReplies : [],
      updatedAt: nowIso(),
    };
    state.products.push(product);
    save();
    return product;
  }

  function updateProduct(id, patch = {}) {
    const product = getProduct(id);
    if (!product) return null;
    if (patch.name !== undefined) product.name = String(patch.name).trim() || product.name;
    if (patch.description !== undefined) product.description = String(patch.description).trim();
    if (patch.systemPrompt !== undefined) product.systemPrompt = String(patch.systemPrompt).trim();
    if (patch.productReference !== undefined) {
      product.productReference = String(patch.productReference).trim();
    }
    product.updatedAt = nowIso();
    save();
    return product;
  }

  function deleteProduct(id) {
    const idx = state.products.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    state.products.splice(idx, 1);
    save();
    return true;
  }

  // FAQs CRUD
  function addFaq(productId, input = {}) {
    const product = getProduct(productId);
    if (!product) return null;
    const question = String(input.question || "").trim();
    const answer = String(input.answer || "").trim();
    if (!question || !answer) {
      throw new Error("Pertanyaan dan jawaban FAQ wajib diisi.");
    }
    const triggerKeywords = Array.isArray(input.triggerKeywords)
      ? input.triggerKeywords.map((k) => String(k || "").trim()).filter(Boolean)
      : String(input.triggerKeywords || "")
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean);

    const faq = {
      id: input.id ? slugify(input.id, "faq") : makeId("faq"),
      triggerKeywords,
      question,
      answer,
      source: input.source === "learned_wa" ? "learned_wa" : "manual",
      enabled: input.enabled !== false,
      hitCount: Number(input.hitCount) || 0,
      updatedAt: nowIso(),
    };
    product.autoReplies.unshift(faq);
    product.updatedAt = nowIso();
    save();
    return faq;
  }

  function updateFaq(productId, faqId, patch = {}) {
    const product = getProduct(productId);
    if (!product) return null;
    const faq = product.autoReplies.find((f) => f.id === faqId);
    if (!faq) return null;
    if (patch.question !== undefined) faq.question = String(patch.question).trim() || faq.question;
    if (patch.answer !== undefined) faq.answer = String(patch.answer).trim() || faq.answer;
    if (patch.triggerKeywords !== undefined) {
      faq.triggerKeywords = Array.isArray(patch.triggerKeywords)
        ? patch.triggerKeywords.map((k) => String(k || "").trim()).filter(Boolean)
        : String(patch.triggerKeywords || "")
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean);
    }
    if (patch.enabled !== undefined) faq.enabled = Boolean(patch.enabled);
    if (patch.source === "manual" || patch.source === "learned_wa") faq.source = patch.source;
    if (patch.hitCount !== undefined) faq.hitCount = Number(patch.hitCount) || 0;
    faq.updatedAt = nowIso();
    product.updatedAt = nowIso();
    save();
    return faq;
  }

  function incrementFaqHit(productId, faqId) {
    const product = getProduct(productId);
    if (!product) return null;
    const faq = product.autoReplies.find((f) => f.id === faqId);
    if (!faq) return null;
    faq.hitCount = (Number(faq.hitCount) || 0) + 1;
    save();
    return faq;
  }

  function deleteFaq(productId, faqId) {
    const product = getProduct(productId);
    if (!product) return false;
    const idx = product.autoReplies.findIndex((f) => f.id === faqId);
    if (idx === -1) return false;
    product.autoReplies.splice(idx, 1);
    product.updatedAt = nowIso();
    save();
    return true;
  }

  // Correction Rules CRUD (Highest priority for Gemini AI)
  function listCorrections() {
    return state.corrections;
  }

  function getCorrection(id) {
    return state.corrections.find((c) => c.id === id) || null;
  }

  function addCorrection(input = {}) {
    const rule = String(input.rule || "").trim();
    if (!rule) throw new Error("Isi aturan koreksi wajib diisi.");
    const ts = nowIso();
    const item = {
      id: input.id ? slugify(input.id, "cor") : makeId("cor"),
      rule,
      quotedContext: String(input.quotedContext || "").trim(),
      source: input.source === "owner_wa" ? "owner_wa" : "manual",
      ...(input.productId ? { productId: String(input.productId) } : {}),
      createdAt: ts,
      updatedAt: ts,
    };
    state.corrections.unshift(item);
    if (state.corrections.length > 200) state.corrections.length = 200;
    save();
    return item;
  }

  function updateCorrection(id, patch = {}) {
    const item = getCorrection(id);
    if (!item) return null;
    if (patch.rule !== undefined) {
      const rule = String(patch.rule).trim();
      if (rule) item.rule = rule;
    }
    if (patch.quotedContext !== undefined) {
      item.quotedContext = String(patch.quotedContext).trim();
    }
    if (patch.productId !== undefined) {
      if (patch.productId) item.productId = String(patch.productId);
      else delete item.productId;
    }
    if (patch.source === "owner_wa" || patch.source === "manual") {
      item.source = patch.source;
    }
    item.updatedAt = nowIso();
    save();
    return item;
  }

  function deleteCorrection(id) {
    const idx = state.corrections.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    state.corrections.splice(idx, 1);
    save();
    return true;
  }

  // Settings
  function getSettings() {
    return { ...state.settings };
  }

  function normalizePhoneDigits(raw) {
    let digits = String(raw || "").replace(/[^\d]/g, "");
    if (digits.startsWith("0")) {
      digits = `62${digits.slice(1)}`;
    }
    return digits;
  }

  function updateSettings(patch = {}) {
    const incomingOwnerPhone =
      patch.ownerWaNumber !== undefined
        ? patch.ownerWaNumber
        : patch.owner_phone !== undefined
        ? patch.owner_phone
        : undefined;
    if (incomingOwnerPhone !== undefined) {
      state.settings.ownerWaNumber = normalizePhoneDigits(incomingOwnerPhone);
    }
    if (patch.allowNoteToSelfCommands !== undefined) {
      state.settings.allowNoteToSelfCommands = Boolean(patch.allowNoteToSelfCommands);
    }
    if (patch.autoReplyPaused !== undefined) {
      state.settings.autoReplyPaused = Boolean(patch.autoReplyPaused);
    }
    if (patch.aiEnabled !== undefined) state.settings.aiEnabled = Boolean(patch.aiEnabled);
    if (patch.aiModel !== undefined) {
      const m = String(patch.aiModel).trim();
      if (m) state.settings.aiModel = m;
    }
    if (patch.waitingMessage !== undefined) {
      state.settings.waitingMessage =
        String(patch.waitingMessage).trim() || DEFAULT_SETTINGS.waitingMessage;
    }
    if (patch.sendWaitingMessage !== undefined) {
      state.settings.sendWaitingMessage = Boolean(patch.sendWaitingMessage);
    }
    if (patch.autoLearnFromOwnerReply !== undefined) {
      state.settings.autoLearnFromOwnerReply = Boolean(patch.autoLearnFromOwnerReply);
    }
    save();
    return { ...state.settings };
  }

  // Tickets
  function listTickets(statusFilter) {
    if (statusFilter && statusFilter !== "all") {
      return state.tickets.filter((t) => t.status === statusFilter);
    }
    return state.tickets;
  }

  function getTicket(id) {
    return state.tickets.find((t) => t.id === id) || null;
  }

  function findTicketByNumber(ticketNumber) {
    const num = Number(ticketNumber);
    if (!Number.isFinite(num)) return null;
    return state.tickets.find((t) => t.ticketNumber === num) || null;
  }

  function findTicketByOwnerMessageId(ownerMessageId) {
    if (!ownerMessageId) return null;
    return state.tickets.find((t) => t.ownerMessageId === ownerMessageId) || null;
  }

  function createTicket(input = {}) {
    const nextNumber =
      state.tickets.reduce((max, t) => Math.max(max, Number(t.ticketNumber) || 0), 0) + 1;
    const ticket = {
      id: makeId("tkt"),
      ticketNumber: nextNumber,
      accountId: String(input.accountId || ""),
      productId: String(input.productId || ""),
      customerJid: String(input.customerJid || ""),
      customerName: String(input.customerName || "Pelanggan"),
      customerQuestion: String(input.customerQuestion || ""),
      ownerMessageId: input.ownerMessageId ? String(input.ownerMessageId) : null,
      status: "pending",
      ownerAnswer: "",
      savedToFaq: false,
      createdAt: nowIso(),
      answeredAt: null,
    };
    state.tickets.unshift(ticket);
    if (state.tickets.length > 300) state.tickets.length = 300;
    save();
    return ticket;
  }

  function updateTicket(id, patch = {}) {
    const ticket = getTicket(id);
    if (!ticket) return null;
    if (patch.ownerMessageId !== undefined) ticket.ownerMessageId = patch.ownerMessageId;
    if (patch.status !== undefined) ticket.status = patch.status;
    if (patch.ownerAnswer !== undefined) ticket.ownerAnswer = String(patch.ownerAnswer);
    if (patch.savedToFaq !== undefined) ticket.savedToFaq = Boolean(patch.savedToFaq);
    if (patch.answeredAt !== undefined) ticket.answeredAt = patch.answeredAt;
    save();
    return ticket;
  }

  // Logs
  function listLogs(sourceFilter) {
    if (sourceFilter && sourceFilter !== "all") {
      return state.logs.filter((l) => l.source === sourceFilter);
    }
    return state.logs;
  }

  function addLog(input = {}) {
    const log = {
      id: makeId("log"),
      accountId: String(input.accountId || ""),
      productId: String(input.productId || ""),
      customerName: String(input.customerName || "Pelanggan"),
      customerMessage: String(input.customerMessage || ""),
      replyMessage: String(input.replyMessage || ""),
      source: input.source || "template_local",
      replyType: input.replyType || undefined,
      responseTimeMs:
        typeof input.responseTimeMs === "number" ? Math.max(0, Math.round(input.responseTimeMs)) : undefined,
      costEstimate: input.costEstimate || undefined,
      reason: String(input.reason || ""),
      createdAt: nowIso(),
    };
    state.logs.unshift(log);
    if (state.logs.length > 500) state.logs.length = 500;
    save();
    return log;
  }

  function clearLogs() {
    state.logs = [];
    save();
    return true;
  }

  // Self-Chat Reference Metadata & Dedupe IDs
  function listSelfChatReferences(limit) {
    if (typeof limit === "number" && limit > 0) {
      return state.selfChatReferences.slice(0, limit);
    }
    return state.selfChatReferences;
  }

  function addSelfChatReference(input = {}) {
    const validKind = ["referensi", "kata_kunci", "koreksi"].includes(input.kind)
      ? input.kind
      : "referensi";
    const validAction = ["tambah", "update", "hapus"].includes(input.action)
      ? input.action
      : "tambah";
    const item = {
      id: input.id ? slugify(input.id, "scr") : makeId("scr"),
      productId: String(input.productId || ""),
      productName: String(input.productName || ""),
      kind: validKind,
      action: validAction,
      text: String(input.text || "").trim().slice(0, 300),
      createdAt: input.createdAt || nowIso(),
    };
    state.selfChatReferences.unshift(item);
    if (state.selfChatReferences.length > 200) {
      state.selfChatReferences.length = 200;
    }
    save();
    return item;
  }

  function hasProcessedSelfChatId(msgId) {
    const key = String(msgId || "").trim();
    if (!key) return false;
    return state.processedSelfChatIds.includes(key);
  }

  function markProcessedSelfChatId(msgId) {
    const key = String(msgId || "").trim();
    if (!key) return false;
    if (!state.processedSelfChatIds.includes(key)) {
      state.processedSelfChatIds.push(key);
      if (state.processedSelfChatIds.length > 300) {
        state.processedSelfChatIds.splice(0, state.processedSelfChatIds.length - 300);
      }
      save();
    }
    return true;
  }

  return {
    storePath,
    getState,
    getSummary,
    save,
    getSubscription,
    updateSubscription,
    incrementAiUsage,
    ensureQuotaPeriodCurrent,
    listAccounts,
    getAccount,
    createAccount,
    updateAccount,
    deleteAccount,
    listProducts,
    getProduct,
    findProductByNameOrId,
    createProduct,
    updateProduct,
    deleteProduct,
    addFaq,
    updateFaq,
    incrementFaqHit,
    deleteFaq,
    listCorrections,
    getCorrection,
    addCorrection,
    updateCorrection,
    deleteCorrection,
    getSettings,
    updateSettings,
    listTickets,
    getTicket,
    findTicketByNumber,
    findTicketByOwnerMessageId,
    createTicket,
    updateTicket,
    listLogs,
    addLog,
    clearLogs,
    listSelfChatReferences,
    addSelfChatReference,
    hasProcessedSelfChatId,
    markProcessedSelfChatId,
  };
}
