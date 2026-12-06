/**
 * Membuat / memperbarui akun Bidang Kaderisasi PB PII.
 *
 * Kata sandi TIDAK PERNAH ditulis ke repo. Nilainya dibaca dari lingkungan:
 *
 *   PowerShell:
 *     $env:KADERISASI_PASSWORD = '<kata-sandi-awal-dari-pengurus>'
 *     node scripts/buat-akun-kaderisasi.mjs
 *
 * Variabel opsional:
 *   KADERISASI_EMAIL     (bawaan kaderisasi@pbpii.or.id)
 *   KADERISASI_NAMA      (bawaan Bidang Kaderisasi PB PII)
 *   KADERISASI_USERNAME  (bawaan kaderisasi)
 *   KADERISASI_ROLE      (bawaan BIDANG_KADERISASI)
 *
 * Hash bcrypt dibuat oleh RPC pii_bcrypt_hash (migrasi 0012) sehingga formatnya
 * sama persis dengan hash akun lain. `must_change_password` disetel true agar
 * dashboard memaksa penggantian kata sandi pada login pertama.
 *
 * Keluaran skrip hanya status, tidak pernah kata sandi atau hash.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');

function muatEnv() {
  for (const nama of ['.env.local', '.env']) {
    const berkas = join(ROOT, nama);
    if (!existsSync(berkas)) continue;
    for (const line of readFileSync(berkas, 'utf8').split(/\r?\n/)) {
      if (line.trimStart().startsWith('#')) continue;
      const cocok = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (!cocok || process.env[cocok[1]] !== undefined) continue;
      process.env[cocok[1]] = cocok[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
}
muatEnv();

const URL_ = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KUNCI = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SANDI = String(process.env.KADERISASI_PASSWORD || '');

if (!URL_ || !KUNCI) {
  console.error('SUPABASE_URL dan SUPABASE_SECRET_KEY wajib tersedia di lingkungan.');
  process.exit(1);
}
if (!SANDI || SANDI.length < 10 || !/[A-Za-z]/.test(SANDI) || !/[0-9]/.test(SANDI)) {
  console.error('KADERISASI_PASSWORD belum diatur atau terlalu lemah (minimal 10 karakter, huruf dan angka).');
  process.exit(1);
}

const email = String(process.env.KADERISASI_EMAIL || 'kaderisasi@pbpii.or.id').trim().toLowerCase();
const nama = String(process.env.KADERISASI_NAMA || 'Bidang Kaderisasi PB PII').trim();
const username = String(process.env.KADERISASI_USERNAME || 'kaderisasi').trim().toLowerCase();
const role = String(process.env.KADERISASI_ROLE || 'BIDANG_KADERISASI').trim().toUpperCase();
if (!['BIDANG_KADERISASI', 'SUPERADMIN'].includes(role)) {
  console.error('KADERISASI_ROLE harus BIDANG_KADERISASI atau SUPERADMIN.');
  process.exit(1);
}

// Penugasan organisasi: tanpa baris di kaderisasi_pengguna, akun bisa masuk
// tetapi dashboard tidak punya kewenangan data apa pun.
const organisasiId = String(process.env.KADERISASI_ORGANISASI || 'org-pb-pii').trim();
const peranOrganisasi = String(process.env.KADERISASI_ORGANISASI_ROLE || 'KADERISASI_PB').trim().toUpperCase();
if (!['KADERISASI_PB', 'KADERISASI_PW', 'KADERISASI_PD', 'KADERISASI_PK'].includes(peranOrganisasi)) {
  console.error('KADERISASI_ORGANISASI_ROLE harus KADERISASI_PB/PW/PD/PK.');
  process.exit(1);
}

const kepala = {
  apikey: KUNCI,
  Authorization: `Bearer ${KUNCI}`,
  Accept: 'application/json',
  'Content-Type': 'application/json'
};

async function rpc(namaFungsi, badan) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${namaFungsi}`, {
    method: 'POST', headers: kepala, body: JSON.stringify(badan)
  });
  const teks = await res.text();
  if (!res.ok) throw new Error(`RPC ${namaFungsi} gagal (${res.status}): ${teks.slice(0, 200)}`);
  return teks ? JSON.parse(teks) : null;
}

async function rest(alur, { metode = 'GET', badan, prefer = 'return=representation' } = {}) {
  const res = await fetch(`${URL_}/rest/v1/${alur}`, {
    method: metode,
    headers: { ...kepala, Prefer: prefer },
    body: badan === undefined ? undefined : JSON.stringify(badan)
  });
  const teks = await res.text();
  if (!res.ok) throw new Error(`REST ${alur} gagal (${res.status}): ${teks.slice(0, 200)}`);
  return teks ? JSON.parse(teks) : null;
}

function idKader() {
  return 'kd-' + globalThis.crypto.randomUUID().replace(/-/g, '');
}

async function main() {
  const hash = await rpc('pii_bcrypt_hash', { p_password: SANDI });
  if (!/^\$2[aby]\$/.test(String(hash || ''))) throw new Error('RPC hash tidak mengembalikan bcrypt.');
  const tersimpan = 'bcrypt$' + hash;
  const cocok = await rpc('pii_bcrypt_verify', { p_password: SANDI, p_hash: hash });
  if (cocok !== true) throw new Error('Verifikasi hash gagal.');

  const ada = await rest(`kader?email=eq.${encodeURIComponent(email)}&select=id,role`);
  let id;
  if (ada && ada.length) {
    id = ada[0].id;
    await rest(`kader?id=eq.${encodeURIComponent(id)}`, {
      metode: 'PATCH',
      prefer: 'return=minimal',
      badan: {
        name: nama,
        username,
        role,
        aktif: true,
        note: 'Akun Bidang Kaderisasi',
        password_hash: tersimpan,
        password_salt: 'bcrypt',
        must_change_password: true,
        password_changed_at: null
      }
    });
    console.log(`Akun diperbarui: ${email} (${id}) role ${role}.`);
  } else {
    id = idKader();
    await rest('kader', {
      metode: 'POST',
      prefer: 'return=minimal',
      badan: {
        id,
        email,
        username,
        name: nama,
        role,
        aktif: true,
        note: 'Akun Bidang Kaderisasi',
        password_hash: tersimpan,
        password_salt: 'bcrypt',
        must_change_password: true
      }
    });
    console.log(`Akun dibuat: ${email} (${id}) role ${role}.`);
  }

  // Pastikan tidak ada sesi lama yang masih memakai kata sandi sebelumnya.
  await rest(`sessions?kind=eq.kaderisasi&subject=eq.${encodeURIComponent(id)}`, {
    metode: 'DELETE', prefer: 'return=minimal'
  }).catch(() => {});

  // Penugasan organisasi PB (migrasi 0015). Bila tabel belum ada, akun tetap
  // dibuat dan skrip hanya memberi peringatan agar migrasi dijalankan dahulu.
  try {
    const org = await rest(`kaderisasi_organisasi?id=eq.${encodeURIComponent(organisasiId)}&select=id,tingkat`);
    if (!org || !org.length) {
      throw new Error(`organisasi ${organisasiId} belum ada; jalankan migrasi 0015`);
    }
    const adaPeng = await rest(
      `kaderisasi_pengguna?kader_id=eq.${encodeURIComponent(id)}` +
      `&organisasi_id=eq.${encodeURIComponent(organisasiId)}&select=id`
    );
    if (adaPeng && adaPeng.length) {
      await rest(`kaderisasi_pengguna?id=eq.${encodeURIComponent(adaPeng[0].id)}`, {
        metode: 'PATCH',
        prefer: 'return=minimal',
        badan: {
          role: peranOrganisasi,
          aktif: true,
          dapat_undang: true,
          dicabut_pada: null,
          dicabut_oleh: null,
          diubah_pada: new Date().toISOString()
        }
      });
      console.log(`Penugasan diperbarui: ${peranOrganisasi} @ ${organisasiId}.`);
    } else {
      await rest('kaderisasi_pengguna', {
        metode: 'POST',
        prefer: 'return=minimal',
        badan: {
          id: 'usr-' + globalThis.crypto.randomUUID().replace(/-/g, ''),
          kader_id: id,
          organisasi_id: organisasiId,
          role: peranOrganisasi,
          dapat_undang: true,
          aktif: true
        }
      });
      console.log(`Penugasan dibuat: ${peranOrganisasi} @ ${organisasiId}.`);
    }
  } catch (error) {
    console.warn(`Peringatan: penugasan organisasi belum disiapkan (${error.message}).`);
  }

  console.log('Kata sandi wajib diganti saat login pertama. Rahasia tidak pernah dicetak.');
}

main().catch((error) => {
  console.error('Gagal menyiapkan akun:', error.message);
  process.exit(1);
});
