/**
 * Vercel serverless proxy. Semua aksi dijalankan oleh backend Supabase melalui
 * server/masuk.mjs; jalur Web App Apps Script sudah dinonaktifkan.
 *
 * Layer 1 of anti-spam. The function restarts cold on every deploy and runs on
 * any region, so this window is per instance and best-effort; Supabase keeps
 * the durable counters in the backend. The proxy still does the things only it
 * can do: cap request size, drop abusive action/IP pairs fast, and forward the
 * real client IP downstream.
 */
import { createHash } from 'node:crypto';

/** Dipertahankan hanya sebagai pengenal kompatibel; tidak pernah dipanggil. */
export const DEFAULT_GAS_WEB_APP_URL = '';

/** Reads are cheap; writes are where spam lives. `limit` requests per `windowMs`. */
const RULES = {
  read: { limit: 240, windowMs: 60_000 },
  captcha: { limit: 30, windowMs: 600_000 }, // permintaan Site Key Turnstile untuk widget
  login: { limit: 10, windowMs: 600_000 },
  // Posting has no daily count cap, so this budget is sized for a whole campus
  // sharing one exit IP — a burst should slow down, never look like a quota.
  write: { limit: 150, windowMs: 600_000 }
};

const READ_ACTIONS = new Set([
  'health', 'public', 'whoami', 'eventThread', 'orgLookup', 'publicForm', 'formFile', 'chatStatus',
  'pustakaList', 'pustakaCari', 'pustakaBaca', 'pustakaKonteks', 'pustakaStatus', 'pustakaPdf', 'pustakaBlok',
  'pustakaAdminList',
  'feedList', 'feedThread', 'kaderProfil', 'kaderJaringan', 'kaderCari', 'ceritaList', 'ceritaDetail',
  'feedTakenDownList', 'feedModerasiLog',
  'threadList', 'threadIsi', 'dmList', 'dmThread', 'notifList',
  'ektaTemplateList', 'ektaTemplateGet'
]);

const WRITE_ACTIONS = new Set([
  'login', 'orgLogin', 'orgRegister', 'publicRegister', 'kaderLogin', 'kaderEmailLogin',
  'kaderRegister', 'eventLike', 'eventComment', 'uploadImage', 'uploadFormFile', 'orgUploadImage', 'orgUploadLetterImage',
  'feedUpload', 'feedPost', 'feedEdit', 'feedDelete', 'feedLike', 'feedComment', 'feedRepost', 'feedBookmark', 'feedFollow',
  'feedTakeDown', 'feedRestore', 'feedModerateComment', 'ceritaTurunkan',
  'kaderProfilSimpan', 'ceritaTeks', 'ceritaHapus', 'ceritaLihat', 'ceritaSuka', 'ceritaBalas',
  'threadSimpan', 'threadHapus', 'dmSend', 'dmAudio', 'dmRead', 'notifRead',
  'ektaTemplateSave', 'ektaTemplateApprove'
]);

/** Every password/OAuth entry point shares the strictest budget. */
const LOGIN_ACTIONS = new Set(['login', 'orgLogin', 'kaderLogin', 'kaderEmailLogin', 'ssoLogin']);

/** Aksi yang memakai token Turnstile; token tidak diteruskan di aksi lain. */
const CAPTCHA_ACTIONS = new Set([
  'login', 'orgLogin', 'orgRegister', 'publicRegister', 'kaderLogin',
  'kaderEmailLogin', 'kaderRegister', 'ssoLogin'
]);

/** Base64 media/PDF uploads are the only payloads allowed to be large. */
const MAX_BODY_BYTES = 220_000;
const MAX_UPLOAD_BYTES = 4_500_000;
const UPLOAD_ACTIONS = new Set(['uploadImage', 'uploadFormFile', 'orgUploadImage', 'orgUploadPdf', 'orgUploadLetterImage', 'feedUpload', 'kaderUnggah', 'ceritaUnggah', 'dmAudio']);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_DRIVE_RESPONSE_BYTES = 16 * 1024 * 1024;

const hits = new Map();

/**
 * Backend Supabase adalah satu-satunya jalur yang diizinkan. Variabel
 * PBPII_BACKEND sengaja diabaikan supaya tidak ada deployment yang diam-diam
 * jatuh kembali ke Web App Apps Script.
 */
function pakaiSupabase() {
  return true;
}

let inti = null;
async function aksiSupabase(badan) {
  if (!inti) inti = import('../server/masuk.mjs');
  const { jalankan } = await inti;
  return jalankan(badan);
}

/**
 * Kirim satu aksi danembalikan sampul {ok,data} yang sudah diurai. Dipakai juga
 * oleh api/chat.js supaya rujukan dan kuota Tanya PII membaca backend yang sama
 * dengan sisa aplikasi — bukan lembar lama yang sudah tidak ditulis lagi.
 */
export async function kirimAksi(badan, gasUrl, tenggatMs) {
  return aksiSupabase(badan);
}

function imageMime(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes.toString('ascii', 1, 4) === 'PNG') return 'image/png';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}

function restoreLegacyImage(bytes) {
  const text = bytes.toString('ascii').trim();
  const numberPattern = /-?\d{1,3}/g;
  const restored = Buffer.allocUnsafe(Math.min(text.length, MAX_IMAGE_BYTES));
  let count = 0;
  let previousEnd = 0;
  let match;
  while ((match = numberPattern.exec(text))) {
    const separator = text.slice(previousEnd, match.index);
    if (count === 0 ? match.index !== 0 : !/^,\s*$/.test(separator)) return null;
    if (count >= MAX_IMAGE_BYTES) throw new Error('Ukuran gambar Drive melebihi batas.');
    const value = Number(match[0]);
    if (!Number.isInteger(value) || value < -128 || value > 255) return null;
    restored[count] = value & 0xff;
    count += 1;
    previousEnd = numberPattern.lastIndex;
  }
  if (count < 3 || !/^\s*$/.test(text.slice(previousEnd))) return null;
  const image = restored.subarray(0, count);
  return imageMime(image) ? image : null;
}

async function readLimitedBody(response, limit) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Sumber gambar tidak mengirimkan data.');

  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error('Ukuran gambar Drive melebihi batas.');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, size);
}

/**
 * Bentuk berskala Google untuk berkas besar. Bila host atau isinya janggal
 * (berkas pribadi dialihkan ke halaman masuk, balasan hanya halaman HTML),
 * null dikembalikan dan pemanggil memakai berkas asli.
 */
async function cobaGambarBerskala(id) {
  try {
    const upstream = await fetch(
      'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1600',
      { redirect: 'follow', signal: AbortSignal.timeout(12_000) }
    );
    if (!upstream.ok) return null;
    const host = new URL(upstream.url).hostname;
    const dibolehkan = host === 'drive.google.com'
      || host === 'drive.usercontent.google.com'
      || host.endsWith('.googleusercontent.com');
    if (!dibolehkan) return null;
    const bytes = await readLimitedBody(upstream, MAX_IMAGE_BYTES);
    return imageMime(bytes) && bytes.length > 1024 ? bytes : null;
  } catch {
    return null;
  }
}

/**
 * Berkas yang sudah dipindahkan ke Storage dilayani dari sana. Baris lama yang
 * belum tersalin tetap diambil dari Drive, jadi salinan bisa berjalan bertahap
 * tanpa membuat gambar yang sudah tayang tiba-tiba hilang.
 */
async function berkasStorage(id) {
  if (!pakaiSupabase()) return null;
  const modul = await import('../server/gas.mjs');
  try {
    const baris = modul.berkasRow(id);
    if (!baris) return null;
    const hasil = modul.simpan('GET', baris.emberas, baris.id);
    const bytes = Buffer.from(String(hasil.b64 || ''), 'base64');
    return bytes.length ? bytes : null;
  } catch {
    return null;
  }
}

function sajikanGambar(res, bytes) {
  const mime = imageMime(bytes);
  if (!mime) return res.status(502).json({ ok: false, error: 'Berkas bukan gambar yang didukung.' });
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Length', String(bytes.length));
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=21600, stale-while-revalidate=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.end(bytes);
}

async function serveDriveImage(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const id = String(req.query?.imageId || '');
  if (!/^[A-Za-z0-9_-]{10,128}$/.test(id)) {
    return res.status(400).json({ ok: false, error: 'ID gambar tidak valid.' });
  }
  const decision = allow('drive-image|' + clientIp(req), RULES.read);
  if (!decision.ok) {
    res.setHeader('Retry-After', String(decision.retryAfter));
    return res.status(429).json({ ok: false, error: 'Terlalu sering memuat gambar. Coba lagi sebentar.' });
  }

  try {
    const tersimpan = await berkasStorage(id);
    if (tersimpan) return sajikanGambar(res, tersimpan, id);
    const upstream = await fetch(
      'https://drive.usercontent.google.com/download?id=' + encodeURIComponent(id) + '&export=view&authuser=0',
      { redirect: 'follow', signal: AbortSignal.timeout(15_000) }
    );
    const finalHost = new URL(upstream.url).hostname;
    if (finalHost === 'accounts.google.com') {
      // Berkas yang baru saja dicabut izinnya (cerita kedaluwarsa atau kabar
      // dihapus) dialihkan Google ke halaman masuk, bukan 404.
      return res.status(404).json({ ok: false, error: 'Gambar sudah tidak tersedia.' });
    }
    if (finalHost !== 'drive.google.com'
      && finalHost !== 'drive.usercontent.google.com'
      && !finalHost.endsWith('.googleusercontent.com')) {
      throw new Error('Sumber gambar Drive mengarah ke host yang tidak diizinkan.');
    }
    if (!upstream.ok) {
      return res.status(upstream.status === 404 ? 404 : 502)
        .json({ ok: false, error: 'Gambar Drive tidak dapat diakses.' });
    }

    let bytes = await readLimitedBody(upstream, MAX_DRIVE_RESPONSE_BYTES);
    let mime = imageMime(bytes);
    if (!mime) {
      bytes = restoreLegacyImage(bytes);
      mime = bytes && imageMime(bytes);
    }
    if (!mime) {
      return res.status(502).json({ ok: false, error: 'Berkas Drive bukan gambar yang didukung.' });
    }
    /* Foto kamera zaman ini mudah melewati 4 MB. Bentuk berskala Google diminta
       lebih dulu supaya pembaca artikel selalu menerima berkas ringan apa pun
       ukuran aslinya; kalau bentuk itu gagal, berkas asli yang dikirim. Menampilkan
       gambar utuh lebih penting daripada menghemat bandwidth. */
    if (bytes.length > MAX_IMAGE_BYTES) {
      const berskala = await cobaGambarBerskala(id);
      if (berskala) {
        bytes = berskala;
        mime = imageMime(bytes);
      }
    }

    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', String(bytes.length));
    res.setHeader('Content-Disposition', 'inline');
    // Isi berkas Drive bisa diperbaiki tanpa mengganti ID, jadi cache tepi sengaja
    // tidak seharian agar foto lama tampil begitu berkasnya dibetulkan.
    res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=21600, stale-while-revalidate=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.end(bytes);
  } catch (error) {
    // Detail internal hanya di log server, bukan di badan respons.
    console.error('[api/pii] gambar Drive error:', error?.message || error);
    const tooLarge = /melebihi batas/.test(String(error && error.message));
    return res.status(tooLarge ? 413 : 502)
      .json({ ok: false, error: tooLarge ? 'Gambar terlalu besar untuk ditampilkan.' : 'Gambar sedang tidak dapat dimuat.' });
  }
}

/**
 * Antaran berkas asli Pustaka ke pdf.js. Peramban hanya tahu id Drive dan id
 * dokumen korpus; keduanya dicocokkan dulu dengan sesi lewat Apps Script, dan
 * Apps Script pula yang membaca isinya. Berkas organisasi memang tidak pernah
 * dibagikan lewat tautan Drive, jadi mengambilnya langsung dari URL unduhan
 * akan selalu ditolak Google.
 * Header Range dilayani per blok supaya pdf.js hanya menarik bagian yang dibuka.
 */
const PUSAKA_BLOK = 1024 * 1024;

/** Satu tarikan blok lewat backend; balasan sudah lolos pemeriksaan sesi. */
async function pustakaBlok(gasUrl, sesi, docId, driveId, mulai, jumlah, ip) {
  const body = await kirimAksi({ action: 'pustakaBlok', token: sesi, doc: docId, mulai, jumlah, ip }, gasUrl);
  if (!body?.ok) {
    const pesan = String(body?.error || '');
    const ditolak = /ditolak|masuk ulang|khusus akun|tidak ditemukan/i.test(pesan);
    throw Object.assign(new Error(pesan || 'Pemeriksaan akses Pustaka gagal. Coba lagi sebentar.'), {
      status: ditolak ? 403 : 502
    });
  }
  const data = body.data || {};
  if (String(data.driveId || '') !== driveId) {
    throw Object.assign(new Error('Akses berkas Pustaka ditolak. Silakan masuk ulang.'), { status: 403 });
  }
  return {
    bytes: Buffer.from(String(data.data || ''), 'base64'),
    ukuran: Number(data.ukuran) || 0,
    mulai: Number(data.mulai) || 0,
    sampai: Number(data.sampai) || 0
  };
}

/** Rentang yang diminta pdf.js, termasuk bentuk "sisa" seperti bytes=-1024. */
function bacaRentang(kepala) {
  const mentah = String(kepala || '').trim();
  const cocok = /^bytes=(\d*)-(\d*)$/.exec(mentah);
  if (!cocok || (cocok[1] === '' && cocok[2] === '')) return null;
  return { awal: cocok[1] === '' ? null : Number(cocok[1]), akhir: cocok[2] === '' ? null : Number(cocok[2]) };
}

async function serveDrivePdf(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const driveId = String(req.query?.pdf || '');
  const docId = String(req.query?.doc || '');
  if (!/^[A-Za-z0-9_-]{10,128}$/.test(driveId) || !/^[\w.-]{1,60}$/.test(docId)) {
    return res.status(400).json({ ok: false, error: 'Berkas Pustaka tidak dikenali.' });
  }
  const sesi = String(req.headers['x-pii-sesi'] || '').slice(0, 140) || getSessionTokenFromCookie(req);
  const ip = clientIp(req);

  const decision = allow('pustaka-pdf|' + ip, RULES.read);
  if (!decision.ok) {
    res.setHeader('Retry-After', String(decision.retryAfter));
    return res.status(429).json({ ok: false, error: 'Terlalu sering memuat berkas. Coba lagi sebentar.' });
  }

  const gasUrl = process.env.GAS_WEB_APP_URL || DEFAULT_GAS_WEB_APP_URL;
  const rentang = bacaRentang(req.headers?.range || req.headers?.Range);

  try {
    if (!rentang) {
      // Tanpa Range: berkas dialirkan habis per blok.
      const pembuka = await pustakaBlok(gasUrl, sesi, docId, driveId, 0, 1, ip);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Length', String(pembuka.ukuran));
      for (let posisi = 0; posisi < pembuka.ukuran; posisi += PUSAKA_BLOK) {
        if (req.closed) return;
        const blok = await pustakaBlok(gasUrl, sesi, docId, driveId, posisi, PUSAKA_BLOK, ip);
        res.write(blok.bytes);
      }
      return res.end();
    }

    let mulai = rentang.awal === null ? 0 : rentang.awal;
    let akhir = rentang.akhir === null ? null : rentang.akhir;
    if (rentang.awal === null) {
      // bytes=-N berarti N byte terakhir: ukurannya dulu yang dibutuhkan.
      const total = await pustakaBlok(gasUrl, sesi, docId, driveId, 0, 1, ip);
      mulai = Math.max(0, total.ukuran - (rentang.akhir || 0));
      akhir = total.ukuran - 1;
    }
    const blok = await pustakaBlok(
      gasUrl, sesi, docId, driveId, mulai, Math.min(PUSAKA_BLOK, (akhir === null ? PUSAKA_BLOK : akhir - mulai + 1)), ip
    );
    res.statusCode = 206;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Range', 'bytes ' + blok.mulai + '-' + blok.sampai + '/' + blok.ukuran);
    res.setHeader('Content-Length', String(blok.bytes.length));
    return res.end(blok.bytes);
  } catch (error) {
    console.error('[api/pii] pustaka pdf error:', error?.message || error);
    const status = [400, 403, 404, 413].includes(error?.status) ? error.status : 502;
    const pesan = status === 403
      ? 'Akses berkas Pustaka ditolak. Silakan masuk ulang.'
      : status === 404
        ? 'Berkas Pustaka tidak ditemukan.'
        : status === 413
          ? 'Berkas Pustaka terlalu besar.'
          : 'Gagal memuat berkas Pustaka. Silakan coba lagi sebentar.';
    return res.status(status).json({ ok: false, error: pesan });
  }
}

/** Menormalkan tautan Drive lama sebelum UI mengarahkannya ke proxy gambar ini. */
const DEAD_DRIVE_URL =
  /https:\/\/(?:lh3\.googleusercontent\.com\/d\/|drive\.google\.com\/(?:file\/d\/|thumbnail\?id=|uc\?id=|open\?id=))([A-Za-z0-9_-]{10,})(?:\/view)?(?:[?=&][^\s"'<>\\]*)?/gi;

function rewriteDriveImages(value) {
  if (Array.isArray(value)) return value.map(rewriteDriveImages);
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) value[key] = rewriteDriveImages(child);
    return value;
  }
  if (typeof value !== 'string' || value.indexOf('google') === -1) return value;
  return value.replace(
    DEAD_DRIVE_URL,
    (raw, id) => 'https://drive.usercontent.google.com/download?id=' + id + '&export=view&authuser=0'
  );
}

function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (forwarded) return forwarded.slice(0, 64);
  return String(req.headers['x-real-ip'] || req.headers['x-vercel-forwarded-for'] || '').trim().slice(0, 64) || 'tanpa-ip';
}

/**
 * CSRF ringan: browser selalu mengirim Origin pada POST modern. Kalau ada dan
 * tidak cocok dengan host yang dilayani, tolak sebelum aksi apa pun dijalankan.
 * Permintaan non-browser tanpa Origin (CLI, pengujian, panggilan internal)
 * tetap diterima, tetapi `Sec-Fetch-Site: cross-site` tetap ditolak.
 */
function originDiperbolehkan(req) {
  const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (fetchSite === 'cross-site') return false;

  const origin = String(req.headers.origin || '').trim();
  if (!origin) return true;

  let asal;
  try {
    asal = new URL(origin);
  } catch {
    return false;
  }
  if (asal.protocol !== 'http:' && asal.protocol !== 'https:') return false;

  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0].trim().toLowerCase();
  return !!host && asal.host.toLowerCase() === host;
}

/** Konfigurasi teknis hanya boleh berasal dari environment server. */
function serverConfig(nama) {
  return String(process.env[nama] || '').trim();
}

/** Client ID Google bersifat publik, tetapi sumbernya hanya environment server. */
function googleClientId() {
  return serverConfig('GOOGLE_CLIENT_ID') || serverConfig('PUBLIC_GOOGLE_CLIENT_ID');
}

/**
 * Buang semua konfigurasi/rahasia yang dikirim klien, lalu suntikkan nilai dari
 * server. Token Turnstile diteruskan hanya untuk aksi yang benar-benar
 * memverifikasinya; Secret Key tidak pernah dikirim ke browser.
 */
function bersihkanBody(body, action) {
  const bersih = { ...body };
  [
    'turnstileSiteKey', 'turnstileSecret', 'googleClientId', 'googleClientSecret',
    'piiServer_TURNSTILE_SITE_KEY', 'piiServer_TURNSTILE_SECRET_KEY',
    'piiServer_GOOGLE_CLIENT_ID', 'piiServer_GOOGLE_CLIENT_SECRET'
  ].forEach((key) => { delete bersih[key]; });

  Object.keys(bersih).forEach((key) => {
    if (/^(turnstile|googleClient|piiServer_)/i.test(key)) delete bersih[key];
  });
  if (!CAPTCHA_ACTIONS.has(action)) delete bersih.captchaToken;

  const siteKey = serverConfig('TURNSTILE_SITE_KEY');
  const secret = serverConfig('TURNSTILE_SECRET_KEY');
  const clientId = googleClientId();
  if (siteKey) bersih.piiServer_TURNSTILE_SITE_KEY = siteKey;
  if (secret) bersih.piiServer_TURNSTILE_SECRET_KEY = secret;
  if (clientId) bersih.piiServer_GOOGLE_CLIENT_ID = clientId;
  if (action === 'kaderLogin' && clientId) bersih.googleClientId = clientId;

  return bersih;
}

/**
 * H8 — pesan galat backend hanya diteruskan bila memang kalimat yang sengaja
 * ditulis untuk pembaca manusia di gas/Code.gs. Galat tak terduga (PostgREST,
 * stack trace, jalur berkas, kunci API) diganti kalimat umum. Kode dan
 * retryAfter yang dikenal tetap diteruskan supaya widget captcha, pesan
 * "terlalu sering", dan sesi berakhir tidak kehilangan perilakunya.
 */
const SAFE_ERROR_CODES = new Set(['captcha', 'bot', 'login_locked', 'rate_limited']);
const SAFE_ERROR_PREFIX = new RegExp('^(?:' + [
  'Acara', 'Aksi', 'Akun', 'Alamat', 'Alasan', 'Anda', 'Artikel', 'Balasan', 'Batas',
  'Belum', 'Berkas', 'Captcha', 'Cerita', 'Data', 'Definisi', 'Email', 'Feed', 'Field',
  'Formulir', 'Foto', 'Gambar', 'Google', 'Gunakan', 'Hanya', 'ID', 'Identitas', 'Isi',
  'Jenis', 'Jenjang', 'Judul', 'Kata', 'Kategori', 'Kegiatan', 'Keputusan', 'Komentar',
  'Konfirmasi', 'Kuota', 'Label', 'Lampiran', 'Layanan', 'Lembaga', 'Maksimal', 'Masa',
  'Masuk', 'Nama', 'Pakai', 'Password', 'Pendaftaran', 'Penerima', 'Percakapan',
  'Permintaan', 'Pertanyaan', 'Pesan', 'Peserta', 'Pilih', 'Postingan', 'Profil',
  'Provinsi', 'Pustaka', 'Satu', 'Semua', 'Sesi', 'Setiap', 'Standar', 'Status', 'Story',
  'Subjek', 'Sumber', 'Surat', 'Tahap', 'Tanggal', 'Tanya', 'Tautan', 'Terlalu', 'Tidak',
  'Token', 'Topik', 'Total', 'Tulis', 'URL', 'Ukuran', 'Username', 'Verifikasi', 'Video', 'Waktu'
].join('|') + ')\\b', 'i');
const ERROR_INTERNAL = /(?:https?:\/\/|[A-Za-z]:\\|\/(?:home|users|var|tmp)\/|\.gs(?::|\b)|\.mjs:|\.cjs:|\.js:|apps[ -]?script|supabase|postgrest|PGRST|service_role|passwordHash|passwordSalt|apikey|authorization|bearer |token=|secret=|stack|TypeError|ReferenceError|SyntaxError|ECONN|ENOTFOUND|fetch failed|permission denied|relation )/i;
const ERROR_EXACT = new Set([
  'Tautan SK harus diawali https://',
  'URL gambar harus diawali https://',
  'URL gambar harus menggunakan https://',
  'Tautan sumber harus alamat https yang lengkap, misalnya https://pbpii.or.id/berita.'
]);
const GENERIC_ERROR = 'Permintaan tidak dapat diproses. Silakan coba lagi.';

export function bersihkanGalat(payload) {
  if (!payload || typeof payload !== 'object' || payload.ok !== false) return payload;
  const mentah = String(payload.error || '').trim();
  const aman = mentah.length <= 240 && (
    ERROR_EXACT.has(mentah) ||
    (SAFE_ERROR_PREFIX.test(mentah) && !ERROR_INTERNAL.test(mentah))
  );
  const kodeMentah = String(payload.code || '');
  const kode = SAFE_ERROR_CODES.has(kodeMentah) ? kodeMentah : '';
  const detik = Number(payload.retryAfter);
  const retryAfter = Number.isFinite(detik) && detik > 0 && detik <= 3600 ? Math.ceil(detik) : 0;
  const bersih = { ok: false, error: aman ? mentah : GENERIC_ERROR };
  if (kode) bersih.code = kode;
  if (retryAfter) bersih.retryAfter = retryAfter;
  return bersih;
}

/**
 * Pastikan balasan tidak pernah membocorkan Secret Key / Client Secret.
 * Site Key dan Client ID memang konfigurasi publik, jadi boleh dikirim ke
 * halaman yang memang membutuhkannya — bukan ke panel pengaturan admin.
 */
function rapikanRespons(payload, action) {
  if (!payload || typeof payload !== 'object') return payload;
  const data = payload.data && typeof payload.data === 'object' ? payload.data : null;
  if (!data) return payload;

  Object.keys(data).forEach((key) => {
    if (/^(turnstileSecret|googleClientSecret|piiServer_)/i.test(key)) delete data[key];
  });
  if (data.settings && typeof data.settings === 'object') {
    Object.keys(data.settings).forEach((key) => {
      if (/^(turnstileSecret|googleClientSecret)/i.test(key)) delete data.settings[key];
    });
    if (action === 'public') {
      const clientId = googleClientId();
      const siteKey = serverConfig('TURNSTILE_SITE_KEY');
      if (clientId) data.settings.googleClientId = clientId;
      else delete data.settings.googleClientId;
      if (siteKey) data.settings.turnstileSiteKey = siteKey;
      else delete data.settings.turnstileSiteKey;
    }
  }
  if (action === 'captcha') {
    const siteKey = serverConfig('TURNSTILE_SITE_KEY');
    // Environment server adalah sumber kebenaran. Backend lama masih boleh
    // menjawab dari baris Settings saat migrasi, tetapi nilainya ditimpa di sini.
    if (siteKey) {
      data.kind = 'turnstile';
      data.siteKey = siteKey;
    }
  }
  return payload;
}

function ruleFor(action) {
  if (action === 'captcha') return RULES.captcha;
  if (LOGIN_ACTIONS.has(action)) return RULES.login;
  if (READ_ACTIONS.has(action)) return RULES.read;
  if (WRITE_ACTIONS.has(action)) return RULES.write;
  // Aksi admin (org*, save*, delete*) lewat sesi login: tetap dibatasi, tapi longgar.
  return { limit: 90, windowMs: 600_000 };
}

/** Sliding window: buang stempel yang sudah keluar dari jendela, lalu hitung. */
function allow(key, rule) {
  const now = Date.now();
  let entry = hits.get(key);
  if (!entry || now - entry.startedAt > rule.windowMs * 2) {
    entry = { startedAt: now, recent: [] };
    hits.set(key, entry);
  }
  entry.recent = entry.recent.filter((time) => now - time < rule.windowMs);
  if (entry.recent.length >= rule.limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((rule.windowMs - (now - entry.recent[0])) / 1000)) };
  }
  entry.recent.push(now);
  if (hits.size > 8000) {
    for (const [storedKey, stored] of hits) {
      if (now - stored.startedAt > rule.windowMs * 2) hits.delete(storedKey);
    }
  }
  return { ok: true };
}

/**
 * H2 — pembatas laju awet via RPC Supabase (migrasi 0010). Map dalam proses
 * tetap dipakai sebagai cadangan bila Supabase sedang tidak dapat dijangkau:
 * lebih baik membatasi secara lokal daripada mengunci semua pengguna karena
 * gangguan infrastruktur. Kunci di-hash supaya alamat IP tidak tersimpan
 * apa-adanya di tabel pembatas.
 */
async function allowPersistent(key, rule) {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !secret) return allow(key, rule);

  try {
    const response = await fetch(`${url}/rest/v1/rpc/pii_rate_limit`, {
      method: 'POST',
      headers: {
        apikey: secret,
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        p_key: createHash('sha256').update(key).digest('hex'),
        p_limit: rule.limit,
        p_window_ms: rule.windowMs
      }),
      signal: AbortSignal.timeout(2500)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const result = await response.json();
    return {
      ok: result?.ok === true,
      retryAfter: Math.max(1, Number(result?.retry_after) || 1)
    };
  } catch (error) {
    console.error('[api/pii] durable limiter unavailable:', error?.message || error);
    return allow(key, rule);
  }
}

/** Lampiran formulir bersifat privat: hanya backend yang boleh mengambilnya. */
async function serveFormFile(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const id = String(req.query?.berkas || '');
  if (!/^[A-Za-z0-9_-]{10,128}$/.test(id)) {
    return res.status(400).json({ ok: false, error: 'ID lampiran tidak valid.' });
  }
  const ip = clientIp(req);
  const token = String(req.headers['x-pii-sesi'] || '').slice(0, 160) || getSessionTokenFromCookie(req);
  const decision = await allowPersistent('form-file|' + ip, RULES.read);
  if (!decision.ok) {
    res.setHeader('Retry-After', String(decision.retryAfter));
    return res.status(429).json({ ok: false, error: 'Terlalu sering membuka lampiran. Coba lagi sebentar.' });
  }

  try {
    const hasil = await kirimAksi({ action: 'formFile', id, token, ip });
    if (!hasil?.ok) {
      const pesan = String(hasil?.error || '');
      console.error('[api/pii] formFile ditolak:', pesan);
      const ditolak = /sesi|akses|milik|ditemukan/i.test(pesan);
      return res.status(ditolak ? 403 : 502).json({
        ok: false,
        error: ditolak ? 'Lampiran tidak dapat diakses.' : 'Lampiran sedang bermasalah. Silakan coba lagi.'
      });
    }
    const data = hasil.data || {};
    const bytes = Buffer.from(String(data.b64 || ''), 'base64');
    if (!bytes.length) throw new Error('Lampiran kosong atau tidak dapat dibaca.');
    const mime = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(String(data.mime || ''))
      ? String(data.mime) : 'application/octet-stream';
    const nama = String(data.name || 'lampiran').replace(/[^\w.-]+/g, '_').slice(0, 120) || 'lampiran';
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', String(bytes.length));
    res.setHeader('Content-Disposition', 'attachment; filename="' + nama + '"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.end(bytes);
  } catch (error) {
    console.error('[api/pii] formFile error:', error?.message || error);
    return res.status(502).json({ ok: false, error: 'Gagal membuka lampiran. Silakan coba lagi.' });
  }
}

/** Cookie name prefixes and CSRF header (double-submit pattern). */
const CSRF_COOKIE = '__Host-csrf';
const CSRF_HEADER = 'x-csrf-token';

/** Parse a Cookie header into a plain object. */
function parseCookies(req) {
  const header = String(req.headers.cookie || '');
  const out = {};
  header.split(';').forEach((part) => {
    const index = part.indexOf('=');
    if (index < 0) return;
    const key = part.slice(0, index).trim();
    if (key) out[key] = part.slice(index + 1).trim();
  });
  return out;
}

/** Append a Set-Cookie header safely (multiple cookies allowed). */
function appendCookie(res, value) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', value);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, value]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), value]);
  }
}

/** Generate a cryptographically secure CSRF token (Web Crypto, ESM-safe). */
function generateCsrfToken() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID() + globalThis.crypto.randomUUID();
  }
  // Node 18 Web Crypto fallback
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Issue CSRF cookie (readable by JS so it can be echoed in the header). */
function setCsrfCookie(res, token) {
  appendCookie(res, `${CSRF_COOKIE}=${token}; Path=/; Secure; SameSite=Strict; Max-Age=2592000`);
}

/** Set a session cookie (HttpOnly, Secure, SameSite=Strict). */
function setSessionCookie(res, kind, token) {
  appendCookie(res, `pbpii_${kind}_token=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000`);
}

/**
 * Penanda sesi untuk JavaScript (bukan rahasia): token tetap HttpOnly, tetapi
 * halaman perlu tahu apakah ada sesi tanpa mencoba membaca token. Nilainya hanya
 * peran, bukan token, jadi aman dibaca skrip dan tidak bisa dipakai untuk masuk.
 */
const SESSION_HINT_COOKIE = 'pbpii_sesi';
function setSessionHintCookie(res, kind) {
  appendCookie(res, `${SESSION_HINT_COOKIE}=${encodeURIComponent(kind)}; Path=/; SameSite=Strict; Secure; Max-Age=2592000`);
}

/** Clear all session cookies on logout. */
function clearSessionCookies(res) {
  ['kader', 'org', 'admin'].forEach((kind) => {
    appendCookie(res, `pbpii_${kind}_token=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);
  });
  appendCookie(res, `${SESSION_HINT_COOKIE}=; Path=/; SameSite=Strict; Secure; Max-Age=0`);
}

/** Read session token from cookie (priority: admin > org > kader). */
function getSessionTokenFromCookie(req) {
  const cookies = parseCookies(req);
  return cookies.pbpii_admin_token || cookies.pbpii_org_token || cookies.pbpii_kader_token || '';
}

/**
 * Token sesi dibaca dari cookie HttpOnly. Fungsi proxy lain (chat, situasi)
 * memakai ini supaya tidak lagi bergantung pada token yang dulu disimpan di
 * localStorage — tempat yang memang tidak boleh dibaca skrip lagi.
 */
export function tokenSesiCookie(req) {
  return getSessionTokenFromCookie(req);
}

/** Validate CSRF double-submit token (header must match cookie). */
function validateCsrf(req) {
  const cookies = parseCookies(req);
  const cookieToken = cookies[CSRF_COOKIE] || '';
  const headerToken = String(req.headers[CSRF_HEADER] || '');
  return Boolean(cookieToken && headerToken && cookieToken === headerToken);
}

/** Normalisasi nomor WhatsApp Indonesia menjadi format internasional 62... */
function normalisasiWA(nomor) {
  let angka = String(nomor == null ? '' : nomor).replace(/[^\d+]/g, '');
  if (!angka) return '';
  if (angka.startsWith('+')) angka = angka.slice(1);
  if (angka.startsWith('0')) angka = '62' + angka.slice(1);
  else if (angka.startsWith('8')) angka = '62' + angka;
  else if (!angka.startsWith('62')) angka = '62' + angka;
  return /^62\d{8,14}$/.test(angka) ? angka : '';
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    // Bootstrap CSRF cookie on any GET so pages have it before first POST.
    if (!parseCookies(req)[CSRF_COOKIE]) {
      setCsrfCookie(res, generateCsrfToken());
    }
    // Lightweight CSRF bootstrap endpoint used by pages on load.
    if (req.query?.csrf === '1') {
      return res.status(200).json({ ok: true });
    }
    if (req.query?.berkas) return serveFormFile(req, res);
    return req.query?.pdf ? serveDrivePdf(req, res) : serveDriveImage(req, res);
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  // Jawaban autentikasi tidak boleh disimpan perantara, apa pun konfigurasi
  // hostingnya. Header vercel.json tetap dipertahankan sebagai lapis kedua.
  res.setHeader('Cache-Control', 'no-store');

  // Ensure CSRF cookie exists for browser clients
  if (!parseCookies(req)[CSRF_COOKIE]) {
    setCsrfCookie(res, generateCsrfToken());
  }
  if (!originDiperbolehkan(req)) {
    return res.status(403).json({
      ok: false,
      code: 'origin_ditolak',
      error: 'Permintaan tidak berasal dari situs ini. Muat ulang halaman lalu coba lagi.'
    });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const action = String(body.action || '');
  const ip = clientIp(req);

  // Validasi pendaftaran lembaga sebelum diteruskan ke backend: WhatsApp dan
  // wilayah wajib diisi. Ini menjaga klien lama/curang tetap ditolak server.
  if (action === 'orgRegister') {
    const jenjang = String(body.jenjang || '').toUpperCase();
    if (!['PW', 'PD', 'PK'].includes(jenjang)) {
      return res.status(400).json({ ok: false, error: 'Jenjang lembaga tidak valid.' });
    }
    if (!String(body.province || '').trim()) {
      return res.status(400).json({ ok: false, error: 'Provinsi wajib dipilih.' });
    }
    if (jenjang !== 'PW' && !String(body.district || '').trim()) {
      return res.status(400).json({ ok: false, error: 'Kota/kabupaten wajib dipilih.' });
    }
    if (jenjang === 'PK' && !String(body.subdistrict || '').trim()) {
      return res.status(400).json({ ok: false, error: 'Kecamatan wajib diisi.' });
    }
    const wa = normalisasiWA(body.phone);
    if (!wa) {
      return res.status(400).json({
        ok: false,
        error: 'Nomor WhatsApp wajib diisi dan valid (contoh 0812xxxxxxx atau 62812xxxxxxx).'
      });
    }
    body.phone = wa;

    // Titik lokasi wajib dikirim satu kali saat pendaftaran. Koordinat
    // dibatasi ke wilayah Indonesia agar tidak bisa diisi asal-asalan.
    const latMentah = String(body.latitude == null ? '' : body.latitude).trim();
    const lngMentah = String(body.longitude == null ? '' : body.longitude).trim();
    const latitude = Number(latMentah);
    const longitude = Number(lngMentah);
    if (!latMentah || !lngMentah || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        latitude < -11.5 || latitude > 6.5 || longitude < 94 || longitude > 142) {
      return res.status(400).json({
        ok: false,
        code: 'lokasi_wajib',
        error: 'Izin lokasi diperlukan. Akun belum bisa dibuat tanpa titik lokasi yang valid di wilayah Indonesia.'
      });
    }
    body.latitude = Math.round(latitude * 1e6) / 1e6;
    body.longitude = Math.round(longitude * 1e6) / 1e6;
    const akurasi = Number(body.locationAccuracy);
    body.locationAccuracy = Number.isFinite(akurasi) && akurasi > 0 ? Math.min(Math.round(akurasi), 100000) : 0;
  }

  const rule = ruleFor(action);
  const decision = await allowPersistent(`${action || 'kosong'}|${ip}`, rule);

  if (!decision.ok) {
    res.setHeader('Retry-After', String(decision.retryAfter));
    return res.status(429).json({
      ok: false,
      code: 'rate_limited',
      error: `Terlalu sering mengirim permintaan dari jaringan ini. Tunggu ${decision.retryAfter} detik lalu coba lagi.`,
      retryAfter: decision.retryAfter
    });
  }

  const declaredSize = Number(req.headers['content-length'] || 0);
  const isUpload = UPLOAD_ACTIONS.has(action);
  const maxSize = isUpload ? MAX_UPLOAD_BYTES : MAX_BODY_BYTES;
  if (declaredSize > maxSize) {
    return res.status(413).json({
      ok: false,
      error: isUpload
        ? action === 'uploadFormFile'
          ? 'Lampiran formulir terlalu besar (maksimal 3 MB).'
          : action === 'orgUploadPdf'
            ? 'Lampinan PDF terlalu besar untuk diunggah (maksimal 2,5 MB).'
            : 'Berkas terlalu besar untuk diunggah (maksimal sekitar 3 MB).'
        : 'Permintaan terlalu besar untuk diproses.'
    });
  }

  // CSRF validation for write actions (mutating state)
  const isWriteAction = WRITE_ACTIONS.has(action) || LOGIN_ACTIONS.has(action) || action === 'logout';
  if (isWriteAction && !validateCsrf(req)) {
    return res.status(403).json({
      ok: false,
      code: 'csrf_invalid',
      error: 'Validasi keamanan gagal. Muat ulang halaman lalu coba lagi.'
    });
  }

  // Actions that bypass cookie-token injection (login/registration use their own credentials).
  const NO_TOKEN_ACTIONS = new Set([
    'health', 'public', 'captcha', 'login', 'orgLogin', 'kaderLogin', 'kaderEmailLogin',
    'kaderRegister', 'orgRegister', 'orgLookup', 'publicForm'
  ]);

  const url = process.env.GAS_WEB_APP_URL || DEFAULT_GAS_WEB_APP_URL;
  try {
    // Apps Script never sees the visitor's IP, so the durable limiter needs it here.
    const requestBody = { ...bersihkanBody(body, action), ip };

    // Inject session from HttpOnly cookie for all authenticated actions (including whoami).
    if (!NO_TOKEN_ACTIONS.has(action) && !requestBody.token) {
      requestBody.token = getSessionTokenFromCookie(req);
    }

    const hasil = await kirimAksi(requestBody, url);

    // Set session cookie on successful login. Role from the backend decides the
    // cookie kind (ssoLogin can return either kader or org). Backend membungkus
    // balasan sebagai { ok, data }, jadi token dibaca dari dalamnya — bukan dari
    // sampul — supaya cookie benar-benar terpasang setelah login.
    const isi = hasil && hasil.data && typeof hasil.data === 'object' ? hasil.data : null;
    if (LOGIN_ACTIONS.has(action) && isi && isi.token) {
      const role = String(isi.role || '');
      const kind = role === 'admin' ? 'admin' : role === 'org' ? 'org' :
        action === 'login' ? 'admin' : action === 'orgLogin' ? 'org' : 'kader';
      setSessionCookie(res, kind, isi.token);
      setSessionHintCookie(res, kind);
    }

    // Sesi lama (dibuat sebelum cookie penanda ada) tetap dikenali halaman:
    // cerminkan jenis cookie sesi yang sudah dikirim browser.
    const kue = parseCookies(req);
    if (!kue[SESSION_HINT_COOKIE]) {
      const kind = kue.pbpii_admin_token ? 'admin'
        : kue.pbpii_org_token ? 'org'
          : kue.pbpii_kader_token ? 'kader' : '';
      if (kind) setSessionHintCookie(res, kind);
    }

    // Clear session cookies on logout
    if (action === 'logout') {
      clearSessionCookies(res);
    }

    // Never return raw session tokens or unexpected upstream error text.
    const rapi = bersihkanGalat(rapikanRespons(rewriteDriveImages(hasil), action));
    if (rapi && rapi.data && typeof rapi.data === 'object') delete rapi.data.token;
    return res.status(200).json(rapi);
  } catch (e) {
    // Sanitized error — never leak stack traces, PostgREST errors, or internal paths.
    console.error('[api/pii] upstream error:', e && e.message ? e.message : e);
    return res.status(502).json({ ok: false, error: 'Layanan data sedang bermasalah. Silakan coba lagi beberapa saat lagi.' });
  }
}
