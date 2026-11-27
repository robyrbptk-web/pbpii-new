# PB PII — Catatan Sistem Desain

Dokumen ini merangkum token dan aturan tampilan yang **sudah dipakai** di
`pbpii.or.id` dan aplikasi pengurus. Tujuannya agar perubahan berikutnya tetap
konsisten tanpa mengubah identitas biru–putih PB PII.

## 1. Token warna

Sumber: `styles.css` (`:root`) dan `appshell.css` (`:root`).

| Token publik | Nilai | Pemakaian |
| --- | --- | --- |
| `--navy` | `#102b49` | Judul, teks penekanan, footer |
| `--blue` | `#176da8` | Tautan, aksen, tombol aktif |
| `--sky` | `#eaf5ff` | Latar aktif, hover navigasi |
| `--ink` | `#182638` | Teks isi |
| `--muted` | `#637184` | Teks sekunder |
| `--line` | `#e0e7ef` | Garis pemisah dan border tipis |
| `--soft` | `#f5f8fb` | Permukaan sekunder |
| `--green` | `#14763f` | Status berhasil (bukan warna utama) |

| Token aplikasi | Nilai | Pemakaian |
| --- | --- | --- |
| `--app-navy` | `#0e2b49` | Kop, judul, navigasi aktif |
| `--app-blue` | `#176da8` | Penanda halaman aktif |
| `--app-canvas` | `#f4f7fa` | Latar halaman aplikasi |
| `--app-line` | `#e3eaf1` | Border kartu dan rel |
| `--app-ink` | `#17232f` | Teks utama |
| `--app-muted` | `#62717f` | Teks sekunder |

Gradasi identitas: `#0d2a47 → #16527f → #2a83bd` (sapaan, hero publik).
Tidak ada palet baru; hijau hanya untuk status.

## 2. Tipografi

- Keluarga: `Inter, 'Segoe UI', system-ui, -apple-system, sans-serif`.
- `h1`: `clamp(2.3rem, 5vw, 4.4rem)`, bobot 850, tracking negatif.
- `h2`: `clamp(1.8rem, 3vw, 2.8rem)`.
- Isi: `0.92–1.08rem`, line-height `1.6–1.82`.
- Label/eyebrow: `0.66–0.76rem`, uppercase, tracking `.12–.16em`.
- Naskah panjang dibatasi `62ch` agar nyaman dibaca.

## 3. Spacing, radius, gerak

- Jarak section publik: `clamp(48px, 6vw, 82px)`.
- Radius: `9px` tombol, `14–18px` kartu, `999px` pil.
- Gerak: `--ease`, `--laju-1..3` (150/240/380 ms); aplikasi memakai
  `--app-ease`, `--app-laju`, `--app-laju-slow` (160/340 ms).
- Semua animasi dimatikan otomatis pada `prefers-reduced-motion: reduce`.

## 4. Komponen

- **Tombol**: `.button` dasar; varian `.button-light`, `.button-solid`,
  `.button-ghost`. Tinggi sentuh minimal 40–44px.
- **Navigasi publik**: pil dengan `aria-current="page"` sebagai active state.
  Satu CTA autentikasi: chip akun di layar ≥681px, tautan “Masuk” di bar bawah
  ponsel. Tautan statis hanya cadangan tanpa JavaScript.
- **Navigasi aplikasi**: rel kiri dikelompokkan menjadi *Menu utama*,
  *Jelajah*, dan *Kelola*; dapat diciutkan menjadi ikon. Bar bawah 4 item:
  Beranda, Feed, Event, Tanya AI.
- **Kartu aplikasi**: `.app-card` dengan kepala `.app-card-head`; satu kartu
  ringkasan diberi bidang biru pucat agar hierarki tidak seragam.
- **Baris data**: `.app-baris` untuk kabar, aktivitas, agenda, dan artikel;
  `.app-tanggal` untuk chip tanggal agenda.
- **Status**: `.app-kosong` (empty), `.app-gagal` + `.app-pulihkan` (error),
  teks “Memuat…” di dalam kartu (loading).
- **Formulir**: input/select memakai border `--line`, radius 10–12px, fokus
  `outline` biru `#79bfff`.

## 5. Aturan navigasi & izin

- Item menu berasal dari satu sumber: `MENU` di `appshell.js`.
- Feed Kader dan Profil tersedia untuk semua peran yang sudah masuk; backend
  `feedList` melayani token kader, pengurus, maupun lembaga.
- Hanya *Dasbor Pengurus* (`admin`) dan *Dasbor Lembaga* (`org`) yang dibatasi
  peran. Filter ini tidak boleh menyembunyikan Feed.
- Navigasi dibangun ulang setelah `whoami`; karena itu daftar awal dan akhir
  harus memuat item yang sama agar tidak ada kedipan “muncul lalu hilang”.

## 6. Aksesibilitas

- Target sentuh ≥40px; fokus keyboard memakai `outline` 3px.
- `aria-current="page"` untuk halaman aktif, `aria-label` pada tombol ikon.
- Kontras teks isi memakai `--ink`/`--navy` di atas putih atau `--sky`.
- Gambar dekoratif memakai `alt=""`; foto orang memakai alt deskriptif.
