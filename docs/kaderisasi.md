# Dashboard Kaderisasi PB PII

Dokumen ini menjelaskan arsitektur, urutan penerapan, cara membuat akun, dan
batas integrasi Dashboard Kaderisasi. Dashboard ini **memakai ulang** ekosistem
yang sudah berjalan (`kader`, `activities`, `forms`, `participants`, `sessions`,
`audit_log`, `/api/wilayah`, dan tema PII). Tidak ada tabel event, peserta, atau
akun baru yang menduplikasi sistem lama.

## 1. Alamat dan berkas

| Bagian | Berkas |
| --- | --- |
| Halaman | `/kaderisasi` dan `/app/kaderisasi` → `kaderisasi.html` |
| Backend | `api/kaderisasi.js` (satu-satunya pintu data) |
| Migrasi | `supabase/migrations/0014_kaderisasi.sql` |
| Provisi akun | `scripts/buat-akun-kaderisasi.mjs` |
| Klien API | `kaderisasi-api.js` |
| Kerangka aplikasi | `kaderisasi-app.js` |
| Modul tampilan | `kaderisasi-ringkasan.js`, `kaderisasi-kader.js`, `kaderisasi-riwayat.js`, `kaderisasi-program.js`, `kaderisasi-peta.js`, `kaderisasi-impor.js`, `kaderisasi-laporan.js`, `kaderisasi-superadmin.js` |
| Baca/tulis CSV & XLSX | `kaderisasi-berkas.js` |
| Gaya | `kaderisasi-dashboard.css` (+ `aksen-pii.css` untuk warna PII) |

Rute, `maxDuration`, dan header `no-store` diatur di `vercel.json`. Berkas
dashboard terdaftar di cache service worker (`sw.js`) supaya pembaruan tidak
tertahan cache lama.

## 2. Arsitektur data

Migrasi `0014` hanya **menambah**. Tidak ada kolom/tabel lama yang dihapus atau
diganti namanya.

- `kader` (tabel lama, akun login) mendapat kolom:
  `role`, `must_change_password`, `password_changed_at`, `aktif`,
  `diarsip_pada`.
- `kader_profil` — biodata tambahan 1:1 dengan `kader`
  (`kader_id` unik, wilayah provinsi/kabupaten/kecamatan, kontak, kampus,
  foto, catatan). Memuat kolom generated `telepon_normal` untuk dedupe telepon
  (`62…` dinormalkan menjadi `0…`).
- `kader_riwayat` — riwayat Training/Ta'lim/Kursus dalam satu tabel
  ternormalisasi. `jenis` (`training`/`talim`/`kursus`) dikunci CHECK agar
  berpasangan dengan `jenjang` yang sah, plus unique index untuk mencegah
  duplikat.
- `kader_lembaga` — riwayat kelembagaan PK/PD/PW/PB.
- `kader_impor` — riwayat/impor log (berkas, modus, total, sukses, gagal,
  ringkasan).
- `participants` (tabel lama) mendapat kolom pendukung verifikasi:
  `asal_wilayah`, `status_diubah_pada`, `status_diubah_oleh`,
  `diverifikasi_pada`, `diverifikasi_oleh`. Status peserta tetap memakai kolom
  `status` yang sudah ada.
- `audit_log` (dari `0011`) menampung jejak `kaderisasi.*`.

RLS diaktifkan pada tabel baru tanpa policy, `anon`/`authenticated` dicabut,
dan hanya `service_role` (dipakai server) yang boleh mengakses — pola yang sama
dengan migrasi `0002`.

Fungsi agregat:

- `pii_kader_peta(...)` — seluruh angka peta (provinsi, kabupaten/kota, jenis,
  kelembagaan) dihitung di SQL, bukan dengan mengunduh seluruh baris kader.
- `pii_kader_ringkasan(...)` — angka kartu ringkasan.

## 3. Autentikasi, sesi, dan RBAC

- Sesi memakai tabel `sessions` yang sudah ada:
  - `kind = 'kaderisasi'` → `subject` = `kader.id`.
  - `kind = 'admin'` (dari `/login`) → cookie `pbpii_admin_token` berlaku
    sebagai Superadmin.
- Token sesi kaderisasi disimpan di cookie **HttpOnly** `pbpii_kaderisasi_token`
  (`Secure` saat HTTPS, `SameSite=Strict`). Browser tidak pernah menerima token
  atau hash kata sandi.
- CSRF memakai double-submit: cookie `__Host-csrf` + header `X-CSRF-Token`,
  disiapkan lewat `GET /api/kaderisasi?csrf=1`.
- Peran yang diizinkan masuk: `BIDANG_KADERISASI` dan `SUPERADMIN`. Peran lain
  ditolak dan dicatat ke audit.
- Login pertama dengan `must_change_password = true` dipaksa mengganti kata
  sandi sebelum modul lain terbuka.
- Superadmin dapat mengubah peran, mereset kata sandi (memaksa ganti saat login
  berikutnya), serta mengaktifkan/menonaktifkan akun. Menonaktifkan akun juga
  memutus seluruh sesinya.
- Kata sandi memakai bcrypt lewat RPC lama `pii_bcrypt_hash` /
  `pii_bcrypt_verify` (prefix `bcrypt$`). Hash SHA-256 lama (250 putaran) masih
  dapat diverifikasi agar akun lama tidak terkunci.
- Semua aksi sensitif menulis ke `audit_log` dengan awalan `kaderisasi.`
  (masuk, gagal masuk, ganti sandi, CRUD kader, riwayat, lembaga, status
  peserta, impor, perubahan peran, reset sandi, aktif/nonaktif).
- Penghapusan kader bersifat **arsip lunak** (`aktif = false` +
  `diarsip_pada`), bukan hapus permanen.

## 4. Urutan penerapan

1. **Migrasi database** (wajib lebih dulu):

   ```powershell
   # dengan Supabase CLI yang sudah tertaut ke proyek
   supabase db push
   ```

   Atau jalankan isi `supabase/migrations/0014_kaderisasi.sql` lewat SQL Editor
   proyek Supabase. Migrasi bersifat idempoten (`if not exists`), aman diulang.

2. **Variabel lingkungan** di Vercel (Production & Preview):
   `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (atau `SUPABASE_SERVICE_ROLE_KEY`),
   `TURNSTILE_SITE_KEY`/secret bila captcha dipakai. Jangan pernah menaruh
   service key di berkas frontend.

3. **Deploy** `api/kaderisasi.js`, `kaderisasi.html`, seluruh `kaderisasi-*.js`,
   `kaderisasi-dashboard.css`, `vercel.json`, dan `sw.js`.

4. **Buat akun** Bidang Kaderisasi (setelah migrasi). Kata sandi hanya dibaca
   dari lingkungan dan tidak pernah ditulis ke repo:

   ```powershell
   $env:KADERISASI_PASSWORD = '<kata-sandi-awal-dari-pengurus>'
   node scripts/buat-akun-kaderisasi.mjs
   ```

   Variabel opsional: `KADERISASI_EMAIL` (bawaan
   `kaderisasi@pbpii.or.id`), `KADERISASI_NAMA`, `KADERISASI_USERNAME`
   (bawaan `kaderisasi`), `KADERISASI_ROLE` (`BIDANG_KADERISASI` atau
   `SUPERADMIN`). Skrip hanya mencetak status, bukan sandi atau hash.
   Akun dibuat dengan `must_change_password = true`.

5. **Verifikasi**: masuk di `/kaderisasi`, ganti kata sandi saat diminta,
   periksa Database Kader, Riwayat, Program, Pendaftar, Peta, Impor, Laporan,
   dan (untuk Superadmin) Manajemen Pengguna + Audit.

## 5. Aksi backend

`api/kaderisasi.js` memakai router aksi pada `POST /api/kaderisasi`:

- Sesi/akun: `masuk`, `keluar`, `aku`, `gantiSandi`.
- Ringkasan & peta: `ringkasan`, `peta`.
- Kader: `kaderList`, `kaderDetail`, `kaderSimpan`, `kaderArsip`,
  `kaderJejak`.
- Riwayat/lembaga: `riwayatList`, `riwayatSimpan`, `riwayatHapus`,
  `lembagaList`, `lembagaSimpan`, `lembagaHapus`.
- Program/pendaftar: `programList`, `pendaftarList`, `pendaftarStatus`,
  `pendaftarTautkan`, `pendaftarKaderBaru`.
- Impor/ekspor: `ekspor`, `impor`, `imporRiwayat`.
- Superadmin: `auditList`, `penggunaList`, `penggunaSetRole`,
  `penggunaResetSandi`.

`GET /api/kaderisasi?csrf=1` menyiapkan token CSRF; `?konfig=1` mengirim site
key captcha publik saja.

## 6. Peta persebaran

- Geometri provinsi memakai aset yang sudah ada di repo; agregat berasal dari
  `kader_profil` (provinsi + kabupaten/kota).
- Tidak ada koordinat rumah, alamat, atau titik acak. Peta hanya menampilkan
  agregat.
- Filter: pencarian, tahun riwayat, jenis riwayat, jenjang, dan kelembagaan.
- Provinsi tanpa polygon tetap muncul di panel samping dengan angka, tanpa
  bentuk yang dikarang.

## 7. Impor dan ekspor

- Format: CSV dan XLSX. Pembacaan/penulisan dilakukan di browser
  (`kaderisasi-berkas.js`); XLSX ditulis sebagai ZIP tanpa kompresi dan dibaca
  memakai `DecompressionStream` (peramban modern). Tidak memakai SheetJS.
- Alur impor: unggah → pemetaan kolom → pratinjau validasi → konfirmasi →
  laporan sukses/gagal. Validasi **diulang di server**; tidak ada penimpaan
  diam-diam. Modus `tambah` atau `perbarui` dipilih eksplisit.
- Deteksi duplikat memakai email dan telepon ternormalisasi.
- Ekspor dibatasi maksimum 5.000 baris per berkas.

## 8. Batas integrasi (yang tidak dikerjakan di dashboard)

Bagian berikut sengaja **tidak** diduplikasi dan tetap dikelola di sistem lama:

- **Pembuatan program/event** tetap di modul Acara (`activities`, kategori
  `kaderisasi`). Dashboard hanya membaca program dan mengelola pendaftar.
- **Pendaftaran publik** tetap lewat formulir yang sudah ada; datanya masuk ke
  `participants` dan tampil di modul Pendaftar.
- **Wilayah** memakai `/api/wilayah`; tidak ada tabel wilayah baru.
- **Geometri peta** hanya tersedia untuk 33 provinsi. `Kalimantan Utara`,
  `Papua Selatan`, `Papua Tengah`, `Papua Pegunungan`, dan `Papua Barat Daya`
  belum memiliki polygon di aset repo; provinsi tersebut ditampilkan di panel
  samping dengan angka tanpa bentuk.
- **Ekspor** dibatasi 5.000 baris; untuk data lebih besar perlu ekspor bertahap
  atau penambahan pekerjaan latar.
- **Akun** dibuat lewat skrip server, bukan pendaftaran mandiri.

## 9. Keamanan dan operasi

- Service role key hanya di server (Vercel env). Frontend tidak memuat kunci,
  hash, atau data pribadi sensitif di luar yang diperlukan tampilan.
- Semua input divalidasi di server (panjang, enum, tanggal, tahun, kode
  wilayah). Query memakai parameter PostgREST, bukan string SQL mentah.
- Pembatas laju memakai RPC `pii_rate_limit`; aksi baca tidak ikut dibatasi.
- Respons galat ke pengguna bersifat umum; detail internal hanya masuk log
  server.
- Untuk rollback: arsipkan data, lalu jalankan pernyataan `drop`/`alter` yang
  didokumentasikan di bagian atas `0014_kaderisasi.sql` (hanya bila benar-benar
  diperlukan). Karena migrasi hanya menambah, rollback tidak memengaruhi fitur
  lama.

## 10. Pengujian

Perintah yang relevan:

```powershell
npm run check:api
npm run check:tanya
npm run check:images
npm run check:paritas
node --check api/kaderisasi.js
```

`check:backend` memerlukan URL Apps Script yang aktif; tanpa itu pemeriksaan
dilewati. `check:gas` memiliki batas waktu yang bergantung tanggal dan tidak
terkait dashboard ini.
