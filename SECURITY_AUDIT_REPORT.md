# Laporan Audit Keamanan PB PII Ecosystem

- **Tanggal audit:** 28 November 2026
- **Versi backend:** `2026-11-28.2`
- **Domain:** `pbpii.or.id` (Vercel `pbpii-new`)
- **Backend:** Supabase-only → `api/pii.js` → `server/masuk.mjs` → `server/inti.cjs` (dari `gas/Code.gs`)
- **Metode:** audit kode statis + konfigurasi + regresi lokal. Bukan penetration test.

---

## Ringkasan Eksekutif

| Tingkat | Ditemukan | Kode siap | Perlu migrasi/prosedur | Residual |
|---------|-----------|-----------|------------------------|----------|
| Critical | 4 | 4 | 0 | 0 |
| High | 8 | 8 | 3 (H2/H3/H4) | 1 (H1 CSP `'unsafe-inline'`) |
| Medium | 15 | 8 | 1 (M2 idle timeout) | 6 |
| Low | 12 | 3 | 0 | 9 (backlog) |
| **Total** | **39** | **23** | **4** | **16** |

Fondasi keamanan yang sudah ada dipertahankan: RLS Supabase, sanitasi server-side, verifikasi Google OAuth server-side, pembatas laju, dan proteksi akun `pb-pii` / `admin@pbpii.or.id`. Celah kritis pada **session management**, **CSRF**, **header keamanan**, dan **audit logging** sudah diperbaiki di kode. Empat migrasi database harus dipasang sebelum fitur yang bergantung padanya dianggap aktif. Sistem **tidak** dinyatakan 100% aman.

---

## 1. CRITICAL — Sudah Diperbaiki

| ID | Temuan | Perbaikan | Status |
|----|--------|-----------|--------|
| C1 | Token sesi di `localStorage`, bisa dicuri via XSS. | Cookie `HttpOnly; Secure; SameSite=Strict; Path=/`; token dihapus dari JSON balasan; localStorage dibersihkan di semua halaman. | ✅ Selesai |
| C2 | Tidak ada CSRF token untuk aksi state-changing. | Double-submit `__Host-csrf` + `X-CSRF-Token`, divalidasi server untuk semua write/login/logout; bootstrap `GET /api/pii?csrf=1`. | ✅ Selesai |
| C3 | Logout hanya hapus localStorage, sesi tetap hidup 30 hari. | Aksi `logout` menghapus baris sesi backend + cookie; dipanggil semua halaman. | ✅ Selesai |
| C4 | Tidak ada revokasi saat sandi/status akun berubah. | `dropSessions_()` dipanggil pada blokir, hapus, verifikasi ulang, dan simpan kredensial. | ✅ Selesai |

---

## 2. HIGH — Sudah Diperbaiki (3 menunggu migrasi)

| ID | Temuan | Perbaikan | Status |
|----|--------|-----------|--------|
| H1 | CSP & HSTS missing. | CSP, HSTS, `frame-ancestors 'self'`, `Permissions-Policy` diperluas, `no-referrer` dan `no-store` pada halaman sensitif/API. | ✅ Kode siap; ⚠️ CSP masih `'unsafe-inline'` karena script inline. |
| H2 | Rate limiting in-memory, hilang saat cold start. | Tabel `rate_limits` + RPC atomik `pii_rate_limit`; kunci di-hash SHA-256; fallback memori bila RPC belum ada. | ⚠️ Migrasi `0010` belum dipasang di project lokal. |
| H3 | Tidak ada audit log keamanan. | `audit_log` append-only, RLS ketat, `service_role` hanya `SELECT, INSERT`; `catatAudit_()` pada aksi sensitif tanpa sandi/token/error mentah. | ⚠️ Migrasi `0011` belum dipasang; tulisan dilewati nonfatal. |
| H4 | SHA-256 250x iterasi (cepat di GPU). | bcrypt cost 12 via `pgcrypto`; hash lama masih diverifikasi dan di-upgrade saat login. | ⚠️ Migrasi `0012` belum dipasang; fallback aman. |
| H5 | Klaim Google tidak divalidasi ketat. | `iss`, `aud`, `azp`, `exp`, `iat`, `email_verified` diverifikasi server-side. | ✅ Selesai |
| H6 | Unggah hanya divalidasi client-side. | Magic bytes + ekstensi + penolakan markup aktif; nama objek Storage diacak; private bucket. | ✅ Selesai |
| H7 | Potensi IDOR/BOLA pada `orgAction_`. | Pemeriksaan kepemilikan/_scope_ di ulang untuk artikel, kegiatan, formulir, peserta, surat, verifikasi, standar. | ✅ Selesai |
| H8 | Error internal bocor ke browser. | Daftar putih pesan + kode aman; detail hanya di log server; semua handler GET disanitasi. | ✅ Selesai |

---

## 3. MEDIUM / LOW — Status Ringkas

| ID | Status | Catatan |
|----|--------|---------|
| M1 Token generation | Residual diterima | UUID ganda sudah ~256 bit; mengubah format akan memutus sesi aktif. |
| M2 Idle timeout | ✅ + mig. `0013` | 30 menit, touch setelah 15 menit, fallback `createdAt`. |
| M3 Rotasi sesi saat login | Residual | Revokasi saat blokir/hapus/verifikasi/ganti sandi sudah ada; multi-sesi per akun masih diizinkan. |
| M4 CORS | Sebagian | `Origin`/`Sec-Fetch-Site` divalidasi di API; header `Access-Control-Allow-Origin` eksplisit belum ditambahkan di `vercel.json`. |
| M5 Referrer | ✅ | `no-referrer` pada auth/admin/API. |
| M6 Permissions-Policy | ✅ | Sensor & perangkat tambahan diblokir. |
| M7 Cache-Control | ✅ | `no-store` pada POST dan halaman sensitif. |
| M8 Email enumeration | ✅ existing | Pesan seragam untuk akun tidak terdaftar. |
| M9 Source map | Residual | Perlu `GENERATE_SOURCEMAP=false` di Vercel. |
| M10 npm audit | ✅ runtime / ⚠️ dev | `npm audit --omit=dev` = 0; 39 temuan hanya di CLI `vercel` 65.9.0. |
| M11 Rotasi secret | Residual | Prosedur 90 hari belum didokumentasikan. |
| M12 Redirect terbuka | ✅ existing | `next` hanya path internal, bukan `//` atau mengandung `\`. |
| M13/M14 header/CSP | ✅ | `frame-ancestors 'self'`. |
| M15 Stored XSS feed | ✅ existing | `escapeHTML()` sebelum `innerHTML` + sanitasi server. |
| L1–L12 | Backlog | MFA, security.txt, SRI, IR plan, restore test, dll. tidak diubah dalam putaran ini. |

---

## 4. Ringkasan Endpoint (setelah hardening)

| Endpoint / Action | Auth | Role | Rate limit | CSRF | Validasi input | Sanitasi output | Audit |
|-------------------|------|------|------------|------|----------------|-----------------|-------|
| `health`, `public`, `captcha` | ❌ | ❌ | read/captcha | ❌ (baca) | ✅ | ✅ | ❌ |
| `login`, `orgLogin`, `kaderLogin`, `kaderEmailLogin` | ❌ | ❌ | login | ✅ | ✅ | ✅ | ✅ |
| `kaderRegister`, `orgRegister`, `publicRegister` | ❌ | ❌ | write/login | ✅ | ✅ | ✅ | ✅ |
| `whoami` | ✅ cookie | ✅ | read | ❌ (baca) | ✅ | ✅ (token dihapus) | ❌ |
| `adminAccounts`, `adminAccountVerify/Block/Delete/ToOrg` | ✅ admin | ✅ | admin | ✅ | ✅ | ✅ | ✅ |
| `orgConvertKader`, `orgVerify`, `orgSetStandard` | ✅ org/PB | ✅ | write/admin | ✅ | ✅ | ✅ | ✅ |
| `orgSaveArticle/Activity/Form`, `orgParticipants`, `orgSetParticipantStatus` | ✅ org | ✅ owner | write | ✅ | ✅ | ✅ | ✅ |
| `orgSendLetter`, `orgReadLetterAttachment/Image`, `orgMarkLetter` | ✅ org | ✅ peserta | write/read | ✅ | ✅ | ✅ | ✅ |
| `feedPost/Comment/Like`, `dmSend`, `uploadImage` | ✅ kader/org | ✅ | write | ✅ | ✅ | ✅ | ✅ |
| `formFile`, `publicForm`, `pustakaBlok` | ✅/❌ | ✅ | read | ❌ (baca) | ✅ | ✅ | ❌ |

**Catatan:** `uploadFormFile` sudah divalidasi ulang di backend (H6). Semua token sesi berasal dari cookie HttpOnly yang disuntikkan proxy; klien tidak bisa mengirim token sendiri untuk aksi terautentikasi.

---

## 5. Rencana Perbaikan

### Phase 1 — Critical: ✅ selesai
1. [x] Cookie HttpOnly + hapus localStorage
2. [x] CSRF double-submit
3. [x] Logout invalidasi server
4. [x] Revokasi pada perubahan kredensial/status

### Phase 2 — High: ✅ kode selesai, 3 migrasi tertunda
5. [x] CSP + HSTS (+ residu `unsafe-inline`)
6. [x] Rate limiting persisten (migrasi `0010`)
7. [x] Audit log (migrasi `0011`)
8. [x] bcrypt (migrasi `0012`)
9. [x] Validasi klaim Google
10. [x] Validasi unggah server-side
11. [x] Audit & uji IDOR/BOLA
12. [x] Sanitasi error

### Phase 3 — Medium: sebagian
13. [x] Idle timeout (migrasi `0013`); [ ] rotasi sesi saat login
14. [ ] `Access-Control-Allow-Origin` eksplisit
15. [x] `Cache-Control: no-store`
16. [ ] `GENERATE_SOURCEMAP=false`
17. [x] Audit runtime (0 temuan); [ ] upgrade CLI `vercel`
18. [x] Email enumeration
19. [x] Open redirect
20. [x] Escape HTML feed (DOMPurify tidak dipakai)

### Phase 4 — Low / Ongoing: backlog
21. [ ] MFA admin/PB
22. [ ] `security.txt` & `robots.txt`
23. [ ] SRI vendor scripts
24. [ ] Incident response plan
25. [ ] Backup restore test

---

## 6. Hasil Uji Regresi

| Uji | Hasil |
|-----|-------|
| `npm run bikin:meta` / `bikin:inti` | 28 sheet bersih; 9712 baris, 381 fungsi |
| `npm run check:gas` | **872/872 lulus** (termasuk H6, H7, H9) |
| `npm run check:api` | Lulus — daftar putih galat |
| `npm run check:images` | Lulus — 6 uji proxy gambar |
| `npm run check:tanya` | 122 lolos, 0 gagal |
| `npm run check:backend` | Proxy `:4173` = versi repo `2026-11-28.2` |
| `npm audit --omit=dev` | 0 kerentanan runtime |
| Secret scan | Bukan nilai rahasia; hanya nama variabel |

Lihat `SECURITY_HARDENING_CHANGELOG.md` untuk detail lengkap dan urutan deploy.

---

## 7. Residual Risk & Rekomendasi Production

1. **Terapkan migrasi `0010`–`0013`** ke staging lalu production sebelum mengandalkan rate limit persisten, audit log, bcrypt, dan idle timeout. Kode sudah tahan bila migrasi belum ada (kolom dilewati, tabel audit opsional dilewati, limiter jatuh ke memori). Rollback `0013`: `drop column last_activity_at`.
2. **CSP `'unsafe-inline'` masih diperlukan** oleh script inline. Rencanakan nonce/eksternalisasi script sebelum menghapusnya; jangan pernah menambah `unsafe-eval`.
3. **HSTS `preload`** baru diajukan setelah seluruh subdomain terverifikasi HTTPS.
4. **Rotasi sesi saat login** dan **multi-session cap** belum diterapkan; pertimbangkan bila ada persyaratan Zero Trust yang lebih ketat.
5. **Upgrade `vercel` CLI** (`npm install -D vercel@latest`) pada jendela pemeliharaan untuk menutup 39 temuan dev-only; runtime tidak terdampak.
6. **Jalankan OWASP ZAP baseline, securityheaders.com, CSP Evaluator, dan SSL Labs** pada preview deployment sebelum production. Uji manual: CSRF bypass, IDOR lintas lembaga, unggah berbahaya, rate-limit bypass, privilege escalation — **jangan** lakukan uji destruktif di production.
7. **Secret rotation 90 hari**, `GENERATE_SOURCEMAP=false`, dan backup restore test tetap menjadi tanggung jawab operasional.
8. Audit ini berbasis kode statis dan regresi lokal; **tidak ada klaim sistem 100% aman**.

---

**Disclaimer:** Status "✅" berarti perbaikan ada di kode dan lulus regresi lokal, bukan berarti sudah terpasang di production. Verifikasi deployment dan migrasi wajib dilakukan sebelum menutup temuan.
