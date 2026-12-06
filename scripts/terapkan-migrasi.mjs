/**
 * Menerapkan migrasi SQL ke proyek Supabase lewat Management API.
 *
 * Kredensial TIDAK PERNAH ditulis ke repo. Nilai dibaca dari lingkungan:
 *
 *   PowerShell:
 *     $env:SUPABASE_ACCESS_TOKEN = 'sbp_...'   # Personal Access Token (bukan service key)
 *     $env:SUPABASE_PROJECT_REF  = 'dtzoobkcixmifqknalil'
 *     node scripts/terapkan-migrasi.mjs
 *
 * Pilihan:
 *   --files 0010,0011,0012,0013,0014,0015   berkas yang diterapkan (bawaan 0010..0015)
 *   --dry                                    hanya cetak, tidak mengeksekusi
 *
 * Catatan: service key (sb_secret_...) TIDAK dapat menjalankan DDL. Hanya PAT
 * (dibuat di https://supabase.com/dashboard/account/tokens) atau SQL Editor
 * dashboard yang dapat menjalankan migrasi. Skrip ini memakai PAT.
 *
 * Setiap berkas dijalankan berurutan dan berhenti pada galat pertama. Migrasi
 * bersifat idempoten (if not exists), jadi aman diulang.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');
const MIGRASI_DIR = join(ROOT, 'supabase', 'migrations');

function muatEnv() {
  const berkas = [join(ROOT, '.env.local'), join(ROOT, '.env')];
  for (const b of berkas) {
    if (!existsSync(b)) continue;
    for (const baris of readFileSync(b, 'utf8').split(/\r?\n/)) {
      const cocok = baris.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/);
      if (!cocok) continue;
      const kunci = cocok[1];
      if (process.env[kunci]) continue;
      process.env[kunci] = cocok[2].trim().replace(/^['"]|['"]$/g, '');
    }
  }
}
muatEnv();

const argumen = process.argv.slice(2);
const kering = argumen.includes('--dry');
const idxFiles = argumen.indexOf('--files');
const daftarKustom = idxFiles >= 0 ? String(argumen[idxFiles + 1] || '').split(',').map((s) => s.trim()).filter(Boolean) : null;

const token = String(process.env.SUPABASE_ACCESS_TOKEN || '').trim();
const ref = String(process.env.SUPABASE_PROJECT_REF || '').trim();

if (!ref) {
  console.error('SUPABASE_PROJECT_REF belum diset (mis. dtzoobkcixmifqknalil).');
  process.exit(1);
}
if (!token && !kering) {
  console.error('SUPABASE_ACCESS_TOKEN belum diset. Buat PAT di https://supabase.com/dashboard/account/tokens');
  process.exit(1);
}

const semua = daftarKustom
  || ['0010_rate_limits', '0011_audit_log', '0012_password_hash_v2', '0013_session_idle', '0014_kaderisasi', '0015_kaderisasi_organisasi_lokasi'];

const berkas = semua.map((nama) => {
  const f = nama.endsWith('.sql') ? nama : `${nama}.sql`;
  return { nama: f, path: join(MIGRASI_DIR, f) };
});

for (const b of berkas) {
  if (!existsSync(b.path)) {
    console.error(`Berkas migrasi tidak ditemukan: ${b.path}`);
    process.exit(1);
  }
}

async function terapkan(b) {
  const sql = readFileSync(b.path, 'utf8');
  if (kering) {
    console.log(`[dry] ${b.nama} (${sql.length} byte)`);
    return;
  }
  const res = await fetch(`https://api.supabase.com/v1/projects/${encodeURIComponent(ref)}/database/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ query: sql })
  });
  const teks = await res.text();
  if (!res.ok) {
    console.error(`GAGAL ${b.nama} (${res.status}): ${teks.slice(0, 500)}`);
    throw new Error('migrasi gagal');
  }
  console.log(`OK   ${b.nama}`);
}

for (const b of berkas) {
  // eslint-disable-next-line no-await-in-loop
  await terapkan(b).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}

if (!kering) {
  console.log('Selesai. Verifikasi tabel/fungsi lalu jalankan scripts/buat-akun-kaderisasi.mjs.');
}
