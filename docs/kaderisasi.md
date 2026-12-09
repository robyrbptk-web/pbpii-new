# Dashboard Kaderisasi PB PII

Dokumen ini menjelaskan arsitektur, urutan penerapan, cara membuat akun, dan
batas integrasi Dashboard Kaderisasi. Dashboard ini **memakai ulang** ekosistem
yang sudah berjalan (`kader`, `activities`, `forms`, `participants`, `sessions`,
`audit_log`, `/api/wilayah`, dan tema PII). Tidak ada tabel event, peserta, atau
akun baru yang menduplikasi sistem lama.

## 1. Alamat dan berkas

| Bagian | Berkas |
| --- | --- |
| Halaman | `/` (subdomain kaderisasi) dan `/kaderisasi`, `/app/kaderisasi` → `kaderisasi.html` |
| Backend | `api/kaderisasi.js` (satu-satunya pintu data) |
| Migrasi | `supabase/migrations/0014_kaderisasi.sql`, `supabase/migrations/0015_kaderisasi_organisasi_lokasi.sql`, `supabase/migrations/0016_kaderisasi_lokasi_koordinat_check.sql` |
| Provisi akun | `scripts/buat-akun-kaderisasi.mjs` |
| Klien API | `kaderisasi-api.js` |
| Kerangka aplikasi | `kaderisasi-app.js` |
| Modul tampilan | `kaderisasi-ringkasan.js`, `kaderisasi-kader.js`, `kaderisasi-riwayat.js`, `kaderisasi-program.js`, `kaderisasi-peta.js`, `kaderisasi-organisasi.js`, `kaderisasi-impor.js`, `kaderisasi-laporan.js`, `kaderisasi-superadmin.js` |
| Baca/tulis CSV & XLSX | `kaderisasi-berkas.js` |
| Gaya | `kaderisasi-dashboard.css` (+ `aksen-pii.css` untuk warna PII) |

Rute, `maxDuration`, dan header `no-store` diatur di `vercel.json`. Berkas
dashboard terdaftar di cache service worker (`sw.js`) supaya pembaruan tidak
tertahan cache lama.

### 1.1 Alamat resmi dan migrasi subdomain

| Alamat | Status | Perilaku |
| --- | --- | --- |
| `https://kaderisasi.pbpii.or.id/` | **Aktif** | Rewrite host-scoped ke `kaderisasi.html` (alias menunjuk deploy production terbaru) |
| `https://kaderisasi.pbpii.or.id/kaderisasi` | Kanonis | Redirect 307 ke `/` (query dipertahankan) |
| `https://kaderisasi.pbpii.or.id/app/kaderisasi` | Kanonis | Redirect 307 ke `/` |
| `https://pbpii.or.id/kaderisasi` | Lama | Redirect 307 ke `https://kaderisasi.pbpii.or.id/` (query dipertahankan browser; fragmen ikut terbawa) |

- Modul ini **bukan aplikasi terpisah**: satu project Vercel `pbpii-new`
  melayani `pbpii.or.id`, `www`, `sso`, dan `kaderisasi` (subdomain). Tidak ada
  project/deploy baru dan tidak ada perubahan skema database.
- `vercel.json` memakai `has: [{ type: "host", value: "kaderisasi\\.pbpii\\.or\\.id" }]`
  pada rewrite akar dan header, sehingga domain utama tidak terpengaruh.
- Subdomain mengirim `X-Robots-Tag: noindex, nofollow` dan `Cache-Control:
  no-store` pada halaman akar agar dashboard privat tidak diindeks/cache.
- Cookie sesi (`pbpii_kaderisasi_token`, `__Host-csrf`) bersifat host-only dan
  `SameSite=Strict`. Karena UI/API selalu satu origin, tidak ada perubahan
  cookie lintas domain. Login di domain lama **tidak** otomatis pindah ke
  subdomain (sesi terpisah per host); pengguna cukup masuk sekali di alamat
  baru.
- Pemeriksaan `Origin` di `api/kaderisasi.js` dan `api/pii.js` membandingkan
  origin dengan header host permintaan (bukan daftar domain tetap), jadi
  subdomain langsung diterima tanpa allowlist tambahan.
- Tautan undangan dibentuk dari host aktif (`tautanUndangan()` di
  `kaderisasi-organisasi.js`): di subdomain menjadi
  `https://kaderisasi.pbpii.or.id/?undangan=…`, di domain lama tetap
  `/kaderisasi?undangan=…`.

**Status pemasangan:** CNAME `kaderisasi` sudah aktif, domain sudah terpasang di
project Vercel `pbpii-new`, dan alias `kaderisasi.pbpii.or.id` otomatis mengikuti
deploy production terbaru. Redirect domain lama (`/kaderisasi`,
`/kaderisasi.html`, dan `/app/kaderisasi` → subdomain) sudah diaktifkan di
`vercel.json` dan diuji pada deploy ini. HSTS sudah `includeSubDomains`, jadi
subdomain wajib HTTPS (Vercel menyediakan sertifikat otomatis).


## 2. Arsitektur data

Migrasi `0014` dan `0015` hanya **menambah**. Tidak ada kolom/tabel lama yang dihapus atau
diganti namanya.

### 2.1 Migrasi 0014 (dasar kaderisasi)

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

### 2.2 Migrasi 0015 (organisasi, undangan, lokasi, audit)

- `kaderisasi_organisasi` — identitas PB/PW/PD/PK dengan `tingkat`, `induk_id`, `kode_wilayah`.
- `kaderisasi_pengguna` — penugasan akun ke organisasi (`role`, `cakupan_wilayah`, `dapat_undang`, `ditugaskan_oleh`).
- `kaderisasi_undangan` — undangan pengelola dengan `token_hash`, `kedaluwarsa_pada`, `status`, hierarki validasi.
- `kader_lokasi` — koordinat kader (`latitude`, `longitude`, `akurasi`, `sumber`, alamat lengkap, kode wilayah, `diverifikasi`).
- `kader_lokasi_riwayat` — riwayat perubahan lokasi.
- `kaderisasi_akses_log` — log akses koordinat/biodata sensitif (`jenis_akses`: `lokasi`/`biodata`/`profil_lengkap`).
- `kaderisasi_geocache` — cache geocoding (Nominatim) dengan `query_hash`, `latitude`, `longitude`, `provider`.

RLS diaktifkan pada semua tabel baru tanpa policy, `anon`/`authenticated` dicabut,
dan hanya `service_role` (dipakai server) yang boleh mengakses — pola yang sama
dengan migrasi `0002`.

### 2.2a Migrasi 0016 (validasi koordinat)

- Menambah CHECK constraint `latitude` (-90..90) dan `longitude` (-180..180) pada `kader_lokasi` bila belum ada.
- Menambah indeks parsial `kader_lokasi_terverifikasi_idx` dan indeks `kader_lokasi_diubah_idx`.
- Non-destruktif: tidak mengganti nama tabel/kolom dan tidak menghapus data. Validasi ketat wilayah Indonesia (-11..6, 95..141) tetap di API.

Fungsi agregat & bantuan:

- `pii_kader_peta(...)` — angka peta agregat per provinsi/kabupaten (dari 0014).
- `pii_kader_ringkasan(...)` — angka kartu ringkasan (dari 0014).
- `pii_kaderisasi_cek_akses_organisasi(p_actor_id, p_target_org_id, p_aksi)` — validasi hierarki (PB→semua, PW→PD/PK di bawahnya, PD→PK di bawahnya, PK→sendiri).
- `pii_kaderisasi_organisasi_terjangkau(p_actor_id)` — daftar organisasi yang bisa diakses user (rekursif ke seluruh turunan).

Audit organisasi/kaderisasi menulis ke `audit_log` lama (`0011`); tidak ada tabel audit baru.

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

   Atau jalankan isi `supabase/migrations/0014_kaderisasi.sql` lalu `supabase/migrations/0015_kaderisasi_organisasi_lokasi.sql` lewat SQL Editor
   proyek Supabase. Migrasi bersifat idempoten (`if not exists`), aman diulang.
   **0015 harus dijalankan setelah 0014** karena merujuk tabel `kader`, `kader_profil`, dsb.

   Validasi lokal (Docker Postgres) sebelum push:

   ```powershell
   # terapkan seluruh migrasi ke database kosong, lalu jalankan uji
   psql -U postgres -d pbpii -v ON_ERROR_STOP=1 -f supabase/tests/test-migrasi.sql
   ```

   `test-migrasi.sql` memeriksa jumlah organisasi terjangkau, hierarki akses
   PB/PW/PD/PK, RPC peta/ringkasan, bcrypt, undangan, dan lokasi. Jangan
   dijalankan pada database produksi (berisi data uji).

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
   `SUPERADMIN`), `KADERISASI_ORGANISASI` (bawaan `org-pb-pii`), dan
   `KADERISASI_ORGANISASI_ROLE` (bawaan `KADERISASI_PB`). Skrip hanya
   mencetak status, bukan sandi atau hash. Akun dibuat dengan
   `must_change_password = true` dan otomatis diberi penugasan PB PII agar
   seluruh data nasional dapat dikelola.

5. **Setup organisasi awal** (opsional, sudah ada data seed di 0015):
   - PB PII sudah dibuat otomatis (`org-pb-pii`).
   - 38 PW disiapkan (Aceh s.d. Papua Barat Daya).
   - Superadmin/PB dapat menambah PD/PK via modul "Manajemen Organisasi".

6. **Verifikasi**: masuk di `/kaderisasi`, ganti kata sandi saat diminta,
   periksa Database Kader, Riwayat, Program, Pendaftar, **Peta (marker)**, **Organisasi**, **Undangan**, Impor, Laporan,
   dan (untuk Superadmin) Manajemen Pengguna + Audit.

## 5. Aksi backend

`api/kaderisasi.js` memakai router aksi pada `POST /api/kaderisasi`:

- Sesi/akun: `masuk`, `keluar`, `aku`, `gantiSandi`.
- Ringkasan & peta (agregat): `ringkasan`, `peta`.
- Kader: `kaderList`, `kaderDetail`, `kaderSimpan`, `kaderArsip`,
  `kaderJejak`. `kaderSimpan` menerima `riwayat[]` opsional (maks 20 baris)
  untuk menyimpan Riwayat TTK langsung dari formulir Tambah Kader; seluruh
  baris divalidasi sebelum baris kader dibuat, dan baris kader di-rollback bila
  profil/riwayat gagal ditulis.
- Riwayat/lembaga: `riwayatList`, `riwayatSimpan`, `riwayatHapus`,
  `lembagaList`, `lembagaSimpan`, `lembagaHapus`.
- Program/pendaftar: `programList`, `pendaftarList`, `pendaftarStatus`,
  `pendaftarTautkan`, `pendaftarKaderBaru`.
- Impor/ekspor: `ekspor`, `impor`, `imporRiwayat`.
- Superadmin: `auditList`, `penggunaList`, `penggunaSetRole`,
  `penggunaResetSandi`.
- **Organisasi & Undangan** (baru):
  - `organisasiList`, `organisasiDetail`, `organisasiSimpan`, `organisasiHapus` (Superadmin/PB)
  - `undanganBuat`, `undanganLihat`, `undanganTerima`, `undanganTolak`, `undanganList`, `undanganCabut`
  - `penggunaKaderisasiList`, `penggunaKaderisasiNonaktifkan`
- **Lokasi Kader** (baru):
  - `lokasiGeocode` — geocoding alamat → koordinat (dengan cache)
  - `lokasiSimpan` — simpan/perbarui koordinat kader (dengan riwayat)
  - `lokasiDetail` — ambil detail lokasi (catat akses)
  - `lokasiHapus` — hapus lokasi kader
- **Peta Marker** (baru):
  - `petaKaderList` — daftar kader dengan koordinat untuk marker (filter, search, clustering-ready, batas 2000)
  - `petaKaderStatistik` — statistik real-time untuk panel samping

`GET /api/kaderisasi?csrf=1` menyiapkan token CSRF; `?konfig=1` mengirim site
key captcha publik saja.

## 6. Peta persebaran (versi marker + clustering)

- **Tanpa kunci API**: Basemap memakai **Esri World Street Map** sebagai utama, dengan **Esri World Topographic** dan **Esri World Imagery** sebagai pilihan/fallback melalui pemilih lapisan di kanan bawah peta. Atribusi penyedia selalu tampil. Endpoint `tile.openstreetmap.org` publik **tidak dipakai** karena kebijakan pemakaiannya melarang aplikasi pihak ketiga dan sering menghasilkan HTTP 403 "Access blocked"; CARTO raster juga tidak dipakai karena ubinnya ber-watermark "API KEY REQUIRED" meski merespons HTTP 200. Penyedia dapat diganti hanya dengan mengubah `BASEMAP_LIST` di `kaderisasi-peta.js`.
- **Penanganan gangguan penyedia**: Bila ubin gagal dimuat berulang kali, peta otomatis beralih ke penyedia berikutnya dan menampilkan status penyedia aktif. Jika semua gagal, muncul banner informatif dengan tombol **Coba lagi**.
- **Tampilan peta modern**: Leaflet + Esri World Street Map, zoom/pan lancar, tombol kembali ke tampilan nasional.
- **Marker per kader**: Setiap kader dengan koordinat valid ditampilkan sebagai marker (foto profil atau avatar inisial berwarna sesuai tier organisasi).
- **Clustering otomatis**: Area padat digabung menjadi cluster berangka; klik cluster → zoom dan pecah ke marker individual.
- **Kartu profil interaktif**: Klik marker → menampilkan kartu profil dengan foto, nama, ID, domisili, riwayat Training/Ta'lim/Kursus, kelembagaan, dan tombol "Lihat Profil Lengkap" / "Atur Lokasi". Pada layar ≥1024 px kartu tampil di panel samping kanan; pada tablet/ponsel tampil sebagai bottom sheet.
- **Pencarian & filter**: Search bar untuk nama/ID/wilayah; filter jenis riwayat, jenjang, kelembagaan, tahun; hanya kader dengan koordinat.
- **Statistik real-time mengikuti filter**: Total kader aktif, kader terpetakan, belum punya koordinat, jumlah provinsi/kabupaten terpetakan, lokasi terverifikasi, dan persentase terpetakan. Semua angka memakai himpunan kandidat yang sama dengan marker/list sehingga konsisten saat filter berubah.
- **Editor lokasi kader**: Dari detail kader, kartu peta, atau daftar "Belum Punya Koordinat". Bisa mencari alamat (geocoding Nominatim dengan cache server), tempel koordinat, klik/geser pin, atau pakai lokasi perangkat. Tingkat akurasi dipilih sesuai kepercayaan (alamat lengkap, kelurahan, kecamatan, kabupaten/kota, atau manual). Koordinat di luar wilayah Indonesia ditolak.
- **Geocoding dengan cache**: Alamat dikonversi ke koordinat via Nominatim (OpenStreetMap) **di server**, hasil disimpan di `kaderisasi_geocache` untuk menghindari permintaan berulang. Browser tidak memanggil Nominatim langsung.
- **Impor koordinat massal**: Tombol **Impor Koordinat** menerima CSV `kader_id,latitude,longitude,akurasi` (maks 300 baris/proses, validasi batas Indonesia, konkurensi 3). Setiap baris disimpan lewat `lokasiSimpan` dengan `sumber=import`.
- **Privasi lokasi**: Tampilan default hanya sampai kabupaten/kecamatan. Tier `penuh` (PB/Superadmin) melihat koordinat presisi; `terbatas` (PW/PD) mendapat koordinat dibulatkan ±100 m; `wilayah` (PK) dibulatkan ±1 km dan alamat hanya sampai kabupaten. Field kelurahan tidak dikirim ke client pada tier non-penuh. Akses lokasi dicatat di `kaderisasi_akses_log`.
- **Provinsi tanpa polygon**: Tetap dihitung angkanya di statistik, ditampilkan di daftar tanpa batas peta.
- **Responsif**: Sidebar tetap 272 px berdampingan konten pada layar ≥1024 px. Di bawah 1024 px sidebar berubah menjadi drawer (tombol menu + tirai), panel statistik peta berpindah ke bawah, filter diciutkan, dan kartu profil peta menjadi bottom sheet. Tidak ada luapan horizontal.
- **Panduan lengkap**: Lihat `docs/panduan-kaderisasi.html` dan `docs/Panduan-Kaderisasi-PB-PII.pdf` (dengan tangkapan layar cara menggunakan fitur peta dan seluruh fitur dashboard).

## 7. Impor dan ekspor

- Format: CSV dan XLSX. Pembacaan/penulisan dilakukan di browser
  (`kaderisasi-berkas.js`); XLSX ditulis sebagai ZIP tanpa kompresi dan dibaca
  memakai `DecompressionStream` (peramban modern). Tidak memakai SheetJS.
- Alur impor: unggah → pemetaan kolom → pratinjau validasi → konfirmasi →
  laporan sukses/gagal. Validasi **diulang di server**; tidak ada penimpaan
  diam-diam. Modus `tambah` atau `perbarui` dipilih eksplisit.
- Deteksi duplikat memakai email dan telepon ternormalisasi.
- Ekspor dibatasi maksimum 5.000 baris per berkas.

## 7. Organisasi Bertingkat & Sistem Undangan

### 7.1 Struktur Hierarki

```
PB PII (KADERISASI_PB)
├── PW PII Provinsi (KADERISASI_PW)
│   ├── PD PII Kabupaten/Kota (KADERISASI_PD)
│   │   ├── PK PII Komisariat (KADERISASI_PK)
│   │   └── PK lainnya
│   └── PD lainnya
└── PW lainnya
```

Data organisasi disimpan di `kaderisasi_organisasi` dengan kolom `tingkat` (PB/PW/PD/PK) dan `induk_id` untuk hubungan parent-child. Data awal 38 PW disertakan di migrasi 0015.

### 7.2 Peran & Kewenangan

| Peran | Label | Dapat mengundang | Cakupan akses |
|-------|-------|------------------|---------------|
| `KADERISASI_PB` | Kaderisasi PB | `KADERISASI_PW` | Nasional (semua kader, semua organisasi) |
| `KADERISASI_PW` | Kaderisasi PW | `KADERISASI_PD` | Provinsi (hanya kader & org di bawah PW ini) |
| `KADERISASI_PD` | Kaderisasi PD | `KADERISASI_PK` | Kabupaten/Kota (hanya kader & org di bawah PD ini) |
| `KADERISASI_PK` | Kaderisasi PK | — | Komisariat (hanya kader di PK ini) |

- **Validasi backend**: Setiap aksi undangan/CRUD organisasi divalidasi hierarki di server (`pii_kaderisasi_cek_akses_organisasi`). Frontend hanya menyembunyikan tombol; keamanan ada di API.
- **Satu akun, banyak penugasan**: Akun bisa punya penugasan di beberapa organisasi (`kaderisasi_pengguna`), tapi setiap penugasan punya `role` dan `cakupan_wilayah` eksplisit.
- **Tidak bisa naikkan role sendiri**: `penggunaSetRole` hanya Superadmin; user biasa tidak punya akses mengubah role/aktif sendiri.

### 7.3 Alur Undangan

1. **Pengundang** (mis. PB) membuka modul "Manajemen Undangan" → "Undang Pengelola".
2. Isi: email, nama, organisasi target (harus anak dari organisasi pengundang), role target.
3. Sistem buat record `kaderisasi_undangan` dengan `token` (hash disimpan, token asli dikembalikan untuk testing; produksi kirim via email).
4. Token berlaku 7 hari, sekali pakai, status `menunggu`.
5. **Penerima** membuka `https://kaderisasi.pbpii.or.id/?undangan=<token>` (atau tautan domain lama `/kaderisasi?undangan=<token>` sebelum migrasi) → sistem memverifikasi token hash dan menampilkan organisasi/peran.
6. Jika email belum punya akun → penerima membuat kata sandi sendiri (minimal 10 karakter, huruf dan angka); akun dibuat dengan `role: BIDANG_KADERISASI` dan langsung aktif.
7. Jika email sudah punya akun → kata sandi lama tetap berlaku; undangan hanya menambah penugasan.
8. Buat/perbarui penugasan di `kaderisasi_pengguna` dengan `organisasi_id`, `role`, `ditugaskan_oleh`.
9. Penerima login dengan email + kata sandi → dashboard terbuka sesuai organisasi penugasan.

Token tidak dikirim lewat email oleh aplikasi ini (belum ada penyedia email); pengundang dapat menyalin tautan dari detail undangan untuk diteruskan lewat kanal resmi.

### 7.4 Manajemen Undangan

Modul "Manajemen Undangan" menampilkan: email, nama, organisasi, role, pengundang, status (menunggu/diterima/ditolak/kedaluwarsa/dicabut), tanggal, dan tautan token untuk undangan yang masih menunggu. Aksi: cabut (hanya menunggu), detail. Semua tertulis ke `audit_log`.

### 7.5 Dashboard per Tingkat

Login otomatis arahkan ke dashboard dengan judul sesuai organisasi penugasan:
- PB: "MANAJEMEN KADERISASI — PB PII"
- PW: "MANAJEMEN KADERISASI — PW PII [NAMA PROVINSI]"
- PD: "MANAJEMEN KADERISASI — PD PII [NAMA KABUPATEN/KOTA]"
- PK: "MANAJEMEN KADERISASI — PK PII [NAMA KOMISARIAT]"

Cakupan data dihitung di server (`lingkupKader`): kader yang ditugaskan pada organisasi terjangkau **atau** profil wilayahnya berada di bawah organisasi tersebut (PW memakai kode provinsi, PD kabupaten, PK kelurahan). PB/Superadmin melihat seluruh data. Filter ini berlaku untuk daftar kader, riwayat, kelembagaan, ekspor, dan peta.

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
node --check kaderisasi-organisasi.js
node --check kaderisasi-peta.js
```

`check:backend` memerlukan URL Apps Script yang aktif; tanpa itu pemeriksaan
dilewati. `check:gas` memiliki batas waktu yang bergantung tanggal dan tidak
terkait dashboard ini.

### Pengujian manual wajib (setelah deploy & migrasi)

1. **Peta marker**:
   - Buka modul Peta → klik "Terapkan Filter" → marker muncul.
   - Klik marker → kartu profil tampil dengan foto/avatar, nama, domisili, riwayat TTK, kelembagaan.
   - Klik "Lihat Profil Lengkap" → navigasi ke Database Kader dengan filter ID.
   - Cari nama kader di search bar → peta zoom ke marker, buka kartu.
   - Filter jenis riwayat/jenjang/kelembagaan → marker tersaring.
   - Cluster: zoom out di area padat → cluster berangka; klik → zoom in & pecah.

2. **Organisasi & Undangan**:
   - Login sebagai PB/Superadmin → buka "Manajemen Organisasi" → tambah PD/PK.
   - Buka "Manajemen Undangan" → undang pengelola PW/PD/PK.
   - Cek validasi: PK tidak bisa undang PD; PD tidak bisa undang PW; PW tidak bisa undang PB.
   - Terima undangan via token → akun terbuat/penugasan terbentuk → login wajib ganti sandi.
   - Cabut undangan menunggu → status jadi dicabut.

3. **Hierarki akses**:
   - PW Kalbar login → hanya lihat kader Kalbar, hanya kelola PD di Kalbar.
   - PD Pontianak login → hanya lihat kader Pontianak, hanya kelola PK di Pontianak.
   - PK login → hanya lihat/kelola kader komisariat sendiri.
   - PB login → lihat nasional, kelola semua.

4. **Lokasi kader**:
   - Di detail kader → tombol "Atur Lokasi" → geocoding alamat → preview koordinat → simpan.
   - Kembali ke Peta → marker kader tersebut muncul.

5. **Audit log akses**:
   - Klik marker → cek `kaderisasi_akses_log` bertambah (`jenis_akses: lokasi`).
   - Lihat profil lengkap → `jenis_akses: profil_lengkap`.

6. **Tidak ada kebocoran lintas wilayah**:
   - PW Jawa Barat login → tidak melihat kader Kalimantan Barat di peta/daftar.
   - PD Pontianak login → tidak mengakses data PD Kubu Raya.
