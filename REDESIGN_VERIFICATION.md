# Verifikasi Redesign & Backend PB PII

Tanggal: 27 November 2026

## Cakupan

- Tampilan: website publik dan dasbor admin dengan gaya institusional modern, minimalis, dan konsisten (navy + biru medium, putih, abu sangat muda, Plus Jakarta Sans). Gaya lama di `styles.css` sengaja dipertahankan utuh; penyesuaian visual baru diletakkan di lapisan terpisah `redesign.css` yang dimuat setelah `design.css`.
- Backend: **Supabase-only**. Variabel `PBPII_BACKEND` diabaikan, `DEFAULT_GAS_WEB_APP_URL` kosong, dan jalur `fetch(GAS_WEB_APP_URL)` dinonaktifkan. `gas/Code.gs` tetap menjadi sumber logika bisnis yang ditranspilasi ke `server/inti.cjs` oleh `scripts/bikin-inti.mjs` — bukan untuk deploy Apps Script.
- Formulir acara kustom: text, dropdown, radio, checkbox, tanggal, consent, dan unggah berkas (batas keras 3 MB).
- Kategori **Kaderisasi** otomatis masuk dasbor/admin, Feed acara, dan peta; titik lokasi acara tersedia di Feed dan PII Situation Room.
- Lampiran privat disimpan di bucket Storage Supabase `formulir`, dideskripsikan di tabel `berkas`, dan hanya dibaca kembali melalui aksi `formFile` / relay `/api/pii?berkas=<id>` dengan header `x-pii-sesi`.

## Hasil verifikasi

| Pemeriksaan | Hasil |
|---|---|
| `npm run bikin:inti` | `server/inti.cjs`: 9013 baris, 348 fungsi, 3 pola diperiksa |
| `npm run check:gas` | LULUS, 790/790 kasus |
| `POST /api/pii {action:"health"}` | `ok:true`, `spreadsheetId:"supabase"`, `masalah:[]`, versi `2026-11-27.1` |
| `npm run check:backend` | Versi backend sama dengan repo (`2026-11-27.1`) |
| E2E backend langsung | `saveActivity` → `publicForm` → `uploadFormFile` → `publicRegister` → `adminData`/`public` → `formFile` → relay lampiran → Ruang Situasi: LULUS |
| Dasbor admin → Acara | Editor memuat kategori `Kaderisasi`, jenjang `BATRA`, koordinat `-6.2088, 106.8456`, field formulir termasuk `file`; daftar acara menampilkan kategori, jenjang, titik peta, `FORM DIBUKA`, dan tautan formulir |
| Formulir peserta (browser) | Unggah `bukti-browser.txt` dan submit berhasil, kode registrasi `PII-1E6479EC`, tanpa error konsol |
| Feed `acara.html` (browser) | 2 acara tampil, tautan `formulir.html?id=...`, tautan `Lihat di peta` mengarah ke `/situasi.html#kegiatan&lat=-6.20880&lon=106.84560`, tanpa error konsol |
| PII Situation Room (browser) | Hash `#kegiatan&lat=-6.2088&lon=106.8456`: lapisan `Kegiatan PII` menampilkan 2 titik dengan jenjang `BATRA`, tanpa error konsol |
| Data uji lama | 2 acara, 2 formulir, 2 peserta, 5 baris `berkas`, 5 objek Storage `formulir`, dan 1 sesi uji sudah dihapus; bucket `formulir` kembali kosong |
| Event/formulir demo baru | Acara `Uji Coba Formulir Kaderisasi — Unggah JPG/PNG/PDF` (`8744da7e-d980-4670-9f4e-55b2ee98119d`) dan formulir `6feaa8a9-5514-4873-a4cc-fd41e62b3e21` dipertahankan di `/formulir.html?id=6feaa8a9-5514-4873-a4cc-fd41e62b3e21`. Kategori `Kaderisasi`, jenjang `BATRA`, koordinat `-6.2088, 106.8456`, 9 field dengan tiga unggahan: `.jpg,.jpeg`, `.png`, `.pdf`, masing-masing 3 MB |
| Editor formulir | Dasbor admin → Acara → Ubah menampilkan 4 preset jenis berkas (`Foto JPG/PNG`, `PDF`, `Foto + PDF`, `Semua`) plus input `accept` bebas. Klik `Foto + PDF` mengubah nilai menjadi `.pdf,.jpg,.jpeg,.png` dan hint pratinjau mengikuti; perubahan dibatalkan tanpa menyimpan |
| Validasi unggahan peserta | `terimaBerkas()` menerima `.jpg`/`.jpeg`, `.png`, dan `.pdf` sesuai aturan field, menolak ekstensi/MIME yang tidak cocok, dan membatasi 3 MB. Submit browser nyata untuk ketiga jenis berkas berhasil (kode `PII-08EE782B`) tanpa error konsol |
| Data demo setelah verifikasi | 1 pendaftaran uji, 3 lampiran, 3 baris `berkas`, dan sesi admin sementara sudah dihapus; peserta tersisa 0, objek Storage `formulir` 0, sesi uji 0. Acara/formulir demo sengaja dibiarkan agar bisa dicoba |
| Turnstile | Konfigurasi produksi dipulihkan di Supabase (`settings`: `turnstileSecret`, `turnstileSiteKey`); API lokal kembali menjawab `kind=turnstile` |
| Halaman masuk (`login.html`, `sso.html`) | Markup diseragamkan ke `.auth-shell` / `.auth-aside` / `.auth-panel` dengan gaya bersama `login-modern.css?v=2026-11-27.2` (aurora, grid animatif, orb, kartu masuk, stagger, focus lift, shine tombol, pesan pop, `prefers-reduced-motion`). Probe 320/360/390/667/768/1024/1440 px: tidak ada luapan horizontal, input ≥34 px, **captcha + tombol Masuk selalu terlihat tanpa gulir** termasuk landscape 375 px. Tombol `Lihat`/`Sembunyikan`, pesan error sukses, dan tautan kembali berfungsi; tidak ada error konsol selain CSP Turnstile lingkungan uji |
| Cache dan produksi | `CACHE_NAME` dinaikkan ke `pbpii-shell-v102` dan `/login-modern.css?v=2026-11-27.2` dimasukkan ke `APP_SHELL`. Commit juga didorong ke `main` di GitHub `labdigital-pii`, tetapi domain `pbpii.or.id` ternyata dilayani Vercel project `pbpii-new` (Git tidak terhubung), jadi produksi di-deploy langsung dari workspace ini via `vercel deploy --prod --project pbpii-new`. Terverifikasi: `/login.html` dan `sso.pbpii.or.id/` menampilkan markup baru serta CSS `login-modern.css?v=2026-11-27.2` |
| Tema menyeluruh | Lapisan baru `theme-unified.css?v=2026-11-27.3` dimuat paling akhir di beranda, acara, ibadah, profil, pustaka, privasi, feed, daftar, formulir, admin, lembaga, dan Situation Room. Memakai palet/gerak halaman masuk (navy `#071c33`, biru `#176da8`, cyan `#7ec9f4`, kartu putih, `Plus Jakarta Sans`, grid melayang, animasi `rise/float/pulse`, `prefers-reduced-motion`). `/login.html` dan `/sso.html` tetap memakai `login-modern.css`, `/tanya.html` tetap memakai tema gelapnya. `CACHE_NAME` naik ke `pbpii-shell-v103` |
| Browser tema menyeluruh | CSS termuat di semua halaman yang ditargetkan; gradien hero, nav aktif, dan tombol utama terhitung sesuai palet baru. Tidak ada luapan horizontal dan tidak ada error konsol pada beranda, feed, formulir, daftar, situasi, acara, ibadah, profil, pustaka, privasi, offline, dan lembaga. Satu error lama di `app.js` karena elemen `#footerText` tidak ada di beranda sudah diberi pengaman |

## Catatan

- Turnstile sengaja hanya dipasang pada submit pendaftaran akhir agar token tidak terpakai dua kali saat upload lampiran. Submit dengan Turnstile produksi tidak dapat diuji dari lingkungan ini karena Node tidak dapat menjangkau `challenges.cloudflare.com`; logika captcha sudah tercakup di `check:gas`. Untuk menguji lampiran, pengaturan Turnstile Supabase dinonaktifkan sementara lalu dipulihkan persis (diverifikasi: `kind=turnstile`).
- Tool browser tidak mendukung resize viewport asli, jadi responsivitas halaman masuk diuji dengan memaksa blok `@media` dari `login-modern.css` (lebar/target tinggi ditetapkan pada dokumen). Hasilnya: kartu 288–745 px, `captchaInView`/`submitInView` bernilai `true` untuk semua skenario. Satu-satunya error konsol adalah pesan CSP Turnstile (`data:,` diblokir) karena lingkungan ini tidak dapat menjangkau `challenges.cloudflare.com`; bukan berasal dari CSS/JS halaman. Halaman lain masih perlu pengecekan manual pada perangkat/browser nyata.
- Deploy tema menyeluruh ke produksi: `dpl_BMh2VXj6AF8W1cJ7CawqZyAehj9p` (Vercel project `pbpii-new`, alias `pbpii.or.id`). Terverifikasi via permintaan cache-bust: `/theme-unified.css?v=2026-11-27.3` dan `/sw.js` dengan `CACHE_NAME = pbpii-shell-v103`.
- Kredensial Supabase dan kunci Turnstile tidak disimpan di repository; keduanya berasal dari environment/secret manager.
