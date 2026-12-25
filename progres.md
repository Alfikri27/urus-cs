# Progres Pembangunan — Urus CS

Tanggal: 25 Desember 2026  
Lokasi Proyek: `C:\kerja\urus-cs\`

## Ringkasan Pencapaian

| Tahap | Komponen | Status | Hasil |
| --- | --- | --- | --- |
| 1 | Keamanan & `.gitignore` | Selesai | `.gitignore` mengabaikan `secrets/`, `*.env`, `worker/sessions/`, `worker/data/store.json`, `node_modules/`, build artifact, dan file log sementara. File `secrets/gemini.env` tidak pernah dicetak atau dikembalikan ke respons API. |
| 2 | Backend Worker (`worker/`, port `3892`) | Selesai | `package.json`, `env.mjs`, `store.mjs`, `ai-engine.mjs`, `wa-manager.mjs`, `server.mjs`, `start-worker.ps1`, dan `worker.test.mjs` terbangun lengkap dengan ESM (`"type": "module"`). |
| 3 | Seed Read-Only Multi-Produk | Selesai | Seed awal otomatis membaca secara read-only dari `C:\kerja\mcp-whatsapp\` untuk `urus-absenku` (maks 20 FAQ) & `absensi-sidiq` (maks 20 FAQ), ditambah template siap pakai `sabak-sentral-land` (3 FAQ) beserta fallback bawaan. |
| 4 | Frontend Web PWA (`app/`) | Selesai | Next.js 16 + React 19 + Tailwind CSS v4 + TypeScript bertema cokelat-krem Sidiq dengan 5 menu utama, `ConfirmModal` wajib pada semua aksi simpan/edit/hapus, mode pratinjau lokal, logo & ikon PWA lengkap. |
| 5 | Verifikasi Akhir | Lulus 0 Error | Worker unit test (7/7), `tsc --noEmit` (0 error), Frontend unit test (5/5), dan `next build` (0 error). |

## Daftar File Utama

- Root: `.gitignore`, `progres.md`, `SERAH-TERIMA.md`
- Backend Worker (`worker/`):
  - `worker/package.json`
  - `worker/env.mjs`
  - `worker/store.mjs`
  - `worker/ai-engine.mjs`
  - `worker/wa-manager.mjs`
  - `worker/server.mjs`
  - `worker/start-worker.ps1`
  - `worker/worker.test.mjs`
- Frontend Web PWA (`app/`):
  - `app/public/logo-urus-cs.svg`, `favicon.svg`, `manifest.json`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`
  - `app/src/app/layout.tsx`, `globals.css`, `page.tsx`
  - `app/src/lib/types.ts`, `cs-utils.ts`, `demo-data.ts`, `api.ts`, `cs-utils.test.ts`
  - `app/src/components/ConfirmModal.tsx`, `OverviewSection.tsx`, `AccountsSection.tsx`, `ProductsSection.tsx`, `TicketsLogsSection.tsx`, `SettingsSection.tsx`, `UrusCsApp.tsx`

- 25 Des 2026 ~10.28 WIB - Deploy produksi & verifikasi live:
  - Worker aktif di CPU Box port 3892 (/health ok: true, hasGeminiKey: true, totalProducts: 3, totalFaqs: 37; uji /api/simulate Lapis 1 0-kredit & Lapis 2 gemini-3.5-flash-lite sukses).
  - Repo GitHub baru dibuat & push ke main: https://github.com/Alfikri27/urus-cs (commit b0d1ead, 0 secret/env/session).
  - Deploy live Vercel tim sidiq-grup: https://urus-cs.vercel.app (HTTP 200).
  - Uji Playwright live 360px/390px/1280px di 5 tab: 0 console error, 0 overflow, ConfirmModal terverifikasi, PWA manifest & ikon 200.

- 25 Des 2026 ~13:30 WIB - Upgrade Alur Komersial SaaS Urus CS (via Antigravity CLI):
  - **Model Langganan & Limit:** 1 akun langganan = maks **1 nomor WhatsApp** (folder sesi per tenant `worker/sessions/<tenantId>/<accountId>`) + maks **2 produk/brand fokus** + **kuota AI bulanan 3.000** dengan meteran pemakaian & auto-reset ganti bulan (`YYYY-MM`).
  - **Hybrid 2 Lapis (Full Cloud API Gemini, tanpa LLM lokal):** Lapis 1 Kata Kunci Instan (Rp 0, lintas maks 2 brand aktif, kuota AI tidak berkurang) → Lapis 2 API Gemini (`gemini-3.5-flash-lite` via header `x-goog-api-key`) dengan prioritas tertinggi pada **Aturan Koreksi Owner**, ditambah fallback ramah saat kuota habis/lisensi nonaktif/error.
  - **Training Langsung Lewat WA Utama Pemilik (Owner WA):** Pengaturan `ownerWaNumber` + toggle Note-to-Self (`allowNoteToSelfCommands`) + perintah `#kata`, `#info`, `#koreksi` (dukungan reply/quoted message), `#daftar`, `#jeda`, `#lanjut`, `#bantuan` di `worker/owner-commands.mjs`, `wa-manager.mjs`, `POST /api/owner-command`, dan mirror lokal `app/src/lib/owner-commands.ts`.
  - **Simulator Interaktif 2 Mode:** Tab **Simulator** di dashboard web dengan **Mode Pelanggan** (badge Lapis 1 Rp 0 vs Lapis 2 Gemini + waktu respon ms) & **Mode WA Pemilik** (eksekusi perintah `#` ke engine nyata + update real-time).
  - **Kesiapan VPS Linux:** `worker/ecosystem.config.cjs` (PM2) & isolasi folder sesi `worker/sessions/<tenantId>/<accountId>`.
  - **Verifikasi:** Worker test 7/7 lulus, `tsc --noEmit` 0 error, Frontend test 6/6 lulus, `next build` 0 error, Worker port 3892 aktif (`/health` ok), Playwright E2E lulus (0 console/page error, 0 overflow, `ConfirmModal` & PWA manifest 200 terverifikasi).


- 25 Des 2026 ~14:45 WIB - Isi referensi produk CS ke Urus CS (Gemini Lapis 2):
  - Sumber referensi yang dipelajari 23 Des 2026 di `C:\kerja\mcp-whatsapp\`: Urus Absenku (`knowledge-urusabsenku.md` + `qna-cs-urusabsenku.md` + `faq.json` 30 FAQ) dan Absensi Sidiq (`cs-profiles/absensi-sidiq/` knowledge + qna + 14 FAQ). `products.json` Airin: hanya Urus Absenku yang publik; Absensi Sidiq internal.
  - Brand fokus (2/2): **Urus Absenku** dan **Absensi Sidiq**. `productReference` masing-masing kini = knowledge + Q&A lengkap (11.583 dan 19.954 karakter). Sebelumnya hanya knowledge, dan Gemini cuma membaca 3.500 karakter pertama.
  - `worker/ai-engine.mjs`: batas referensi di prompt Gemini dinaikkan dari 3.500 ke 24.000 karakter per brand (backup `ai-engine.mjs.bak-sebelum-referensi-20261225`).
  - Lapis 1 Urus Absenku: ditambah 10 FAQ yang sebelumnya terpotong seed (maks 20): shift, izin-sakit, cara-beli, aktivasi, garansi, bantuan-gaptek, update, cocok-usaha, gaji-gps, kontak-admin. Total 30 FAQ. excludeKeywords dari faq.json asli dipulihkan (6 FAQ). Kata kunci terlalu umum "berapa"/"brp" dihapus dari FAQ harga karena salah menjawab pertanyaan "berapa kali...".
  - Backup store: `worker/data/store.backup-sebelum-referensi-20261225.json`, `worker/data/store.backup-sebelum-exclude-20261225.json`. Worker 3892 direstart (PID baru 13176), /health ok, hasGeminiKey true, totalFaqs 47. listener.mjs Airin tidak disentuh.
  - Uji Simulator: Lapis 1 "Berapa harga paketnya?" -> Rp139.000 promo / Rp249.000. Gemini: "Pendaftaran wajah ... berapa kali" -> 5 kali dari 5 posisi; "jam HP dimundurkan" -> absen ditolak & dicatat; "suara waktu absen" -> bunyi ting + ucapan nama; Absensi Sidiq "absen masuk hari libur nasional" -> tercatat "Masuk di hari libur"; mode auto "nama usaha bisa diganti?" -> tidak bisa, permanen.
  - Catatan: `sabak-sentral-land` ada sebagai produk ke-3 (referensi template 256 karakter, 3 FAQ) tetapi di luar 2 slot brand fokus. `https://cs-api.sabaksentral.com` (URL worker default di situs live) tidak punya DNS, jadi dashboard https://urus-cs.vercel.app kemungkinan tampil mode pratinjau/demo, bukan data worker.

## [25 Des 2026 15:07 WIB] AC-143 — Jeda balasan CS 2 detik, konteks pertanyaan, Gemini langsung, gaya bahasa
- Jeda gabung bubble (debounce) skrip WA aktif Airin C:\kerja\mcp-whatsapp\config.json: 15000 ms -> 2000 ms (sempat 5000, lalu bro minta 2 detik). pollMs tetap 2000. Default kode listener juga 2000. Worker Urus CS 3892 tidak punya pengaturan jeda/debounce balasan (balas langsung saat pesan masuk).
- Konteks: pendingQuestion disimpan saat Airin menanyakan produk; saat pelanggan hanya menyebut nama produk, pertanyaan sebelumnya dijawab (mis. "Berapa harganya kak" -> "Urus absenku" => FAQ harga Rp139.000). Worker Urus CS: bila pesan hanya nama produk dan riwayat punya pertanyaan sebelumnya, pertanyaan itu yang dijawab.
- Gemini langsung: rute yang dulu ke webhook (webhook 200 tapi tidak pernah membalas, terlihat di log 14.56-15.04) dan eskalasi "Kak tunggu sebentar ya, nanti saya kabarin." kini dijawab langsung oleh API Gemini (gemini-reply.mjs) dengan riwayat chat + referensi produk lengkap. Pesan tunggu hanya bila Gemini error atau perlu cek manual. "Ada prodak lain kak" dijawab Gemini.
- Gaya bahasa: nama Airin hanya di sapaan/perkenalan awal; balasan lain memakai "saya", formal. "aku" pada FAQ diganti "saya". Prompt Gemini Urus CS dibuat formal dan tidak lagi mudah confident=false.
- Uji: faq-dryrun 66/66, unit test worker 7/7, simulasi lokal tanpa kirim WA. Listener PID 23192 START debounceMs=2000; worker 3892 PID 27080 health 200.
- Backup: C:\kerja\mcp-whatsapp\backup-ac143-20261225 dan C:\kerja\urus-cs\backup-ac143-20261225.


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

