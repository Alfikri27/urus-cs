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
