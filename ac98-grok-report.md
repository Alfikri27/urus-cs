# Laporan AC-98 — Notifikasi perlu jawaban, folder Chat, referensi, badge belum dibaca

Tanggal: 28 Desember 2026  
Pelaksana: Grok  
Tidak ada pesan WhatsApp yang dikirim. Tidak ada deploy Vercel. Tidak ada restart atau salin kode ke VPS.

## Akar penyebab

1. Eskalasi 12:51 WIB tercatat. Log listener VPS: `GEMINI eskalasi (gemini escalate: gemini minta menunggu)` untuk `***5691`, lalu `WEBHOOK-ESKALASI[sabak-sentral-land] status 401 (TANPA tanda tangan)`. File events menyimpan `geminiEscalation=true`, `activeProduct=sabak-sentral-land`, pertanyaan `Kapan. Uka` dan `Kapan buka`.
2. Dashboard **tidak** memakai webhook untuk membuat tiket. Tiket Airin dibangun dari `customer-state.json` dan `events/`. Webhook 401 adalah gejala terpisah; events tetap tersimpan.
3. `customer-state` nomor uji itu `needsEscalation=false`, jadi jalur state tidak membuat tiket.
4. `airinTickets()` membuang semua events/state milik `ownerNumbers()` (`pinnedOwnerChat` + `ignorePhones`). Nomor penguji sama dengan nomor pemilik, jadi kedua events 12:51 dibuang. Itulah sebab tab **Menunggu jawaban (0)** dan hanya 2 tiket simulator di **Tiket tanpa chat**.
5. `resolveRecipient()` juga menolak kirim ke nomor pemilik, sehingga kalaupun tiket muncul, balasan manual dari dashboard akan tertahan.
6. Badge belum dibaca memakai `unreadCount` WhatsApp. Membuka chat di Urus CS tidak mengubah status baca dashboard, dan kita memang tidak menandai chat terbaca di WhatsApp. Karena itu badge **3** tetap tampil setelah pemilik membuka chat.
7. Guard `gemini-reply.mjs` mengubah setiap balasan yang memuat `nanti saya kabarin` / `cek dulu` / `tunggu sebentar` menjadi eskalasi, lalu listener menggantinya dengan pesan penampung. Bahan **Aturan info belum tersedia** justru menyuruh memakai frasa itu. Akibatnya jawaban sah atau frasa pemilik ikut jadi eskalasi.

## Perbaikan

- Pertanyaan eskalasi dari nomor pemilik yang memang pertanyaan pelanggan (`geminiEscalation` / kirim gagal) tetap jadi tiket. Perintah ajar (`#info`, `#kata`, dan sejenis) tidak jadi tiket.
- Kedua events 12:51 dipulihkan sebagai dua tiket terpisah, folder **Sabak Sentral Land**.
- Balasan manual dashboard ke chat itu diizinkan setelah konfirmasi. Kirim otomatis tidak ditambah.
- Tab **Menunggu jawaban** dikelompokkan per folder produk, plus **Lainnya**, dengan jumlah tertunda. Nama dan pratinjau tidak dipotong (`break-words`).
- Membuka chat memanggil `POST chats/<id>/read`. Status baca disimpan di `dashboard-data/store.json` (`chatReads`), sama di semua perangkat. WhatsApp pelanggan tidak ditandai terbaca.
- Membuka chat menghapus badge belum dibaca. Pertanyaan yang belum dijawab tetap tertunda sampai dijawab.
- Guard tidak lagi menelan jawaban berisi fakta referensi. Info yang memang belum ada dibalas `Untuk info tersebut, nanti saya kabarin ya, Kak.` dan tetap diteruskan internal.
- Komentar Urus Jadwal bisa tampil bila disimpan di `store.jadwalComments` / `POST /api/dashboard/jadwal-comments`. Urus Jadwal sendiri masih `writeConnected: false`; repo itu tidak diubah.

## File yang diubah

Web `C:\kerja\urus-cs`:
- `app/src/components/Inbox.tsx`
- `app/src/components/UrusCsApp.tsx`
- `app/src/lib/types.ts`
- `app/src/lib/server/bridge.ts`
- `app/src/lib/owner-dashboard.test.ts`
- `ac98-grok-report.md`

CS Airin `C:\kerja\mcp-whatsapp`:
- `gemini-reply.mjs`
- `publik/dashboard-api.mjs`
- `publik/dashboard-api.test.mjs`
- `publik/inbox.test.mjs`
- `publik/cs-stats.mjs`
- `publik/cs-stats.test.mjs`
- `ac98-recover.test.mjs`
- `gemini-usage.mjs` dan `referensi-sync.mjs` ikut di-commit karena `gemini-reply.mjs` / `dashboard-api.mjs` yang sudah hidup di VPS mengimpor keduanya; tanpa itu commit tidak bisa dijalankan dari git.

Perubahan belum di-commit milik pekerjaan sebelumnya (`listener.mjs`, `wa.mjs`, `cs-router.mjs`, `products.json`, `store.json`, dll.) tidak dibuang dan tidak ikut commit ini.

## Hasil tes

- `node --test ac98-recover.test.mjs`: 3/3 lulus
- `node --test publik/dashboard-api.test.mjs publik/cs-stats.test.mjs`: lulus (termasuk eskalasi nomor pemilik dan komentar Jadwal)
- `node --test publik/inbox.test.mjs`: 6/6 lulus (buka chat → unread 0; pesan baru → badge muncul lagi; tiket tetap menunggu)
- `node --test learned-qa.test.mjs publik/manage.test.mjs`: 17/17 lulus
- Web `npx tsc --noEmit`: 0 error
- Web `npm test`: 46/46 lulus
- Web `npm run build`: lulus
- Tidak ada dev server yang dinyalakan. Tidak ada pesan WhatsApp.

## Pertanyaan 12:51 muncul?

Ya, dibuktikan uji kering terhadap **salinan** events VPS, bukan data produksi yang diubah dan bukan kirim WhatsApp.

`ac98-recover.test.mjs` menyalin:
- `events/2026-12-28T05-51-42-774Z_5691.json` (`Kapan. Uka`)
- `events/2026-12-28T05-51-53-290Z_5691.json` (`Kapan buka`)

ke folder sementara, dengan `pinnedOwnerChat` = nomor pemilik dan `needsEscalation=false`. Hasil: kedua pertanyaan muncul sebagai tiket `source=airin`, `productId=sabak-sentral-land`, `canSend=true`, nomor lengkap tidak keluar di JSON tiket.

Setelah deploy bridge, pertanyaan itu akan tampil di Chat → Menunggu jawaban. Saat ini VPS belum memakai kode baru.

## Cek "Kapan buka" terhadap referensi

Salinan VPS bahan **Profil & konten akun Sabak Sentral Land** memuat:
- belum dibuka untuk umum
- masih tahap pembangunan
- akun menyampaikan "insyaallah tahun depan"
- tanggal pasti belum diumumkan

Uji kering live Gemini (tanpa WhatsApp), setelah perbaikan guard:
- `Kapan buka` → `kind=gemini`: "Untuk Sabak Sentral Land, saat ini masih dalam tahap pembangunan dan belum dibuka untuk umum ya Kak. Mohon ditunggu informasi selanjutnya mengenai jadwal pembukaannya ya Kak."
- `Kapan. Uka` → jawaban serupa dari referensi, bukan pesan penampung.
- `Jam buka sampai jam berapa?` → `kind=escalate`, balasan `Untuk info tersebut, nanti saya kabarin ya, Kak.`, `notifyWebhook=true`.

Kesimpulan: **Kapan buka sebenarnya bisa dijawab dari referensi yang sudah ada.** Pada 12:51 Gemini/guard mengubahnya menjadi eskalasi "minta menunggu", lalu pelanggan menerima pesan penampung. Informasi yang tidak ada di referensi (jam buka) sekarang memakai frasa pemilik dan tetap masuk perlu jawaban.

Jangan mengarang tanggal pasti: referensi hanya memuat perkiraan "insyaallah tahun depan".

## Badge belum dibaca

Pilihan: status baca hanya di dashboard Urus CS. Chat WhatsApp pelanggan **tidak** ditandai terbaca, supaya centang biru WhatsApp tidak berubah.

Setelah deploy, pemilik membuka chat `***5691`. Badge 3 hilang, tersimpan di bridge, tetap hilang setelah refresh dan di perangkat lain. Pertanyaan `Kapan. Uka` / `Kapan buka` tetap di **Menunggu jawaban** sampai dijawab. Pesan masuk baru setelah itu memunculkan hitungan belum dibaca yang baru.

## Commit

- Web `Alfikri27/urus-cs`: `331872f8682d7209ece3f30089f35454a67d4c59`
- CS Airin `Alfikri27/wa-cs-urusabsenku`: `da2c7da12f967ef577d45bffc5697d72343355fd`

## Langkah deploy (jangan dijalankan sebelum ditinjau)

1. Salin ke VPS (setelah backup):
   - `/opt/urus-cs/mcp-whatsapp/gemini-reply.mjs`
   - `/opt/urus-cs/mcp-whatsapp/gemini-usage.mjs`
   - `/opt/urus-cs/mcp-whatsapp/referensi-sync.mjs`
   - `/opt/urus-cs/mcp-whatsapp/publik/dashboard-api.mjs`
   - `/opt/urus-cs/mcp-whatsapp/publik/cs-stats.mjs`
2. Restart hanya bridge, jangan sentuh Chrome WhatsApp:
   - `pm2 restart urus-cs-bridge`
3. Restart listener agar guard/referensi baru dipakai:
   - `pm2 restart urus-cs-listener`
   - Jangan logout/unlink, jangan tutup tab WhatsApp Business.
4. Deploy web Vercel tim `sidiq-grup` dari `C:\kerja\urus-cs\app` setelah bridge hidup, alias `https://uruscs.online`.
5. Verifikasi live 360/390/1280: tab Menunggu jawaban memuat `Kapan. Uka` dan `Kapan buka` di folder Sabak Sentral Land; buka chat `***5691` menghapus badge 3; pertanyaan tetap tertunda; kartu biaya Gemini tetap tampil.
6. Jangan kirim pesan uji ke WhatsApp kecuali pemilik meminta secara eksplisit.
