import type {
  CorrectionRule,
  CsSettings,
  EscalationTicket,
  ProductProfile,
  ReplyLog,
  SelfChatReferenceItem,
  SubscriptionInfo,
  WaAccount,
} from "./types";

const SEED_TIME = "2026-12-25T02:00:00.000Z";

function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export const DEMO_SUBSCRIPTION: SubscriptionInfo = {
  tenantId: "tenant-utama",
  planName: "Paket Komersial UMKM",
  licenseStatus: "active",
  licenseKey: "URUSCS-UMKM-2026",
  maxWaAccounts: 1,
  maxProducts: 2,
  monthlyAiQuota: 3000,
  monthlyAiUsed: 18,
  quotaPeriod: currentYearMonth(),
};

export const DEMO_SETTINGS: CsSettings = {
  ownerWaNumber: "",
  allowNoteToSelfCommands: true,
  autoReplyPaused: false,
  aiEnabled: true,
  aiModel: "gemini-3.5-flash-lite",
  waitingMessage: "Sebentar ya kak, saya konfirmasi dulu ke tim kami ya.",
  sendWaitingMessage: true,
  autoLearnFromOwnerReply: true,
};

export const DEMO_CORRECTIONS: CorrectionRule[] = [
  {
    id: "cor-demo-1",
    rule: "Selalu sebutkan bahwa Urus Absenku cukup sekali bayar tanpa biaya langganan bulanan.",
    quotedContext: "",
    source: "manual",
    productId: "urus-absenku",
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
  },
];

export const DEMO_SELF_CHAT_REFERENCES: SelfChatReferenceItem[] = [
  {
    id: "scr-demo-1",
    productId: "urus-absenku",
    productName: "Urus Absenku · Landing Page",
    kind: "referensi",
    action: "tambah",
    text: "Jam layanan onboarding dan support WhatsApp aktif Senin–Sabtu pukul 08.00–20.00 WIB.",
    createdAt: SEED_TIME,
  },
  {
    id: "scr-demo-2",
    productId: "absensi-sidiq",
    productName: "Absensi Sidiq · Aplikasi",
    kind: "kata_kunci",
    action: "tambah",
    text: "ekspor excel, laporan = Rekap absensi dapat diekspor ke Excel dan PDF dari menu Laporan Admin.",
    createdAt: SEED_TIME,
  },
  {
    id: "scr-demo-3",
    productId: "urus-absenku",
    productName: "Urus Absenku · Landing Page",
    kind: "koreksi",
    action: "tambah",
    text: "Selalu tawarkan link demo terlebih dahulu sebelum calon pembeli melakukan pembayaran.",
    createdAt: SEED_TIME,
  },
];

export const DEMO_PRODUCTS: ProductProfile[] = [
  {
    id: "urus-absenku",
    name: "Urus Absenku · Landing Page",
    description:
      "CS penjualan, demo, pengiriman lisensi, dan pertanyaan calon pembeli Urus Absenku.",
    systemPrompt:
      "Kamu adalah CS ramah untuk Urus Absenku. Jawab singkat, sopan, hangat dengan sapaan Kak, dan akurat berdasarkan referensi produk. Jika menyangkut cek pembayaran manual atau promo khusus yang tidak tertulis, set confident ke false agar dieskalasi ke owner.",
    productReference:
      "Urus Absenku adalah aplikasi absensi wajah untuk UMKM, toko, kantor, dan tim lapangan. Cukup sekali bayar tanpa biaya langganan bulanan, ringan berjalan di HP Android standar, anti titip absen, rekap kehadiran otomatis, serta pendampingan setup langsung via WhatsApp.",
    autoReplies: [
      {
        id: "ua-lisensi",
        triggerKeywords: ["sudah order", "sudah bayar", "sudah transfer", "minta lisensi", "kode lisensi"],
        question: "Sudah bayar / order dan menanyakan kode lisensi",
        answer:
          "Siap Kak, makasih sudah order! Kode lisensi biasanya otomatis masuk ke WhatsApp Kakak dalam 1–2 menit setelah pembayaran. Boleh kirim ID pembelian-nya di sini biar langsung kami bantu cek?",
        source: "manual",
        enabled: true,
        hitCount: 14,
        updatedAt: SEED_TIME,
      },
      {
        id: "ua-harga",
        triggerKeywords: ["harga", "berapa", "biaya", "bayar bulanan", "langganan", "sekali bayar"],
        question: "Berapa harga Urus Absenku dan apakah ada biaya bulanan?",
        answer:
          "Urus Absenku cukup sekali bayar selamanya tanpa biaya langganan bulanan Kak. Sudah termasuk fitur absen wajah cepat, anti titip absen, rekap otomatis, dan pendampingan setup langsung lewat WhatsApp.",
        source: "manual",
        enabled: true,
        hitCount: 22,
        updatedAt: SEED_TIME,
      },
      {
        id: "ua-demo",
        triggerKeywords: ["demo", "coba dulu", "tes aplikasi", "trial", "lihat tampilan"],
        question: "Apakah bisa mencoba demo Urus Absenku sebelum membeli?",
        answer:
          "Bisa banget Kak! Silakan coba dulu demonya agar Kakak bisa membuktikan langsung kecepatan scan wajah dan kerapian rekap otomatisnya di HP Android standar. Mau kami kirimkan link demonya sekarang?",
        source: "manual",
        enabled: true,
        hitCount: 9,
        updatedAt: SEED_TIME,
      },
      {
        id: "ua-kualitas",
        triggerKeywords: ["bagus gak", "worth it", "ragu", "takut eror", "hp biasa"],
        question: "Apakah aplikasi ringan dan stabil di HP Android biasa?",
        answer:
          "Wajar banget kalau ragu dulu Kak. Urus Absenku sudah diuji jalan lancar di HP Android biasa, scan wajahnya cepat, rekapnya otomatis, dan kalau ada kendala tim kami bantu bimbing langsung lewat WhatsApp sampai beres dipakai.",
        source: "manual",
        enabled: true,
        hitCount: 5,
        updatedAt: SEED_TIME,
      },
    ],
    updatedAt: SEED_TIME,
  },
  {
    id: "absensi-sidiq",
    name: "Absensi Sidiq · Aplikasi",
    description:
      "Bantuan teknis pengguna aplikasi Absensi Sidiq (scan wajah, istirahat, GPS, izin/cuti).",
    systemPrompt:
      "Kamu adalah support teknis ramah untuk aplikasi Absensi Sidiq. Berikan langkah troubleshooting yang jelas dan urut dalam Bahasa Indonesia. Jika perlu koreksi data absensi oleh Admin atau pengecekan akun spesifik, set confident ke false.",
    productReference:
      "Absensi Sidiq adalah aplikasi absensi pegawai dengan login verifikasi scan wajah (cukup 1x saat login), urutan absen harian Masuk -> Mulai Istirahat -> Selesai Istirahat -> Pulang, validasi GPS lokasi kerja, riwayat absensi, laporan tugas, dan pengajuan izin/sakit/cuti.",
    autoReplies: [
      {
        id: "as-pulang-terkunci",
        triggerKeywords: ["tombol pulang", "pulang terkunci", "lupa istirahat", "tidak bisa pulang"],
        question: "Kenapa tombol absen Pulang terkunci?",
        answer:
          "Untuk absen Pulang, urutannya wajib: Masuk -> Mulai Istirahat -> Selesai Istirahat -> Pulang. Tombol Pulang baru terbuka setelah Mulai Istirahat dan Selesai Istirahat ditekan. Kalau sudah terlanjur, hubungi Admin untuk koreksi absensi ya Kak.",
        source: "manual",
        enabled: true,
        hitCount: 18,
        updatedAt: SEED_TIME,
      },
      {
        id: "as-scan-wajah",
        triggerKeywords: ["wajah tidak terbaca", "gagal scan", "scan wajah", "kamera buram", "izin kamera"],
        question: "Wajah tidak terbaca saat scan login",
        answer:
          "Pastikan izin kamera aktif, pencahayaan cukup dari depan, dan hanya ada 1 wajah jelas di dalam bingkai oval. Jika muncul wajah belum terdaftar, login dulu dengan email & kata sandi lalu daftarkan wajah di menu Profil -> Daftar / Rekam Wajah.",
        source: "manual",
        enabled: true,
        hitCount: 11,
        updatedAt: SEED_TIME,
      },
      {
        id: "as-daftar-wajah",
        triggerKeywords: ["daftar wajah", "rekam wajah", "foto galeri", "ganti wajah"],
        question: "Bagaimana cara daftar atau perbarui data wajah?",
        answer:
          "Masuk dulu dengan Email/NIP dan kata sandi, buka menu Profil -> Daftar / Rekam Wajah, pilih Scan Wajah (Kamera) atau Upload Foto dari Galeri (JPG/PNG/WebP maks 5 MB, 1 wajah jelas menghadap depan), lalu tekan Simpan Data Wajah.",
        source: "manual",
        enabled: true,
        hitCount: 7,
        updatedAt: SEED_TIME,
      },
    ],
    updatedAt: SEED_TIME,
  },
];

export const DEMO_ACCOUNTS: WaAccount[] = [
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

export const DEMO_TICKETS: EscalationTicket[] = [
  {
    id: "tkt-demo-1",
    ticketNumber: 1,
    accountId: "wa-urus-absenku",
    productId: "urus-absenku",
    customerJid: "simulasi@s.whatsapp.net",
    customerName: "Contoh Pelanggan",
    customerQuestion: "Apakah bisa custom integrasi mesin fingerprint ke Urus Absenku?",
    ownerMessageId: null,
    status: "pending",
    ownerAnswer: "",
    savedToFaq: false,
    createdAt: SEED_TIME,
    answeredAt: null,
  },
];

export const DEMO_LOGS: ReplyLog[] = [
  {
    id: "log-demo-1",
    accountId: "wa-urus-absenku",
    productId: "urus-absenku",
    customerName: "Rina",
    customerMessage: "Kak, Urus Absenku bayar bulanan atau sekali bayar?",
    replyMessage:
      "Urus Absenku cukup sekali bayar selamanya tanpa biaya langganan bulanan Kak. Sudah termasuk fitur absen wajah cepat, anti titip absen, rekap otomatis, dan pendampingan setup langsung lewat WhatsApp.",
    source: "template_local",
    replyType: "keyword",
    responseTimeMs: 4,
    costEstimate: "Rp 0",
    reason: 'Cocok kata kunci "sekali bayar"',
    createdAt: SEED_TIME,
  },
  {
    id: "log-demo-2",
    accountId: "wa-urus-absenku",
    productId: "absensi-sidiq",
    customerName: "Fajar",
    customerMessage: "Kenapa tombol absen pulang saya terkunci ya min?",
    replyMessage:
      "Untuk absen Pulang, urutannya wajib: Masuk -> Mulai Istirahat -> Selesai Istirahat -> Pulang. Tombol Pulang baru terbuka setelah Mulai Istirahat dan Selesai Istirahat ditekan.",
    source: "template_local",
    replyType: "keyword",
    responseTimeMs: 3,
    costEstimate: "Rp 0",
    reason: 'Cocok kata kunci "tombol pulang"',
    createdAt: SEED_TIME,
  },
];
