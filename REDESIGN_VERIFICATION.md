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
| `node scripts/ceksb.mjs` | `ok:true`, `spreadsheetId:"supabase"`, `masalah:[]`, versi `2026-11-27.1` |
| `npm run check:backend` | Versi backend sama dengan repo (`2026-11-27.1`) |
| E2E backend langsung | `saveActivity` → `publicForm` → `uploadFormFile` → `publicRegister` → `adminData`/`public` → `formFile` → relay lampiran → Ruang Situasi: LULUS |
| Dasbor admin → Acara | Editor memuat kategori `Kaderisasi`, jenjang `BATRA`, koordinat `-6.2088, 106.8456`, field formulir termasuk `file`; daftar acara menampilkan kategori, jenjang, titik peta, `FORM DIBUKA`, dan tautan formulir |
| Formulir peserta (browser) | Unggah `bukti-browser.txt` dan submit berhasil, kode registrasi `PII-1E6479EC`, tanpa error konsol |
| Feed `acara.html` (browser) | 2 acara tampil, tautan `formulir.html?id=...`, tautan `Lihat di peta` mengarah ke `/situasi.html#kegiatan&lat=-6.20880&lon=106.84560`, tanpa error konsol |
| PII Situation Room (browser) | Hash `#kegiatan&lat=-6.2088&lon=106.8456`: lapisan `Kegiatan PII` menampilkan 2 titik dengan jenjang `BATRA`, tanpa error konsol |
| Data uji | 2 acara, 2 formulir, 2 peserta, 5 baris `berkas`, 5 objek Storage `formulir`, dan 1 sesi uji sudah dihapus; bucket `formulir` kembali kosong |
| Turnstile | Konfigurasi produksi dipulihkan di Supabase (`settings`: `turnstileSecret`, `turnstileSiteKey`); API lokal kembali menjawab `kind=turnstile` |
| Halaman masuk (`login.html`, `sso.html`) | Probe iframe 320/360/390/768/1024/1440 px: `scrollWidth == clientWidth`, kartu 265–440 px terpusat, input ≥42 px, tombol Masuk terlihat tanpa gulir pada layout portrait; landscape 375 px masih perlu gulir ±20 px |

## Catatan

- Turnstile sengaja hanya dipasang pada submit pendaftaran akhir agar token tidak terpakai dua kali saat upload lampiran. Submit dengan Turnstile produksi tidak dapat diuji dari lingkungan ini karena Node tidak dapat menjangkau `challenges.cloudflare.com`; logika captcha sudah tercakup di `check:gas` dan konfigurasi produksi sudah dipulihkan.
- Verifikasi lebar 320/360/390 px untuk halaman masuk sudah dilakukan lewat probe iframe same-origin (media query mengikuti lebar iframe); tool browser tidak mendukung resize viewport asli dan Playwright/Puppeteer tidak tersedia. Halaman lain masih perlu pengecekan manual pada perangkat/browser nyata.
- Kredensial Supabase dan kunci Turnstile tidak disimpan di repository; keduanya berasal dari environment/secret manager.
