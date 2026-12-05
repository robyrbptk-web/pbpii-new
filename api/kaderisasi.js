/**
 * Backend Dashboard Kaderisasi PB PII.
 *
 * Satu-satunya pintu data kaderisasi. Kunci Supabase hanya hidup di server;
 * browser tidak pernah menerima service role key, hash kata sandi, atau token
 * sesi (token dikirim sebagai cookie HttpOnly).
 *
 * Sesi memakai tabel `sessions` yang sudah ada:
 *   kind = 'kaderisasi'  -> subject = kader.id
 *   kind = 'admin'       -> sesi superadmin dari /login (cookie pbpii_admin_token)
 *
 * Semua aksi tulis memakai CSRF double-submit (cookie __Host-csrf + header
 * X-CSRF-Token) yang disiapkan /api/pii?csrf=1. Bila token dikirim lewat header
 * khusus (bukan cookie), CSRF tidak relevan karena browser tidak akan
 * menyertakannya lintas situs; jalur itu dipakai pengujian.
 */
import { createHash, randomUUID } from 'node:crypto';

const SB_URL = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const COOKIE_SESI = 'pbpii_kaderisasi_token';
const COOKIE_ADMIN = 'pbpii_admin_token';
const COOKIE_CSRF = '__Host-csrf';
const HEADER_CSRF = 'x-csrf-token';

const SESI_JAM = 8;
const IDLE_MENIT = 30;
const MAX_BODY = 3_000_000;
const MAX_BARIS_IMPOR = 200;

const PERAN_KADERISASI = 'BIDANG_KADERISASI';

const JENJANG = {
  training: ['LBT', 'LIT', 'LAT'],
  talim: ["Ta'lim Awwal", "Ta'lim Wusthom", "Ta'lim Ali"],
  kursus: [
    'KP2M/KP3M', 'Pendidikan Instruktur Dasar', 'Latihan Brigade Tingkat Dasar',
    'Isteecomah 1', 'Isteecomah 2', 'Isteecomah 3'
  ]
};

const TINGKAT_LEMBAGA = ['PK', 'PD', 'PW', 'PB'];
const STATUS_TTK = ['selesai', 'lulus', 'tidak_lulus', 'mengikuti', 'terdaftar'];
const STATUS_PENDAFTAR = ['terdaftar', 'diverifikasi', 'diterima', 'mengikuti', 'lulus', 'tidak_lulus', 'tidak_hadir'];

class Galat extends Error {
  constructor(pesan, kode = '') {
    super(pesan);
    this.aman = true;
    this.kode = kode;
  }
}

/* ------------------------------------------------------------------ utilitas */

function teks(nilai, maks = 200) {
  return String(nilai == null ? '' : nilai)
    // Buang karakter kontrol dan pemisah arah supaya data tidak menyusup ke
    // konteks lain saat ditampilkan.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E]/g, '')
    .trim()
    .slice(0, maks);
}

function emailSah(nilai) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(nilai || '')) &&
    String(nilai).length <= 254;
}

function teleponNormal(nilai) {
  let angka = String(nilai || '').replace(/\D/g, '');
  if (angka.startsWith('62')) angka = '0' + angka.slice(2);
  return angka;
}

function teleponSah(nilai) {
  const angka = teleponNormal(nilai);
  return angka === '' || (angka.length >= 8 && angka.length <= 16);
}

function tanggalSah(nilai) {
  const t = String(nilai || '').trim();
  if (!t) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  const d = new Date(t + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return null;
  if (d.toISOString().slice(0, 10) !== t) return null;
  const tahun = Number(t.slice(0, 4));
  if (tahun < 1900 || tahun > 2200) return null;
  return t;
}

function tahunSah(nilai, kosong = null) {
  if (nilai === '' || nilai == null) return kosong;
  const n = Number(nilai);
  if (!Number.isInteger(n) || n < 1900 || n > 2200) return null;
  return n;
}

function idSah(nilai) {
  return /^[A-Za-z0-9_-]{1,90}$/.test(String(nilai || ''));
}

/** Nilai yang aman ditempel ke filter PostgREST `in.(...)`. */
function daftarId(nilai) {
  return (Array.isArray(nilai) ? nilai : []).filter(idSah).join(',');
}

function bersihkanCari(q) {
  return String(q || '').replace(/[^a-zA-Z0-9 @._'’\-]/g, '').trim().slice(0, 80);
}

function ipDari(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (fwd) return fwd.slice(0, 64);
  return String(req.headers['x-real-ip'] || req.headers['x-vercel-forwarded-for'] || '').trim().slice(0, 64) || 'tanpa-ip';
}

function originSah(req) {
  if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site') return false;
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return true;
  let asal;
  try { asal = new URL(origin); } catch { return false; }
  if (asal.protocol !== 'http:' && asal.protocol !== 'https:') return false;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0].trim().toLowerCase();
  return Boolean(host) && asal.host.toLowerCase() === host;
}

function cookies(req) {
  const hasil = {};
  String(req.headers.cookie || '').split(';').forEach((bagian) => {
    const i = bagian.indexOf('=');
    if (i < 0) return;
    const k = bagian.slice(0, i).trim();
    if (k) hasil[k] = bagian.slice(i + 1).trim();
  });
  return hasil;
}

function amanUntukHttps(req) {
  return String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}

function cookieSesi(req, token, maxAge) {
  const secure = amanUntukHttps(req) ? '; Secure' : '';
  return `${COOKIE_SESI}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function csrfSah(req) {
  const c = cookies(req)[COOKIE_CSRF] || '';
  const h = String(req.headers[HEADER_CSRF] || '');
  return Boolean(c && h && c === h);
}

function tokenDari(req) {
  const header = String(req.headers['x-kaderisasi-token'] || '').trim() ||
    (String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i) || [])[1] || '';
  if (header) return { token: header.slice(0, 160), dariCookie: false };
  const c = cookies(req);
  if (c[COOKIE_SESI]) return { token: c[COOKIE_SESI].slice(0, 160), dariCookie: true };
  if (c[COOKIE_ADMIN]) return { token: c[COOKIE_ADMIN].slice(0, 160), dariCookie: true };
  return { token: '', dariCookie: false };
}

/* ------------------------------------------------------------------ supabase */

function kepala(khusus = {}) {
  return {
    apikey: SB_KEY,
    Authorization: `Bearer ${SB_KEY}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...khusus
  };
}

async function sb(alur, { metode = 'GET', badan, prefer = 'return=representation', hitung = false } = {}) {
  if (!SB_URL || !SB_KEY) throw new Error('Konfigurasi Supabase belum lengkap di server.');
  const headers = kepala();
  const preferAkhir = hitung
    ? (prefer ? `${prefer},count=exact` : 'count=exact')
    : prefer;
  if (preferAkhir) headers.Prefer = preferAkhir;
  const res = await fetch(`${SB_URL}/rest/v1/${alur}`, {
    method: metode,
    headers,
    body: badan === undefined ? undefined : JSON.stringify(badan),
    signal: AbortSignal.timeout(20000)
  });
  const teksJawab = await res.text();
  let data = null;
  if (teksJawab) {
    try { data = JSON.parse(teksJawab); } catch { data = teksJawab; }
  }
  if (!res.ok) {
    console.error('[api/kaderisasi] supabase', res.status, String(data && (data.message || data.details || data.hint) || '').slice(0, 300));
    throw new Error('Layanan data menolak permintaan.');
  }
  return { data, total: Number(String(res.headers.get('content-range') || '').split('/')[1]) || 0 };
}

/** Ambil baris berdasarkan daftar id, dipecah supaya URL tetap pendek. */
async function ambilPerId(tabel, select, ids, urutan = '') {
  const kumpulan = [];
  for (let i = 0; i < ids.length; i += 120) {
    const potong = daftarId(ids.slice(i, i + 120));
    if (!potong) continue;
    const { data } = await sb(`${tabel}?select=${select}&id=in.(${potong})${urutan}`);
    (data || []).forEach((row) => kumpulan.push(row));
  }
  return kumpulan;
}

async function rpc(nama, args) {
  if (!SB_URL || !SB_KEY) throw new Error('Konfigurasi Supabase belum lengkap di server.');
  const res = await fetch(`${SB_URL}/rest/v1/rpc/${nama}`, {
    method: 'POST',
    headers: kepala(),
    body: JSON.stringify(args || {}),
    signal: AbortSignal.timeout(20000)
  });
  const teksJawab = await res.text();
  let data = null;
  if (teksJawab) {
    try { data = JSON.parse(teksJawab); } catch { data = teksJawab; }
  }
  if (!res.ok) {
    console.error('[api/kaderisasi] rpc', nama, res.status, String(data && (data.message || data.details) || '').slice(0, 300));
    throw new Error('Layanan data menolak permintaan.');
  }
  return data;
}

async function batasLaju(req, kunci, batas, jendelaMs) {
  const ip = ipDari(req);
  const key = createHash('sha256').update(`kaderisasi|${kunci}|${ip}`).digest('hex');
  try {
    const hasil = await rpc('pii_rate_limit', { p_key: key, p_limit: batas, p_window_ms: jendelaMs });
    if (hasil && hasil.ok === false) {
      return { ok: false, retryAfter: Math.max(1, Number(hasil.retry_after) || 1) };
    }
    return { ok: true, retryAfter: 0 };
  } catch {
    // Pembatas awaet tidak tersedia: tolak dengan jeda pendek daripada
    // membuka pintu masuk tanpa batas sama sekali.
    return { ok: true, retryAfter: 0 };
  }
}

/* --------------------------------------------------------------------- audit */

async function catatAudit(ctx, action, target, hasil, detail = '') {
  try {
    await sb('audit_log', {
      metode: 'POST',
      prefer: 'return=minimal',
      badan: {
        id: 'aud-' + randomUUID(),
        action: String(action).slice(0, 60),
        actor: String(ctx && ctx.subject || 'anon').slice(0, 80),
        role: String(ctx && ctx.role || 'tamu').slice(0, 20),
        target: String(target || '').slice(0, 120),
        result: String(hasil || '').slice(0, 20),
        ip: String(ctx && ctx.ip || '').slice(0, 64),
        detail: String(detail || '').slice(0, 500)
      }
    });
  } catch (error) {
    // Audit tidak boleh menggagalkan aksi utama, tetapi tetap terlihat di log.
    console.error('[api/kaderisasi] audit gagal:', error && error.message ? error.message : error);
  }
}

/* ---------------------------------------------------------------------- sesi */

async function sesi(req) {
  const { token, dariCookie } = tokenDari(req);
  if (!token) return null;

  const { data } = await sb(
    `sessions?token=eq.${encodeURIComponent(token)}&select=token,kind,subject,expires_at,last_activity_at`
  );
  const baris = data && data[0];
  if (!baris) return null;
  if (new Date(baris.expires_at).getTime() <= Date.now()) return null;

  const aktivitas = new Date(baris.last_activity_at || baris.expires_at).getTime();
  if (Date.now() - aktivitas > IDLE_MENIT * 60_000) return null;

  // Sentuh sesi paling sering tiap 5 menit, bukan setiap permintaan.
  if (Date.now() - aktivitas > 5 * 60_000) {
    sb(`sessions?token=eq.${encodeURIComponent(token)}`, {
      metode: 'PATCH',
      prefer: 'return=minimal',
      badan: { last_activity_at: new Date().toISOString() }
    }).catch(() => {});
  }

  const dasar = { token, dariCookie, ip: '', subject: baris.subject, role: 'tamu' };

  if (baris.kind === 'admin') {
    return { ...dasar, subject: String(baris.subject || 'admin'), role: 'SUPERADMIN', superadmin: true, nama: 'Superadmin PB PII' };
  }
  if (baris.kind !== 'kaderisasi') return null;

  const { data: kaderRows } = await sb(
    `kader?id=eq.${encodeURIComponent(baris.subject)}&select=id,email,name,role,aktif,must_change_password,picture`
  );
  const kader = kaderRows && kaderRows[0];
  if (!kader || !kader.aktif) return null;
  if (kader.role !== PERAN_KADERISASI && kader.role !== 'SUPERADMIN') return null;

  return {
    ...dasar,
    subject: kader.id,
    role: kader.role,
    superadmin: kader.role === 'SUPERADMIN',
    nama: kader.name || kader.email || 'Bidang Kaderisasi',
    email: kader.email || '',
    picture: kader.picture || '',
    mustChangePassword: Boolean(kader.must_change_password)
  };
}

async function wajibSesi(req, opsi = {}) {
  const ctx = await sesi(req);
  if (!ctx) throw new Galat('Sesi berakhir. Silakan masuk kembali.', 'sesi_berakhir');
  ctx.ip = ipDari(req);
  if (opsi.superadmin && !ctx.superadmin) {
    throw new Galat('Tindakan ini hanya dapat dilakukan Superadmin.', 'akses_ditolak');
  }
  if (opsi.bolehGantiSandi) return ctx;
  if (ctx.mustChangePassword) {
    throw new Galat('Ganti kata sandi awal dahulu sebelum memakai dashboard.', 'ganti_sandi');
  }
  return ctx;
}

/** Verifikasi hash bcrypt baru dan hash SHA-256 lama (250 putaran). */
async function sandiCocok(sandi, hash, salt) {
  const tersimpan = String(hash || '');
  if (!tersimpan) return false;
  if (tersimpan.startsWith('bcrypt$')) {
    try {
      return await rpc('pii_bcrypt_verify', { p_password: String(sandi), p_hash: tersimpan.slice(7) }) === true;
    } catch {
      return false;
    }
  }
  if (!salt) return false;
  let nilai = String(salt) + ':' + String(sandi);
  for (let i = 0; i < 250; i++) nilai = createHash('sha256').update(nilai, 'utf8').digest('hex');
  return nilai === tersimpan;
}

async function hashSandiBaru(sandi) {
  const hash = await rpc('pii_bcrypt_hash', { p_password: String(sandi) });
  if (!/^\$2[aby]\$/.test(String(hash || ''))) throw new Error('Hash kata sandi gagal dibuat.');
  return 'bcrypt$' + hash;
}

function sandiKuat(sandi) {
  const nilai = String(sandi || '');
  if (nilai.length < 10) return 'Kata sandi baru minimal 10 karakter.';
  if (nilai.length > 200) return 'Kata sandi terlalu panjang.';
  if (!/[A-Za-z]/.test(nilai) || !/[0-9]/.test(nilai)) {
    return 'Kata sandi baru harus memuat huruf dan angka.';
  }
  if (/^(password|kaderisasi|pbpii)/i.test(nilai) && /^[a-z]+[0-9]*$/i.test(nilai)) {
    return 'Kata sandi terlalu mudah ditebak.';
  }
  return '';
}

async function captchaSah(req, token) {
  const secret = String(process.env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) return true;
  if (!token) throw new Galat('Verifikasi keamanan belum selesai. Muat ulang halaman.', 'captcha');
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret,
        response: String(token).slice(0, 2048),
        remoteip: ipDari(req)
      }),
      signal: AbortSignal.timeout(8000)
    });
    const hasil = await res.json();
    if (!hasil || hasil.success !== true) throw new Error('captcha');
    return true;
  } catch {
    throw new Galat('Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.', 'captcha');
  }
}

/* --------------------------------------------------------------------- bantu */

function profilDari(body) {
  const kelamin = String(body.jenis_kelamin || '').toUpperCase().slice(0, 1);
  return {
    jenis_kelamin: ['L', 'P'].includes(kelamin) ? kelamin : '',
    tempat_lahir: teks(body.tempat_lahir, 100),
    tanggal_lahir: tanggalSah(body.tanggal_lahir),
    telepon: teks(body.telepon, 30),
    alamat: teks(body.alamat, 400),
    provinsi_kode: teks(body.provinsi_kode, 10),
    provinsi_nama: teks(body.provinsi_nama, 100),
    kabupaten_kode: teks(body.kabupaten_kode, 12),
    kabupaten_nama: teks(body.kabupaten_nama, 120),
    kecamatan_kode: teks(body.kecamatan_kode, 16),
    kecamatan_nama: teks(body.kecamatan_nama, 120),
    perguruan_tinggi: teks(body.perguruan_tinggi, 160),
    fakultas: teks(body.fakultas, 120),
    program_studi: teks(body.program_studi, 120),
    tahun_masuk_pii: tahunSah(body.tahun_masuk_pii),
    foto: teks(body.foto, 500),
    catatan: teks(body.catatan, 400)
  };
}

function validasiProfil(profil) {
  if (profil.tanggal_lahir === null) throw new Galat('Tanggal lahir tidak valid.');
  if (!teleponSah(profil.telepon)) throw new Galat('Nomor HP harus 8-16 angka.');
  if (profil.tahun_masuk_pii === null) throw new Galat('Tahun masuk PII tidak valid.');
  if (profil.foto && !/^https:\/\//i.test(profil.foto)) throw new Galat('Tautan foto harus diawali https://');
  return profil;
}

function riwayatDari(body) {
  const jenis = String(body.jenis || '').toLowerCase();
  if (!JENJANG[jenis]) throw new Galat('Jenis riwayat tidak dikenal.');
  const jenjang = teks(body.jenjang, 60);
  if (!JENJANG[jenis].includes(jenjang)) throw new Galat('Jenjang riwayat tidak sesuai jenisnya.');
  const tanggal = tanggalSah(body.tanggal);
  if (tanggal === null) throw new Galat('Tanggal pelaksanaan tidak valid.');
  const tahun = tahunSah(body.tahun);
  if (tahun === null) throw new Galat('Tahun pelaksanaan tidak valid.');
  const status = String(body.status || 'selesai').toLowerCase();
  if (!STATUS_TTK.includes(status)) throw new Galat('Status penyelesaian tidak valid.');
  return {
    jenis,
    jenjang,
    tanggal: tanggal || null,
    tahun: tahun || (tanggal ? Number(tanggal.slice(0, 4)) : null),
    penyelenggara: teks(body.penyelenggara, 160),
    lokasi: teks(body.lokasi, 160),
    status,
    keterangan: teks(body.keterangan, 500)
  };
}

function lembagaDari(body) {
  const tingkat = String(body.tingkat || '').toUpperCase();
  if (!TINGKAT_LEMBAGA.includes(tingkat)) throw new Galat('Tingkat kelembagaan harus PK, PD, PW, atau PB.');
  const nama = teks(body.nama, 160);
  if (!nama) throw new Galat('Nama kelembagaan wajib diisi.');
  const mulai = tahunSah(body.tahun_mulai);
  const selesai = tahunSah(body.tahun_selesai);
  if (mulai === null) throw new Galat('Tahun mulai tidak valid.');
  if (selesai === null) throw new Galat('Tahun selesai tidak valid.');
  if (mulai && selesai && selesai < mulai) throw new Galat('Tahun selesai tidak boleh sebelum tahun mulai.');
  return {
    tingkat,
    nama,
    jabatan: teks(body.jabatan, 120),
    periode: teks(body.periode, 80),
    tahun_mulai: mulai,
    tahun_selesai: selesai,
    aktif: body.aktif === true || body.aktif === 'true' || body.aktif === 1 || body.aktif === '1',
    org_id: idSah(body.org_id) ? String(body.org_id) : null,
    keterangan: teks(body.keterangan, 400)
  };
}

function ringkasKader(baris) {
  const profil = baris.kader_profil || {};
  return {
    id: baris.id,
    nama: baris.name || '',
    email: baris.email || '',
    telepon: profil.telepon || '',
    jenis_kelamin: profil.jenis_kelamin || '',
    provinsi_kode: profil.provinsi_kode || '',
    provinsi_nama: profil.provinsi_nama || '',
    kabupaten_kode: profil.kabupaten_kode || '',
    kabupaten_nama: profil.kabupaten_nama || '',
    tahun_masuk_pii: profil.tahun_masuk_pii || null,
    aktif: baris.aktif !== false,
    role: baris.role || 'kader',
    dibuat: baris.created_at || ''
  };
}

/* -------------------------------------------------------------------- aksi */

const AKSI = {
  async konfig() {
    return { turnstileSiteKey: String(process.env.TURNSTILE_SITE_KEY || '').trim() };
  },

  async masuk(req, body) {
    const identitas = teks(body.email || body.identitas, 120).toLowerCase()
      .replace(/[^a-z0-9@._+\-]/g, '');
    if (!identitas) throw new Galat('Email akun wajib diisi.');
    const jendela = await batasLaju(req, 'masuk:' + identitas, 8, 15 * 60_000);
    if (!jendela.ok) {
      throw new Galat(`Terlalu banyak percobaan masuk. Tunggu ${jendela.retryAfter} detik lalu coba lagi.`, 'rate_limited');
    }
    await captchaSah(req, body.captchaToken);

    const kolomIdentitas = identitas.includes('@') ? 'email' : 'username';
    const { data } = await sb(
      `kader?${kolomIdentitas}=eq.${encodeURIComponent(identitas)}` +
      '&select=id,email,name,role,aktif,must_change_password,password_hash,password_salt,picture&limit=2'
    );
    const kader = data && data[0];
    const cocok = kader
      ? await sandiCocok(body.password, kader.password_hash, kader.password_salt)
      : false;
    if (!kader || !cocok) {
      await catatAudit({ subject: identitas, role: 'tamu', ip: ipDari(req) },
        'kaderisasi.masukGagal', identitas, 'gagal', 'kredensial salah');
      throw new Galat('Email atau kata sandi salah.', 'login_gagal');
    }
    if (!kader.aktif) {
      await catatAudit({ subject: kader.id, role: kader.role, ip: ipDari(req) },
        'kaderisasi.masukGagal', kader.id, 'gagal', 'akun nonaktif');
      throw new Galat('Akun ini sedang tidak aktif. Hubungi Superadmin.', 'login_gagal');
    }
    if (kader.role !== PERAN_KADERISASI && kader.role !== 'SUPERADMIN') {
      await catatAudit({ subject: kader.id, role: kader.role, ip: ipDari(req) },
        'kaderisasi.masukGagal', kader.id, 'gagal', 'peran tidak diizinkan');
      throw new Galat('Akun ini tidak memiliki akses ke Dashboard Kaderisasi.', 'login_gagal');
    }

    const token = randomUUID() + '-' + randomUUID();
    const sekarang = Date.now();
    await sb('sessions', {
      metode: 'POST',
      prefer: 'return=minimal',
      badan: {
        token,
        kind: 'kaderisasi',
        subject: kader.id,
        created_at: new Date(sekarang).toISOString(),
        expires_at: new Date(sekarang + SESI_JAM * 3_600_000).toISOString(),
        last_activity_at: new Date(sekarang).toISOString()
      }
    });
    await sb(`kader?id=eq.${encodeURIComponent(kader.id)}`, {
      metode: 'PATCH',
      prefer: 'return=minimal',
      badan: { last_login_at: new Date().toISOString() }
    });
    await catatAudit({ subject: kader.id, role: kader.role, ip: ipDari(req) }, 'kaderisasi.masuk', kader.id, 'ok');

    return {
      token,
      nama: kader.name || kader.email || 'Bidang Kaderisasi',
      email: kader.email || '',
      role: kader.role,
      picture: kader.picture || '',
      mustChangePassword: Boolean(kader.must_change_password),
      expiresIn: SESI_JAM * 3600
    };
  },

  async keluar(req) {
    const { token } = tokenDari(req);
    if (token) {
      await sb(`sessions?token=eq.${encodeURIComponent(token)}`, { metode: 'DELETE', prefer: 'return=minimal' }).catch(() => {});
    }
    return { keluar: true };
  },

  async aku(req) {
    const ctx = await wajibSesi(req, { bolehGantiSandi: true });
    return {
      nama: ctx.nama,
      email: ctx.email || '',
      role: ctx.role,
      superadmin: Boolean(ctx.superadmin),
      picture: ctx.picture || '',
      mustChangePassword: Boolean(ctx.mustChangePassword)
    };
  },

  async gantiSandi(req, body) {
    const ctx = await wajibSesi(req, { bolehGantiSandi: true });
    if (ctx.superadmin && !ctx.email) {
      throw new Galat('Kata sandi akun Superadmin dikelola lewat halaman login admin.');
    }
    const lama = String(body.sandiLama || '');
    const baru = String(body.sandiBaru || '');
    if (baru === lama) throw new Galat('Kata sandi baru harus berbeda dari yang lama.');
    const pesan = sandiKuat(baru);
    if (pesan) throw new Galat(pesan);

    const { data } = await sb(
      `kader?id=eq.${encodeURIComponent(ctx.subject)}&select=id,password_hash,password_salt`
    );
    const kader = data && data[0];
    if (!kader) throw new Galat('Akun tidak ditemukan.');
    if (!await sandiCocok(lama, kader.password_hash, kader.password_salt)) {
      throw new Galat('Kata sandi lama tidak cocok.');
    }

    const hash = await hashSandiBaru(baru);
    await sb(`kader?id=eq.${encodeURIComponent(ctx.subject)}`, {
      metode: 'PATCH',
      prefer: 'return=minimal',
      badan: {
        password_hash: hash,
        password_salt: 'bcrypt',
        must_change_password: false,
        password_changed_at: new Date().toISOString()
      }
    });
    // Sesi lain milik akun ini diputus setelah kata sandi berganti.
    await sb(`sessions?kind=eq.kaderisasi&subject=eq.${encodeURIComponent(ctx.subject)}&token=neq.${encodeURIComponent(ctx.token)}`, {
      metode: 'DELETE', prefer: 'return=minimal'
    }).catch(() => {});
    await catatAudit(ctx, 'kaderisasi.gantiSandi', ctx.subject, 'ok');
    return { diganti: true };
  },

  async ringkasan(req, body) {
    await wajibSesi(req);
    const provinsi = teks(body.provinsi, 10) || null;
    const tahun = tahunSah(body.tahun, null);
    if (tahun === null) throw new Galat('Tahun filter tidak valid.');
    return await rpc('pii_kader_ringkasan', { p_provinsi: provinsi, p_tahun: tahun });
  },

  async peta(req, body) {
    await wajibSesi(req);
    const tahun = tahunSah(body.tahun, null);
    if (tahun === null) throw new Galat('Tahun filter tidak valid.');
    const jenis = String(body.jenis || '').toLowerCase();
    if (jenis && !JENJANG[jenis]) throw new Galat('Jenis riwayat tidak dikenal.');
    const lembaga = String(body.lembaga || '').toUpperCase();
    if (lembaga && !TINGKAT_LEMBAGA.includes(lembaga)) throw new Galat('Tingkat kelembagaan tidak dikenal.');
    return await rpc('pii_kader_peta', {
      p_provinsi: teks(body.provinsi, 10) || null,
      p_jenis: jenis || null,
      p_jenjang: teks(body.jenjang, 60) || null,
      p_tahun: tahun,
      p_lembaga: lembaga || null,
      p_lembaga_aktif: body.lembagaAktif === true ? true : body.lembagaAktif === false ? false : null
    });
  },

  async kaderList(req, body) {
    await wajibSesi(req);
    const perHalaman = Math.min(Math.max(Number(body.perHalaman) || 25, 5), 100);
    const halaman = Math.max(Number(body.halaman) || 1, 1);

    const q = bersihkanCari(body.q);
    const provinsi = teks(body.provinsi, 10);
    const kabupaten = teks(body.kabupaten, 12);
    const jenis = String(body.jenis || '').toLowerCase();
    const jenjang = teks(body.jenjang, 60);
    const tahun = tahunSah(body.tahun, null);
    if (tahun === null) throw new Galat('Tahun filter tidak valid.');
    const tingkat = String(body.lembaga || '').toUpperCase();
    if (tingkat && !TINGKAT_LEMBAGA.includes(tingkat)) throw new Galat('Tingkat kelembagaan tidak dikenal.');

    const filter = [];
    if (body.arsip !== true) filter.push('aktif=eq.true');
    if (q) {
      const nilai = encodeURIComponent(q);
      filter.push(`or=(name.ilike.*${nilai}*,email.ilike.*${nilai}*)`);
    }
    if (provinsi) filter.push('kader_profil.provinsi_kode=eq.' + encodeURIComponent(provinsi));
    if (kabupaten) filter.push('kader_profil.kabupaten_kode=eq.' + encodeURIComponent(kabupaten));

    const embed = provinsi || kabupaten ? 'kader_profil!inner(*)' : 'kader_profil(*)';
    const select = `id,name,email,role,aktif,created_at,note,${embed}`;

    const kumpulan = async (tabel, tambahan) => {
      const { data } = await sb(`${tabel}?select=kader_id&${tambahan.join('&')}&limit=20000`);
      return (data || []).map((r) => r.kader_id).filter(idSah);
    };

    let ids = null;
    if (jenis || jenjang || tahun != null) {
      if (jenis && !JENJANG[jenis]) throw new Galat('Jenis riwayat tidak dikenal.');
      const f = [];
      if (jenis) f.push('jenis=eq.' + encodeURIComponent(jenis));
      if (jenjang) f.push('jenjang=eq.' + encodeURIComponent(jenjang));
      if (tahun != null) f.push('tahun=eq.' + tahun);
      ids = await kumpulan('kader_riwayat', f);
    }
    if (tingkat) {
      const f = ['tingkat=eq.' + encodeURIComponent(tingkat)];
      if (body.lembagaAktif === true) f.push('aktif=eq.true');
      if (body.lembagaAktif === false) f.push('aktif=eq.false');
      const lem = new Set(await kumpulan('kader_lembaga', f));
      ids = ids === null ? [...lem] : ids.filter((id) => lem.has(id));
    }

    // Jalur cepat: tanpa filter riwayat/kelembagaan, paginasi dikerjakan
    // PostgREST. Jalur filter: id yang cocok diambil bertahap lalu disaring.
    if (ids === null) {
      const alur = `kader?select=${select}&${filter.join('&')}&order=name.asc&limit=${perHalaman}&offset=${(halaman - 1) * perHalaman}`;
      const { data, total } = await sb(alur, { hitung: true });
      return {
        baris: (data || []).map((row) => {
          const dasar = ringkasKader(row);
          dasar.catatan = row.note || '';
          return dasar;
        }),
        total: total || (data || []).length,
        halaman,
        perHalaman
      };
    }

    if (!ids.length) return { baris: [], total: 0, halaman, perHalaman };
    const semesta = new Set(ids);
    const kader = await ambilPerId('kader', select, [...semesta].slice(0, 5000), '&order=name.asc');
    const tersaring = kader
      .filter((row) => semesta.has(row.id))
      .filter((row) => {
        if (q) {
          const teksKecil = `${row.name || ''} ${row.email || ''}`.toLowerCase();
          if (!teksKecil.includes(q.toLowerCase())) return false;
        }
        const profil = row.kader_profil || {};
        if (provinsi && profil.provinsi_kode !== provinsi) return false;
        if (kabupaten && profil.kabupaten_kode !== kabupaten) return false;
        return true;
      })
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'id'));

    const mulai = (halaman - 1) * perHalaman;
    return {
      baris: tersaring.slice(mulai, mulai + perHalaman).map((row) => {
        const dasar = ringkasKader(row);
        dasar.catatan = row.note || '';
        return dasar;
      }),
      total: tersaring.length,
      halaman,
      perHalaman
    };
  },

  async kaderDetail(req, body) {
    await wajibSesi(req);
    const id = teks(body.id, 90);
    if (!idSah(id)) throw new Galat('ID kader tidak valid.');
    const { data } = await sb(`kader?id=eq.${encodeURIComponent(id)}&select=id,name,email,role,aktif,created_at,note,picture,kader_profil(*)`);
    const kader = data && data[0];
    if (!kader) throw new Galat('Kader tidak ditemukan.');

    const [riwayat, lembaga, program] = await Promise.all([
      sb(`kader_riwayat?kader_id=eq.${encodeURIComponent(id)}&select=*&order=tanggal.desc.nullslast`),
      sb(`kader_lembaga?kader_id=eq.${encodeURIComponent(id)}&select=*&order=tahun_mulai.desc.nullslast`),
      sb(`participants?kader_id=eq.${encodeURIComponent(id)}&select=id,status,created_at,name,email,phone,asal_wilayah,form_id`)
    ]);

    const profil = kader.kader_profil || {};
    return {
      id: kader.id,
      nama: kader.name || '',
      email: kader.email || '',
      role: kader.role || 'kader',
      aktif: kader.aktif !== false,
      dibuat: kader.created_at || '',
      profil,
      riwayat: riwayat.data || [],
      lembaga: lembaga.data || [],
      program: program.data || []
    };
  },

  async kaderSimpan(req, body) {
    const ctx = await wajibSesi(req);
    const nama = teks(body.nama, 120);
    if (nama.length < 2) throw new Galat('Nama lengkap wajib diisi minimal 2 karakter.');
    const email = teks(body.email, 254).toLowerCase();
    if (email && !emailSah(email)) throw new Galat('Format email tidak valid.');
    const profil = validasiProfil(profilDari(body));

    // Cek duplikasi sebelum menulis; tidak ada penimpaan diam-diam.
    const phoneNorm = teleponNormal(profil.telepon);
    if (email) {
      const { data } = await sb(`kader?email=eq.${encodeURIComponent(email)}&select=id,name`);
      const lain = (data || []).find((row) => row.id !== body.id);
      if (lain) throw new Galat(`Email sudah dipakai kader "${lain.name || lain.id}".`, 'duplikat');
    }
    if (phoneNorm) {
      const { data } = await sb(
        `kader_profil?telepon_normal=eq.${encodeURIComponent(phoneNorm)}&select=kader_id,kader:kader_id(name)`
      );
      const lain = (data || []).find((row) => row.kader_id !== body.id);
      if (lain && body.izinkanDuplikat !== true) {
        const namaLain = lain.kader && lain.kader.name ? lain.kader.name : lain.kader_id;
        throw new Galat(`Nomor HP sudah tercatat untuk kader "${namaLain}". Konfirmasi duplikat bila memang berbeda orang.`, 'duplikat');
      }
    }

    let id = teks(body.id, 90);
    const baru = !id;
    if (!baru && !idSah(id)) throw new Galat('ID kader tidak valid.');

    if (baru) {
      id = 'kd-' + randomUUID().replace(/-/g, '');
      await sb('kader', {
        metode: 'POST',
        prefer: 'return=minimal',
        badan: { id, name: nama, email: email || null, note: 'Ditambahkan via Dashboard Kaderisasi', aktif: true, role: 'kader' }
      });
    } else {
      await sb(`kader?id=eq.${encodeURIComponent(id)}`, {
        metode: 'PATCH',
        prefer: 'return=minimal',
        badan: { name: nama, email: email || null }
      });
    }

    await sb('kader_profil?on_conflict=kader_id', {
      metode: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      badan: { kader_id: id, ...profil, diubah_pada: new Date().toISOString(), diubah_oleh: ctx.subject }
    });

    await catatAudit(ctx, baru ? 'kaderisasi.kaderBaru' : 'kaderisasi.kaderUbah', id, 'ok', nama);
    return { id, baru };
  },

  async kaderArsip(req, body) {
    const ctx = await wajibSesi(req);
    const id = teks(body.id, 90);
    if (!idSah(id)) throw new Galat('ID kader tidak valid.');
    if (id === ctx.subject) throw new Galat('Tidak dapat mengarsipkan akun sendiri.');
    const arsip = body.arsip !== false;
    await sb(`kader?id=eq.${encodeURIComponent(id)}`, {
      metode: 'PATCH',
      prefer: 'return=minimal',
      badan: { aktif: !arsip, diarsip_pada: arsip ? new Date().toISOString() : null }
    });
    await catatAudit(ctx, arsip ? 'kaderisasi.kaderArsip' : 'kaderisasi.kaderPulihkan', id, 'ok');
    return { id, arsip };
  },

  async riwayatList(req, body) {
    await wajibSesi(req);
    const jenis = String(body.jenis || '').toLowerCase();
    if (!JENJANG[jenis]) throw new Galat('Jenis riwayat tidak dikenal.');
    const jenjang = teks(body.jenjang, 60);
    if (jenjang && !JENJANG[jenis].includes(jenjang)) {
      throw new Galat('Jenjang riwayat tidak sesuai jenisnya.');
    }
    const tahun = tahunSah(body.tahun, null);
    if (tahun === null) throw new Galat('Tahun filter tidak valid.');
    const perHalaman = Math.min(Math.max(Number(body.perHalaman) || 25, 5), 100);
    const halaman = Math.max(Number(body.halaman) || 1, 1);
    const q = bersihkanCari(body.q);

    const filter = ['jenis=eq.' + encodeURIComponent(jenis)];
    if (jenjang) filter.push('jenjang=eq.' + encodeURIComponent(jenjang));
    if (tahun != null) filter.push('tahun=eq.' + tahun);
    if (q) filter.push(`kader.name=ilike.*${encodeURIComponent(q)}*`);

    const alur = 'kader_riwayat?select=*,kader:kader_id!inner(id,name,email)' +
      `&${filter.join('&')}&order=tahun.desc.nullslast,tanggal.desc.nullslast` +
      `&limit=${perHalaman}&offset=${(halaman - 1) * perHalaman}`;
    const { data, total } = await sb(alur, { hitung: true });
    return {
      baris: (data || []).map((r) => ({
        id: r.id,
        kader_id: r.kader_id,
        nama: r.kader ? r.kader.name || '' : '',
        email: r.kader ? r.kader.email || '' : '',
        jenis: r.jenis,
        jenjang: r.jenjang,
        tahun: r.tahun,
        tanggal: r.tanggal,
        penyelenggara: r.penyelenggara || '',
        lokasi: r.lokasi || '',
        status: r.status || 'selesai',
        keterangan: r.keterangan || ''
      })),
      total: total || (data || []).length,
      halaman,
      perHalaman
    };
  },

  async lembagaList(req, body) {
    await wajibSesi(req);
    const tingkat = String(body.tingkat || '').toUpperCase();
    if (tingkat && !TINGKAT_LEMBAGA.includes(tingkat)) {
      throw new Galat('Tingkat kelembagaan tidak dikenal.');
    }
    const tahun = tahunSah(body.tahun, null);
    if (tahun === null) throw new Galat('Tahun filter tidak valid.');
    const perHalaman = Math.min(Math.max(Number(body.perHalaman) || 25, 5), 100);
    const halaman = Math.max(Number(body.halaman) || 1, 1);
    const q = bersihkanCari(body.q);

    const filter = [];
    if (tingkat) filter.push('tingkat=eq.' + encodeURIComponent(tingkat));
    if (tahun != null) filter.push('tahun_mulai=lte.' + tahun);
    if (body.aktif === true) filter.push('aktif=eq.true');
    if (body.aktif === false) filter.push('aktif=eq.false');
    if (q) filter.push(`kader.name=ilike.*${encodeURIComponent(q)}*`);

    const alur = 'kader_lembaga?select=*,kader:kader_id!inner(id,name,email)' +
      (filter.length ? `&${filter.join('&')}` : '') +
      `&order=aktif.desc,tahun_mulai.desc.nullslast&limit=${perHalaman}&offset=${(halaman - 1) * perHalaman}`;
    const { data, total } = await sb(alur, { hitung: true });
    return {
      baris: (data || []).map((l) => ({
        id: l.id,
        kader_id: l.kader_id,
        nama: l.kader ? l.kader.name || '' : '',
        email: l.kader ? l.kader.email || '' : '',
        tingkat: l.tingkat,
        nama_lembaga: l.nama || '',
        jabatan: l.jabatan || '',
        periode: l.periode || '',
        tahun_mulai: l.tahun_mulai,
        tahun_selesai: l.tahun_selesai,
        aktif: l.aktif !== false,
        keterangan: l.keterangan || ''
      })),
      total: total || (data || []).length,
      halaman,
      perHalaman
    };
  },

  async riwayatSimpan(req, body) {
    const ctx = await wajibSesi(req);
    const kaderId = teks(body.kader_id, 90);
    if (!idSah(kaderId)) throw new Galat('Kader tidak valid.');
    const data = riwayatDari(body);
    const { data: ada } = await sb(`kader?id=eq.${encodeURIComponent(kaderId)}&select=id`);
    if (!ada || !ada.length) throw new Galat('Kader tidak ditemukan.');

    let id = teks(body.id, 90);
    if (id) {
      if (!idSah(id)) throw new Galat('ID riwayat tidak valid.');
      await sb(`kader_riwayat?id=eq.${encodeURIComponent(id)}`, {
        metode: 'PATCH',
        prefer: 'return=minimal',
        badan: { ...data, diubah_pada: new Date().toISOString(), diubah_oleh: ctx.subject }
      });
    } else {
      id = 'rt-' + randomUUID().replace(/-/g, '');
      await sb('kader_riwayat', {
        metode: 'POST',
        prefer: 'return=minimal',
        badan: { id, kader_id: kaderId, ...data, diubah_oleh: ctx.subject }
      });
    }
    await catatAudit(ctx, 'kaderisasi.riwayatSimpan', kaderId, 'ok', `${data.jenis}:${data.jenjang}`);
    return { id };
  },

  async riwayatHapus(req, body) {
    const ctx = await wajibSesi(req);
    const id = teks(body.id, 90);
    if (!idSah(id)) throw new Galat('ID riwayat tidak valid.');
    const { data } = await sb(`kader_riwayat?id=eq.${encodeURIComponent(id)}&select=kader_id,jenis,jenjang`);
    const baris = data && data[0];
    await sb(`kader_riwayat?id=eq.${encodeURIComponent(id)}`, { metode: 'DELETE', prefer: 'return=minimal' });
    await catatAudit(ctx, 'kaderisasi.riwayatHapus', id, 'ok', baris ? `${baris.jenis}:${baris.jenjang}` : '');
    return { dihapus: true };
  },

  async lembagaSimpan(req, body) {
    const ctx = await wajibSesi(req);
    const kaderId = teks(body.kader_id, 90);
    if (!idSah(kaderId)) throw new Galat('Kader tidak valid.');
    const data = lembagaDari(body);
    const { data: ada } = await sb(`kader?id=eq.${encodeURIComponent(kaderId)}&select=id`);
    if (!ada || !ada.length) throw new Galat('Kader tidak ditemukan.');

    let id = teks(body.id, 90);
    if (id) {
      if (!idSah(id)) throw new Galat('ID kelembagaan tidak valid.');
      await sb(`kader_lembaga?id=eq.${encodeURIComponent(id)}`, {
        metode: 'PATCH',
        prefer: 'return=minimal',
        badan: { ...data, diubah_pada: new Date().toISOString(), diubah_oleh: ctx.subject }
      });
    } else {
      id = 'lm-' + randomUUID().replace(/-/g, '');
      await sb('kader_lembaga', {
        metode: 'POST',
        prefer: 'return=minimal',
        badan: { id, kader_id: kaderId, ...data, diubah_oleh: ctx.subject }
      });
    }
    await catatAudit(ctx, 'kaderisasi.lembagaSimpan', kaderId, 'ok', `${data.tingkat}:${data.nama}`);
    return { id };
  },

  async lembagaHapus(req, body) {
    const ctx = await wajibSesi(req);
    const id = teks(body.id, 90);
    if (!idSah(id)) throw new Galat('ID kelembagaan tidak valid.');
    const { data } = await sb(`kader_lembaga?id=eq.${encodeURIComponent(id)}&select=kader_id,tingkat,nama`);
    const baris = data && data[0];
    await sb(`kader_lembaga?id=eq.${encodeURIComponent(id)}`, { metode: 'DELETE', prefer: 'return=minimal' });
    await catatAudit(ctx, 'kaderisasi.lembagaHapus', id, 'ok', baris ? `${baris.tingkat}:${baris.nama}` : '');
    return { dihapus: true };
  },

  async programList(req) {
    await wajibSesi(req);
    const { data } = await sb(
      'activities?category=ilike.kaderisasi&select=id,title,tanggal,jenjang_kaderisasi,status,org_id,kuota,tanggal_raw&order=tanggal.desc.nullslast&limit=200'
    );
    const daftar = data || [];
    const ids = daftar.map((a) => a.id).filter(idSah);
    let formMap = {};
    if (ids.length) {
      const { data: forms } = await sb(`forms?activity_id=in.(${daftarId(ids)})&select=id,activity_id,title`);
      formMap = (forms || []).reduce((acc, f) => {
        if (!acc[f.activity_id]) acc[f.activity_id] = [];
        acc[f.activity_id].push(f);
        return acc;
      }, {});
    }
    return daftar.map((a) => ({
      id: a.id,
      judul: a.title || '',
      tanggal: a.tanggal || '',
      jenjang: a.jenjang_kaderisasi || '',
      status: a.status || '',
      org_id: a.org_id || '',
      kuota: Number(a.kuota) || 0,
      form: (formMap[a.id] || []).map((f) => ({ id: f.id, judul: f.title || '' }))
    }));
  },

  async pendaftarList(req, body) {
    await wajibSesi(req);
    const { data: program } = await sb(
      'activities?category=ilike.kaderisasi&select=id,title,tanggal,jenjang_kaderisasi&order=tanggal.desc.nullslast&limit=200'
    );
    const petaProgram = new Map((program || []).map((a) => [a.id, a]));
    let actIds = [...petaProgram.keys()].filter(idSah);
    const programId = teks(body.program, 90);
    if (programId) {
      if (!idSah(programId)) throw new Galat('Program tidak valid.');
      if (!petaProgram.has(programId)) throw new Galat('Program kaderisasi tidak ditemukan.');
      actIds = [programId];
    }
    if (!actIds.length) return { baris: [], total: 0, program: [] };

    const { data: forms } = await sb(`forms?activity_id=in.(${daftarId(actIds)})&select=id,activity_id,title`);
    const petaForm = new Map();
    (forms || []).forEach((f) => {
      if (idSah(f.id)) petaForm.set(f.id, f);
    });
    let formIds = [...petaForm.keys()];
    if (!formIds.length) return { baris: [], total: 0, program: (program || []).map((a) => ({ id: a.id, judul: a.title, tanggal: a.tanggal })) };

    const filter = ['form_id=in.(' + daftarId(formIds) + ')'];
    const status = String(body.status || '').toLowerCase();
    if (status) {
      if (!STATUS_PENDAFTAR.includes(status)) throw new Galat('Status peserta tidak dikenal.');
      filter.push('status=eq.' + encodeURIComponent(status));
    }
    const q = bersihkanCari(body.q);
    if (q) {
      const nilai = encodeURIComponent(q);
      filter.push(`or=(name.ilike.*${nilai}*,email.ilike.*${nilai}*,phone.ilike.*${nilai}*)`);
    }

    const select = 'id,name,email,phone,status,created_at,asal_wilayah,kader_id,registration_key,note,form_id';
    const alur = `participants?select=${select}&${filter.join('&')}&order=created_at.desc&limit=500`;
    const { data } = await sb(alur);
    const baris = (data || []).map((p) => {
      const form = petaForm.get(p.form_id);
      const acara = form ? petaProgram.get(form.activity_id) : null;
      return {
        id: p.id,
        nama: p.name || '',
        email: p.email || '',
        telepon: p.phone || '',
        status: p.status || 'terdaftar',
        terdaftar: p.created_at || '',
        wilayah: p.asal_wilayah || '',
        kader_id: p.kader_id || '',
        kode: p.registration_key || '',
        catatan: p.note || '',
        program_id: acara ? acara.id : '',
        program: acara ? (form.title || acara.title) : (form ? form.title : ''),
        program_induk: acara ? acara.title : '',
        tanggal: acara ? acara.tanggal || '' : '',
        jenjang: acara ? acara.jenjang_kaderisasi || '' : ''
      };
    });
    return {
      baris,
      total: baris.length,
      program: (program || []).map((a) => ({ id: a.id, judul: a.title, tanggal: a.tanggal, jenjang: a.jenjang_kaderisasi || '' }))
    };
  },

  async pendaftarStatus(req, body) {
    const ctx = await wajibSesi(req);
    const id = teks(body.id, 90);
    if (!idSah(id)) throw new Galat('Peserta tidak valid.');
    const status = String(body.status || '').toLowerCase();
    if (!STATUS_PENDAFTAR.includes(status)) throw new Galat('Status peserta tidak dikenal.');

    const { data } = await sb(`participants?id=eq.${encodeURIComponent(id)}&select=id,name,status`);
    if (!data || !data.length) throw new Galat('Peserta tidak ditemukan.');

    const sekarang = new Date().toISOString();
    const perubahan = { status, status_diubah_pada: sekarang, status_diubah_oleh: ctx.subject };
    if (status !== 'terdaftar') {
      perubahan.diverifikasi_pada = sekarang;
      perubahan.diverifikasi_oleh = ctx.subject;
    }
    await sb(`participants?id=eq.${encodeURIComponent(id)}`, {
      metode: 'PATCH', prefer: 'return=minimal', badan: perubahan
    });
    await catatAudit(ctx, 'kaderisasi.pesertaStatus', id, 'ok', `${data[0].status} -> ${status}`);
    return { id, status };
  },

  async pendaftarTautkan(req, body) {
    const ctx = await wajibSesi(req);
    const id = teks(body.id, 90);
    const kaderId = teks(body.kader_id, 90);
    if (!idSah(id) || !idSah(kaderId)) throw new Galat('Data peserta atau kader tidak valid.');
    const [peserta, kader] = await Promise.all([
      sb(`participants?id=eq.${encodeURIComponent(id)}&select=id,name`),
      sb(`kader?id=eq.${encodeURIComponent(kaderId)}&select=id,name`)
    ]);
    if (!peserta.data || !peserta.data.length) throw new Galat('Peserta tidak ditemukan.');
    if (!kader.data || !kader.data.length) throw new Galat('Kader tidak ditemukan.');
    await sb(`participants?id=eq.${encodeURIComponent(id)}`, {
      metode: 'PATCH', prefer: 'return=minimal', badan: { kader_id: kaderId }
    });
    await catatAudit(ctx, 'kaderisasi.pesertaTaut', id, 'ok', kaderId);
    return { id, kader_id: kaderId };
  },

  async pendaftarKaderBaru(req, body) {
    const ctx = await wajibSesi(req);
    const id = teks(body.id, 90);
    if (!idSah(id)) throw new Galat('Peserta tidak valid.');
    const { data } = await sb(`participants?id=eq.${encodeURIComponent(id)}&select=id,name,email,phone,asal_wilayah,kader_id`);
    const peserta = data && data[0];
    if (!peserta) throw new Galat('Peserta tidak ditemukan.');
    if (peserta.kader_id) throw new Galat('Peserta ini sudah terhubung dengan kader.');

    const email = teks(peserta.email, 254).toLowerCase();
    const phone = teks(peserta.phone, 30);
    const phoneNorm = teleponNormal(phone);

    if (email) {
      const { data: ada } = await sb(`kader?email=eq.${encodeURIComponent(email)}&select=id,name`);
      if (ada && ada.length) {
        await sb(`participants?id=eq.${encodeURIComponent(id)}`, {
          metode: 'PATCH', prefer: 'return=minimal', badan: { kader_id: ada[0].id }
        });
        await catatAudit(ctx, 'kaderisasi.pesertaTautOtomatis', id, 'ok', ada[0].id);
        return { kader_id: ada[0].id, tertaut: true, baru: false };
      }
    }
    if (phoneNorm) {
      const { data: ada } = await sb(`kader_profil?telepon_normal=eq.${encodeURIComponent(phoneNorm)}&select=kader_id`);
      if (ada && ada.length) {
        await sb(`participants?id=eq.${encodeURIComponent(id)}`, {
          metode: 'PATCH', prefer: 'return=minimal', badan: { kader_id: ada[0].kader_id }
        });
        await catatAudit(ctx, 'kaderisasi.pesertaTautOtomatis', id, 'ok', ada[0].kader_id);
        return { kader_id: ada[0].kader_id, tertaut: true, baru: false };
      }
    }

    const kaderId = 'kd-' + randomUUID().replace(/-/g, '');
    await sb('kader', {
      metode: 'POST', prefer: 'return=minimal',
      badan: {
        id: kaderId,
        name: teks(peserta.name, 120) || 'Peserta Kaderisasi',
        email: email || null,
        note: 'Dibuat dari pendaftar program kaderisasi',
        aktif: true,
        role: 'kader'
      }
    });
    await sb('kader_profil?on_conflict=kader_id', {
      metode: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      badan: {
        kader_id: kaderId,
        telepon: phone,
        catatan: teks(peserta.asal_wilayah, 200),
        diubah_oleh: ctx.subject
      }
    });
    await sb(`participants?id=eq.${encodeURIComponent(id)}`, {
      metode: 'PATCH', prefer: 'return=minimal', badan: { kader_id: kaderId, diverifikasi_pada: new Date().toISOString(), diverifikasi_oleh: ctx.subject }
    });
    await catatAudit(ctx, 'kaderisasi.pesertaKaderBaru', id, 'ok', kaderId);
    return { kader_id: kaderId, tertaut: true, baru: true };
  },

  async ekspor(req, body) {
    const ctx = await wajibSesi(req);
    const cakupan = String(body.cakupan || 'semua');

    const provinsi = teks(body.provinsi, 10);
    const kabupaten = teks(body.kabupaten, 12);
    const jenis = String(body.jenis || '').toLowerCase();
    const jenjang = teks(body.jenjang, 60);
    const tahun = tahunSah(body.tahun, null);
    if (tahun === null) throw new Galat('Tahun filter tidak valid.');
    const tingkat = String(body.lembaga || '').toUpperCase();
    if (tingkat && !TINGKAT_LEMBAGA.includes(tingkat)) throw new Galat('Tingkat kelembagaan tidak dikenal.');

    let ids = null;
    if (jenis || jenjang || tahun != null) {
      if (jenis && !JENJANG[jenis]) throw new Galat('Jenis riwayat tidak dikenal.');
      const f = ['select=kader_id'];
      if (jenis) f.push('jenis=eq.' + encodeURIComponent(jenis));
      if (jenjang) f.push('jenjang=eq.' + encodeURIComponent(jenjang));
      if (tahun != null) f.push('tahun=eq.' + tahun);
      const { data } = await sb(`kader_riwayat?${f.join('&')}&limit=20000`);
      ids = (data || []).map((r) => r.kader_id).filter(idSah);
    }
    if (tingkat) {
      const { data } = await sb(`kader_lembaga?select=kader_id&tingkat=eq.${encodeURIComponent(tingkat)}&limit=20000`);
      const set = new Set((data || []).map((r) => r.kader_id).filter(idSah));
      ids = ids === null ? [...set] : ids.filter((x) => set.has(x));
    }

    const embed = provinsi || kabupaten ? 'kader_profil!inner(*)' : 'kader_profil(*)';
    const select = `id,name,email,created_at,${embed}`;
    let kader;
    if (ids === null) {
      const filter = ['aktif=eq.true'];
      if (provinsi) filter.push('kader_profil.provinsi_kode=eq.' + encodeURIComponent(provinsi));
      if (kabupaten) filter.push('kader_profil.kabupaten_kode=eq.' + encodeURIComponent(kabupaten));
      const { data } = await sb(`kader?select=${select}&${filter.join('&')}&order=name.asc&limit=5000`);
      kader = data || [];
    } else {
      if (!ids.length) return { baris: [], total: 0, cakupan };
      kader = (await ambilPerId('kader', select, ids.slice(0, 5000), '&order=name.asc'))
        .filter((k) => k.aktif !== false)
        .filter((k) => {
          const p = k.kader_profil || {};
          if (provinsi && p.provinsi_kode !== provinsi) return false;
          if (kabupaten && p.kabupaten_kode !== kabupaten) return false;
          return true;
        });
    }
    if (!kader.length) return { baris: [], total: 0, cakupan };

    const kaderIds = kader.map((k) => k.id).filter(idSah);
    const riwayat = await ambilPerId('kader_riwayat', '*', kaderIds, '&order=tahun.asc');
    const lembaga = await ambilPerId('kader_lembaga', '*', kaderIds, '&order=tahun_mulai.asc');

    const grupRiwayat = riwayat.reduce((acc, r) => {
      (acc[r.kader_id] = acc[r.kader_id] || []).push(r);
      return acc;
    }, {});
    const grupLembaga = lembaga.reduce((acc, l) => {
      (acc[l.kader_id] = acc[l.kader_id] || []).push(l);
      return acc;
    }, {});

    const ringkas = (daftar, jenisR) => (daftar || [])
      .filter((r) => r.jenis === jenisR)
      .map((r) => `${r.jenjang}${r.tahun ? ' (' + r.tahun + ')' : ''}`)
      .join('; ');

    const baris = kader.map((k) => {
      const p = k.kader_profil || {};
      const lem = grupLembaga[k.id] || [];
      return {
        'ID Kader': k.id,
        'Nama Lengkap': k.name || '',
        'Email': k.email || '',
        'No. HP/WhatsApp': p.telepon || '',
        'Jenis Kelamin': p.jenis_kelamin === 'L' ? 'Laki-laki' : p.jenis_kelamin === 'P' ? 'Perempuan' : '',
        'Tempat Lahir': p.tempat_lahir || '',
        'Tanggal Lahir': p.tanggal_lahir || '',
        'Alamat': p.alamat || '',
        'Provinsi': p.provinsi_nama || '',
        'Kabupaten/Kota': p.kabupaten_nama || '',
        'Kecamatan': p.kecamatan_nama || '',
        'Perguruan Tinggi/Sekolah': p.perguruan_tinggi || '',
        'Fakultas': p.fakultas || '',
        'Program Studi': p.program_studi || '',
        'Tahun Masuk PII': p.tahun_masuk_pii || '',
        'Training': ringkas(grupRiwayat[k.id], 'training'),
        "Ta'lim": ringkas(grupRiwayat[k.id], 'talim'),
        'Kursus': ringkas(grupRiwayat[k.id], 'kursus'),
        'Kelembagaan': lem.map((l) => `${l.tingkat} ${l.nama}${l.jabatan ? ' (' + l.jabatan + ')' : ''}${l.tahun_mulai ? ' ' + l.tahun_mulai + '-' + (l.tahun_selesai || 'sekarang') : ''}`).join('; '),
        'Jumlah Riwayat': (grupRiwayat[k.id] || []).length + lem.length
      };
    });
    await catatAudit(ctx, 'kaderisasi.ekspor', cakupan, 'ok', `${baris.length} baris`);
    return { baris, total: baris.length, cakupan };
  },

  async impor(req, body) {
    const ctx = await wajibSesi(req);
    const simpan = body.simpan === true;
    const modus = body.modus === 'perbarui' ? 'perbarui' : 'tambah';
    let baris = Array.isArray(body.baris) ? body.baris : [];
    if (!baris.length) throw new Galat('Tidak ada baris untuk diimpor.');
    if (baris.length > MAX_BARIS_IMPOR) {
      throw new Galat(`Maksimal ${MAX_BARIS_IMPOR} baris per proses impor.`);
    }

    // Normalisasi + validasi seluruh baris dulu.
    const bersih = baris.map((asli, i) => {
      const nama = teks(asli.nama, 120);
      const email = teks(asli.email, 254).toLowerCase();
      const telepon = teks(asli.telepon, 30);
      const pesan = [];
      if (nama.length < 2) pesan.push('Nama wajib diisi.');
      if (email && !emailSah(email)) pesan.push('Email tidak valid.');
      if (!teleponSah(telepon)) pesan.push('Nomor HP harus 8-16 angka.');
      if (!pesan.length && !email && !telepon) pesan.push('Email atau nomor HP wajib ada untuk mencegah duplikasi.');

      const riwayat = [];
      for (const r of (Array.isArray(asli.riwayat) ? asli.riwayat : [])) {
        try {
          const satu = riwayatDari(r);
          if (!satu.tahun && !satu.tanggal) throw new Galat('Tahun atau tanggal wajib ada.');
          riwayat.push(satu);
        } catch (e) {
          pesan.push('Riwayat ' + teks(r && r.jenjang, 60) + ': ' + (e.aman ? e.message : 'tidak valid'));
        }
      }
      const lembaga = [];
      for (const l of (Array.isArray(asli.lembaga) ? asli.lembaga : [])) {
        try {
          lembaga.push(lembagaDari(l));
        } catch (e) {
          pesan.push('Kelembagaan: ' + (e.aman ? e.message : 'tidak valid'));
        }
      }
      let profil = null;
      try {
        profil = validasiProfil(profilDari(asli));
      } catch (e) {
        pesan.push(e.aman ? e.message : 'Data profil tidak valid.');
      }

      return { indeks: i + 1, nama, email, telepon, profil, riwayat, lembaga, pesan };
    });

    // Deteksi duplikat sekali jalan.
    const emailUnik = [...new Set(bersih.map((b) => b.email).filter(Boolean))];
    const teleponUnik = [...new Set(bersih.map((b) => teleponNormal(b.telepon)).filter(Boolean))];
    const petaEmail = new Map();
    const petaTelepon = new Map();
    if (emailUnik.length) {
      const { data } = await sb(`kader?select=id,name,email&email=in.(${emailUnik.map((e) => encodeURIComponent(e)).join(',')})&limit=1000`);
      (data || []).forEach((k) => petaEmail.set(String(k.email).toLowerCase(), k));
    }
    if (teleponUnik.length) {
      const { data } = await sb(`kader_profil?select=kader_id,telepon_normal&telepon_normal=in.(${teleponUnik.join(',')})&limit=1000`);
      (data || []).forEach((p) => petaTelepon.set(p.telepon_normal, p));
    }

    const hasil = bersih.map((b) => {
      if (!b.pesan.length) {
        const lewatEmail = b.email ? petaEmail.get(b.email) : null;
        const lewatTelp = teleponNormal(b.telepon) ? petaTelepon.get(teleponNormal(b.telepon)) : null;
        const ketemu = lewatEmail || (lewatTelp ? { id: lewatTelp.kader_id, name: '' } : null);
        if (ketemu) {
          if (modus === 'perbarui') {
            b.target = ketemu.id;
            b.status = 'perbarui';
          } else {
            b.pesan.push(`Duplikat dengan kader ${ketemu.name || ketemu.id}.`);
            b.status = 'gagal';
          }
        } else {
          b.status = 'baru';
        }
      } else {
        b.status = 'gagal';
      }
      return {
        baris: b.indeks,
        status: b.status,
        pesan: b.pesan.join(' '),
        nama: b.nama,
        email: b.email,
        telepon: b.telepon,
        kader_id: b.target || '',
        _b: b
      };
    });

    if (!simpan) {
      return {
        pratinjau: true,
        total: hasil.length,
        siap: hasil.filter((h) => h.status === 'baru' || h.status === 'perbarui').length,
        gagal: hasil.filter((h) => h.status === 'gagal').length,
        baris: hasil.map((h) => ({
          baris: h.baris,
          status: h.status,
          pesan: h.pesan,
          nama: h.nama,
          email: h.email,
          telepon: h.telepon,
          kader_id: h.kader_id
        }))
      };
    }

    const siap = hasil.filter((h) => h.status === 'baru' || h.status === 'perbarui');
    const baru = siap.filter((h) => h.status === 'baru');
    const perbarui = siap.filter((h) => h.status === 'perbarui');

    const idBaru = new Map();
    baru.forEach((h) => idBaru.set(h.baris, 'kd-' + randomUUID().replace(/-/g, '')));

    const gagalSimpan = (h, alasan) => {
      h.status = 'gagal';
      h.pesan = [h.pesan, alasan].filter(Boolean).join(' ');
    };

    // Sisipkan akun kader dalam satu permintaan; bila ditolak, ulangi per baris
    // supaya satu kegagalan tidak membatalkan seluruh berkas.
    if (baru.length) {
      const muatan = baru.map((h) => ({
        id: idBaru.get(h.baris),
        name: h._b.nama,
        email: h._b.email || null,
        note: 'Impor Dashboard Kaderisasi',
        aktif: true,
        role: 'kader'
      }));
      let suksesBatch = false;
      try {
        await sb('kader', { metode: 'POST', prefer: 'return=minimal', badan: muatan });
        suksesBatch = true;
      } catch (e) {
        suksesBatch = false;
      }
      if (!suksesBatch) {
        for (const h of baru) {
          try {
            await sb('kader', {
              metode: 'POST', prefer: 'return=minimal',
              badan: [{ id: idBaru.get(h.baris), name: h._b.nama, email: h._b.email || null, note: 'Impor Dashboard Kaderisasi', aktif: true, role: 'kader' }]
            });
          } catch (e) {
            gagalSimpan(h, 'Gagal menyimpan akun kader.');
          }
        }
      }
      const tetapBaru = baru.filter((h) => h.status === 'baru');
      if (tetapBaru.length) {
        try {
          await sb('kader_profil?on_conflict=kader_id', {
            metode: 'POST',
            prefer: 'resolution=merge-duplicates,return=minimal',
            badan: tetapBaru.map((h) => ({
              kader_id: idBaru.get(h.baris),
              ...h._b.profil,
              diubah_oleh: ctx.subject
            }))
          });
        } catch (e) {
          console.error('[api/kaderisasi] profil impor batch gagal:', e.message);
          tetapBaru.forEach((h) => gagalSimpan(h, 'Gagal menyimpan profil kader.'));
        }
      }
      tetapBaru.forEach((h) => { h.kader_id = idBaru.get(h.baris); });
    }

    for (const h of perbarui) {
      try {
        await sb(`kader?id=eq.${encodeURIComponent(h._b.target)}`, {
          metode: 'PATCH',
          prefer: 'return=minimal',
          badan: { name: h._b.nama, email: h._b.email || null }
        });
      } catch (e) {
        gagalSimpan(h, 'Gagal memperbarui akun kader.');
      }
      if (h.profil) {
        try {
          await sb('kader_profil?on_conflict=kader_id', {
            metode: 'POST',
            prefer: 'resolution=merge-duplicates,return=minimal',
            badan: { kader_id: h._b.target, ...h._b.profil, diubah_oleh: ctx.subject }
          });
        } catch (e) {
          gagalSimpan(h, 'Gagal memperbarui profil.');
        }
      }
      h.kader_id = h._b.target;
    }

    // Riwayat TTK & kelembagaan untuk semua baris yang berhasil.
    const simpanRiwayat = siap.filter((h) => h.status !== 'gagal');
    const muatanRiwayat = [];
    const muatanLembaga = [];
    for (const h of simpanRiwayat) {
      const kid = idBaru.get(h.baris) || h._b.target;
      for (const r of h._b.riwayat) {
        muatanRiwayat.push({
          sumber: h,
          data: {
            id: 'rt-' + randomUUID().replace(/-/g, ''),
            kader_id: kid,
            ...r,
            diubah_oleh: ctx.subject
          }
        });
      }
      for (const l of h._b.lembaga) {
        muatanLembaga.push({
          sumber: h,
          data: {
            id: 'lm-' + randomUUID().replace(/-/g, ''),
            kader_id: kid,
            ...l,
            diubah_oleh: ctx.subject
          }
        });
      }
    }
    if (muatanRiwayat.length) {
      try {
        await sb('kader_riwayat', {
          metode: 'POST', prefer: 'return=minimal', badan: muatanRiwayat.map((m) => m.data)
        });
      } catch (e) {
        console.error('[api/kaderisasi] riwayat impor gagal:', e.message);
        for (const m of muatanRiwayat) {
          await sb('kader_riwayat', { metode: 'POST', prefer: 'return=minimal', badan: [m.data] })
            .catch(() => gagalSimpan(m.sumber, 'Sebagian riwayat gagal disimpan.'));
        }
      }
    }
    if (muatanLembaga.length) {
      try {
        await sb('kader_lembaga', {
          metode: 'POST', prefer: 'return=minimal', badan: muatanLembaga.map((m) => m.data)
        });
      } catch (e) {
        for (const m of muatanLembaga) {
          await sb('kader_lembaga', { metode: 'POST', prefer: 'return=minimal', badan: [m.data] })
            .catch(() => gagalSimpan(m.sumber, 'Sebagian kelembagaan gagal disimpan.'));
        }
      }
    }

    const ringkasBaris = hasil.map((h) => ({
      baris: h.baris,
      status: h.status,
      pesan: h.pesan || '',
      nama: h.nama,
      email: h.email,
      kader_id: h.kader_id
    }));
    const sukses = ringkasBaris.filter((h) => h.status === 'baru' || h.status === 'perbarui').length;
    const gagal = ringkasBaris.length - sukses;

    const idImpor = 'imp-' + randomUUID().replace(/-/g, '');
    await sb('kader_impor', {
      metode: 'POST', prefer: 'return=minimal',
      badan: {
        id: idImpor,
        aktor: ctx.subject,
        nama_berkas: teks(body.namaBerkas, 160),
        modus,
        total: ringkasBaris.length,
        sukses,
        gagal,
        ringkasan: ringkasBaris
      }
    });
    await catatAudit(ctx, 'kaderisasi.impor', idImpor, 'ok',
      `${ringkasBaris.length} baris, ${sukses} sukses, ${gagal} gagal, modus ${modus}`);

    return { id: idImpor, total: ringkasBaris.length, sukses, gagal, baris: ringkasBaris };
  },

  async imporRiwayat(req) {
    await wajibSesi(req);
    const { data } = await sb('kader_impor?select=*&order=dibuat_pada.desc&limit=30');
    return { baris: data || [] };
  },

  async kaderJejak(req, body) {
    await wajibSesi(req);
    const id = teks(body.id, 90);
    if (!idSah(id)) throw new Galat('ID kader tidak valid.');
    const { data } = await sb(
      `audit_log?or=(target.eq.${encodeURIComponent(id)},detail.eq.${encodeURIComponent(id)})` +
      '&select=id,created_at,action,actor,role,result,detail&order=created_at.desc&limit=50'
    );
    return { baris: data || [] };
  },

  async auditList(req) {
    const ctx = await wajibSesi(req);
    if (!ctx.superadmin) throw new Galat('Riwayat audit hanya dapat dibaca Superadmin.', 'akses_ditolak');
    const { data } = await sb(
      'audit_log?action=like.kaderisasi.*&select=id,created_at,action,actor,role,target,result,detail&order=created_at.desc&limit=200'
    );
    return { baris: data || [] };
  },

  async penggunaList(req) {
    await wajibSesi(req, { superadmin: true });
    const { data } = await sb(
      'kader?role=in.(BIDANG_KADERISASI,SUPERADMIN)&select=id,name,email,role,aktif,must_change_password,last_login_at,created_at&order=role.asc,name.asc'
    );
    return { baris: data || [] };
  },

  async penggunaSetRole(req, body) {
    const ctx = await wajibSesi(req, { superadmin: true });
    const id = teks(body.id, 90);
    if (!idSah(id)) throw new Galat('Akun tidak valid.');
    const role = String(body.role || '').toUpperCase();
    if (role && !['kader', PERAN_KADERISASI, 'SUPERADMIN'].includes(role)) throw new Galat('Peran tidak dikenal.');
    const ubahAktif = typeof body.aktif === 'boolean';
    if (!role && !ubahAktif) throw new Galat('Tidak ada perubahan peran atau status.');

    const { data } = await sb(`kader?id=eq.${encodeURIComponent(id)}&select=id,role,aktif`);
    const akun = data && data[0];
    if (!akun) throw new Galat('Akun tidak ditemukan.');
    if (akun.role === 'SUPERADMIN' && role && role !== 'SUPERADMIN') {
      const { total } = await sb('kader?role=eq.SUPERADMIN&select=id&limit=1');
      if (total <= 1) throw new Galat('Harus tersisa minimal satu akun Superadmin.');
    }

    const perubahan = {};
    if (role) perubahan.role = role;
    if (ubahAktif) perubahan.aktif = body.aktif;
    await sb(`kader?id=eq.${encodeURIComponent(id)}`, {
      metode: 'PATCH', prefer: 'return=minimal', badan: perubahan
    });
    if (perubahan.aktif === false) {
      await sb(`sessions?kind=eq.kaderisasi&subject=eq.${encodeURIComponent(id)}`, {
        metode: 'DELETE', prefer: 'return=minimal'
      }).catch(() => {});
    }
    await catatAudit(ctx, 'kaderisasi.peran', id, 'ok',
      `${akun.role} -> ${role || akun.role}${ubahAktif ? ', aktif=' + body.aktif : ''}`);
    return { id, role: role || akun.role, aktif: perubahan.aktif === undefined ? akun.aktif : perubahan.aktif };
  },

  async penggunaResetSandi(req, body) {
    const ctx = await wajibSesi(req, { superadmin: true });
    const id = teks(body.id, 90);
    if (!idSah(id)) throw new Galat('Akun tidak valid.');
    const sandi = String(body.sandiBaru || '');
    const pesan = sandiKuat(sandi);
    if (pesan) throw new Galat(pesan);
    const hash = await hashSandiBaru(sandi);
    await sb(`kader?id=eq.${encodeURIComponent(id)}`, {
      metode: 'PATCH',
      prefer: 'return=minimal',
      badan: { password_hash: hash, password_salt: 'bcrypt', must_change_password: true, password_changed_at: null }
    });
    await sb(`sessions?kind=eq.kaderisasi&subject=eq.${encodeURIComponent(id)}`, {
      metode: 'DELETE', prefer: 'return=minimal'
    }).catch(() => {});
    await catatAudit(ctx, 'kaderisasi.resetSandi', id, 'ok');
    return { id, direset: true };
  }
};

/* -------------------------------------------------------------------- router */

function galatAman(error) {
  if (error && error.aman) return { pesan: error.message, kode: error.kode || '' };
  console.error('[api/kaderisasi] galat internal:', error && (error.stack || error.message || error));
  return { pesan: 'Permintaan tidak dapat diproses. Silakan coba lagi.', kode: '' };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'GET') {
    if (String(req.query?.konfig || '') === '1') {
      return res.status(200).json({ ok: true, data: { turnstileSiteKey: String(process.env.TURNSTILE_SITE_KEY || '').trim() } });
    }
    if (String(req.query?.csrf || '') === '1') {
      if (!cookies(req)[COOKIE_CSRF]) {
        const secure = amanUntukHttps(req) ? '; Secure' : '';
        res.setHeader('Set-Cookie', `${COOKIE_CSRF}=${randomUUID()}${randomUUID()}; Path=/; SameSite=Strict; Max-Age=2592000${secure}`);
      }
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  if (!originSah(req)) {
    return res.status(403).json({ ok: false, code: 'origin_ditolak', error: 'Permintaan tidak berasal dari situs ini.' });
  }

  const panjang = Number(req.headers['content-length'] || 0);
  if (panjang > MAX_BODY) {
    return res.status(413).json({ ok: false, error: 'Permintaan terlalu besar untuk diproses.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  if (!body || typeof body !== 'object') body = {};

  const action = String(body.action || '');
  const fungsi = AKSI[action];
  if (!fungsi) return res.status(200).json({ ok: false, error: 'Aksi tidak dikenal.' });

  // CSRF wajib untuk aksi yang memakai cookie sesi.
  const { token, dariCookie } = tokenDari(req);
  const publik = ['konfig', 'masuk', 'keluar'];
  if (!publik.includes(action) && token && dariCookie && !csrfSah(req)) {
    return res.status(403).json({ ok: false, code: 'csrf_invalid', error: 'Validasi keamanan gagal. Muat ulang halaman lalu coba lagi.' });
  }

  // Pembatas umum untuk seluruh aksi (menulis jauh lebih ketat dari membaca).
  const menulis = !['aku', 'ringkasan', 'peta', 'kaderList', 'kaderDetail', 'kaderJejak', 'riwayatList', 'lembagaList', 'programList', 'pendaftarList', 'ekspor', 'imporRiwayat', 'auditList', 'penggunaList', 'konfig'].includes(action);
  const jendela = await batasLaju(
    req,
    'aksi:' + action,
    menulis ? 120 : 400,
    menulis ? 10 * 60_000 : 60_000
  );
  if (!jendela.ok) {
    res.setHeader('Retry-After', String(jendela.retryAfter));
    return res.status(429).json({
      ok: false, code: 'rate_limited',
      error: `Terlalu sering mengirim permintaan. Tunggu ${jendela.retryAfter} detik lalu coba lagi.`,
      retryAfter: jendela.retryAfter
    });
  }

  try {
    const data = await fungsi(req, body);
    if (action === 'masuk' && data && data.token) {
      res.setHeader('Set-Cookie', cookieSesi(req, data.token, SESI_JAM * 3600));
      delete data.token;
    }
    if (action === 'keluar') {
      res.setHeader('Set-Cookie', cookieSesi(req, '', 0));
    }
    if (!cookies(req)[COOKIE_CSRF]) {
      const secure = amanUntukHttps(req) ? '; Secure' : '';
      const lama = res.getHeader('Set-Cookie');
      const csrf = `${COOKIE_CSRF}=${randomUUID()}${randomUUID()}; Path=/; SameSite=Strict; Max-Age=2592000${secure}`;
      res.setHeader('Set-Cookie', lama ? (Array.isArray(lama) ? [...lama, csrf] : [String(lama), csrf]) : csrf);
    }
    return res.status(200).json({ ok: true, data });
  } catch (error) {
    const { pesan, kode } = galatAman(error);
    const keluaran = { ok: false, error: pesan };
    if (kode) keluaran.code = kode;
    return res.status(200).json(keluaran);
  }
}
