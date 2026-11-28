# Security Hardening Changelog — PB PII Ecosystem

- **Tanggal pengerjaan:** 28 November 2026
- **Versi backend:** `2026-11-28.2` (tidak berubah — perilaku baru ada di kode yang sudah ada versinya)
- **Format:** `[ID] Judul — Status — Bukti/regresi`

Status: **SELESAI** = kode + uji regresi ada di repo; **MIGRASI** = kode siap tetapi tabel/kolom harus dipasang dulu; **RESIDUAL** = risiko masih ada dan perlu tindakan operasional; **BACKLOG** = tidak dikerjakan dalam putaran ini.

---

## 1. Critical Fixes

| ID | Perubahan | File | Status | Bukti / regresi |
|----|-----------|------|--------|-----------------|
| C1 | Token sesi dipindah dari `localStorage` ke cookie `HttpOnly; Secure; SameSite=Strict; Path=/` (`pbpii_kader_token`, `pbpii_org_token`, `pbpii_admin_token`). Token tidak lagi dikembalikan dalam JSON. | `api/pii.js`, `akun.js`, `admin.html`, `login.html`, `lembaga.html`, `sso.html` | **SELESAI** | Tidak ada lagi `localStorage.*token`; proxy menghapus `data.token` pada setiap balasan. |
| C2 | CSRF double-submit: cookie `__Host-csrf` + header `X-CSRF-Token`, divalidasi server untuk semua aksi tulis/login/logout. Bootstrap via `GET /api/pii?csrf=1`. | `api/pii.js`, `akun.js`, `admin.html`, `login.html`, `lembaga.html`, `sso.html` | **SELESAI** | `WRITE_ACTIONS`/`LOGIN_ACTIONS`/`logout` ditolak 403 bila token cookie tidak cocok. Fetch wrapper global di `akun.js` mengirim header otomatis. |
| C3 | Logout memanggil `logout_` (hapus baris sesi backend) lalu menghapus ketiga cookie. | `gas/Code.gs`, `api/pii.js`, frontend | **SELESAI** | Uji `logout` di `check-gas.mjs`; frontend memanggil API sebelum `signOut()`. |
| C4 | Blokir/hapus akun, verifikasi ulang, dan simpan kata sandi menghapus seluruh sesi subjek (`dropSessions_`). | `gas/Code.gs` | **SELESAI** | Uji "sesi kader langsung gugur saat diblokir" dan "sesi kader lama gugur setelah konversi" lulus. |

---

## 2. High Fixes

| ID | Perubahan | File | Status | Bukti / regresi |
|----|-----------|------|--------|-----------------|
| H1 | CSP + HSTS + `Permissions-Policy` diperluas + `Referrer-Policy: no-referrer` untuk `/api/pii` dan halaman auth/admin + `Cache-Control: no-store` pada POST; `frame-ancestors 'self'`; tanpa `unsafe-eval`. | `vercel.json` | **SELESAI / RESIDUAL** | `vercel.json` valid. CSP masih memakai `'unsafe-inline'` karena halaman memang punyascript inline; nonce menyusul (lihat Residual). HSTS `preload` hanya boleh diajukan setelah semua subdomain HTTPS. |
| H2 | Rate limiting persisten via RPC `pii_rate_limit(text,int,int)` pada Supabase; kunci di-hash SHA-256; fallback memori bila RPC belum tersedia. | `supabase/migrations/0010_rate_limits.sql`, `api/pii.js` | **MIGRASI** | RPC belum terpasang di project lokal → log `durable limiter unavailable: HTTP 404`, fallback in-memory aktif. Uji "percobaan login kesembilan dibatasi laju" lulus. |
| H3 | `audit_log` append-only; RLS aktif; `service_role` hanya `SELECT, INSERT`; `catatAudit_()` mencatat actor, aksi, target, IP, UA, hasil, waktu — tanpa sandi/token/error mentah. | `supabase/migrations/0011_audit_log.sql`, `gas/Code.gs`, `server/peta.mjs` | **MIGRASI** | Tabel belum ada di project lokal → tulisan audit dilewati (nonfatal), health tetap `ok: true`. Uji audit moderasi lulus. |
| H4 | Hash kata sandi memakai bcrypt cost 12 via `pgcrypto` (`pii_bcrypt_hash` / `pii_bcrypt_verify`); hash lama SHA-256 masih diverifikasi dan di-upgrade saat login berhasil. Prefix `bcrypt$`, `passwordSalt='bcrypt'`. | `supabase/migrations/0012_password_hash_v2.sql`, `gas/Code.gs`, `server/gas.mjs` | **MIGRASI** | Uji "kata sandi disimpan sebagai hash, bukan teks" lulus. Fallback aman bila RPC belum ada. |
| H5 | `googleClaims_()` memverifikasi `iss`, `aud`, `azp`, `exp` finite & belum lewat, `iat` wajar, `email_verified`. | `gas/Code.gs` | **SELESAI** | Uji "token Google dari situs lain / kedaluwarsa / tanpa batas waktu / azp cocok / email belum terverifikasi" lulus. |
| H6 | Lampiran formulir: tanda tangan byte + ekstensi, markup aktif dalam `.txt`/`.csv` ditolak, nama objek Storage diacak (`form-<uuid>.<ext>`), nama asli hanya untuk tampilan. | `gas/Code.gs` | **SELESAI** | 4 uji baru: nama acak, nama tampilan, SVG→`.txt` ditolak, HTML→`.csv` ditolak. |
| H7 | Audit BOLA/IDOR pada `orgAction_`: kepemilikan artikel, kegiatan, formulir, peserta, surat, verifikasi, standar diperiksa ulang terhadap sesi. | `gas/Code.gs`, `scripts/check-gas.mjs` | **SELESAI** | 6 uji router-level baru: hapus kegiatan/ubah status form/hapus peserta oleh PD, tandai surat oleh org di luar percakapan, verifikasi lintas PK, atasan baca tapi tidak mengubah. |
| H8 | Sanitasi galat backend: daftar putih pesan buatan pengguna + kode `captcha`/`bot`/`login_locked`/`rate_limited` + `retryAfter`; detail PostgREST/stack/path/kunci diganti kalimat umum dan hanya masuk log server. Semua handler GET juga sudah disanitasi. | `api/pii.js`, `scripts/check-api-errors.mjs`, `package.json` | **SELESAI** | `npm run check:api` lulus; `npm run check:images` lulus (proxy gambar tetap memakai pesan aman). |

---

## 3. Medium / Low Fixes yang Dikerjakan

| ID | Perubahan | Status |
|----|-----------|--------|
| M2 (H9) | Idle timeout 30 menit: kolom `last_activity_at` (`lastActivity` di sheet), `APP.SESSION_IDLE_SECONDS = 1800`, `sessionEntry_()`, touch setelah setengah jendela (15 menit) untuk menghemat tulisan, fallback `createdAt` untuk sesi lama. | **MIGRASI + SELESAI** — `supabase/migrations/0013_session_idle.sql`; uji "sesi idle >30 menit ditolak", "aktivitas diperbaharui", "sesi baru tetap dikenali" lulus. |
| M3 | Revokasi sesi saat blokir/hapus/verifikasi/ganti kredensial. Rotasi saat setiap login berhasil **belum** diterapkan. | **SELESAI (sebagian)** — lihat Residual. |
| M5 | `Referrer-Policy: no-referrer` pada `/api/pii`, `login.html`, `admin.html`, `lembaga.html`, `sso.html`. | **SELESAI** |
| M6 | `Permissions-Policy` ditambah `payment`, `usb`, `bluetooth`, `gyroscope`, `magnetometer`, `accelerator`, `autoplay`, `fullscreen`. | **SELESAI** |
| M7 | `Cache-Control: no-store, no-cache, must-revalidate, private` untuk halaman sensitif; `no-store` untuk semua POST API. | **SELESAI** |
| M8 | Email enumeration sudah diam-diam ditolak untuk akun tidak terdaftar (uji lulus). | **SELESAI (existing)** |
| M13 | `next` di `sso.html` hanya path internal: diawali `/`, bukan `//`, tanpa `\`. | **SELESAI (existing)** |
| M14 | `frame-ancestors 'self'` di CSP. | **SELESAI** |
| M15 | Data pengguna di feed/`innerHTML` sudah melalui `escapeHTML()` sebelum disisipkan; sanitasi server juga tetap ada. | **SELESAI (existing)** |
| M10 | `npm audit --omit=dev` = **0 vulnerabilities**. 39 temuan ada di devDependency `vercel` CLI saja (lihat Residual). | **RESIDUAL** |
| M1 | Token tetap `Utilities.getUuid() + '-' + Utilities.getUuid()` (~256 bit). Tidak diubah karena sudah memadai dan mengubah format akan memutus sesi aktif. | **RESIDUAL (diterima)** |

---

## 4. Perubahan Pendukung (Tanpa Perubahan Fitur/UI)

- `server/lembar.mjs`: bila migrasi belum dipasang, SELECT/PATCH/POST otomatis melewati kolom yang belum ada (42703) dan tabel pendukung opsional `audit_log` (PGRST205) tanpa menggagalkan permintaan. Ini membuat deploy kode sebelum migrasi tetap aman; daftaran di-reset saat proses dimulai ulang setelah migrasi.
- `api/pii.js`: `berkasStorage()` kini menelan galat konfigurasi Supabase dan jatuh ke Drive, sehingga gambar lama tetap tayang sebelum/saat migrasi Storage.
- `server/peta.mjs` + `server/meta.mjs` + `server/inti.cjs`: regenerate dari `gas/Code.gs` dan migrasi. `28 sheet terpetakan bersih`, `server/inti.cjs: 9712 baris, 381 fungsi`.
- `scripts/check-image-proxy.mjs`: mock response diberi `getHeader()` sesuai antarmuka `res` Vercel/Express.
- `scripts/check-gas.mjs`, `scripts/check-api-errors.mjs`: tambah regresi H6, H7, H9, H8.

---

## 5. Hasil Pengujian (28 November 2026)

| Perintah | Hasil |
|----------|-------|
| `npm run bikin:meta` | `28 sheet terpetakan bersih` (termasuk `Sessions -> sessions 6 kolom`, `Audit -> audit_log 9 kolom`) |
| `npm run bikin:inti` | `server/inti.cjs: 9712 baris, 381 fungsi, 3 pola diperiksa` |
| `npm run check:gas` | **872/872 pemeriksaan lulus** |
| `npm run check:api` | **OK** — daftar putih galat menjaga UX tanpa membocorkan detail internal |
| `npm run check:images` | **OK** — 6 pemeriksaan proxy gambar lulus |
| `npm run check:tanya` | **122 lolos, 0 gagal** |
| `npm run check:backend` (dev server `:4173`) | `Proxy lokal :4173 versi 2026-11-28.2 = repo`; Apps Script langsung tidak tersedia (URL kosong, sesuai desain Supabase-only) |
| `npm run check:paritas` | 9 aksi dilewati karena URL Apps Script kosong; 0 perbedaan pada jalur lokal |
| `npm audit --omit=dev` | **0 vulnerabilities** |
| `npm audit` (termasuk devDependency) | 39 temuan (1 critical, 23 high, 15 moderate) — semuanya dari `vercel` CLI 65.9.0 |
| Secret scan (`git grep`) | Tidak ada nilai kunci/token; yang cocok hanya nama variabel di kode/dokumentasi (`.env.local` tidak ter-commit) |

---

## 6. Residual Risk / Tindakan Sebelum Production

1. **Pasang migrasi `0010`–`0013`** ke staging, lalu production, sebelum mengandalkan rate limit persisten, audit log, bcrypt, dan idle timeout. Rollback aman: `0013` cukup `drop column last_activity_at`; `0010`–`0012` berupa tabel/fungsi baru dan tidak merusak data lama.
2. **CSP masih `'unsafe-inline'`** karena banyak script inline. Rencanakan nonce atau pindahkan script ke file eksternal sebelum menghapus `'unsafe-inline'`. Jangan aktifkan `unsafe-eval`.
3. **HSTS `preload`** baru dikirim ke browser setelah memastikan semua subdomain (termasuk `sso.pbpii.or.id`) melayani HTTPS.
4. **Rotasi sesi saat login belum diterapkan** (`M3` sebagian). Sesama pengguna bisa memiliki banyak sesi sampai idle/TTL habis; revokasi langsung terjadi saat blokir/hapus/verifikasi/ganti sandi.
5. **Turnstile/Google secret rotation (90 hari)** dan pemblokiran source map production masih prosedur operasional Vercel, bukan kode.
6. **39 temuan npm audit** berasal dari CLI `vercel` (dev-only, tidak ikut ke runtime Vercel Functions). Upgrade ke `vercel@latest` pada jendela pemeliharaan; rollback cukup mengembalikan `package-lock.json`.
7. **Tidak ada penetration test OWASP ZAP / securityheaders.com / CSP Evaluator / SSL Labs** dalam putaran ini. Lakukan terhadap preview deployment sebelum production.
8. **MFA, device fingerprint, concurrent session limit, security.txt, SRI, incident response plan, backup restore test** tetap backlog (tidak mengubah alur login tanpa persetujuan).

---

## 7. Urutan Deploy yang Disarankan

1. Commit perubahan + jalankan seluruh perintah di bagian 5 di workspace bersih.
2. Terapkan migrasi `0010_rate_limits.sql`, `0011_audit_log.sql`, `0012_password_hash_v2.sql`, `0013_session_idle.sql` ke staging; verifikasi health dan satu alur login.
3. Deploy Vercel **preview**; uji header, CSRF, login/logout, revokasi, idle 30 menit, klaim OAuth, IDOR, unggah, rate limit, dan audit log (non-destruktif).
4. Terapkan migrasi yang sama ke production pada jendela pemeliharaan, lalu deploy production.
5. Setelah deploy, jalankan `npm run check:backend` terhadap URL production yang tersedia dan konfirmasi `versi 2026-11-28.2 = repo`.
