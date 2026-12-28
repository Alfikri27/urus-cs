# Laporan AC-98 lanjutan — fakta referensi tidak dibuang saat Gemini menulis frasa penampung

Tanggal: 28 Desember 2026  
Pelaksana: Grok  
Tidak ada pesan WhatsApp yang dikirim. Tidak ada deploy Vercel. Tidak ada salin atau restart VPS.

## Akar penyebab

Listener VPS pukul 13.13 WIB mencatat dua eskalasi `gemini escalate: info belum tersedia` untuk chat `***5691`:

1. 13.13.01 `Gimana kak` → pelanggan menerima `Untuk info tersebut, nanti saya kabarin ya, Kak.`
2. 13.13.17 `Kapan buka kak sabak sentral land` → balasan yang sama.

Referensi Sabak Sentral Land yang aktif sudah memuat status yang bisa menjawab pertanyaan buka: belum dibuka untuk umum, masih tahap pembangunan, perkiraan `insyaallah tahun depan`, tanggal pasti belum diumumkan.

Uji kering sebelum perbaikan, memakai `gemini-reply.mjs` yang sama dengan VPS (hash `f017789e…b82f`) dan salinan referensi VPS, menunjukkan dua jalur yang sama-sama merusak jawaban:

1. Gemini sering memilih `action: "answer"` dan menulis fakta referensi, tetapi mengawali dengan kalimat pemilik `Untuk info tersebut, nanti saya kabarin ya, Kak.` Contoh yang tertangkap: `Untuk info tersebut, nanti saya kabarin ya, Kak. Saat ini Sabak Sentral Land masih dalam tahap pembangunan dan belum dibuka untuk umum`.
2. Guard lama melihat frasa itu, menandai seluruh balasan `unavailable`, lalu `decideGeminiFallback` mengubahnya menjadi eskalasi `info belum tersedia`. Fakta yang ada ikut dianggap info belum tersedia. Pada uji 13.17, pelanggan masih bisa menerima kalimat campuran. Pada kejadian 13.13, yang terkirim hanya kalimat penampung, karena Gemini menulis penampung saja atau kode membuang sisa fakta.

Penyebab di kode:

- `guardReply()` menandai `unavailable` bila balasan memuat frasa penampung, termasuk saat sisa kalimat berisi fakta.
- Cabang `action === "escalate"` juga menandai unavailable hanya karena `reason` memuat `belum diumumkan` / `belum tersedia`, lalu mengganti reply dengan kalimat penampung.
- Tidak ada pemeriksaan apakah fakta di reply memang ada di referensi produk aktif.

Bahan `Aturan info belum tersedia` menyuruh memakai kalimat penampung untuk tanggal pasti pembukaan. Itu membuat Gemini kadang memakai penampung untuk pertanyaan `Kapan buka`, padahal status buka sudah ada di referensi.

## Keputusan perlu jawaban

Bila pertanyaan sudah dijawab dari fakta yang memang ada di referensi produk aktif, balasan dikirim sebagai jawaban biasa (`kind=gemini`) dan **tidak** masuk perlu jawaban. Pemilik tidak perlu menjawab ulang status yang sudah tertulis.

Kalimat `Untuk info tersebut, nanti saya kabarin ya, Kak.` hanya dipakai bila informasi yang ditanya memang tidak ada di referensi. Pertanyaan itu tetap eskalasi dan masuk perlu jawaban. Balasan tidak pernah bilang `tidak tahu` atau `belum tahu`.

Tanggal pasti yang belum diumumkan boleh disebut sebagai fakta referensi. Tidak ada tanggal, harga, atau jam yang dikarang.

## Perbaikan

File produksi yang diubah: `C:\kerja\mcp-whatsapp\gemini-reply.mjs`.

- Jika reply Gemini, termasuk saat `action` escalate, memuat fakta yang cocok dengan referensi produk aktif, fakta itu dikirim sebagai jawaban. Kalimat penampung di depan dibuang. Pertanyaan tidak dieskalasi.
- Fakta hanya diterima bila frasanya ada di referensi produk aktif, dan angka harga/jam/tanggal yang tidak ada di referensi ditolak.
- Jika Gemini hanya menulis kalimat penampung, sistem menanyakan ulang sekali dengan instruksi perbaikan. Bila referensi ternyata bisa menjawab, fakta dikirim. Bila tetap tidak ada, penampung dipakai dan pertanyaan dieskalasi.
- Prompt ditambah: `kapan buka` wajib dijawab dari status referensi; jangan mencampur kalimat penampung dengan fakta.
- Kasus refund/pembayaran/komplain tidak dipulihkan menjadi jawaban otomatis.

Listener, dashboard, folder, `chatReads`, dan komentar Urus Jadwal tidak diubah. Perubahan belum di-commit milik pekerjaan lain di `C:\kerja\mcp-whatsapp` tidak dibuang dan tidak ikut commit.

## Hasil uji kering

Tidak ada WhatsApp yang dikirim. Referensi diambil dari salinan VPS saat investigasi.

### Sebelum perbaikan

| Pertanyaan | Hasil |
| --- | --- |
| `Kapan buka` | Beberapa kali `kind=escalate`, alasan `info belum tersedia`, reply masih memuat fakta pembangunan / belum dibuka, tetapi ditandai perlu jawaban. |
| `Kapan buka kak sabak sentral land` | Beberapa kali sudah `kind=gemini` dengan fakta referensi. Kejadian live 13.13 tetap eskalasi dan hanya mengirim kalimat penampung. |
| `Harga tiket masuk berapa?` | `kind=escalate`, penampung sopan. |

### Sesudah perbaikan, minimal 3 kali

Riwayat uji: pelanggan sudah bilang mau tanya Sabak Sentral Land.

| Percobaan | Pertanyaan | kind | Perlu jawaban | Balasan |
| --- | --- | --- | --- | --- |
| 1 | Kapan buka | gemini | tidak | Masih tahap pembangunan dan belum dibuka untuk umum. |
| 2 | Kapan buka | gemini | tidak | Masih tahap pembangunan dan belum dibuka untuk umum. |
| 3 | Kapan buka | gemini | tidak | Masih tahap pembangunan, insyaallah buka tahun depan, tanggal pasti belum diumumkan. |
| 1 | Kapan. Uka | gemini | tidak | Masih tahap pembangunan dan belum dibuka untuk umum. |
| 2 | Kapan. Uka | gemini | tidak | Masih tahap pembangunan dan belum dibuka untuk umum. |
| 3 | Kapan. Uka | gemini | tidak | Belum dibuka untuk umum, masih tahap pembangunan. |
| 1 | Kapan buka kak sabak sentral land | gemini | tidak | Tanggal pasti belum diumumkan, masih tahap pembangunan, insyaallah tahun depan. |
| 2 | Kapan buka kak sabak sentral land | gemini | tidak | Masih tahap pembangunan, insyaallah tahun depan, tanggal/bulan pasti belum diumumkan. |
| 3 | Kapan buka kak sabak sentral land | gemini | tidak | Masih tahap pembangunan, insyaallah tahun depan. |
| 1 | Harga tiket masuk berapa? | escalate | ya | Untuk info tersebut, nanti saya kabarin ya, Kak. |

Semua 9 percobaan pertanyaan buka menjawab dari referensi dan tidak masuk perlu jawaban. Kasus harga tiket tetap penampung sopan dan dieskalasi. Tidak ada balasan `tidak tahu`.

Uji tambahan dengan riwayat live 13.13, termasuk balasan penampung sebelumnya, untuk `Kapan buka kak sabak sentral land`: 3/3 `kind=gemini`, fakta tahap pembangunan / tahun depan / tanggal belum diumumkan, tidak perlu jawaban. Dua percobaan sebelumnya kena HTTP 429 Gemini dan jatuh ke pesan tunggu; setelah jeda, tiga percobaan berikutnya lulus. 429 adalah batas laju API, bukan pembuangan fakta referensi.

## Tes lain

- `node --test ac98-fakta-referensi.test.mjs`: 6/6
- `node --test ac98-recover.test.mjs`: 3/3, termasuk tiket 12:51 dari nomor pemilik
- `node --test learned-qa.test.mjs`: 8/8
- `node --test publik/dashboard-api.test.mjs publik/inbox.test.mjs publik/cs-stats.test.mjs`: lulus, termasuk eskalasi nomor pemilik, komentar Urus Jadwal, folder, dan status baca dashboard
- `node --test self-chat-reference.test.mjs referensi-sync.test.mjs gemini-usage.test.mjs publik/manage.test.mjs`: 35/35
- `node gemini-dryrun.mjs`: 28/28 pada pengulangan setelah perbaikan. Satu pengulangan sebelumnya 27/28 karena refund sempat dijawab Gemini; pengulangan berikutnya refund kembali escalate.
- Web `npx tsc --noEmit`: 0 error
- Web `npm test`: 46/46
- Web `npm run build`: lulus
- Tidak ada dev server yang dinyalakan.

## Commit

- CS Airin `Alfikri27/wa-cs-urusabsenku`: `5dc1fb6e67c053cd1c0fc95865a2bd135981bb2f`
- Web `Alfikri27/urus-cs`: `8b3d3cb41bab446dd0317bd7013d2530086fd0e3` (laporan ini; kode web tidak diubah)

## File yang perlu disalin ke VPS

Setelah ditinjau, cukup:

- `/opt/urus-cs/mcp-whatsapp/gemini-reply.mjs`

Lalu restart hanya listener agar kode baru dimuat:

- `pm2 restart urus-cs-listener`

Jangan restart Chrome, jangan logout/unlink, jangan tutup tab WhatsApp Business. Bridge tidak perlu disalin untuk perbaikan ini. Web Vercel tidak perlu deploy baru.

Kode di VPS saat laporan ini ditulis masih versi lama. Listener belum memakai perbaikan sampai file disalin dan listener di-restart.

## Yang tidak dikerjakan

- Tidak deploy Vercel
- Tidak menyalin atau restart VPS
- Tidak mengirim pesan WhatsApp
- Tidak mengubah data produksi, events 13.13, atau referensi
- Tiket 13.13 yang sudah tercatat tetap ada sampai dijawab dari dashboard; perbaikan ini mencegah kejadian yang sama setelah listener memakai kode baru
