# Serah Terima Proyek — Urus CS

**Urus CS** adalah platform Customer Service Multi-WhatsApp & AI Gemini dengan arsitektur balasan 2 lapis (Template 0 Kredit + AI Gemini), eskalasi manusia ke WhatsApp pribadi owner, serta mekanisme belajar FAQ otomatis melalui *swipe-reply* WhatsApp.

---

## 1. Arsitektur Sistem

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    Frontend Web PWA (Next.js 16 + React 19)             │
│   C:\kerja\urus-cs\app\  (Tema Cokelat-Krem Sidiq · Mobile & Desktop)   │
│   - 5 Menu: Ringkasan, Nomor WA, Skrip & FAQ, Konfirmasi & Log, Setelan │
│   - ConfirmModal wajib di setiap aksi edit/simpan & hapus               │
│   - Mode Pratinjau Lokal otomatis bila Worker belum terjangkau          │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ REST API (JSON + CORS)
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                   Backend Worker Node.js ESM (Port 3892)                │
│                        C:\kerja\urus-cs\worker\                         │
│   - server.mjs      : HTTP API + CORS + Simulator lokal                 │
│   - wa-manager.mjs  : Multi-WA Baileys (sesi terpisah per akun)         │
│   - ai-engine.mjs   : Lapis 1 (FAQ Lokal 0 Kredit) → Lapis 2 (Gemini)   │
│                       → Eskalasi Owner & Auto-Learn Swipe-Reply         │
│   - store.mjs       : Persistence JSON + seed read-only mcp-whatsapp    │
│   - env.mjs         : Loader aman secrets/gemini.env (tanpa expose key) │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
             ┌──────────────────┴──────────────────┐
             ▼                                     ▼
   WhatsApp Multi-Sesi                  Google Gemini REST API
   (worker/sessions/<id>)          (gemini-3.5-flash-lite → fallback
                                    gemini-3.5-flash via header
                                    x-goog-api-key, bukan di URL)
```

### Keamanan & Privasi
- Kunci API dimuat dari `C:\kerja\urus-cs\secrets\gemini.env` (atau `process.env.GEMINI_API_KEY`) melalui `worker/env.mjs`.
- Kunci API **hanya** dikirim melalui header HTTP `x-goog-api-key` saat panggilan internal ke Gemini API dan **tidak pernah** dicetak ke log, URL, atau respons endpoint mana pun.
- `.gitignore` mengabaikan `secrets/`, `*.env`, `.env*`, `worker/sessions/`, `worker/data/store.json`, `node_modules/`, `app/.next/`, `app/out/`, serta file log.

---

## 2. Daftar Endpoint Backend Worker (`http://localhost:3892`)

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| `GET` | `/health`, `/api/health` | Status kesehatan worker, jumlah akun, produk, FAQ, tiket pending, dan status `hasGeminiKey` (tanpa nilai key) |
| `GET` | `/api/summary` | Ringkasan KPI lengkap dashboard |
| `GET` / `POST` | `/api/accounts` | Daftar akun WA & tambah akun WA baru |
| `PATCH` / `DELETE` | `/api/accounts/:id` | Ubah nama/produk/auto-reply atau hapus akun WA |
| `POST` | `/api/accounts/:id/connect` | Memulai sesi Baileys on-demand dan menghasilkan QR Code Data URL |
| `POST` | `/api/accounts/:id/disconnect` | Memutuskan koneksi sesi WA |
| `GET` / `POST` | `/api/products` | Daftar produk & tambah produk baru |
| `PATCH` / `DELETE` | `/api/products/:id` | Ubah skrip/system prompt/referensi atau hapus produk |
| `POST` | `/api/products/:id/faqs` | Tambah FAQ baru pada produk terkait |
| `PATCH` / `DELETE` | `/api/products/:id/faqs/:faqId` | Edit atau hapus item FAQ |
| `GET` | `/api/tickets` | Daftar tiket eskalasi (`?status=pending\|answered\|dismissed\|all`) |
| `POST` | `/api/tickets/:id/reply` | Jawab tiket dari web (+ opsi `saveToFaq`) dan teruskan bila sesi WA aktif |
| `POST` | `/api/tickets/:id/dismiss` | Tandai tiket sebagai diabaikan |
| `GET` / `DELETE` | `/api/logs` | Ambil riwayat balasan (`?source=...`) atau bersihkan log |
| `GET` / `POST` | `/api/settings` | Baca/simpan pengaturan WA Owner, pesan tunggu, auto-learn, dan konfigurasi AI |
| `POST` / `DELETE` | `/api/settings/gemini-key` | Simpan atau hapus Gemini API Key secara aman |
| `POST` | `/api/simulate` | Simulasi lokal 2 lapis + eskalasi tanpa mengirim pesan WhatsApp asli |

---

## 3. Cara Pakai Multi-WA & Belajar Otomatis (Swipe-Reply)

### A. Menjalankan Backend Worker & Frontend
1. **Jalankan Worker (port 3892):**
   ```powershell
   C:\kerja\urus-cs\worker\start-worker.ps1
   ```
2. **Jalankan Frontend (mode dev atau produksi):**
   ```powershell
   Set-Location C:\kerja\urus-cs\app
   npm run dev
   # atau setelah build:
   npm run start
   ```
3. Buka menu **Pengaturan → Koneksi Worker API**, masukkan URL worker (`http://localhost:3892` untuk lokal atau domain tunnel HTTPS seperti `https://cs-api.sabaksentral.com`), lalu klik **Simpan & Uji Koneksi**.

### B. Menghubungkan Multi-Nomor WhatsApp
1. Buka menu **Nomor WA**, klik **+ Tambah Nomor WA**.
2. Pilih **Skrip Produk Terhubung** agar setiap nomor WA hanya menjawab konteks produknya sendiri (isolasi multi-produk).
3. Klik **Hubungkan / Scan QR**, lalu pindai QR Code dari WhatsApp di HP (*Perangkat Tertaut → Tautkan Perangkat*).

### C. Eskalasi & Belajar Otomatis dari WA Pribadi Owner
1. Isi **Nomor WA Pribadi Tujuan Konfirmasi** (`628...`) di menu **Pengaturan**.
2. Ketika pelanggan bertanya hal yang tidak ada di FAQ (Lapis 1) dan AI Gemini (Lapis 2) menilai `confident: false`, Urus CS akan:
   - Mengirim pesan tunggu ke pelanggan (bila aktif).
   - Mengirim tiket eskalasi ke WA pribadi Owner dengan format:
     ```text
     [CS #<nomor> · <Nama Produk>]
     Dari: <Nama Pelanggan>
     Tanya: "<Pertanyaan Pelanggan>"

     Balas (reply) pesan ini dengan jawaban yang benar untuk diteruskan ke pelanggan & disimpan ke FAQ. (Awali "sekali:" jika tidak perlu disimpan ke FAQ)
     ```
3. **Swipe-Reply di WA Owner:**
   - **Balas biasa:** jawaban diteruskan ke pelanggan **dan** otomatis disimpan ke FAQ produk terkait (`source: "learned_wa"`) agar pertanyaan serupa di masa depan langsung terjawab 0 kredit di Lapis 1.
   - **Awali `sekali:`** (contoh: `sekali: Pesanan Anda sedang dipacking hari ini.`): jawaban tetap diteruskan ke pelanggan, **tanpa** disimpan ke FAQ.
   - **Tambah FAQ cepat dari WA Owner:**
     ```text
     #tambah-faq <nama-atau-id-produk>: <pertanyaan> | <jawaban>
     ```

---

## 4. Referensi Best Practices Industri

Desain alur UX, pengelolaan multi-channel inbox, knowledge base per produk, dan *human-in-the-loop handoff* pada Urus CS mengadopsi praktik terbaik dari:
- **Intercom** (https://www.intercom.com) — Pemisahan jelas antara jawaban otomatis berbasis knowledge base, eskalasi terstruktur ke agen manusia, dan antarmuka yang tenang serta fokus.
- **Respond.io** (https://respond.io) — Pengelolaan multi-nomor/channel terpusat dengan routing konteks yang terisolasi per lini bisnis/produk.
- **Wati** (https://www.wati.io) — Pola otomasi WhatsApp Business yang cepat untuk FAQ/template sebelum melibatkan operator.
- **Crisp** (https://crisp.chat) — Integrasi inbox eskalasi, riwayat percakapan ringkas, serta pengalaman mobile-friendly tanpa kepadatan visual.

---

## 5. Hasil Verifikasi

Seluruh pengujian dan build telah dijalankan dan lulus dengan **0 error**:

1. **Worker Unit Test** (`C:\kerja\urus-cs\worker` → `npm test`):
   - **7/7 lulus (0 gagal)** — mencakup Lapis 1 (0 kredit + `hitCount`), Lapis 2 (mock Gemini header `x-goog-api-key` + fallback `gemini-3.5-flash`), eskalasi saat AI bingung, swipe-reply auto-learn & prefix `sekali:`, perintah `#tambah-faq` + isolasi multi-produk, seed read-only `mcp-whatsapp`, serta seluruh REST API + verifikasi anti-kebocoran API key.
2. **TypeScript Check** (`C:\kerja\urus-cs\app` → `npx tsc --noEmit`):
   - **0 error**.
3. **Frontend Unit Test** (`C:\kerja\urus-cs\app` → `npm test` via `tsx --test`):
   - **5/5 lulus (0 gagal)** — mencakup pencocokan template lokal, format tiket eskalasi, validasi & normalisasi nomor WA, deteksi `sekali:`, ekstraksi kata kunci, dan simulator lokal.
4. **Production Build** (`C:\kerja\urus-cs\app` → `npm run build`):
   - **0 error** (Next.js 16.5.3 Turbopack berhasil mengompilasi dan mem-prerender seluruh rute).


---

## 4. Alur Komersial SaaS & Perintah WA Utama Pemilik

### A. Batas Paket Langganan per Akun
- **Maksimal 1 Nomor WhatsApp** per akun langganan (validasi di `POST /api/accounts` & UI).
- **Maksimal 2 Produk / Brand Fokus** per akun langganan (validasi di `POST /api/products` & `#info`).
- **Kuota Balasan AI Bulanan** (default 3.000/bulan, auto-reset tiap ganti bulan `YYYY-MM`). Balasan Lapis 1 Kata Kunci berbiaya **Rp 0** dan tidak mengurangi kuota AI.

### B. Perintah WA Utama Pemilik (Owner WA & Note-to-Self)
Kirim dari **Nomor WA Utama Pemilik** (`ownerWaNumber`) atau chat ke diri sendiri (**Note-to-Self**, bila toggle aktif):
- `#kata <kunci> = <jawaban>` — tambah/perbarui kata kunci instan (atau `#kata <1|2> | <kunci> = <jawaban>`)
- `#info <1|2|nama_brand> <isi referensi>` — tambah referensi pengetahuan ke produk/brand terkait (maks 2 brand)
- `#koreksi <aturan / jawaban benar>` — simpan aturan koreksi prioritas tertinggi untuk Gemini (bila sambil *reply/quote* pesan sebelumnya, konteks pertanyaan/jawaban salah ikut tersimpan otomatis)
- `#daftar` — cek status CS, kuota AI, daftar maks 2 brand, jumlah kata kunci, dan 3 koreksi terakhir
- `#jeda` / `#lanjut` — jeda atau aktifkan kembali auto-reply CS
- `#bantuan` — tampilkan panduan perintah singkat

### C. Simulator Uji Alur di Dashboard Web
Buka tab **Simulator** di `https://urus-cs.vercel.app` untuk langsung menguji dari HP atau desktop:
- **Mode Pelanggan:** uji pertanyaan pelanggan dan lihat apakah dijawab **Lapis 1 (Kata Kunci, Rp 0)** atau **Lapis 2 (API Gemini)** beserta waktu respon (ms).
- **Mode WA Pemilik:** uji langsung perintah `#kata`, `#info`, `#koreksi` (dengan teks quoted opsional), `#daftar`, `#jeda`, `#lanjut` dan lihat perubahan data secara real-time.

---

## 5. Panduan Singkat Migrasi Worker ke VPS Linux (PM2)

1. Salin folder `worker/` ke VPS Linux (misal `/opt/urus-cs/worker`) beserta folder sesi `worker/sessions/<tenantId>/<accountId>` dan `worker/data/store.json`.
2. Buat file `/opt/urus-cs/secrets/gemini.env` (chmod 600) berisi `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, dan `AI_ENABLED=true`.
3. Install dependensi dan jalankan dengan PM2:
   ```bash
   cd /opt/urus-cs/worker
   npm ci --omit=dev
   pm2 start ecosystem.config.cjs
   pm2 save
   pm2 startup
   ```
4. Pasang reverse proxy HTTPS (Nginx/Caddy/Cloudflare Tunnel) mengarah ke `127.0.0.1:3892`, lalu masukkan URL HTTPS tersebut di menu **Pengaturan → Koneksi Worker API** pada `https://urus-cs.vercel.app`.


## [26 Des 2026 00:02 WIB] AC-158 — Input/perbarui referensi CS via self-chat WhatsApp pemilik
- Aturan tetap bro (25 Des 2026 23:19 WIB): pemilik memasukkan/memperbarui referensi CS dengan mengirim pesan ke nomor WhatsApp-nya sendiri (self-chat / Message Yourself).
- Dikerjakan lewat Antigravity CLI (gemini-4-neon-medium).
- Repo Alfikri27/urus-cs: commit 8edf9ba (fitur self-chat) + 97e25e9 (kembalikan deteksi direct-run PM2 pm_id yang sebelumnya hanya ada di file VPS).
  - worker/self-chat-reference.mjs (baru): deteksi self-chat aman (fromMe + remoteJid = nomor/LID akun sendiri, suffix device, remoteJidAlt), anti-loop penanda "🤖 Urus CS"/"[Urus CS]" + id pesan terkirim, dedupe id tersimpan, abaikan pesan lama, parser perintah natural (tambah/update/hapus referensi, kata kunci, koreksi, daftar referensi, bantuan) + fallback teks bebas jadi referensi bertanda [Self-chat WA tanggal], anti-duplikat. Nomor ownerWaNumber yang berbeda dari akun CS tidak dianggap identitas sendiri.
  - wa-manager.mjs: messages.upsert notify + append khusus self-chat; fromMe ke chat lain diabaikan; chat pelanggan tidak pernah mengubah referensi. Endpoint GET /api/self-chat-references dan POST /api/self-chat-references/simulate.
  - UI: bagian "Input Referensi via WhatsApp Pemilik" di Pengaturan dan Skrip & FAQ, contoh format, riwayat referensi dari self-chat.
  - Tes: worker 12/12, tsc 0 error, frontend 8/8, next build sukses.
  - VPS: deploy /opt/urus-cs/worker, backup /opt/urus-cs/backup-ac158, PM2 urus-cs-worker online stabil, tes VPS 12/12, /health 200, /api/self-chat-references 200. Sempat restart loop ~23:48–23:55 WIB karena pm_id hilang; dipulihkan. urus-downloader-worker tidak disentuh. Worker Urus CS di VPS belum punya akun WA tersambung (connectedAccounts 0), jadi self-chat worker aktif setelah scan QR.
  - Vercel produksi sidiq-grup: https://urus-cs.vercel.app / https://uruscs.online. Playwright 360/390/1280: panduan self-chat tampil, overflow 0, tidak ada elemen terpotong.
- CS yang aktif membalas pelanggan = listener WhatsApp Web C:\kerja\mcp-whatsapp (repo Alfikri27/wa-cs-urusabsenku, commit 7cc2899):
  - self-chat-reference.mjs (baru) + listener.mjs menangkap pesan fromMe di chat diri sendiri (antrean terpisah + scan sweep), simpan ke referensi-self-chat.json, kirim konfirmasi "🤖 Urus CS: ..." ke chat diri sendiri.
  - cs-router.mjs: kata kunci tambahan self-chat ikut dicocokkan di lapis FAQ. gemini-reply.mjs: referensi, kata kunci, dan koreksi pemilik (prioritas tertinggi) dibaca ulang tiap panggilan.
  - Tes: self-chat 5/5, faq-dryrun 86/86 (sama seperti sebelum). Backup backup-ac158-20261225.
  - Listener di-restart 00:01 WIB (PID 17712) tanpa menutup Chrome profil-wa; WhatsApp tetap loggedIn=true, listener v2 self-chat terpasang.
- Cara pakai: buka WhatsApp akun CS, buka chat ke diri sendiri (Message Yourself), kirim bahan/perintah, mis. "tambah referensi: ...", "kata kunci: ongkir = ...", "koreksi: ...", "update referensi: lama => baru", "hapus referensi: ...", "daftar referensi", atau teks bebas.

