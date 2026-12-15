/**
 * Memeriksa logika backend di `gas/Code.gs` tanpa Google Apps Script.
 *
 *   npm run check:gas
 *
 * Sumbernya dibaca apa adanya lalu dijalankan dengan Services palsu
 * (SpreadsheetApp, Utilities, Session, PropertiesService, CacheService,
 * UrlFetchApp), jadi standar keaktifan berjenjang, umpan acara publik,
 * pembatas laju, captcha, login Google kader, suka, dan komentar ikut teruji
 * lewat jalur `doPost` yang sama dengan yang dipakai browser — bukan hanya
 * sintaksnya.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { META } from '../server/meta.mjs';

const HEADERS = {
  Articles: ['id', 'title', 'slug', 'category', 'excerpt', 'content', 'coverImage', 'author', 'status', 'createdAt', 'updatedAt', 'seoTitle', 'seoDescription', 'seoKeywords', 'orgId'],
  Gallery: ['id', 'title', 'imageUrl', 'caption', 'featured', 'sortOrder', 'createdAt'],
  Settings: ['key', 'value'],
  Orgs: ['id', 'jenjang', 'name', 'province', 'district', 'subdistrict', 'parentId', 'email', 'passwordHash', 'passwordSalt', 'phone', 'skUrl', 'status', 'verifiedBy', 'verifiedAt', 'createdAt', 'updatedAt', 'lastLoginAt', 'note'],
  Activities: ['id', 'orgId', 'title', 'category', 'date', 'location', 'description', 'participants', 'coverImage', 'status', 'createdAt', 'updatedAt', 'startTime', 'endTime', 'registrationDeadline', 'quota', 'additionalInfo', 'endDate', 'latitude', 'longitude', 'jenjangKaderisasi'],
  Forms: ['id', 'orgId', 'activityId', 'title', 'description', 'status', 'createdAt', 'updatedAt', 'fields'],
  Participants: ['id', 'formId', 'orgId', 'name', 'institution', 'phone', 'email', 'note', 'createdAt', 'answers', 'status', 'updatedAt', 'registrationKey'],
  Letters: ['id', 'fromOrgId', 'toOrgId', 'category', 'subject', 'body', 'status', 'createdAt', 'readAt', 'replyToId', 'threadId', 'attachmentId', 'attachmentName'],
  Sessions: ['token', 'kind', 'subject', 'createdAt', 'expiresAt', 'lastActivity'],
  Chat: ['createdAt', 'kind', 'subject', 'question', 'answer', 'provider', 'status'],
  ChatKader: ['id', 'obrolan', 'dari', 'kepada', 'isi', 'createdAt', 'dibaca', 'status'],
  Standards: ['id', 'orgId', 'minPerMonth', 'setByOrgId', 'setByName', 'note', 'updatedAt'],
  Kaders: ['id', 'email', 'name', 'picture', 'googleSub', 'createdAt', 'lastLoginAt', 'note', 'passwordHash', 'passwordSalt', 'username', 'bio', 'lokasi', 'jenjang', 'orgId', 'tautan', 'sampul', 'profilPada'],
  Reactions: ['id', 'eventId', 'actorKey', 'actorName', 'kind', 'createdAt', 'targetType'],
  Comments: ['id', 'eventId', 'actorKey', 'actorName', 'actorPicture', 'text', 'status', 'createdAt', 'updatedAt', 'targetType', 'parentId'],
  Posts: ['id', 'authorKey', 'authorId', 'authorName', 'authorPicture', 'jenis', 'isi', 'eventId', 'repostOf', 'visibel', 'createdAt', 'updatedAt', 'status', 'moderasiOleh', 'moderasiAlasan'],
  PostMedia: ['id', 'postId', 'url', 'mime', 'urut', 'createdAt'],
  Follows: ['id', 'actorKey', 'actorId', 'targetId', 'createdAt'],
  Bookmarks: ['id', 'actorKey', 'postId', 'createdAt'],
  Stories: ['id', 'kaderId', 'actorKey', 'url', 'mime', 'caption', 'createdAt', 'kedaluarsa', 'status'],
  Moderasi: ['id', 'jenis', 'targetId', 'actorKey', 'actorName', 'adminRole', 'alasan', 'dibuat', 'detail'],
  Threads: ['id', 'actor', 'thread', 'judul', 'dibuat', 'diubah', 'isi', 'jumlah', 'status'],
  Notifikasi: ['id', 'untuk', 'jenis', 'judul', 'isi', 'tautan', 'dibuat', 'dibaca',
    'actorKey', 'actorName', 'actorPicture', 'targetType', 'targetId', 'grupKunci'],
  CeritaTonton: ['id', 'storyId', 'actorKey', 'ip', 'dibuat'],
  Audit: ['id', 'createdAt', 'action', 'actor', 'role', 'target', 'result', 'ip', 'detail'],
  Fakta: ['id', 'topik', 'pernyataan', 'sumber', 'tautan', 'terbit',
    'berlakuSejak', 'berlakuSampai', 'status', 'diperbarui', 'peran'],
  PustakaBerkas: ['id', 'judul', 'kategori', 'ringkas', 'halaman', 'potong', 'byte', 'berkas', 'versi', 'tanggal', 'visibel'],
  PustakaPotongan: ['doc', 'halaman', 'teks', 'halamanAkhir', 'bab'],
  EktTemplates: ['id', 'nama', 'versi', 'elemen', 'approved', 'approvedAt', 'createdAt', 'updatedAt']
};

const SHEETS = {};
const rowsOf = (name) => (SHEETS[name] ||= []);

function seed(name, rows) {
  rowsOf(name).push(...rows.map((row) => ({ ...row })));
}

class FakeRange {
  constructor(sheet, row, column, rowSpan, columnSpan) {
    this.sheet = sheet;
    this.row = row;
    this.column = column;
    this.rowSpan = rowSpan || 1;
    this.columnSpan = columnSpan || 1;
  }

  getValues() {
    const headers = HEADERS[this.sheet.name];
    const out = [];
    for (let r = 0; r < this.rowSpan; r += 1) {
      const index = this.row - 1 + r;
      if (index === 0) { out.push(headers.slice()); continue; }
      const record = this.sheet.records[index - 1] || {};
      out.push(headers.map((header) => record[header] === undefined ? '' : record[header]));
    }
    return out;
  }

  getDisplayValues() {
    return this.getValues().map((row) => row.map((value) => String(value)));
  }

  setValues(values) {
    values.forEach((row, offset) => this.writeRow(this.row + offset, row));
  }

  setValue(value) {
    this.writeCell(this.row, this.column, value);
  }

  writeRow(at, values) {
    const headers = HEADERS[this.sheet.name];
    // Nomor baris sheet: 1 = header, 2 = records[0].
    const index = at - 2;
    const record = this.sheet.records[index] ||= {};
    values.forEach((value, offset) => { record[headers[offset]] = value; });
  }

  writeCell(at, column, value) {
    const header = HEADERS[this.sheet.name][column - 1];
    if (!header) return;
    const record = this.sheet.records[at - 2] ||= {};
    record[header] = value;
  }

  setFontWeight() { return this; }

  setNumberFormat() { return this; }
}

class FakeSheet {
  constructor(name) { this.name = name; }

  get records() { return rowsOf(this.name); }

  getLastRow() { return this.records.length + 1; }

  getLastColumn() { return HEADERS[this.name].length; }

  getDataRange() { return new FakeRange(this, 1, 1, this.records.length + 1, HEADERS[this.name].length); }

  getRange(row, column, rowSpan, columnSpan) { return new FakeRange(this, row, column, rowSpan, columnSpan); }

  appendRow(values) {
    const record = {};
    HEADERS[this.name].forEach((header, index) => { record[header] = values[index] === undefined ? '' : values[index]; });
    this.records.push(record);
    return this;
  }

  deleteRow(row) { this.records.splice(row - 2, 1); return this; }

  setFrozenRows() { return this; }

  clearContents() { this.records.length = 0; return this; }

  getMaxRows() { return Math.max(1000, this.records.length + 1); }

  getMaxColumns() { return Math.max(26, HEADERS[this.name].length); }

  insertRowsAfter() { return this; }

  insertColumnsAfter() { return this; }
}

const SpreadsheetApp = {
  openById: () => ({ getSheetByName: (name) => (HEADERS[name] ? new FakeSheet(name) : null) })
};
const properti = { SPREADSHEET_ID: 'fixture-spreadsheet' };
const PropertiesService = {
  getScriptProperties: () => ({
    getProperty: (key) => (key in properti ? properti[key] : null),
    setProperty: (key, value) => { properti[key] = String(value); },
    deleteProperty: (key) => { delete properti[key]; }
  })
};
const Session = { getScriptTimeZone: () => 'Asia/Jakarta' };
let uuidSeq = 0;
const Utilities = {
  formatDate: (date, zone, pattern) => {
    const iso = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString();
    if (pattern === 'yyyy-MM-dd') return iso.slice(0, 10);
    if (pattern === 'yyyy-MM') return iso.slice(0, 7);
    return iso;
  },
  getUuid: () => `fixture-${(++uuidSeq).toString(16).padStart(4, '0')}`,
  computeDigest: (_algo, value) => Array.from(createHash('sha256').update(String(value)).digest()),
  newBlob: (bytes, mime, name) => ({
    getBytes: () => Array.from(bytes),
    getContentType: () => String(mime),
    getName: () => String(name),
    getDataAsString: () => Buffer.from(Array.from(bytes, (b) => (b + 256) % 256)).toString('utf8')
  }),
  DigestAlgorithm: { SHA_256: 'SHA_256' },
  base64Decode: (raw) => Array.from(Buffer.from(String(raw), 'base64'), (byte) => byte > 127 ? byte - 256 : byte),
  base64Encode: (bytes) => Buffer.from(bytes).toString('base64')
};

/** CacheService palsu: hitungan jendela geser pembatas laju harus benar-benar hidup. */
const cacheStore = new Map();
const scriptCache = {
  get(key) {
    const item = cacheStore.get(key);
    if (!item) return null;
    if (item.expiresAt <= Date.now()) {
      cacheStore.delete(key);
      return null;
    }
    return item.value;
  },
  put(key, value, seconds) {
    const ttl = Math.max(1, Math.min(600, Number(seconds) || 60));
    cacheStore.set(key, { value: String(value), expiresAt: Date.now() + ttl * 1000 });
  },
  remove(key) { cacheStore.delete(key); }
};
const CacheService = { getScriptCache: () => scriptCache };

/** Titik-titik keluar yang bisa diatur per pemeriksaan. */
const http = { google: null, ai: null, turnstile: null, calls: [] };
const UrlFetchApp = {
  fetch(url, options) {
    http.calls.push({ url: String(url), options });
    if (String(url).includes('challenges.cloudflare.com/turnstile/v0/siteverify')) {
      const jawaban = http.turnstile || { success: false };
      return {
        getContentText: () => JSON.stringify(jawaban),
        getResponseCode: () => 200
      };
    }
    if (String(url).includes('pollinations') || String(options?.payload || '').includes('"messages"')) {
      const teks = http.ai ? JSON.stringify(http.ai)
        : JSON.stringify({ choices: [{ message: { content: 'Jawaban contoh dari layanan AI.' } }] });
      return { getContentText: () => teks, getResponseCode: () => 200 };
    }
    if (String(url).includes('/wp-json/wp/v2/')) {
      throw new Error('REST WordPress lama sudah dimatikan; tidak boleh dipanggil lagi: ' + url);
    }
    const text = String(url).includes('oauth2.googleapis.com/tokeninfo')
      ? JSON.stringify(http.google || { error: 'tokeninfo belum diatur' })
      : '{}';
    return { getContentText: () => text, getResponseCode: () => 200 };
  }
};

/**
 * Pemicu proyek hanya dicatat di sini; jadwal aslinya urusan Apps Script.
 * Objek tiruan sengaja memakai getHandlerFunction — bentuk yang benar-benar
 * dikembalikan runtime Apps Script saat setup() dijalankan. Kalau suatu hari
 * kode memanggil getFunctionName, pemeriksaan ini gagal alih-alih lulus lalu
 * meledak di production.
 */
const pemicu = [];
const ScriptApp = {
  getProjectTriggers: () => pemicu.map((isi) => ({ getHandlerFunction: () => isi.fungsi })),
  newTrigger: (fungsi) => ({
    timeBased: () => ({
      everyDays: (hari) => ({
        atHour: (jam) => ({ create: () => pemicu.push({ fungsi, hari, jam }) })
      })
    })
  })
};

const ContentService = {
  MimeType: { JSON: 'JSON' },
  createTextOutput: (text) => {
    const output = {
      getContentText: () => text,
      asText: () => text,
      setMimeType: () => output
    };
    return output;
  }
};

/** DriveApp palsu: folder media PB PII cukup satu, tiap unggah tercatat. */
const driveFiles = [];
let corruptNextDriveRead = false;
let includePustakaCorpus = true;

/**
 * Korpus pustaka palsu: kalimat aslinya dipotong dari berkas kebinan PII supaya
 * pemeriksaan pencarian isi dan rujukan Tanya PII memakai teks sungguhan.
 */
const pustakaFixture = {
  versi: 1,
  dibuat: '2026-10-31T02:04:57.927Z',
  docs: [
    { id: 'ebook-ta-dib-pii', judul: "Ebook Ta'dib PII", kategori: 'Kaderisasi',
      ringkas: "Buku Induk Kaderisasi PII.", halaman: 393, potong: 2,
      berkas: "Ebook Ta'dib PII (tanpa password).pdf" },
    { id: 'silabus-leadership-basic-training-poin', judul: 'Silabus Leadership Basic Training',
      kategori: 'Pelatihan', ringkas: 'Silabus LBT.', halaman: 87, potong: 1,
      berkas: 'Silabus LEADERSHIP BASIC TRAINING (POIN).pdf' },
    { id: 'buku-saku-ppo-2020', judul: 'Buku Saku PPO 2020', kategori: 'Organisasi & PPO',
      ringkas: 'PPO.', halaman: 51, potong: 1, berkas: 'BUKU SAKU PPO 2020.pdf' },
    { id: 'pku-rancangan-internal', judul: 'PKU PB PII (rancangan)', kategori: 'Kebijakan Umum',
      ringkas: 'Draf yang belum disahkan forum.', halaman: 12, potong: 1,
      berkas: 'PKU PB PII draf.pdf', visibel: false }
  ],
  chunks: [
    { d: 'ebook-ta-dib-pii', h: [120, 124], b: 'BAB III ORIENTASI TA’DIB › Ketentuan Mengenai Waktu Turba', t: 'Ketentuan Mengenai Waktu Turba. Waktu turba tidak dibatasi berapa minimal harinya atau maksimal harinya. Turba dilakukan sampai permasalahan yang terjadi di daerah atau wilayah yang didatangi bisa selesai.' },
    { d: 'ebook-ta-dib-pii', h: [88, 90], t: 'Ta’lim Awal adalah jenjang pembinaan pertama bagi kader PII sebelum mengikuti training kepemimpinan.' },
    { d: 'silabus-leadership-basic-training-poin', h: [12, 15], t: 'Leadership Basic Training atau LBT adalah training kepemimpinan dasar bagi kader PII yang telah mengikuti ta’lim awal.' },
    { d: 'buku-saku-ppo-2020', h: [7, 9], t: 'Pengembangan dan Pemberdayaan Organisasi membina pengurus komisariat, daerah, wilayah, sampai pengurus besar.' },
    { d: 'pku-rancangan-internal', h: [3, 3], b: 'BAB II POLA KEBIJAKAN UMUM', t: 'Rancangan PKU memuat prioritas kerja pengurus besar yang belum disahkan forum tertinggi organisasi.' }
  ]
};

const pustakaFile = {
  getId: () => 'fixture-pustaka-korpus',
  getName: () => 'pustaka.json',
  getLastUpdated: () => new Date('2026-10-31T02:04:57.927Z'),
  getBlob: () => ({ getDataAsString: () => JSON.stringify(pustakaFixture) })
};

/** Pegangan berkas Drive palsu; isinya bisa dibaca ulang dan ditimpa seperti API asli. */
function fileHandle(record) {
  return {
    getId: () => record.id,
    getName: () => record.name,
    getMimeType: () => record.mime,
    getDescription: () => record.description,
    setDescription: (value) => { record.description = String(value); },
    setSharing: (access, permission) => {
      if (access === undefined) throw new Error('Argumen tidak boleh nol: accessType.');
      record.sharing = { access, permission };
    },
    setTrashed: (value) => { record.trashed = Boolean(value); },
    setContent: (blob) => {
      record.bytes = Array.from(blob.getBytes());
      record.mime = String(blob.getContentType());
      record.name = String(blob.getName());
    },
    getBlob: () => ({
      getBytes: () => {
        const isi = (record.bytes || []).slice();
        if (corruptNextDriveRead) {
          corruptNextDriveRead = false;
          return isi.slice(1);
        }
        return isi;
      }
    })
  };
}

const fakeFolder = {
  getId: () => 'fixture-folder-media',
  getName: () => 'PB PII Media',
  setSharing() {},
  getFiles() {
    const daftar = driveFiles.map(fileHandle);
    let index = 0;
    return { hasNext: () => index < daftar.length, next: () => daftar[index++] };
  },
  getFilesByName(nama) {
    const berkas = [];
    if (String(nama) === 'pustaka.json' && includePustakaCorpus) berkas.push(pustakaFile);
    driveFiles.filter((file) => file.name === String(nama)).forEach((record) => berkas.push({
      getId: () => record.id,
      getName: () => record.name,
      getLastUpdated: () => new Date(record.updatedAt || '2026-10-31T02:04:57.927Z')
    }));
    let index = 0;
    return { hasNext: () => index < berkas.length, next: () => berkas[index++] };
  },
  createFile(blob) {
    const record = {
      id: `fixture-file-${driveFiles.length + 1}`,
      name: String(blob.getName()),
      bytes: Array.from(blob.getBytes()),
      mime: String(blob.getContentType()),
      description: '',
      sharing: null
    };
    driveFiles.push(record);
    return fileHandle(record);
  }
};
const DriveApp = {
  Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK', PRIVATE: 'PRIVATE' },
  Permission: { VIEW: 'VIEW', NONE: 'NONE' },
  getFolderById: () => fakeFolder,
  getFileById(id) {
    const record = driveFiles.find((file) => file.id === String(id));
    if (!record) throw new Error('Berkas Drive tidak ditemukan.');
    return fileHandle(record);
  },
  getFoldersByName: () => ({ hasNext: () => true, next: () => fakeFolder }),
  createFolder: () => fakeFolder
};

const source = readFileSync(new URL('../gas/Code.gs', import.meta.url), 'utf8');
const exported = [
  'monthShift_', 'monthlyActivityIndex_', 'standardsMap_', 'keaktifanFor_',
  'eventsFeed_', 'publicData_', 'orgData_', 'orgSetStandard_', 'keaktifanSettings_',
  'orgSaveActivity_', 'orgSaveForm_', 'orgSaveArticle_', 'orgParticipants_', 'orgSetParticipantStatus_',
  'publicForm_', 'publicRegister_', 'requireOrg_', 'currentMonthKey_', 'todayKey_', 'APP', 'STANDARD_HEADERS',
  'doPost', 'throttle_', 'clientIp_', 'captchaIssue_', 'assertCaptcha_', 'assertHoneypot_', 'kaderLogin_',
  'eventLike_', 'eventComment_', 'eventThread_', 'whoami_', 'publicSettings_',
  'actorOf_', 'safeActorKey_', 'chatIdentity_', 'guestSubject_', 'RATE_RULES', 'hashPassword_',
  'pustakaKorpus_', 'pustakaCocok_', 'pustakaRujukanAI_', 'pustakaPromptBagian_', 'driveKesiapan_',
  'pustakaKonteksCocok_', 'pustakaJendela_',
  'ensureDefaultSettings_', 'sanitizeArticleHtml_', 'sanitizeLetterHtml_', 'saveArticle_', 'uploadImage_', 'driveImageUrl_',
  'orgUploadPdf_', 'orgUploadLetterImage_', 'orgSendLetter_', 'orgReadLetterAttachment_', 'orgReadLetterImage_',
  'lampiranKind_', 'uploadFormFile_',
  'perbaikiFotoDrive', 'bytesDariTeksAngka_',
  'pustakaDaftar_',
  'feedAksi_', 'feedList_', 'feedKonteks_', 'feedSkor_', 'feedTautanMedia_', 'videoKind_', 'feedCekIsi_', 'FEED_TAB', 'FEED_JENIS', 'SHEET_SCHEMA', 'POST_HEADERS',
  'bersihkanSisaFeed_', 'buangBerkasDrive_', 'kaderUsernameSiap_', 'kaderTautanBersih_',
  'threadAksi_', 'threadBersih_', 'threadPangkas_', 'threadKunci_', 'THREAD_HEADERS',
  'THREAD_TURN_MAX', 'THREAD_KATA_MAX', 'THREAD_SEL_MAKS',
  'faktaCocok_', 'faktaBerlaku_', 'faktaSimpan_', 'faktaDaftar_', 'faktaTanam_', 'FAKTA_HEADERS',
  'faktaSinkron', 'pastikanPacuFakta_', 'faktaTeksHtml_', 'faktaNama_', 'faktaAlamat_',
  'faktaIdentitas_', 'faktaArtikelResmi_', 'faktaCalonDari_', 'faktaCerminSettings_',
  'faktaTerapkan_', 'faktaKonteks_',
  'notifKirim_', 'notifTautan_', 'notifSosial_', 'notifSebut_', 'notifTargetHilang_',
  'notifTampilan_', 'notifDaftar_', 'notifTandai_', 'NOTIF_RUTE', 'NOTIF_HEADERS',
  'NOTIF_BATAS_HALAMAN', 'NOTIF_KOTAK_ADMIN', 'TONTONAN_HEADERS',
  'ceritaAktif_', 'ceritaBersihkanInteraksi_', 'ceritaLihat_', 'ceritaSuka_',
  'ceritaBalas_', 'ceritaDetail_', 'ceritaDaftar_', 'ceritaAksi_',
  'kaderCari_', 'feedIkuti_', 'orgSetStatus_', 'orgRegister_',
  'dmAksi_', 'dmKunci_', 'dmDaftar_', 'dmObrolan_', 'dmKirim_', 'dmTandai_', 'CHAT_KADER_HEADERS'
].join(', ');
const load = new Function(
  'SpreadsheetApp', 'PropertiesService', 'Session', 'Utilities', 'CacheService', 'ContentService', 'LockService', 'HtmlService', 'UrlFetchApp', 'DriveApp', 'AppLog', 'ScriptApp', 'Logger',
  `${source}\nreturn { ${exported} };`
);
const gas = load(SpreadsheetApp, PropertiesService, Session, Utilities, CacheService,
  ContentService,
  { getScriptLock: () => ({ waitForLock: () => true, waitLock: () => true, hasLock: () => true, releaseLock() {} }) },
  { createTemplateOutput: () => ({ evaluate: () => ({ getContent: () => '' }) }) },
  UrlFetchApp,
  DriveApp,
  { info() {}, warn() {} },
  ScriptApp,
  { log() {} });

// ------------------------------------------------------------------ fixtures

const today = gas.todayKey_();
const month = gas.currentMonthKey_();
const lastMonth = gas.monthShift_(month, -1);
const ancient = gas.monthShift_(month, -8) + '-05';
const future = gas.monthShift_(month, 1) + '-12';

seed('Settings', [
  { key: 'siteName', value: 'PB PII' },
  { key: 'keaktifanMinPerMonth', value: '2' },
  { key: 'googleClientId', value: 'fixture-client.apps.googleusercontent.com' }
]);
seed('Orgs', [
  { id: 'pb-pii', jenjang: 'PB', name: 'Pengurus Besar PII', province: 'DKI Jakarta', parentId: '', status: 'verified' },
  { id: 'pw-kalbar', jenjang: 'PW', name: 'PW Kalimantan Barat', province: 'Kalimantan Barat', parentId: 'pb-pii', status: 'verified' },
  { id: 'pd-pontianak', jenjang: 'PD', name: 'PD Kota Pontianak', province: 'Kalimantan Barat', district: 'Kota Pontianak', parentId: 'pw-kalbar', status: 'verified' },
  { id: 'pk-untan', jenjang: 'PK', name: 'PK Universitas Tanjungpura', province: 'Kalimantan Barat', district: 'Kota Pontianak', parentId: 'pd-pontianak', status: 'verified' },
  { id: 'pk-poltek', jenjang: 'PK', name: 'PK Poltek Negeri Pontianak', province: 'Kalimantan Barat', district: 'Kota Pontianak', parentId: 'pd-pontianak', status: 'verified' },
  { id: 'pd-singkawang', jenjang: 'PD', name: 'PD Kota Singkawang', province: 'Kalimantan Barat', district: 'Kota Singkawang', parentId: 'pw-kalbar', status: 'verified' }
]);
seed('Activities', [
  { id: 'act-kadaria', orgId: 'pk-untan', title: 'Kajian Dasar Rohis', category: 'Kajian', date: today, location: 'Masjid Ulum Agama', description: 'Kajian rutin kader baru.', participants: 40, status: 'published', createdAt: `${today}T08:00:00.000Z`, updatedAt: `${today}T08:00:00.000Z` },
  { id: 'act-lk-tingkat', orgId: 'pk-untan', title: 'Latihan Kepemimpinan Tingkat 1', category: 'Pendidikan', date: future, location: 'Aula Fakultas Hukum UNTAN', description: 'Pendidikan dasar bagi kader PII dengan kelas persiapan dan sesi outdoor.', participants: 120, status: 'published', createdAt: `${today}T09:00:00.000Z`, updatedAt: `${today}T09:00:00.000Z` },
  { id: 'act-draft', orgId: 'pk-untan', title: 'Rapat Koordinasi Internal', category: 'Organisasi', date: today, location: 'Sekretariat', description: 'Belum dibuka untuk umum.', participants: 0, status: 'draft', createdAt: `${today}T10:00:00.000Z`, updatedAt: `${today}T10:00:00.000Z` },
  { id: 'act-lama', orgId: 'pk-untan', title: 'Bakti Sosial Lama', category: 'Sosial', date: ancient, location: 'Sungai Raya', description: 'Sudah lewat dan keluar jendela umpan.', participants: 25, status: 'published', createdAt: `${ancient}T08:00:00.000Z`, updatedAt: `${ancient}T08:00:00.000Z` },
  { id: 'act-pd', orgId: 'pd-pontianak', title: 'Baitul Arqam Guru', category: 'Pendidikan', date: lastMonth + '-20', location: 'Pontianak', description: 'Kegiatan bulan lalu, tidak dihitung bulan ini.', participants: 60, status: 'published', createdAt: `${lastMonth}-20T08:00:00.000Z`, updatedAt: `${lastMonth}-20T08:00:00.000Z` },
  { id: 'act-poltek', orgId: 'pk-poltek', title: 'Workshop Esai Nasional', category: 'Karya Tulis', date: today, location: 'Kampus Poltek', description: 'Pendampingan menulis karya ilmiah.', participants: 15, status: 'published', createdAt: `${today}T07:00:00.000Z`, updatedAt: `${today}T07:00:00.000Z` }
]);
seed('Forms', [
  { id: 'form-lk-closed', orgId: 'pk-untan', activityId: 'act-lk-tingkat', title: 'Pendaftaran LK-1 (ditutup)', description: 'Gelombang pertama sudah ditutup.', status: 'closed', createdAt: `${today}T06:00:00.000Z`, updatedAt: `${today}T06:00:00.000Z` },
  { id: 'form-lk-open', orgId: 'pk-untan', activityId: 'act-lk-tingkat', title: 'Pendaftaran LK-1 Gelombang 2', description: 'Kuota tersisa terbatas.', status: 'open', createdAt: `${today}T06:30:00.000Z`, updatedAt: `${today}T06:30:00.000Z` },
  { id: 'form-kadaria', orgId: 'pk-untan', activityId: 'act-kadaria', title: 'Formulir Kajian', description: '', status: 'open', createdAt: `${today}T06:00:00.000Z`, updatedAt: `${today}T06:00:00.000Z` }
]);
seed('Participants', [
  { id: 'p1', formId: 'form-lk-open', orgId: 'pk-untan', name: 'Aisyah', institution: 'SMAN 1', phone: '0811', email: '', note: '', createdAt: `${today}T10:00:00.000Z` },
  { id: 'p2', formId: 'form-lk-open', orgId: 'pk-untan', name: 'Bilal', institution: 'SMAN 2', phone: '0812', email: '', note: '', createdAt: `${today}T10:05:00.000Z` },
  { id: 'p3', formId: 'form-lk-closed', orgId: 'pk-untan', name: 'Khadijah', institution: '', phone: '', email: 'k@example.id', note: '', createdAt: `${today}T09:00:00.000Z` }
]);
seed('Articles', [{ id: 'a1', title: 'PII Level Up', slug: 'pii-level-up', category: 'Berita', excerpt: '', content: '', coverImage: '', author: 'PB PII', status: 'published', createdAt: `${today}T00:00:00.000Z`, updatedAt: `${today}T00:00:00.000Z` }]);
seed('Gallery', []);
seed('Letters', []);
seed('Sessions', []);
seed('Chat', []);
seed('Standards', [
  { id: 'pd-pontianak', orgId: 'pd-pontianak', minPerMonth: 3, setByOrgId: 'pw-kalbar', setByName: 'PW Kalimantan Barat', note: 'Standar daerah.', updatedAt: `${today}T05:00:00.000Z` },
  { id: 'pk-poltek', orgId: 'pk-poltek', minPerMonth: 1, setByOrgId: 'pd-pontianak', setByName: 'PD Kota Pontianak', note: '', updatedAt: `${today}T05:00:00.000Z` }
]);
seed('Kaders', [
  { id: 'kader-rozak', email: 'rozak@example.com', name: 'Rozak', picture: 'https://lh3.googleusercontent.com/a/rozak', googleSub: 'sub-rozak', createdAt: `${today}T04:00:00.000Z`, lastLoginAt: `${today}T04:00:00.000Z`, note: '' },
  { id: 'kader-admin', email: 'admin@pbpii.or.id', name: 'Admin Kader', picture: '', googleSub: 'sub-admin-kader', createdAt: `${today}T04:00:00.000Z`, lastLoginAt: `${today}T04:00:00.000Z`, note: '' }
]);
seed('Reactions', [
  { id: 'r1', eventId: 'act-kadaria', actorKey: 'k:kader-rozak', actorName: 'Rozak', kind: 'like', createdAt: `${today}T05:00:00.000Z` },
  { id: 'r2', eventId: 'act-kadaria', actorKey: 'k:kader-lain', actorName: 'Kader Lain', kind: 'like', createdAt: `${today}T05:10:00.000Z` },
  { id: 'r3', eventId: 'act-kadaria', actorKey: 'o:pd-pontianak', actorName: 'PD Kota Pontianak', kind: 'like', createdAt: `${today}T05:20:00.000Z` },
  { id: 'r4', eventId: 'act-poltek', actorKey: 'k:kader-lain', actorName: 'Kader Lain', kind: 'like', createdAt: `${today}T05:30:00.000Z` }
]);
seed('Comments', [
  { id: 'c1', eventId: 'act-kadaria', actorKey: 'k:kader-rozak', actorName: 'Rozak', actorPicture: 'https://lh3.googleusercontent.com/a/rozak', text: 'Materinya lengkap, insyaallah hadir.', status: 'published', createdAt: `${today}T06:00:00.000Z`, updatedAt: `${today}T06:00:00.000Z` },
  { id: 'c2', eventId: 'act-kadaria', actorKey: 'k:kader-lain', actorName: 'Kader Lain', actorPicture: '', text: 'Kuota parkirnya diperhatikan, Pak.', status: 'published', createdAt: `${today}T06:30:00.000Z`, updatedAt: `${today}T06:30:00.000Z` },
  { id: 'c3', eventId: 'act-kadaria', actorKey: 'k:kader-hadir', actorName: 'Penyusup', actorPicture: '', text: 'cari pinjaman online', status: 'hidden', createdAt: `${today}T06:40:00.000Z`, updatedAt: `${today}T06:40:00.000Z` },
  { id: 'c4', eventId: 'act-poltek', actorKey: 'k:kader-lain', actorName: 'Kader Lain', actorPicture: '', text: 'Mantap untuk penulis muda.', status: 'published', createdAt: `${today}T06:50:00.000Z`, updatedAt: `${today}T06:50:00.000Z` }
]);

// -------------------------------------------------------------------- checks

const checks = [];
function check(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  checks.push({ label, ok: a === e, actual: a, expected: e });
}

const savedSettings = SHEETS.Settings;
SHEETS.Settings = [
  { key: 'heroTitle', value: 'Organisasi Pelajar Tertua di Indonesia, Bergerak Sejak 4 Mei 1947' },
  { key: 'heroText', value: 'Salinan yang sudah diubah redaksi.' },
  { key: 'aboutText', value: 'Pelajar Islam Indonesia (PII) berdiri di Yogyakarta pada 4 Mei 1947 dan menjadi organisasi pelajar tertua di Indonesia. PII bergerak dalam bidang pendidikan dan kebudayaan dengan tujuan mewujudkan kesempurnaan pendidikan dan kebudayaan yang sesuai dengan Islam bagi segenap rakyat Indonesia dan umat manusia.' }
];
gas.ensureDefaultSettings_(new FakeSheet('Settings'));
check('homepage defaults migrate without overwriting editorial copy', [
  rowsOf('Settings').find((row) => row.key === 'heroTitle')?.value,
  rowsOf('Settings').find((row) => row.key === 'heroText')?.value,
  rowsOf('Settings').find((row) => row.key === 'aboutText')?.value
], [
  'MEMBENTUK PELAJAR, MENYIAPKAN PEMIMPIN MASA DEPAN.',
  'Salinan yang sudah diubah redaksi.',
  'Buku Panduan Kelembagaan (PII) mencatat bahwa Pelajar Islam Indonesia lahir pada 4 Mei 1947 dan merupakan organisasi pelajar Islam tertua di Indonesia. Ebook Ta’dib PII merumuskan tujuan PII sebagai kesempurnaan pendidikan dan kebudayaan yang sesuai dengan Islam bagi seluruh rakyat Indonesia dan umat manusia.'
]);
SHEETS.Settings = savedSettings;

const savedArticle = gas.saveArticle_({
  title: 'Panduan kegiatan pelajar',
  slug: 'panduan-kegiatan-pelajar',
  status: 'published',
  content: '<h2>Persiapan</h2><p>Baca <a href="https://example.org/panduan">panduan</a>.</p>',
  seoTitle: 'Panduan kegiatan pelajar PII',
  seoDescription: 'Langkah ringkas untuk menyiapkan kegiatan pelajar.',
  seoKeywords: 'PII, kegiatan, pelajar'
});
const savedArticleRow = rowsOf('Articles').find((row) => row.id === savedArticle.id);
check('article rich text and SEO metadata are stored safely', [
  savedArticleRow.slug,
  savedArticleRow.content,
  savedArticleRow.seoTitle,
  savedArticleRow.seoDescription,
  savedArticleRow.seoKeywords
], [
  'panduan-kegiatan-pelajar',
  '<h2>Persiapan</h2><p>Baca <a href="https://example.org/panduan" rel="noopener noreferrer">panduan</a>.</p>',
  'Panduan kegiatan pelajar PII',
  'Langkah ringkas untuk menyiapkan kegiatan pelajar.',
  'PII, kegiatan, pelajar'
]);

check('article sanitizer removes scripts and unsafe formatting attributes', gas.sanitizeArticleHtml_(
  '<h2 style="color:red">Aman</h2><p onclick="evil()">Teks <a href="javascript:alert(1)">tautan</a></p>' +
  '<script>alert(1)</script><img src="https://example.org/foto.jpg" onerror="evil()" alt="Foto">'
), '<h2>Aman</h2><p>Teks <a>tautan</a></p><img src="https://example.org/foto.jpg" alt="Foto" loading="lazy">');
const orgArticle = gas.orgSaveArticle_(
  { id: 'pk-untan', name: 'PK Universitas Tanjungpura', status: 'verified' },
  { title: 'Kegiatan Kaderisasi', status: 'published', content: '<h2>Pelaksanaan</h2><script>buruk()</script><p>Berita lembaga.</p>' }
);
const storedOrgArticle = rowsOf('Articles').find((row) => row.id === orgArticle.id);
check('verified organization can publish a sanitized article under its ownership', [
  storedOrgArticle.orgId,
  storedOrgArticle.author,
  storedOrgArticle.status,
  storedOrgArticle.content
], [
  'pk-untan',
  'PK Universitas Tanjungpura',
  'published',
  '<h2>Pelaksanaan</h2><p>Berita lembaga.</p>'
]);
check('organization article is included in its own dashboard', gas.orgData_({ id: 'pk-untan' }).articles
  .some((article) => article.id === orgArticle.id), true);
check('published organization article is included in public content', gas.publicData_().articles
  .some((article) => article.id === orgArticle.id), true);
const duplicateOrgArticle = gas.orgSaveArticle_(
  { id: 'pk-untan', name: 'PK Universitas Tanjungpura', status: 'verified' },
  { title: 'Kegiatan Kaderisasi', status: 'draft', content: '<p>Draft kedua.</p>' }
);
check('organization article slugs remain unique across entries',
  rowsOf('Articles').find((row) => row.id === duplicateOrgArticle.id).slug !== storedOrgArticle.slug, true);
check('organization cannot edit another organization article', captureError(() => gas.orgSaveArticle_(
  { id: 'pk-poltek', name: 'PK Poltek Negeri Pontianak', status: 'verified' },
  { id: orgArticle.id, title: 'Diambil alih', status: 'published', content: '<p>Tidak boleh.</p>' }
)), 'Artikel ini bukan milik lembaga Anda.');
check('unverified organization cannot publish articles', captureError(() => gas.orgSaveArticle_(
  { id: 'pd-singkawang', name: 'PD Kota Singkawang', status: 'pending' },
  { title: 'Belum terverifikasi', status: 'published', content: '<p>Draft.</p>' }
)), 'Akun lembaga belum diverifikasi. Tunggu persetujuan atasan atau hubungi PB PII.');
check('letter sanitizer allows private image references but blocks external images', gas.sanitizeLetterHtml_(
  '<p>Isi surat</p><img src="https://example.org/pixel.png"><img src="pbpii-letter-image:private-image" alt="Rapat">'
), '<p>Isi surat</p><img src="pbpii-letter-image:private-image" alt="Rapat" loading="lazy">');

const photo = gas.uploadImage_({
  name: 'cover.jpg',
  data: Buffer.from([0xFF, 0xD8, 0xFF, 0x00]).toString('base64')
});
check('uploaded photos receive a working link-view permission', driveFiles.find((file) => file.id === photo.fileId)?.sharing, {
  access: 'ANYONE_WITH_LINK',
  permission: 'VIEW'
});
check('JPEG signature is detected from signed Apps Script bytes', photo.mime, 'image/jpeg');
check('uploaded JPEG bytes remain binary in Drive', driveFiles.find((file) => file.id === photo.fileId)?.bytes, [-1, -40, -1, 0]);
check('uploaded JPEG byte count matches the verified Drive file', photo.bytes, 4);
const pngPhoto = gas.uploadImage_({
  name: 'cover.png',
  data: Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x00]).toString('base64')
});
check('PNG signature is detected from signed Apps Script bytes', pngPhoto.mime, 'image/png');
corruptNextDriveRead = true;
check('upload rejects bytes that fail post-save verification',
  captureError(() => gas.uploadImage_({
    name: 'cover-corrupt.jpg',
    data: Buffer.from([0xFF, 0xD8, 0xFF, 0x00]).toString('base64')
  })),
  'Foto gagal diverifikasi setelah disimpan. Silakan coba unggah ulang.');

// Lampiran formulir: nama objek Storage harus acak dan markup aktif yang
// menyamar sebagai .txt/.csv harus ditolak sebelum berkas disimpan.
const lampiranAman = gas.uploadFormFile_({
  name: 'catatan rapat.txt',
  data: Buffer.from('Catatan rapat biasa.', 'utf8').toString('base64'),
  ip: 'form-file-fixture-aman'
});
const berkasLampiran = driveFiles.find((file) => file.id === lampiranAman.fileId);
check('lampiran formulir disimpan dengan nama acak', [
  /^form-[a-z0-9-]+\.txt$/i.test(berkasLampiran?.name),
  berkasLampiran?.name !== lampiranAman.name,
  berkasLampiran?.description
], [true, true, 'lampiran-formulir']);
check('nama asli lampiran tetap dipakai untuk tampilan', lampiranAman.name, 'catatan rapat.txt');
check('SVG yang menyamar sebagai .txt ditolak',
  captureError(() => gas.uploadFormFile_({
    name: 'virus.txt',
    data: Buffer.from('<svg onload="alert(1)">', 'utf8').toString('base64'),
    ip: 'form-file-fixture-svg'
  })),
  'Isi berkas tidak sesuai dengan ekstensinya.');
check('HTML yang menyamar sebagai .csv ditolak',
  captureError(() => gas.uploadFormFile_({
    name: 'virus.csv',
    data: Buffer.from('<!doctype html><script>alert(1)</script>', 'utf8').toString('base64'),
    ip: 'form-file-fixture-html'
  })),
  'Isi berkas tidak sesuai dengan ekstensinya.');

const senderOrg = rowsOf('Orgs').find((row) => row.id === 'pk-untan');
const receiverOrg = rowsOf('Orgs').find((row) => row.id === 'pd-pontianak');
const privateImage = gas.orgUploadLetterImage_(senderOrg, {
  name: 'Foto rapat.jpg',
  data: Buffer.from([0xFF, 0xD8, 0xFF, 0x00]).toString('base64'),
  ip: 'letter-image-upload-fixture'
});
check('letter inline images remain private in Drive', driveFiles.find((file) => file.id === privateImage.fileId)?.sharing, {
  access: 'PRIVATE',
  permission: 'VIEW'
});
const pdfBytes = Buffer.from('%PDF-1.7\nPII letter fixture');
const attachment = gas.orgUploadPdf_(senderOrg, {
  name: 'Surat resmi.pdf',
  data: pdfBytes.toString('base64'),
  ip: 'letter-upload-fixture'
});
const sentLetter = gas.orgSendLetter_(senderOrg, {
  toOrgId: receiverOrg.id,
  category: 'Kelembagaan',
  subject: 'Permohonan koordinasi',
  body: 'Isi surat resmi dengan gambar <img src="pbpii-letter-image:' + privateImage.fileId + '" alt="Foto rapat">',
  attachmentId: attachment.fileId,
  attachmentName: attachment.name
});
const massLetter = gas.orgSendLetter_(senderOrg, {
  toOrgIds: ['pd-pontianak', 'pw-kalbar'],
  category: 'Kelembagaan',
  subject: 'Undangan koordinasi jejaring',
  body: '<p>Mohon hadir dalam koordinasi.</p>'
});
check('one letter can be sent to multiple verified superior organizations', [
  massLetter.count,
  massLetter.ids.length,
  rowsOf('Letters').filter((row) => massLetter.ids.includes(row.id)).map((row) => row.toOrgId).sort()
], [2, 2, ['pd-pontianak', 'pw-kalbar']]);
let deniedMassRecipient = false;
try {
  gas.orgSendLetter_(senderOrg, {
    toOrgIds: ['pd-pontianak', 'pd-singkawang'],
    category: 'Kelembagaan',
    subject: 'Tujuan di luar jejaring',
    body: 'Tidak boleh terkirim sebagian.'
  });
} catch (error) {
  deniedMassRecipient = /jejaring/.test(error.message);
}
check('mass delivery is rejected if any recipient is outside the sender network', deniedMassRecipient, true);
const receivedPdf = gas.orgReadLetterAttachment_(receiverOrg, sentLetter.id);
check('letter PDF is readable by its recipient', [
  receivedPdf.name,
  receivedPdf.mime,
  Buffer.from(receivedPdf.data, 'base64').toString()
], [attachment.name, 'application/pdf', pdfBytes.toString()]);
check('letter PDF remains private in Drive', driveFiles.find((file) => file.id === attachment.fileId)?.sharing, {
  access: 'PRIVATE',
  permission: 'VIEW'
});
const receivedImage = gas.orgReadLetterImage_(receiverOrg, sentLetter.id, privateImage.fileId);
check('a recipient can read only inline images embedded in their letter', [
  receivedImage.mime,
  Buffer.from(receivedImage.data, 'base64').toString('hex')
], ['image/jpeg', 'ffd8ff00']);
const reply = gas.orgSendLetter_(receiverOrg, {
  toOrgId: senderOrg.id,
  category: 'Kelembagaan',
  subject: 'Re: Permohonan koordinasi',
  body: 'Balasan untuk surat tersebut.',
  replyToId: sentLetter.id
});
check('a direct superior can reply in the original letter thread', [
  reply.replyToId,
  reply.threadId
], [sentLetter.id, sentLetter.threadId]);
let deniedReply = false;
try {
  gas.orgSendLetter_(receiverOrg, {
    toOrgId: 'pw-kalbar',
    category: 'Kelembagaan',
    subject: 'Balasan salah tujuan',
    body: 'Tidak boleh keluar dari percakapan.',
    replyToId: sentLetter.id
  });
} catch (error) {
  deniedReply = /Balasan harus dikirim/.test(error.message);
}
check('letter replies cannot be redirected to another organization', deniedReply, true);
let deniedPdfRead = false;
try {
  gas.orgReadLetterAttachment_(rowsOf('Orgs').find((row) => row.id === 'pw-kalbar'), sentLetter.id);
} catch (error) {
  deniedPdfRead = /hanya dapat dibuka/.test(error.message);
}
check('unrelated organizations cannot read letter attachments', deniedPdfRead, true);
let deniedImageRead = false;
try {
  gas.orgReadLetterImage_(rowsOf('Orgs').find((row) => row.id === 'pw-kalbar'), sentLetter.id, privateImage.fileId);
} catch (error) {
  deniedImageRead = /hanya dapat dibuka/.test(error.message);
}
check('unrelated organizations cannot read private letter images', deniedImageRead, true);

const orgs = [];
const byId = {};
['pb-pii', 'pw-kalbar', 'pd-pontianak', 'pk-untan', 'pk-poltek', 'pd-singkawang'].forEach((id) => {
  const row = rowsOf('Orgs').find((item) => item.id === id);
  byId[id] = row;
  orgs.push(row);
});
const standards = gas.standardsMap_();
const monthIndex = gas.monthlyActivityIndex_(rowsOf('Activities'));
const fallback = gas.keaktifanSettings_().defaultMin;
const keaktifanOf = (id) => gas.keaktifanFor_(id, orgs, byId, standards, monthIndex, month, fallback);

check('standar PK tanpa ketentuan sendiri warisan PD', keaktifanOf('pk-untan').min, 3);
check('penetap standar PK terbaca sebagai PD', keaktifanOf('pk-untan').setBy.name, 'PD Kota Pontianak');
check('sumber standar warisan', keaktifanOf('pk-untan').source, 'org');
check('ketentuan sendiri menang atas warisan', keaktifanOf('pk-poltek').min, 1);
check('kegiatan terbit bulan ini dihitung', keaktifanOf('pk-untan').count, 1);
check('kegiatan draft tidak dihitung', keaktifanOf('pk-poltek').count, 1);
check('kegiatan bulan lalu tidak masuk bulan ini', keaktifanOf('pd-pontianak').count, 0);
check('jumlah peserta kegiatan jadi bukti keaktifan', keaktifanOf('pk-untan').participants, 40);
check('kegiatan bulan depan belum dihitung', keaktifanOf('pk-untan').sisa, 2);
check('sisa kekurangan menuju standar', keaktifanOf('pk-poltek').sisa, 0);
check('persentase keaktifan', keaktifanOf('pk-poltek').persen, 100);
check('lembaga tanpa ketentuan apa pun memakai bawaan Settings', keaktifanOf('pd-singkawang').min, 2);
check('sumber bawaan', keaktifanOf('pd-singkawang').source, 'default');
check('pergeseran bulan menembus tahun', gas.monthShift_('2026-01', -1), '2025-12');
check('pergeseran bulan maju', gas.monthShift_(month, 2), expectAdvance(month, 2));
function expectAdvance(key, delta) {
  const [year, monthNumber] = key.split('-').map(Number);
  const total = year * 12 + (monthNumber - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

const feed = gas.eventsFeed_(orgs, rowsOf('Activities'), rowsOf('Forms'), rowsOf('Participants'), 'k:kader-rozak');
const upcoming = feed.filter((event) => event.upcoming);
const lk = feed.find((event) => event.id === 'act-lk-tingkat');
check('umpan mengecualikan draft', feed.some((event) => event.id === 'act-draft'), false);
check('umpan mengecualikan kegiatan terlalu lama', feed.some((event) => event.id === 'act-lama'), false);
check('agenda mendatang terurut terdekat dulu', upcoming.map((event) => event.id), ['act-lk-tingkat', 'act-kadaria', 'act-poltek']);
check('tautan pendaftaran memakai formulir yang dibuka', lk.form.url, 'formulir.html?id=form-lk-open');
check('peserta formulir terbuka dihitung', lk.form.registered, 2);
check('kuota berasal dari kegiatan', lk.form.quota, 120);
check('penyelenggara ikut terbawa', lk.host.jenjangLabel, 'Pengurus Komisariat');
check('kategori terbawa', lk.category, 'Pendidikan');
const kadaria = feed.find((event) => event.id === 'act-kadaria');
check('tanggal tampil di kartu acara', kadaria.date, today);
check('jumlah suka terbawa ke umpan', kadaria.likes, 3);
check('suka milik kader sendiri ditandai', kadaria.liked, true);
check('komentar disembunyikan tidak ikut tampil', kadaria.commentCount, 2);
check('pratinjau komentar terbaru dua saja', kadaria.comments.map((item) => item.author), ['Rozak', 'Kader Lain']);
check('komentar milik sendiri ditandai', kadaria.comments.map((item) => item.mine), [true, false]);
check('pengunjung tanpa akun tidak punya suka', gas.eventsFeed_(orgs, rowsOf('Activities'), rowsOf('Forms'), rowsOf('Participants'), '')
  .find((event) => event.id === 'act-kadaria').liked, false);
check('kegiatan tanpa formulir tidak punya tombol daftar', feed.find((event) => event.id === 'act-poltek').form, null);
check('umpan terurut tanggal menurun', feed.map((event) => event.date), feed.map((event) => event.date).sort().reverse());

const feedStateActivity = {
  id: 'act-feed-state', orgId: 'pk-untan', title: 'Status pendaftaran umpan', category: 'Kegiatan',
  date: future, status: 'published', participants: 5, quota: 2,
  registrationDeadline: `${month}-28T23:59`
};
const feedStateForm = { id: 'form-feed-state', orgId: 'pk-untan', activityId: feedStateActivity.id, title: 'Formulir umpan', status: 'open' };
const feedStateParticipants = [
  { id: 'feed-accepted', formId: feedStateForm.id, status: 'accepted' },
  { id: 'feed-rejected', formId: feedStateForm.id, status: 'rejected' }
];
const feedState = gas.eventsFeed_(orgs, [feedStateActivity], [feedStateForm], feedStateParticipants, '')
  .find((event) => event.id === feedStateActivity.id);
check('umpan tidak menghitung peserta yang ditolak', [feedState.form.registered, feedState.form.quota, feedState.form.remaining], [1, 2, 1]);
check('umpan memakai status pendaftaran terbuka selama kuota dan deadline aman', feedState.form.status, 'open');

const deadlineActivity = { ...feedStateActivity, id: 'act-feed-deadline', registrationDeadline: `${month}-01T00:00` };
const deadlineFeed = gas.eventsFeed_(orgs, [deadlineActivity], [{ ...feedStateForm, activityId: deadlineActivity.id }], [], '')
  .find((event) => event.id === deadlineActivity.id);
check('umpan menampilkan formulir sebagai tertutup setelah batas daftar', [deadlineFeed.form.status, deadlineFeed.form.closedReason], ['closed', 'Batas waktu pendaftaran sudah berakhir.']);

const publicPayload = gas.publicData_();
check('aksi public ikut mengirim events', Array.isArray(publicPayload.events), true);
check('bawaan keaktifan terbawa ke situs publik', publicPayload.keaktifan.defaultMin, 2);
check('backend mengumumkan jalur akun yang didukung', publicPayload.capabilities, { kaderEmail: true, chat: true });

const dashboard = gas.orgData_({ id: 'pd-pontianak' });
check('dashboard lembaga memuat keaktifan sendiri', dashboard.keaktifan.month, month);
check('dashboard anak lembaga memuat standar', dashboard.network.map((item) => `${item.id}:${item.keaktifan.min}`).sort(), ['pk-poltek:1', 'pk-untan:3']);
check('induk boleh menetapkan standar', dashboard.keaktifanInfo.canSetStandards, true);
check('punya ketentuan sendiri terbaca', dashboard.keaktifanInfo.ownStandard, true);
check('tren enam bulan tersedia', dashboard.keaktifanTrend.length, 6);

const setByParent = gas.orgSetStandard_({ id: 'pd-pontianak', jenjang: 'PD', name: 'PD Kota Pontianak', status: 'verified' }, { orgId: 'pk-untan', minPerMonth: 4 });
check('atasan langsung dapat menetapkan standar', setByParent, { orgId: 'pk-untan', orgName: 'PK Universitas Tanjungpura', minPerMonth: 4, cleared: false, setByName: 'PD Kota Pontianak' });
check('standar baru langsung berlaku', keaktifanOf('pk-untan') === null ? null : gas.keaktifanFor_('pk-untan', orgs, byId, gas.standardsMap_(), monthIndex, month, fallback).min, 4);

const rejected = captureError(() => gas.orgSetStandard_({ id: 'pk-poltek', jenjang: 'PK', name: 'PK Poltek', status: 'verified' }, { orgId: 'pk-untan', minPerMonth: 9 }));
check('sesama PK tidak boleh menetapkan standar', rejected, 'Hanya lembaga di atasnya secara berjenjang yang dapat menetapkan standar ini.');
const selfSet = captureError(() => gas.orgSetStandard_({ id: 'pd-pontianak', jenjang: 'PD', name: 'PD Kota Pontianak', status: 'verified' }, { orgId: 'pd-pontianak', minPerMonth: 9 }));
check('lembaga tidak bisa menetapkan standar sendiri', selfSet, 'Standar lembaga sendiri ditetapkan oleh atasan Anda.');
const tooBig = captureError(() => gas.orgSetStandard_({ id: 'pw-kalbar', jenjang: 'PW', name: 'PW Kalimantan Barat', status: 'verified' }, { orgId: 'pd-pontianak', minPerMonth: 99 }));
check('angka standar dibatasi 0-60', tooBig, 'Isi standar keaktifan dengan angka 0 sampai 60 kegiatan per bulan.');
const unverified = captureError(() => gas.orgSetStandard_({ id: 'pd-pontianak', jenjang: 'PD', name: 'PD Kota Pontianak', status: 'pending' }, { orgId: 'pk-untan', minPerMonth: 2 }));
check('akun belum terverifikasi ditolak', unverified, 'Akun lembaga belum diverifikasi. Tunggu persetujuan atasan atau hubungi PB PII.');
const cleared = gas.orgSetStandard_({ id: 'pw-kalbar', jenjang: 'PW', name: 'PW Kalimantan Barat', status: 'verified' }, { orgId: 'pk-untan', minPerMonth: 0 });
check('angka nol menghapus ketentuan khusus', cleared.cleared, true);
check('setelah dihapus, warisan PD kembali berlaku', gas.keaktifanFor_('pk-untan', orgs, byId, gas.standardsMap_(), monthIndex, month, fallback).min, 3);
const grandParent = gas.orgSetStandard_({ id: 'pw-kalbar', jenjang: 'PW', name: 'PW Kalimantan Barat', status: 'verified' }, { orgId: 'pk-poltek', minPerMonth: 5 });
check('lembaga dua tingkat di atas juga boleh menetapkan', grandParent.minPerMonth, 5);

const linked = gas.orgSaveActivity_({ id: 'pk-untan', jenjang: 'PK', name: 'PK Universitas Tanjungpura', status: 'verified' }, { title: 'Rihlah Dakwah', date: future, category: 'Dakwah', location: 'Nanga Pinoh', description: 'Perjalanan dakwah kader.', participants: 30, status: 'published', formId: 'form-kadaria' });
check('kegiatan baru tersimpan', rowsOf('Activities').some((row) => row.title === 'Rihlah Dakwah'), true);
check('formulir terpilih tertaut ke kegiatan baru', rowsOf('Forms').find((row) => row.id === 'form-kadaria').activityId, linked.id);
const foreignForm = captureError(() => gas.orgSaveActivity_({ id: 'pk-untan', jenjang: 'PK', name: 'PK Universitas Tanjungpura', status: 'verified' }, { title: 'Salah Form', date: future, status: 'published', formId: 'pd-singkawang-tidak-ada' }));
check('formulir yang tidak ada ditolak', foreignForm, 'Formulir pendaftaran tidak ditemukan.');

const customFields = [
  { id: 'name', type: 'short', label: 'Nama lengkap', required: true, maxLength: 120 },
  { id: 'phone', type: 'phone', label: 'Nomor WhatsApp', required: true },
  { id: 'email', type: 'email', label: 'Email' },
  { id: 'info', type: 'info', label: 'Informasi', help: 'Bawa kartu pelajar.' },
  { id: 'jenis', type: 'radio', label: 'Kategori peserta', required: true, options: ['Pelajar', 'Umum'] },
  { id: 'minat', type: 'checkbox', label: 'Sesi yang diminati', options: ['Diskusi', 'Simulasi'] },
  { id: 'usia', type: 'number', label: 'Usia', required: true },
  { id: 'persetujuan', type: 'consent', label: 'Saya menyetujui tata tertib', required: true }
];
const customActivity = gas.orgSaveActivity_(senderOrg, {
  title: 'Sekolah Advokasi Pelajar', date: future, startTime: '08:30', endTime: '12:00',
  registrationDeadline: '2099-12-31T23:59', quota: 2, additionalInfo: 'Datang 15 menit lebih awal.',
  category: 'Pendidikan', location: 'Aula PB PII', participants: 0, status: 'published',
  form: { enabled: true, status: 'open', description: 'Isi data dengan benar.', fields: customFields }
});
const customActivityRow = rowsOf('Activities').find((row) => row.id === customActivity.id);
const customFormRow = rowsOf('Forms').find((row) => row.id === customActivity.formId);
check('event dan custom form tersimpan dalam satu aksi', [
  Boolean(customActivity.formId), customActivityRow.startTime, customActivityRow.endTime,
  customActivityRow.quota, customFormRow.activityId, JSON.parse(customFormRow.fields).length
], [true, '08:30', '12:00', 2, customActivity.id, 8]);
const customPublic = gas.publicForm_(customActivity.formId);
check('form publik menerima definisi field dan status kuota', [
  customPublic.fields.find((field) => field.id === 'jenis').options,
  customPublic.registrationOpen, customPublic.remaining, customPublic.activity.additionalInfo
], [['Pelajar', 'Umum'], true, 2, 'Datang 15 menit lebih awal.']);
check('form lama otomatis memakai field bawaan yang kompatibel',
  gas.publicForm_('form-lk-open').fields.map((field) => field.id), ['name', 'institution', 'phone', 'email', 'note']);
const customAnswers = {
  name: 'Peserta Dinamis', phone: '0812000111', email: '', jenis: 'Pelajar',
  minat: ['Diskusi', 'Simulasi'], usia: 17, persetujuan: true
};
check('field wajib divalidasi di server', captureError(() => gas.publicRegister_({
  formId: customActivity.formId, ip: 'dynamic-missing', answers: { ...customAnswers, jenis: '' }
})), 'Field "Kategori peserta" wajib diisi.');
check('pilihan di luar definisi ditolak', captureError(() => gas.publicRegister_({
  formId: customActivity.formId, ip: 'dynamic-option', answers: { ...customAnswers, jenis: 'Pilihan palsu' }
})), 'Pilihan pada field "Kategori peserta" tidak valid.');
const dynamicRegistration = gas.publicRegister_({
  formId: customActivity.formId, ip: 'dynamic-success', registrationKey: 'dynamic-registration-key-1', answers: customAnswers
});
const dynamicParticipant = rowsOf('Participants').find((row) => row.id === dynamicRegistration.id);
check('jawaban dinamis dan kolom kompatibilitas tersimpan', [
  dynamicParticipant.name, dynamicParticipant.phone, dynamicParticipant.status,
  JSON.parse(dynamicParticipant.answers).minat, dynamicRegistration.registrationCode
], ['Peserta Dinamis', '0812000111', 'pending', ['Diskusi', 'Simulasi'], gas.publicRegister_({
  formId: customActivity.formId, ip: 'dynamic-replay', registrationKey: 'dynamic-registration-key-1', answers: customAnswers
}).registrationCode]);
check('retry dengan kunci yang sama tidak menggandakan peserta',
  rowsOf('Participants').filter((row) => row.formId === customActivity.formId).length, 1);
gas.publicRegister_({
  formId: customActivity.formId, ip: 'dynamic-second', registrationKey: 'dynamic-registration-key-2',
  answers: { ...customAnswers, name: 'Peserta Kedua', phone: '0812000222' }
});
check('kuota ditutup setelah pendaftar mencapai batas', captureError(() => gas.publicRegister_({
  formId: customActivity.formId, ip: 'dynamic-third', registrationKey: 'dynamic-registration-key-3',
  answers: { ...customAnswers, name: 'Peserta Ketiga', phone: '0812000333' }
})), 'Kuota peserta sudah penuh.');
const customParticipants = gas.orgParticipants_(senderOrg, customActivity.formId);
check('pengelola menerima jawaban, kode, dan statistik peserta', [
  customParticipants.stats.total,
  customParticipants.participants.find((row) => row.id === dynamicRegistration.id).answers.jenis,
  customParticipants.participants.every((row) => row.registrationCode.startsWith('PII-'))
], [2, 'Pelajar', true]);
gas.orgSetParticipantStatus_(senderOrg, dynamicRegistration.id, 'accepted');
check('keputusan peserta tersimpan dan statistik berubah', [
  rowsOf('Participants').find((row) => row.id === dynamicRegistration.id).status,
  gas.orgParticipants_(senderOrg, customActivity.formId).stats.accepted
], ['accepted', 1]);
check('lembaga lain tidak dapat mengubah peserta', captureError(() => gas.orgSetParticipantStatus_(
  rowsOf('Orgs').find((row) => row.id === 'pk-poltek'), dynamicRegistration.id, 'rejected'
)), 'Peserta ini bukan milik formulir lembaga Anda.');
check('field nama wajib tidak dapat dihapus', captureError(() => gas.orgSaveForm_(senderOrg, {
  title: 'Tanpa nama', fields: [{ id: 'email', type: 'email', label: 'Email', required: true }]
})), 'Field Nama lengkap wajib ada, bertipe jawaban singkat, dan wajib diisi.');

// -------------------------------------- keamanan: pembatas laju, captcha, akun

const sekarang = Date.now();
const sesiBerlaku = new Date(sekarang + 3600 * 1000).toISOString();
const idleTerlaluLama = new Date(sekarang - 31 * 60 * 1000).toISOString();
const idleMenengah = new Date(sekarang - 20 * 60 * 1000).toISOString();
seed('Sessions', [
  { token: 'ses-rozak', kind: 'kader', subject: 'kader-rozak', createdAt: `${today}T07:00:00.000Z`, expiresAt: sesiBerlaku, lastActivity: sesiBerlaku },
  { token: 'ses-admin-kader', kind: 'kader', subject: 'kader-admin', createdAt: `${today}T07:00:00.000Z`, expiresAt: sesiBerlaku, lastActivity: sesiBerlaku },
  { token: 'ses-kuota', kind: 'kader', subject: 'kader-kuota', createdAt: `${today}T07:00:00.000Z`, expiresAt: sesiBerlaku, lastActivity: sesiBerlaku },
  { token: 'ses-panjang', kind: 'kader', subject: 'kader-panjang', createdAt: `${today}T07:00:00.000Z`, expiresAt: sesiBerlaku, lastActivity: sesiBerlaku },
  { token: 'ses-pd', kind: 'org', subject: 'pd-pontianak', createdAt: `${today}T07:00:00.000Z`, expiresAt: sesiBerlaku, lastActivity: sesiBerlaku },
  { token: 'ses-poltek', kind: 'org', subject: 'pk-poltek', createdAt: `${today}T07:00:00.000Z`, expiresAt: sesiBerlaku, lastActivity: sesiBerlaku },
  { token: 'ses-pb', kind: 'org', subject: 'pb-pii', createdAt: `${today}T07:00:00.000Z`, expiresAt: sesiBerlaku, lastActivity: sesiBerlaku },
  { token: 'ses-admin', kind: 'admin', subject: 'admin', createdAt: `${today}T07:00:00.000Z`, expiresAt: sesiBerlaku, lastActivity: sesiBerlaku },
  { token: 'ses-kedaluwarsa', kind: 'kader', subject: 'kader-rozak', createdAt: `${ancient}T07:00:00.000Z`, expiresAt: `${ancient}T07:00:00.000Z`, lastActivity: `${ancient}T07:00:00.000Z` },
  { token: 'ses-idle', kind: 'kader', subject: 'kader-rozak', createdAt: `${ancient}T07:00:00.000Z`, expiresAt: sesiBerlaku, lastActivity: idleTerlaluLama },
  { token: 'ses-aktif', kind: 'kader', subject: 'kader-rozak', createdAt: `${ancient}T07:00:00.000Z`, expiresAt: sesiBerlaku, lastActivity: idleMenengah }
]);

// H7 — BOLA/IDOR: ID tujuan datang dari browser, jadi setiap aksi lembaga
// harus mengulang pemeriksaan kepemilikan terhadap sesi yang dipakai.
check('PD tidak dapat menghapus kegiatan PK di bawahnya', request({
  action: 'orgDeleteActivity', token: 'ses-pd', id: 'act-kadaria'
}).error, 'Kegiatan ini bukan milik lembaga Anda.');
check('PD tidak dapat mengubah status formulir PK di bawahnya', request({
  action: 'orgSetFormStatus', token: 'ses-pd', id: 'form-lk-open', status: 'closed'
}).error, 'Formulir ini bukan milik lembaga Anda.');
check('PD tidak dapat menghapus peserta formulir PK di bawahnya', request({
  action: 'orgDeleteParticipant', token: 'ses-pd', id: 'p1'
}).error, 'Peserta ini bukan milik formulir lembaga Anda.');
check('lembaga di luar percakapan tidak dapat menandai surat', request({
  action: 'orgMarkLetter', token: 'ses-poltek', id: sentLetter.id, status: 'read'
}).error, 'Surat ini bukan milik lembaga Anda.');
check('PK tidak dapat memverifikasi PK lain di luar bawahannya', request({
  action: 'orgVerify', token: 'ses-poltek', id: 'pk-untan', decision: 'verified'
}).error, 'Hanya atasan langsung atau PB yang dapat memverifikasi lembaga ini.');
const formDariAtasan = request({ action: 'orgParticipants', token: 'ses-pd', formId: 'form-lk-open' });
check('atasan dapat membaca peserta bawahan tanpa hak mengubah', [
  formDariAtasan.ok,
  formDariAtasan.data.canEdit,
  formDariAtasan.data.canDelete
], [true, false, false]);

seed('Kaders', [
  { id: 'kader-kuota', email: 'kuota@example.com', name: 'Kader Kuota', picture: '', googleSub: 'sub-kuota', createdAt: `${today}T04:00:00.000Z`, lastLoginAt: `${today}T04:00:00.000Z`, note: '' },
  { id: 'kader-panjang', email: 'panjang@example.com', name: 'Kader Panjang', picture: '', googleSub: 'sub-panjang', createdAt: `${today}T04:00:00.000Z`, lastLoginAt: `${today}T04:00:00.000Z`, note: '' }
]);
seed('Comments', [
  { id: 'cq1', eventId: 'act-poltek', actorKey: 'k:kader-kuota', actorName: 'Kader Kuota', actorPicture: '', text: 'Komentar satu.', status: 'published', createdAt: `${today}T07:10:00.000Z`, updatedAt: `${today}T07:10:00.000Z` },
  { id: 'cq2', eventId: 'act-poltek', actorKey: 'k:kader-kuota', actorName: 'Kader Kuota', actorPicture: '', text: 'Komentar dua.', status: 'published', createdAt: `${today}T07:20:00.000Z`, updatedAt: `${today}T07:20:00:000Z` },
  { id: 'cq3', eventId: 'act-poltek', actorKey: 'k:kader-kuota', actorName: 'Kader Kuota', actorPicture: '', text: 'Komentar tiga.', status: 'published', createdAt: `${today}T07:30:00.000Z`, updatedAt: `${today}T07:30:00:000Z` }
]);

/** Memanggil API yang sama dengan browser: satu pintu doPost, satu token JSON. */
function request(body) {
  const response = gas.doPost({ postData: { contents: JSON.stringify(body) } });
  return JSON.parse(response.getContentText());
}

function aturSetting(key, value) {
  const row = rowsOf('Settings').find((item) => item.key === key);
  if (row) row.value = value;
  else seed('Settings', [{ key, value }]);
}

/** Kolom tersembunyi yang hanya diisi bot; manusia membiarkannya kosong. */
const BOT_JEBAK = { pii_hp: 'saya-bot' };
const PESAN_BOT = 'Permintaan tidak dapat diproses. Muat ulang halaman lalu coba lagi.';

const percobaanLogin = [];
for (let i = 0; i < 9; i += 1) {
  percobaanLogin.push(request({ action: 'login', username: 'pb', password: 'tebakan', ip: '9.9.9.9' }));
}
check('delapan percobaan login pertama dilayani normal', percobaanLogin.slice(0, 8).every((item) => item.ok === false && item.code !== 'rate_limited'), true);
check('percobaan login kesembilan dibatasi laju', percobaanLogin[8].code, 'rate_limited');
check('jawaban pembatas menyertakan hitung tunggu', typeof percobaanLogin[8].retryAfter, 'number');
check('pembatas laju memakai kunci IP dari proxy', gas.clientIp_({ ip: '203.0.113.7, 10.0.0.1' }), '203.0.113.7');
check('kolom jebakan menolak masuk admin', request({ action: 'login', username: 'pb', password: 'tebakan', ip: '9.9.9.8', ...BOT_JEBAK }).code, 'bot');
check('kolom jebakan menolak masuk lembaga', request({ action: 'orgLogin', email: 'pk-baru@example.com', password: 'tebakan', ip: '198.51.100.45', ...BOT_JEBAK }).code, 'bot');

/* Kunci sementara: lima kegagalan berturut dari satu IP+email mengunci jalur
   itu, bukan sekadar membatasi laju. IP lain tetap dilayani normal. */
const kunciSso = { action: 'ssoLogin', email: 'kunci@example.com', password: 'salah', ip: '203.0.113.61' };
const gagalSso = [];
for (let i = 0; i < 5; i += 1) gagalSso.push(request(kunciSso));
check('empat kegagalan masuk pertama masih membalas pesan umum',
  gagalSso.slice(0, 4).every((item) => item.code !== 'rate_limited' && item.code !== 'login_locked'), true);
check('kegagalan kelima mengunci percobaan masuk', gagalSso[4].code, 'login_locked');
check('jawaban kunci menyertakan hitung tunggu', typeof gagalSso[4].retryAfter, 'number');
check('percobaan berikutnya tetap terkunci sebelum kata sandi diperiksa',
  request(kunciSso).code, 'login_locked');
check('IP lain tidak ikut terkunci',
  request({ ...kunciSso, ip: '203.0.113.62' }).error, 'Email atau kata sandi salah.');

let lewatBeruntun = 0;
for (let i = 0; i < gas.RATE_RULES.chat.limit + 1; i += 1) {
  try {
    gas.throttle_('chat', '198.51.100.30');
    lewatBeruntun += 1;
  } catch (error) {
    lewatBeruntun += 0;
  }
}
check('pertanyaan Tanya PII dibatasi per menit', lewatBeruntun, gas.RATE_RULES.chat.limit);

/* Turnstile diaktifkan hanya di blok ini. Kuncinya fixture, bukan kunci
   produksi, dan dicabut lagi sebelum pemeriksaan lain berjalan. */
const widgetNone = request({ action: 'captcha', ip: '203.0.113.7' });
check('klien tanpa kunci tetap menerima captcha none', widgetNone.data, { kind: 'none' });

properti.TURNSTILE_SITE_KEY = 'fixture-site-key';
properti.TURNSTILE_SECRET_KEY = 'fixture-secret-key';
http.turnstile = { success: true };
http.calls.length = 0;

const widget = request({ action: 'captcha', ip: '203.0.113.7' });
check('browser menerima Site Key Turnstile', widget.data, { kind: 'turnstile', siteKey: 'fixture-site-key' });
check('aksi captcha tidak mengirim Secret Key',
  JSON.stringify(widget).includes('fixture-secret-key'), false);
check('aksi captcha hanya menerbitkan Site Key, bukan memverifikasi token',
  http.calls.some((call) => /siteverify/.test(call.url)), false);

const payloadPublic = request({ action: 'public', ip: '203.0.113.7' });
check('jejak konfigurasi Turnstile tidak ikut ke browser',
  Object.keys(payloadPublic.data.settings).some((key) => /^turnstile/i.test(key)), false);
check('respons publik tidak memuat Secret Key',
  JSON.stringify(payloadPublic).includes('fixture-secret-key'), false);
const paketAdmin = request({ action: 'adminData', token: 'ses-admin' });
check('dasbor admin tidak menerima kunci Turnstile maupun Client ID lama',
  Object.keys(paketAdmin.data.settings).some((key) => /^(turnstile|googleClientId)/i.test(key)), false);
check('respons admin tidak memuat Secret Key',
  JSON.stringify(paketAdmin).includes('fixture-secret-key'), false);
const clientIdLama = rowsOf('Settings').find((row) => row.key === 'googleClientId')?.value;
const hasilSimpan = request({ action: 'saveSettings', token: 'ses-admin', settings: { turnstileSiteKey: 'site-key-abc', turnstileSecret: 'secret-xyz', googleClientId: 'klien-baru' } });
check('dasbor tidak bisa menulis ulang baris teknis lama',
  [
    rowsOf('Settings').some((row) => /^turnstile/i.test(String(row.key))),
    rowsOf('Settings').find((row) => row.key === 'googleClientId')?.value
  ], [false, clientIdLama]);
check('umpan simpan tidak membawa kunci rahasia', 'turnstileSecret' in hasilSimpan.data, false);

const loginTanpaToken = request({ action: 'login', username: 'pb', password: 'tebakan', ip: '203.0.113.77' });
check('token Turnstile kosong ditolak sebelum kata sandi',
  [loginTanpaToken.code, loginTanpaToken.ok], ['captcha', false]);
const ulangCaptcha = [];
for (let i = 0; i < 6; i += 1) {
  ulangCaptcha.push(request({ action: 'login', username: 'pb', password: 'tebakan', ip: '203.0.113.77' }));
}
check('kegagalan captcha tidak memicu penguncian akun',
  ulangCaptcha.every((item) => item.code === 'captcha'), true);

http.turnstile = { success: false };
http.calls.length = 0;
const loginDitolak = request({ action: 'login', username: 'pb', password: 'tebakan', ip: '203.0.113.78', captchaToken: 'token-ditolak' });
check('token yang ditolak Cloudflare menghasilkan code captcha', loginDitolak.code, 'captcha');
const panggilanVerify = http.calls.find((call) => /siteverify/.test(call.url));
check('Secret Key hanya dikirim ke Cloudflare',
  panggilanVerify && String(panggilanVerify.options.payload.secret) === 'fixture-secret-key', true);
check('token diteruskan ke endpoint siteverify Cloudflare',
  panggilanVerify &&
    panggilanVerify.url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify' &&
    String(panggilanVerify.options.payload.response) === 'token-ditolak', true);

http.turnstile = { success: true };
const pesertaAwal = rowsOf('Participants').length;
const denganToken = request({ action: 'publicRegister', formId: 'form-kadaria', name: 'Nur Aisyah', phone: '081234567890', ip: '203.0.113.7', captchaToken: 'token-valid' });
check('pendaftaran dengan token Turnstile valid berhasil', denganToken.ok, true);
check('peserta tercatat satu baris', rowsOf('Participants').length, pesertaAwal + 1);
const botPendaftaran = request({ action: 'publicRegister', formId: 'form-kadaria', name: 'Spam Bot', phone: '081100011', ip: '203.0.113.71', captchaToken: 'token-valid', ...BOT_JEBAK });
check('kolom jebakan tetap menolak pendaftaran bot', botPendaftaran.code, 'bot');
check('pesanan bot tidak tercatat', rowsOf('Participants').length, pesertaAwal + 1);
const daftarLolos = request({ action: 'orgRegister', jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak', subdistrict: 'Kec. Pontianak Timur', email: 'pk-baru@example.com', password: 'rahasia123', phone: '081298765432', latitude: -0.0263, longitude: 109.3425, locationAccuracy: 25, ip: '198.51.100.40', captchaToken: 'token-valid' });
check('lembaga baru terdaftar dengan verifikasi Turnstile', daftarLolos.data.status, 'pending');
check('nomor WhatsApp pendaftaran dinormalkan ke format internasional',
  rowsOf('Orgs').find((row) => row.email === 'pk-baru@example.com')?.phone, '6281298765432');
check('titik lokasi pendaftaran tercatat untuk verifikasi',
  /Lokasi pendaftaran \(sekali\): -0\.026300, 109\.342500/.test(String(rowsOf('Orgs').find((row) => row.email === 'pk-baru@example.com')?.note || '')), true);
const daftarTanpaWa = request({ action: 'orgRegister', jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak', subdistrict: 'Kec. Pontianak Barat', email: 'pk-tanpa-wa@example.com', password: 'rahasia123', latitude: -0.0263, longitude: 109.3425, ip: '198.51.100.42', captchaToken: 'token-valid' });
check('pendaftaran lembaga tanpa nomor WhatsApp ditolak', [daftarTanpaWa.ok, /WhatsApp/.test(String(daftarTanpaWa.error || ''))], [false, true]);
const daftarTanpaLokasi = request({ action: 'orgRegister', jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak', subdistrict: 'Kec. Pontianak Selatan', email: 'pk-tanpa-lokasi@example.com', password: 'rahasia123', phone: '081298765434', ip: '198.51.100.43', captchaToken: 'token-valid' });
check('pendaftaran lembaga tanpa izin lokasi ditolak', [daftarTanpaLokasi.ok, /lokasi/i.test(String(daftarTanpaLokasi.error || ''))], [false, true]);
const daftarBot = request({ action: 'orgRegister', jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak', subdistrict: 'Kec. Pontianak Timur', email: 'pk-bot@example.com', password: 'rahasia123', phone: '081298765433', latitude: -0.0263, longitude: 109.3425, ip: '198.51.100.41', captchaToken: 'token-valid', ...BOT_JEBAK });
check('pendaftaran lembaga bot ditolak', daftarBot.code, 'bot');
check('pesan kegagalan bot tidak membocorkan mekanisme', daftarBot.error, PESAN_BOT);

/* Kunci dicabut supaya pemeriksaan Google dan sisanya memakai jalur yang sama
   seperti sebelum fixture Turnstile diaktifkan. */
delete properti.TURNSTILE_SITE_KEY;
delete properti.TURNSTILE_SECRET_KEY;
http.turnstile = null;

const klaimGoogle = {
  iss: 'https://accounts.google.com',
  aud: 'fixture-client.apps.googleusercontent.com',
  sub: 'sub-baru',
  email: 'Bilal@Example.com',
  email_verified: true,
  name: 'Bilal Rehnomi',
  picture: 'https://lh3.googleusercontent.com/a/x',
  exp: Math.floor(Date.now() / 1000) + 3600
};
http.google = klaimGoogle;
check('kolom jebakan menolak masuk Google kader',
  request({ action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.4', ...BOT_JEBAK }).code, 'bot');
const masukKader = request({ action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.4' });
check('kader berhasil masuk dengan Google', masukKader.ok, true);
check('peran kader dibedakan dari pengurus', masukKader.data.role, 'kader');
check('nama kader diambil dari klaim Google', masukKader.data.kader.name, 'Bilal Rehnomi');
check('email kader dinormalkan', masukKader.data.kader.email, 'bilal@example.com');
check('baris kader baru tercatat', rowsOf('Kaders').filter((row) => row.googleSub === 'sub-baru').length, 1);
check('akun Google baru langsung punya nama akun untuk tautan profil', masukKader.data.kader.username, 'bilalrehnomi');
const siapa = request({ action: 'whoami', token: masukKader.data.token });
check('whoami mengenali kader', siapa.data.role, 'kader');
check('kader tidak punya jenjang pengurus', 'jenjang' in siapa.data, false);
check('tamu tanpa token dikenali sebagai tamu', request({ action: 'whoami' }).data.role, 'tamu');
check('sesi kader kedaluwarsa tidak dianggap kader', request({ action: 'whoami', token: 'ses-kedaluwarsa' }).data.role, 'tamu');
check('sesi idle lebih dari 30 menit ditolak', request({ action: 'whoami', token: 'ses-idle' }).data.role, 'tamu');
request({ action: 'whoami', token: 'ses-aktif' });
const aktifTersimpan = rowsOf('Sessions').find((row) => row.token === 'ses-aktif');
check('aktivitas sesi diperbaharui setelah melewati setengah jendela idle',
  Date.parse(aktifTersimpan.lastActivity) >= sekarang - 60000, true);
check('sesi yang baru digunakan tetap dikenali', request({ action: 'whoami', token: 'ses-aktif' }).data.role, 'kader');
check('kader lolos sebagai identitas Tanya PII', gas.chatIdentity_({ token: 'ses-rozak' }).kind, 'kader');
check('token rusak ditolak sebelum diverifikasi', request({ action: 'kaderLogin', idToken: 'abc', ip: '198.51.100.5' }).ok, false);
http.google = { ...klaimGoogle, aud: 'klien-punya-orang-lain' };
check('token Google dari situs lain ditolak', request({ action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.5' }).error, 'Token login tidak dibuat untuk website ini.');
http.google = { ...klaimGoogle, exp: Math.floor(Date.now() / 1000) - 60 };
check('token Google kedaluwarsa ditolak', request({ action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.6' }).error, 'Token login sudah kedaluwarsa. Silakan masuk ulang.');
http.google = { ...klaimGoogle, email_verified: false };
check('email Google belum terverifikasi ditolak', request({ action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.7' }).ok, false);
http.google = { ...klaimGoogle, azp: 'klien-punya-orang-lain' };
check('azp Google yang tidak cocok ditolak', request({ action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.9' }).error, 'Token login tidak dibuat untuk website ini.');
http.google = { ...klaimGoogle, exp: undefined };
check('token Google tanpa batas waktu ditolak', request({ action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.10' }).error, 'Token login sudah kedaluwarsa. Silakan masuk ulang.');
http.google = { ...klaimGoogle, name: 'Bilal Baru' };
const masukKedua = request({ action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.8' });
check('login ulang memakai baris kader yang sama', rowsOf('Kaders').filter((row) => row.googleSub === 'sub-baru').length, 1);
check('login ulang tidak mengganti nama akun yang sudah terlanjur dibagi',
  rowsOf('Kaders').find((row) => row.googleSub === 'sub-baru').username, 'bilalrehnomi');
check('nama kader diperbarui dari klaim terbaru', masukKedua.data.kader.name, 'Bilal Baru');

// -------------------------------------------------- masuk kader tanpa Google

const daftarBotKader = request({ action: 'kaderRegister', email: 'bot-kader@example.com', name: 'Bot Kader', password: 'sandiku123', ip: '198.51.100.20', ...BOT_JEBAK });
check('daftar kader yang mengisi jebakan ditolak', daftarBotKader.code, 'bot');
check('kata sandi pendek ditolak', request({ action: 'kaderRegister', email: 'siti@example.com', name: 'Siti Aminah', password: 'singkat', ip: '198.51.100.20' }).error, 'Kata sandi minimal 8 karakter.');
check('email tidak valid ditolak', request({ action: 'kaderRegister', email: 'bukan-email', name: 'Siti Aminah', password: 'sandiku123', ip: '198.51.100.20' }).error, 'Alamat email tidak valid.');
const daftar = request({ action: 'kaderRegister', email: 'Siti@Example.com', name: 'Siti Aminah', password: 'sandiku123', ip: '198.51.100.20' });
check('kader bisa daftar tanpa Google', daftar.data.role, 'kader');
check('email pendaftaran dinormalkan', daftar.data.kader.email, 'siti@example.com');
check('satu baris kader baru dibuat', rowsOf('Kaders').filter((row) => row.email === 'siti@example.com').length, 1);
check('pendaftaran email langsung punya nama akun', daftar.data.kader.username, 'sitiaminah');
check('kata sandi disimpan sebagai hash, bukan teks', rowsOf('Kaders').some((row) => row.passwordHash === 'sandiku123'), false);
const daftarGanda = request({ action: 'kaderRegister', email: 'siti@example.com', name: 'Siti Baru', password: 'sandiku456', ip: '198.51.100.25' });
check('email yang sudah punya akun tidak bisa daftar lagi', daftarGanda.error, 'Email ini sudah punya akun kader. Silakan masuk.');
http.google = { ...klaimGoogle, sub: 'sub-siti', email: 'siti@example.com', name: 'Siti Aminah' };
const gabungGoogle = request({ action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.26' });
check('akun email yang masuk lewat Google tidak dobel', rowsOf('Kaders').filter((row) => row.email === 'siti@example.com').length, 1);
check('identitas Google tertaut ke akun email', rowsOf('Kaders').find((row) => row.email === 'siti@example.com').googleSub, 'sub-siti');
check('masuk Google tetap memberi sesi kader', request({ action: 'whoami', token: gabungGoogle.data.token }).data.role, 'kader');
http.google = klaimGoogle;
check('kolom jebakan menolak masuk email kader', request({ action: 'kaderEmailLogin', email: 'siti@example.com', password: 'sandiku123', ip: '198.51.100.27', ...BOT_JEBAK }).code, 'bot');
const masukEmail = request({ action: 'kaderEmailLogin', email: 'siti@example.com', password: 'sandiku123', ip: '198.51.100.21' });
check('masuk dengan email dan kata sandi', masukEmail.data.role, 'kader');
check('sesi email dikenal sebagai kader', request({ action: 'whoami', token: masukEmail.data.token }).data.role, 'kader');
check('kata sandi salah ditolak', request({ action: 'kaderEmailLogin', email: 'siti@example.com', password: 'salah12345', ip: '198.51.100.22' }).error, 'Email atau kata sandi salah.');
check('email yang belum terdaftar gagal diam-diam', request({ action: 'kaderEmailLogin', email: 'tiada@example.com', password: 'apa12345', ip: '198.51.100.23' }).error, 'Email atau kata sandi salah.');
const tembokEmail = [];
for (let i = 0; i < gas.RATE_RULES['kader-login'].limit + 2; i += 1) {
  tembokEmail.push(request({ action: 'kaderEmailLogin', email: 'siti@example.com', password: 'tebakan', ip: '198.51.100.24' }));
}
check('tebakan kata sandi beruntun dari satu email dibatasi', tembokEmail[gas.RATE_RULES['kader-login'].limit].code, 'rate_limited');
check('sesi email dihitung sebagai identitas kader', gas.chatIdentity_({ token: masukEmail.data.token }).kind, 'kader');
check('kader non-Google mendapat jatah penuh Tanya PII', gas.chatIdentity_({ token: masukEmail.data.token }).batas, gas.APP.CHAT_DAILY_LIMIT);

// --------------------------------------------- satu form masuk (SSO) semua peran

check('kolom jebakan menolak SSO', request({ action: 'ssoLogin', email: 'siti@example.com', password: 'sandiku123', ip: '198.51.100.29', ...BOT_JEBAK }).code, 'bot');
const ssoKader = request({ action: 'ssoLogin', email: 'Siti@Example.com', password: 'sandiku123', ip: '198.51.100.29' });
check('satu form SSO menemukan akun kader lewat email', ssoKader.data.role, 'kader');
check('sesi SSO kader dikenal sebagai kader', request({ action: 'whoami', token: ssoKader.data.token }).data.role, 'kader');
const ssoOrg = request({ action: 'ssoLogin', email: 'PK-BARU@Example.com', password: 'rahasia123', ip: '198.51.100.30' });
check('satu form SSO menemukan akun lembaga lewat email', ssoOrg.data.role, 'org');
check('sesi SSO lembaga dikenal sebagai lembaga', request({ action: 'whoami', token: ssoOrg.data.token }).data.role, 'org');
check('satu form SSO menolak kata sandi salah diam-diam', request({ action: 'ssoLogin', email: 'siti@example.com', password: 'salah12345', ip: '198.51.100.31' }).error, 'Email atau kata sandi salah.');

// ------------------------------------------------ Tanya PII pengunjung umum

const ipTamu = '198.51.100.60';
const tamu = gas.chatIdentity_({ ip: ipTamu });
check('pengunjung tanpa akun jadi identitas tamu', tamu.kind, 'tamu');
check('tamu dijatah lima pertanyaan sehari', tamu.batas, 5);
check('kunci tamu stabil sepanjang hari', gas.guestSubject_(ipTamu), gas.guestSubject_(ipTamu));
check('jaringan lain mendapat kunci berbeda', gas.guestSubject_(ipTamu) === gas.guestSubject_('198.51.100.61'), false);
const statusTamu = request({ action: 'chatStatus', ip: ipTamu });
check('status tamu memuat sisa jatah', statusTamu.data, { boleh: true, akun: 'tamu', batas: 5, dipakai: 0, sisa: 5 });
seed('Chat', Array.from({ length: 5 }, (_unused, index) => ({
  createdAt: `${today}T0${index}:05:00.000Z`, kind: 'tamu', subject: tamu.subject,
  question: 'apa itu pii', answer: 'halo', provider: 'gratis', status: 'ok'
})));
check('jatah tamu habis setelah lima pertanyaan', request({ action: 'chatStatus', ip: ipTamu }).data.boleh, false);
check('pertanyaan keenam dari jaringan yang sama ditahan', request({ action: 'chat', ip: ipTamu, message: 'Apa itu PII?' }).error,
  'Jatah 5 pertanyaan gratis hari ini dari jaringan ini sudah habis. Masuk sebagai kader untuk jatah yang lebih besar, atau coba lagi besok.');
check('tamu dari jaringan lain masih dapat mencoba', request({ action: 'chatStatus', ip: '198.51.100.61' }).data.boleh, true);
check('login membuka kuota untuk akun sendiri', request({ action: 'chatStatus', token: 'ses-rozak', ip: ipTamu }).data.batas, gas.APP.CHAT_DAILY_LIMIT);

const ipCatat = '198.51.100.62';
const catat = request({ action: 'chatRecord', ip: ipCatat, question: 'Apa itu PII?', answer: 'Organisasi pelajar.', provider: 'Pollinations:openai' });
check('pemakaian dari gerbang AI ikut tercatat', catat.data, { akun: 'tamu', batas: 5, dipakai: 1 });
check('catatan memakai kunci jaringan yang sama', request({ action: 'chatStatus', ip: ipCatat }).data.dipakai, 1);
check('catatan tanpa jawaban ditolak', request({ action: 'chatRecord', ip: ipCatat, question: 'apa kabar', answer: '   ' }).ok, false);
const ipPenuh = '198.51.100.63';
for (let i = 1; i <= 5; i += 1) request({ action: 'chatRecord', ip: ipPenuh, question: `pertanyaan ${i}`, answer: 'jawaban' });
check('tamu tidak bisa mencatat lebih dari jatahnya', request({ action: 'chatRecord', ip: ipPenuh, question: 'pertanyaan enam', answer: 'jawaban' }).error,
  'Kuota harian identitas ini sudah penuh.');
check('jatah tercatat berlaku juga untuk pertanyaan berikutnya', request({ action: 'chat', ip: ipPenuh, message: 'Apa itu PII?' }).ok, false);
const catatKader = request({ action: 'chatRecord', token: 'ses-rozak', ip: '198.51.100.64', question: 'Kaderisasi itu apa?', answer: 'Proses pembinaan.' });
check('akun kader mencatat pemakaian atas namanya sendiri', catatKader.data.akun, 'kader');

const sukaPertama = request({ action: 'eventLike', token: 'ses-rozak', eventId: 'act-lk-tingkat', ip: '198.51.100.9' });
check('suka pertama tercatat', sukaPertama.data, { liked: true, likes: 1 });
const sukaKedua = request({ action: 'eventLike', token: 'ses-rozak', eventId: 'act-lk-tingkat', ip: '198.51.100.9' });
check('menekan suka sekali lagi menghapusnya', sukaKedua.data, { liked: false, likes: 0 });
check('suka wajib masuk dulu', request({ action: 'eventLike', eventId: 'act-kadaria' }).ok, false);
check('kegiatan draft tidak bisa disukai', request({ action: 'eventLike', token: 'ses-rozak', eventId: 'act-draft' }).error, 'Acara tidak ditemukan atau belum diterbitkan.');
const utas = request({ action: 'eventThread', eventId: 'act-kadaria', token: 'ses-rozak' });
check('utas acara terbaca untuk kader', utas.data.comments.length, 2);
check('utas menandai komentar milik sendiri', utas.data.comments.filter((item) => item.mine).length, 1);
check('utas mengirim jumlah suka', utas.data.likes, 3);
check('utas menandai suka milik sendiri', utas.data.liked, true);
const utasTamu = request({ action: 'eventThread', eventId: 'act-kadaria' });
check('utas tetap terbuka untuk tamu', utasTamu.data.comments.length, 2);
check('tamu tidak ditandai sebagai penulis komentar', utasTamu.data.comments.some((item) => item.mine), false);

const komentarBaru = request({ action: 'eventComment', token: 'ses-rozak', eventId: 'act-kadaria', text: 'Semangat terus', ip: '198.51.100.10' });
check('komentar kader tersimpan tanpa captcha', komentarBaru.data.comment.text, 'Semangat terus');
check('komentar baru ditandai milik sendiri', komentarBaru.data.comment.mine, true);
const spamTautan = request({ action: 'eventComment', token: 'ses-rozak', eventId: 'act-kadaria', text: 'lihat https://toko.example promo', ip: '198.51.100.11' });
check('komentar berisi tautan ditolak', spamTautan.ok, false);
check('komentar terlalu pendek ditolak',
  request({ action: 'eventComment', token: 'ses-rozak', eventId: 'act-kadaria', text: 'ok', ip: '198.51.100.12' }).ok,
  false);
check('komentar tidak dibatasi jumlah per hari',
  request({ action: 'eventComment', token: 'ses-kuota', eventId: 'act-lk-tingkat', text: 'Satu lagi', ip: '198.51.100.13' }).data.comment.text,
  'Satu lagi');
const banjirIp = '198.51.100.77';
for (let i = 0; i < gas.RATE_RULES['event-comment-ip'].limit; i++) gas.throttle_('event-comment-ip', banjirIp);
check('banjir komentar dari satu jaringan dibatasi',
  request({ action: 'eventComment', token: 'ses-panjang', eventId: 'act-kadaria', text: 'Terus mengalir', ip: banjirIp }).code,
  'rate_limited');
const komentarPanjang = request({ action: 'eventComment', token: 'ses-panjang', eventId: 'act-kadaria', text: 'x'.repeat(600), ip: '198.51.100.14' });
check('komentar panjang dipotong ke batas yang diizinkan', komentarPanjang.data.comment.text.length, 500);

// ------------------------------------------------------ unggah foto pengurus

/** Berekas JPEG minimal (tanda tangannya saja) dalam base64 seperti dikirim browser. */
const jpegBase64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]).toString('base64');
const fileSebelumUpload = driveFiles.length;
const unggah = request({ action: 'orgUploadImage', token: 'ses-pd', name: 'sampul-lk-1', data: jpegBase64, ip: '203.0.113.50' });
check('pengurus bisa mengunggah sampul acara', unggah.ok, true);
const artikelLewatApi = request({
  action: 'orgSaveArticle',
  token: 'ses-pd',
  article: { title: 'Berita PD Pontianak', status: 'published', content: '<p>Berita melalui API lembaga.</p>' }
});
check('orgSaveArticle is routed through an authenticated organization session',
  [artikelLewatApi.ok, rowsOf('Articles').find((row) => row.id === artikelLewatApi.data.id)?.orgId],
  [true, 'pd-pontianak']);
check('hasil unggah berupa URL gambar publik Google', unggah.data.url.startsWith('https://drive.usercontent.google.com/download?id='), true);
check('jenis berkas dibaca dari tanda tangan byte', unggah.data.mime, 'image/jpeg');
check('bytes sampul tersimpan sebagai JPEG biner', driveFiles.find((file) => file.id === unggah.data.fileId)?.bytes.slice(0, 3), [-1, -40, -1]);
check('berkas masuk ke folder media PB PII', driveFiles.length, fileSebelumUpload + 1);
check('nama berkas mengikuti judul dan ekstensi', /\.jpg$/.test(driveFiles[driveFiles.length - 1].name), true);
check('token kader tidak bisa mengunggah atas nama lembaga',
  request({ action: 'orgUploadImage', token: 'ses-rozak', name: 'coba', data: jpegBase64, ip: '203.0.113.51' }).error,
  'Sesi berakhir atau token tidak valid. Silakan login kembali.');
check('bukan gambar ditolak',
  request({ action: 'orgUploadImage', token: 'ses-pd', name: 'virus', data: Buffer.from('halo dunia').toString('base64'), ip: '203.0.113.52' }).error,
  'Hanya berkas JPEG, PNG, atau WebP yang diterima.');
check('gambar kosong ditolak', request({ action: 'orgUploadImage', token: 'ses-pd', name: 'kosong', data: '', ip: '203.0.113.53' }).error,
  'Tidak ada berkas gambar yang dikirim.');
byId['pk-poltek'].status = 'pending';
check('unggah ditolak selama lembaga belum terverifikasi',
  request({ action: 'orgUploadImage', token: 'ses-poltek', name: 'tertunda', data: jpegBase64, ip: '203.0.113.54' }).error,
  'Akun lembaga belum diverifikasi. Tunggu persetujuan atasan atau hubungi PB PII.');
byId['pk-poltek'].status = 'verified';
let unggahLolos = 0;
for (let i = 0; i < gas.RATE_RULES['org-upload'].limit + 2; i += 1) {
  if (request({ action: 'orgUploadImage', token: 'ses-pd', name: `banjir-${i}`, data: jpegBase64, ip: '203.0.113.55' }).ok) unggahLolos += 1;
}
check('banjir unggah dibatasi laju per lembaga', unggahLolos, gas.RATE_RULES['org-upload'].limit);

// --------------------------------------------------------- peta kaderisasi

/* Kegiatan kaderisasi membawa rentang tanggal, titik di peta, dan jenjang
   latihan. Hanya pengurus yang menulisnya; kader dan umum hanya membacanya. */
const akhirDiklat = gas.monthShift_(month, 1) + '-15';
const diklat = gas.orgSaveActivity_(
  { id: 'pk-untan', jenjang: 'PK', name: 'PK Universitas Tanjungpura', status: 'verified' },
  {
    title: 'Pendidikan dan Latihan Kadaria', date: future, endDate: akhirDiklat,
    category: 'Kaderisasi', location: 'Hutan Pendidikan UNTAN',
    description: 'Latihan bertingkat bagi kader menjelang jenjang ADVAN.',
    participants: 0, quota: 30, status: 'published',
    latitude: '-0.251234', longitude: '109.4331112', jenjangKaderisasi: 'advan'
  });
const diklatRow = rowsOf('Activities').find((row) => row.id === diklat.id);
check('rentang, titik, dan jenjang kegiatan kaderisasi tersimpan', [
  diklatRow.endDate, diklatRow.latitude, diklatRow.longitude, diklatRow.jenjangKaderisasi
], [akhirDiklat, -0.251234, 109.433111, 'ADVAN']);
check('koordinat disimpan sebagai angka, bukan teks', [
  typeof diklatRow.latitude, typeof diklatRow.longitude
], ['number', 'number']);
check('jenjang dibakukan menurut daftar Settings', diklatRow.jenjangKaderisasi, 'ADVAN');

const umpanPeta = request({ action: 'public' }).data.events.find((event) => event.id === diklat.id);
check('peta kader membacanya lewat umpan kegiatan biasa', [
  umpanPeta.date, umpanPeta.endDate, umpanPeta.latitude, umpanPeta.longitude, umpanPeta.jenjangKaderisasi
], [future, akhirDiklat, -0.251234, 109.433111, 'ADVAN']);
const umpanLama = request({ action: 'public' }).data.events.find((event) => event.id === linked.id);
check('kegiatan lama tetap tayang tanpa rentang maupun titik', [
  umpanLama.endDate, umpanLama.latitude, umpanLama.longitude, umpanLama.jenjangKaderisasi
], ['', null, null, '']);

const organisasiKegiatan = { id: 'pk-untan', jenjang: 'PK', name: 'PK Universitas Tanjungpura', status: 'verified' };
check('tanggal selesai sebelum tanggal mulai ditolak', captureError(() => gas.orgSaveActivity_(organisasiKegiatan, {
  title: 'Rentang Terbalik', date: future, endDate: gas.monthShift_(month, 1) + '-05', status: 'published'
})), 'Tanggal selesai tidak boleh mendahului tanggal mulai.');
check('tanggal selesai dengan format lain ditolak', captureError(() => gas.orgSaveActivity_(organisasiKegiatan, {
  title: 'Rentang Aneh', date: future, endDate: '15-01-2099', status: 'published'
})), 'Tanggal selesai kegiatan harus format YYYY-MM-DD.');
check('lintang tanpa bujur ditolak', captureError(() => gas.orgSaveActivity_(organisasiKegiatan, {
  title: 'Titik Setengah', date: future, latitude: '-0.25', status: 'published'
})), 'Isi garis lintang dan bujur bersamaan agar titik kegiatan benar.');
check('koordinat di luar bumi ditolak', captureError(() => gas.orgSaveActivity_(organisasiKegiatan, {
  title: 'Titik Mustahil', date: future, latitude: '120', longitude: '200', status: 'published'
})), 'Garis lintang dan bujur kegiatan tidak valid.');
check('jenjang di luar daftar PII ditolak', captureError(() => gas.orgSaveActivity_(organisasiKegiatan, {
  title: 'Jenjang Lama', date: future, jenjangKaderisasi: 'Madya', status: 'published'
})), 'Jenjang kaderisasi kegiatan tidak dikenali.');
check('pengurus yang belum terverifikasi tidak bisa membuat kegiatan', captureError(() => gas.orgSaveActivity_(
  { id: 'pk-poltek', jenjang: 'PK', name: 'PK Poltek Negeri Pontianak', status: 'pending' },
  { title: 'Diklat Tertunda', date: future, status: 'published' }
)), 'Akun lembaga belum diverifikasi. Tunggu persetujuan atasan atau hubungi PB PII.');
check('kader biasa tidak punya aksi untuk mengubah kegiatan',
  request({ action: 'orgSaveActivity', token: 'ses-rozak', activity: { title: 'Diklat Palsu', date: future } }).ok, false);

/* Peserta yang dihitung panitia berasal dari umum. Akun lembaga dan admin
   mengelola kegiatan serta membaca daftar pendaftarnya. */
const pendaftaranUmum = request({
  action: 'publicRegister', formId: 'form-kadaria', name: 'Peserta Umum',
  phone: '081233311100', institution: 'SMAN 3', ip: '203.0.113.90'
});
check('umum tanpa akun tercatat sebagai peserta', pendaftaranUmum.ok, true);
const pendaftaranKader = request({
  action: 'publicRegister', formId: 'form-kadaria', token: 'ses-rozak', name: 'Kader Peserta',
  phone: '081233311101', institution: 'PK UNTAN', ip: '203.0.113.91'
});
check('kader boleh mendaftar sebagai peserta', pendaftaranKader.ok, true);
const PENOLAKAN_PENGURUS = 'Pendaftaran peserta terbuka untuk umum. Akun pengurus hanya mengelola kegiatan dan melihat pendaftarnya.';
check('lembaga tidak bisa mendaftar sebagai peserta di kegiatannya', [
  request({ action: 'publicRegister', formId: 'form-kadaria', token: 'ses-pd', name: 'PD Peserta', ip: '203.0.113.92' }).error,
  request({ action: 'publicRegister', formId: 'form-kadaria', token: 'ses-poltek', name: 'PK Peserta', ip: '203.0.113.93' }).error
], [PENOLAKAN_PENGURUS, PENOLAKAN_PENGURUS]);
check('admin pun tidak terdaftar sebagai peserta',
  request({ action: 'publicRegister', formId: 'form-lk-open', token: 'ses-admin', name: 'Admin Peserta', ip: '203.0.113.94' }).error,
  PENOLAKAN_PENGURUS);
check('penolakan pengurus tidak menambah peserta', rowsOf('Participants').filter((row) => {
  return ['form-kadaria', 'form-lk-open'].indexOf(row.formId) >= 0 && row.name === 'PD Peserta';
}).length, 0);
check('lembaga tetap bisa melihat daftar pendaftarnya', gas.orgParticipants_(
  { id: 'pk-untan', jenjang: 'PK', name: 'PK Universitas Tanjungpura', status: 'verified' }, 'form-kadaria'
).participants.some((row) => row.name === 'Peserta Umum'), true);

// --------------------------------------------- pustaka dan rujukan Tanya PII

const pustakaTamu = request({ action: 'pustakaList' });
check('pustaka terkunci untuk pengunjung', pustakaTamu.ok, false);
check('penolakan pustaka memakai bahasa pengurus',
  /^Pustaka organisasi khusus akun/.test(String(pustakaTamu.error)), true);

const daftarPustaka = request({ action: 'pustakaList', token: 'ses-rozak' });
check('kader menerima daftar berkas pustaka', daftarPustaka.data.docs.length, 3);
check('daftar pustaka melaporkan korpus siap', daftarPustaka.data.tersedia, true);
seed('PustakaBerkas', pustakaFixture.docs.map((doc) => ({ ...doc })));
seed('PustakaPotongan', pustakaFixture.chunks.map((chunk) => ({
  doc: chunk.d,
  halaman: chunk.h[0],
  teks: chunk.t,
  halamanAkhir: chunk.h[1],
  bab: chunk.b || ''
})));
// Satu baris warutan impor lama: hanya tiga kolom pertama yang pernah terisi.
seed('PustakaPotongan', [{ doc: 'ebook-ta-dib-pii', halaman: 200, teks: 'Baris lama tanpa kolom bab dan halaman akhir.' }]);
driveFiles.push({ id: 'fixture-ebook-original', name: "Ebook Ta'dib PII (tanpa password).pdf" });
includePustakaCorpus = false;
const daftarPustakaDariSheet = gas.pustakaDaftar_('kader');
const korpusSheet = gas.pustakaKorpus_();
includePustakaCorpus = true;
check('original PDF links are resolved when the searchable corpus falls back to sheets',
  [daftarPustakaDariSheet.sumber, daftarPustakaDariSheet.docs.find((doc) => doc.id === 'ebook-ta-dib-pii')?.tautan],
  ['sheet', 'https://drive.google.com/file/d/fixture-ebook-original/view']);
check('berkas asli ikut menandai driveId untuk pembaca PDF',
  daftarPustakaDariSheet.docs.find((doc) => doc.id === 'ebook-ta-dib-pii')?.driveId,
  'fixture-ebook-original');
const pdfTanda = request({ action: 'pustakaPdf', token: 'ses-rozak', doc: 'ebook-ta-dib-pii' });
check('sesi kader boleh mengambil penanda berkas asli', [pdfTanda.ok, pdfTanda.data?.driveId], [true, 'fixture-ebook-original']);
check('pustakaPdf tanpa sesi ditolak', request({ action: 'pustakaPdf', doc: 'ebook-ta-dib-pii' }).ok, false);
check('pustakaPdf untuk dokumen tak dikenal ditolak', request({ action: 'pustakaPdf', token: 'ses-rozak', doc: 'tiada-berkas' }).ok, false);
check('korpus sheet mengembalikan rentang halaman', korpusSheet.chunks[0].h, [120, 124]);
check('korpus sheet menyimpan nama bab', korpusSheet.chunks[0].b, 'BAB III ORIENTASI TA’DIB › Ketentuan Mengenai Waktu Turba');
check('baris warutan tetap punya halaman yang masuk akal',
  korpusSheet.chunks.find((chunk) => chunk.t.startsWith('Baris lama')).h, [200, 200]);
check('berkas sheet tersembunyi tidak didaftarkan untuk kader',
  daftarPustakaDariSheet.docs.some((doc) => doc.id === 'pku-rancangan-internal'), false);

const cariLbt = request({ action: 'pustakaCari', token: 'ses-rozak', q: 'apa itu LBT', ip: '198.51.100.80' });
check('sesi kader bisa mencari isi berkas', cariLbt.ok, true);
check('pencarian isi menemukan silabus LBT', cariLbt.data.hasil[0].judul, 'Silabus Leadership Basic Training');
check('hasil pencarian menyebut rentang halaman', Array.isArray(cariLbt.data.hasil[0].h), true);

const daftarAdmin = request({ action: 'pustakaList', token: 'ses-admin' });
check('admin tetap melihat berkas yang disembunyikan', daftarAdmin.data.docs.some((doc) => doc.id === 'pku-rancangan-internal'), true);
check('daftar kader menandai berkas yang tampil untuk umum', daftarPustaka.data.docs.every((doc) => doc.visibel === true), true);
const cariRancangan = request({ action: 'pustakaCari', token: 'ses-rozak', q: 'rancangan prioritas forum tertinggi', ip: '198.51.100.90' });
check('pencarian kader tidak menyentuh berkas tersembunyi',
  cariRancangan.data.hasil.some((hasil) => hasil.d === 'pku-rancangan-internal'), false);
const tanyaRancangan = request({ action: 'chat', token: 'ses-rozak', message: 'Apa isi rancangan prioritas pengurus besar?', ip: '198.51.100.91' });
check('Tanya PII tetap punya jawaban untuk pertanyaan semi-umum', tanyaRancangan.ok, true);
check('Tanya PII tidak mengutip berkas tersembunyi',
  (tanyaRancangan.data.rujukan || []).every((rujukan) => rujukan.judul !== 'PKU PB PII (rancangan)'), true);

/* Impor korpus: kolom bab dan halaman akhir harus benar-benar tertulis. */
properti.PUSAKA_IMPOR_KEY = 'kunci-uji';
check('impor tahap mulai menyimpan metadata berkas', request({
  action: 'pustakaImpor', key: 'kunci-uji', tahap: 'mulai', docs: [
    { id: 'uji-impor', judul: 'Berkas Uji', kategori: 'Uji', halaman: 9, potong: 1,
      berkas: 'uji.pdf', versi: 'Edisi 2', visibel: false }
  ]
}).data.berkas, 1);
check('impor tahap potongan menerima kutipan', request({
  action: 'pustakaImpor', key: 'kunci-uji', tahap: 'potongan', potongan: [
    { d: 'uji-impor', h: [7, 9], b: 'BAB I UJI', t: 'Kalimat uji untuk memeriksa rentang halaman dan bab ikut tersimpan.' }
  ]
}).data.diterima, 1);
const barisPotong = rowsOf('PustakaPotongan').find((row) => row.doc === 'uji-impor');
check('rentang halaman tertulis sebagai dua kolom', [barisPotong.halaman, barisPotong.halamanAkhir], [7, 9]);
check('bab tertulis bersama potongan', barisPotong.bab, 'BAB I UJI');
check('visibilitas tertulis di lembar berkas', rowsOf('PustakaBerkas').find((row) => row.id === 'uji-impor').visibel, 'false');
const imporSelesai = request({ action: 'pustakaImpor', key: 'kunci-uji', tahap: 'selesai', dibuat: '2026-11-04T00:00:00.000Z' });
check('tahap selesai melaporkan isi korpus', [imporSelesai.data.berkas, imporSelesai.data.potong], [1, 1]);
check('kunci impor hangus sesudah tahap selesai', properti.PUSAKA_IMPOR_KEY, undefined);
check('impor kedua tanpa kunci ditolak', request({ action: 'pustakaImpor', key: 'kunci-uji', tahap: 'mulai', docs: [] }).ok, false);

const cariTurba = request({ action: 'pustakaCari', token: 'ses-rozak', q: 'aturan waktu turba', ip: '198.51.100.81' });
check('pencarian menemukan kutipan turba di Ta’dim', /turba/i.test(cariTurba.data.hasil[0].cuplikan), true);
check('kandidat pencarian tidak melebihi batas', cariTurba.data.hasil.length <= 12, true);

const baca = request({ action: 'pustakaBaca', token: 'ses-rozak', doc: 'ebook-ta-dib-pii', ip: '198.51.100.82' });
check('isi berkas pustaka bisa dibaca kader', baca.data.doc.judul, "Ebook Ta'dib PII");
check('potongan bawa nomor halaman', baca.data.potong[0].h[0], 120);
check('berkas di luar korpus ditolak', request({ action: 'pustakaBaca', token: 'ses-rozak', doc: 'luar-biasa', ip: '198.51.100.83' }).ok, false);
check('status pustaka khusus admin', request({ action: 'pustakaStatus', token: 'ses-rozak' }).ok, false);
check('aksi pustaka tidak dikenal tetap tertahan', request({ action: 'pustakaBukan' }).code === 'aksi', false);

/* Pusat pengetahuan Pustaka di dasbor admin: keadaan indeks per berkas. */
const pusat = request({ action: 'pustakaAdminList', token: 'ses-admin' });
check('pusat pengetahuan hanya untuk admin', request({ action: 'pustakaAdminList', token: 'ses-rozak' }).ok, false);
check('pusat pengetahuan melaporkan sumber indeks', [pusat.data.sumber, pusat.data.berkas, pusat.data.potong], ['drive', 4, 5]);
check('tiap berkas membawa keadaan indeksnya', pusat.data.docs.every((doc) => ['siap', 'sebagian', 'kosong'].includes(doc.indeks)), true);
check('pusat pengetahuan tetap menampilkan berkas tersembunyi',
  pusat.data.docs.some((doc) => doc.id === 'pku-rancangan-internal' && doc.visibel === false), true);
check('jumlah berkas tersembunyi dilaporkan', pusat.data.tersembunyi, 1);
check('semua berkas fixture sudah terindeks penuh', pusat.data.tanpaIndeks, 0);
check('kategori dilaporkan beserta jumlah berkasnya',
  pusat.data.kategori.find((item) => item.nama === 'Kaderisasi').jumlah, 1);

const ubahBerkas = request({ action: 'pustakaUbahBerkas', token: 'ses-admin', id: 'uji-impor', kategori: 'Kaderisasi', visibel: true });
check('admin mengubah kategori dan visibilitas berkas', [ubahBerkas.data.kategori, ubahBerkas.data.visibel], ['Kaderisasi', true]);
check('perubahan tertulis ke lembar berkas', (() => {
  const baris = rowsOf('PustakaBerkas').find((row) => row.id === 'uji-impor');
  return [baris.kategori, baris.visibel];
})(), ['Kaderisasi', 'true']);
check('mengubah berkas butuh sesi admin', request({ action: 'pustakaUbahBerkas', token: 'ses-rozak', id: 'uji-impor', visibel: false }).ok, false);
check('kategori kosong ditolak', request({ action: 'pustakaUbahBerkas', token: 'ses-admin', id: 'uji-impor', kategori: '   ' }).ok, false);
check('berkas tanpa baris indeks tidak bisa diubah',
  /belum tercatat/.test(request({ action: 'pustakaUbahBerkas', token: 'ses-admin', id: 'pku-rancangan-internal', kategori: 'X' }).error), true);
check('perubahan tanpa isi ditolak', request({ action: 'pustakaUbahBerkas', token: 'ses-admin', id: 'uji-impor' }).ok, false);

const sehatPustaka = request({ action: 'health' }).data;
check('health melaporkan korpus pustaka', sehatPustaka.pustaka, { tersedia: true, sumber: 'drive', berkas: 4, potong: 5 });

const tanyaKader = request({ action: 'chat', token: 'ses-rozak', message: 'Bagaimana aturan waktu turba dalam kaderisasi?', ip: '198.51.100.85' });
const promptKader = http.calls.filter((call) => String(call.url).includes('pollinations')).at(-1);
const sistemKader = JSON.parse(promptKader.options.payload).messages[0].content;
check('jawaban Tanya PII ikut mengirim kutipan berkas', /Waktu turba tidak dibatasi/.test(sistemKader), true);
check('kutipan menyebut nama berkas, bab, dan rentang halaman',
  /Ebook Ta'dib PII \(BAB III ORIENTASI TA’DIB › Ketentuan Mengenai Waktu Turba, hal\. 120-124\)/.test(sistemKader), true);
check('prompt membatasi fakta pada kutipan Pustaka', /SATU-SATUNYA SUMBER FAKTA/.test(sistemKader), true);
check('jawaban AI membawa daftar rujukan', tanyaKader.data.rujukan[0].judul, "Ebook Ta'dib PII");
check('rujukan dibawa sebagai berkas, bab, dan halaman yang bisa dibuka',
  [tanyaKader.data.rujukan[0].berkas, tanyaKader.data.rujukan[0].bab, tanyaKader.data.rujukan[0].halaman],
  ['ebook-ta-dib-pii', 'BAB III ORIENTASI TA’DIB › Ketentuan Mengenai Waktu Turba', [120, 124]]);
check('rujukan tidak ikut mengirim teks mentah', tanyaKader.data.rujukan[0].isi, undefined);

const panggilanAITamuSebelum = http.calls.filter((call) => String(call.url).includes('pollinations')).length;
const tanyaTamu = request({ action: 'chat', message: 'Apa itu turba?', ip: '198.51.100.86' });
check('tamu tanpa akses Pustaka tidak menerima jawaban AI', tanyaTamu.ok, false);
check('model tidak dipanggil tanpa akses Pustaka',
  http.calls.filter((call) => String(call.url).includes('pollinations')).length, panggilanAITamuSebelum);

const korpus = gas.pustakaKorpus_();
check('pencarian kata yang tidak ada menghasilkan kosong', gas.pustakaCocok_(korpus, 'zirkoniumpalsu', 8).length, 0);
check('rujukan AI untuk tamu ditolak',
  /memiliki akses Pustaka/.test(captureError(() => gas.pustakaRujukanAI_('turba', 'tamu'))), true);
check('rujukan AI tanpa kecocokan memadai ditolak',
  /belum ditemukan kutipan/i.test(captureError(() => gas.pustakaRujukanAI_('zirkonium palsu', 'kader'))), true);
check('bentuk sitasi prompt', gas.pustakaPromptBagian_([]), '');

const konteksAI = request({ action: 'pustakaKonteks', token: 'ses-rozak', q: 'aturan waktu turba', ip: '198.51.100.87' });
check('gerbang AI minta potongan penuh ke Apps Script', /Waktu turba tidak dibatasi/.test(String(konteksAI.data.hasil[0].isi)), true);
check('bahan rujukan tidak melebihi batas jendela', konteksAI.data.hasil.every((item) => String(item.isi).length <= 1800), true);
check('konteks tanpa kecocokan substansial tetap kosong',
  request({ action: 'pustakaKonteks', token: 'ses-rozak', q: 'apa itu', ip: '198.51.100.88' }).data.hasil.length, 0);

/* Jendela konteks: potongan yang bersambungan halaman ikut menjadi bahan model. */
const korpusJendela = {
  tersedia: true,
  docs: [{ id: 'uji-jendela', judul: 'Uji Jendela', kategori: 'Kelembagaan' }],
  chunks: [
    { d: 'uji-jendela', h: [10, 10], b: 'BAB I', t: 'Pendaftaran ditutup setelah formulir dibubuhi tanda tangan komisariat.' },
    { d: 'uji-jendela', h: [11, 11], b: 'BAB I', t: 'Anggota baru yang lulus seleksi diangkat menjadi kader resmi organisasi.' },
    { d: 'uji-jendela', h: [40, 40], b: 'BAB III', t: 'Muktamar memilih pimpinan pusat untuk masa bakti berikutnya.' }
  ]
};
const jendela = gas.pustakaKonteksCocok_(korpusJendela, 'anggota baru lulus seleksi kader');
check('satu bahan rujukan untuk pertanyaan yang spesifik', jendela.length, 1);
check('jendela menarik kalimat pada halaman sebelumnya',
  /Pendaftaran ditutup/.test(String(jendela[0].isi)), true);
check('jendela berhenti saat nomor halaman tidak bersambungan',
  /Muktamar/i.test(String(jendela[0].isi)), false);
check('rentang halaman rujukan mengikuti bahan yang dikirim', jendela[0].h, [10, 11]);
check('penanda internal potongan tidak ikut keluar',
  [jendela[0].indeks === undefined, jendela[0].kataCocok === undefined], [true, true]);

/* Penyaringan relatif: yang tersisa selalu dekat dengan skor terbaik. */
const korpusRendah = {
  tersedia: true,
  docs: [{ id: 'uji-rendah', judul: 'Uji Rendah', kategori: 'Kaderisasi' }],
  chunks: [1, 2, 3, 4, 5, 6].map((nomor) => ({
    d: 'uji-rendah', h: [nomor, nomor], b: 'BAB I',
    t: `Kaderisasi madya ${nomor} diselenggarakan wilayah daerah komisariat dengan persiapan matang dan laporan tertulis.`
  }))
};
const rendah = gas.pustakaKonteksCocok_(korpusRendah, 'kaderisasi madya wilayah');
check('rujukan tetap diberikan walau kata kueri umum di seluruh korpus', rendah.length > 0, true);
check('yang tersisa tetap dekat dengan skor terbaik',
  rendah.every((item) => item.skor >= rendah[0].skor * 0.35), true);
check('potongan yang hanya memuat satu kata pertanyaan disaring keluar',
  gas.pustakaKonteksCocok_({
    tersedia: true,
    docs: [{ id: 'uji-cakupan', judul: 'Uji Cakupan', kategori: 'Kaderisasi' }],
    chunks: [
      { d: 'uji-cakupan', h: [1, 1], b: 'BAB I', t: 'Zirkonium madya.' },
      { d: 'uji-cakupan', h: [2, 2], b: 'BAB I', t: 'Kaderisasi madya wilayah dan pelantikannya.' }
    ]
  }, 'kaderisasi madya wilayah').length, 1);
check('satu berkas tidak menguasai seluruh rujukan', (() => {
  const banyak = gas.pustakaKonteksCocok_(korpus, 'turba kaderisasi madya');
  const perBerkas = {};
  banyak.forEach((item) => { perBerkas[item.d] = (perBerkas[item.d] || 0) + 1; });
  return Object.keys(perBerkas).every((id) => perBerkas[id] <= 2);
})(), true);
check('permintaan konteks dibatasi lajunya per jaringan', (() => {
  const ip = '198.51.100.188';
  for (let i = 0; i < 30; i++) request({ action: 'pustakaKonteks', token: 'ses-rozak', q: 'aturan waktu turba', ip });
  return request({ action: 'pustakaKonteks', token: 'ses-rozak', q: 'aturan waktu turba', ip }).ok;
})(), false);

// Foto: URL Drive bentuk lama 404, jadi semua jalur penyimpanan menormalkannya.
check('URL foto lama dinormalkan ke CDN unduhan',
  gas.driveImageUrl_('https://lh3.googleusercontent.com/d/1rdQWZM8ZqDR0dmBJumxTJj8cSvucrp9t=w1600'),
  'https://drive.usercontent.google.com/download?id=1rdQWZM8ZqDR0dmBJumxTJj8cSvucrp9t&export=view&authuser=0');
check('URL foto yang sudah benar tidak diubah',
  gas.driveImageUrl_('https://drive.usercontent.google.com/download?id=1rdQWZM8ZqDR0dmBJumxTJj8cSvucrp9t&export=view&authuser=0'),
  'https://drive.usercontent.google.com/download?id=1rdQWZM8ZqDR0dmBJumxTJj8cSvucrp9t&export=view&authuser=0');
check('penanda gambar surat tidak ikut diganti',
  gas.driveImageUrl_('pbpii-letter-image:abcDEF-123'), 'pbpii-letter-image:abcDEF-123');
check('gambar di isi artikel dinormalkan saat disimpan',
  /src="https:\/\/drive\.usercontent\.google\.com\/download\?id=ABC123abc-_456&amp;export=view&amp;authuser=0"/
    .test(gas.sanitizeArticleHtml_('<p>Isi</p><img src="https://lh3.googleusercontent.com/d/ABC123abc-_456=w1600" alt="Foto">')), true);
check('tabel dari editor bertahan saat disimpan',
  gas.sanitizeArticleHtml_('<table><thead><tr><th colspan="2">Keterangan</th></tr></thead><tbody>'
    + '<tr><td rowspan="2">A</td><td>B</td></tr></tbody></table>'),
  '<table><thead><tr><th colspan="2">Keterangan</th></tr></thead><tbody>'
    + '<tr><td rowspan="2">A</td><td>B</td></tr></tbody></table>');
check('rentang tabel yang tidak masuk akal dibuang',
  gas.sanitizeArticleHtml_('<table><tr><td colspan="99" onclick="alert(1)">A</td></tr></table>'),
  '<table><tr><td>A</td></tr></table>');
check('skrip di dalam sel tabel dibuang',
  gas.sanitizeArticleHtml_('<table><tr><td><script>alert(1)<\/script>Isi</td></tr></table>'),
  '<table><tr><td>Isi</td></tr></table>');
check('sel kosong tidak menjadi teks entities',
  gas.sanitizeArticleHtml_('<table><tr><td>&nbsp;</td></tr></table>'),
  '<table><tr><td>&nbsp;</td></tr></table>');

// Berkas lama yang isinya teks angka byte harus bisa dipulihkan tanpa ganti ID.
check('teks angka byte dikenali sebagai JPEG', gas.bytesDariTeksAngka_('-1,-40,-1,-32,0,16').mime, 'image/jpeg');
check('teks angka byte dipulihkan menjadi bytes aslinya',
  gas.bytesDariTeksAngka_('-1,-40,-1,-32,0,16').bytes.slice(0, 4).join(','), '255,216,255,224');
check('teks bukan gambar tidak pernah ditimpa', gas.bytesDariTeksAngka_('{"versi":1,"docs":[]}'), null);
check('angka di luar rentang byte ditolak', gas.bytesDariTeksAngka_('1,-40,999,0,1,2'), null);

driveFiles.push({
  id: 'fixture-foto-rusak',
  name: 'sambutan-ketum.jpg',
  bytes: Array.from(Buffer.from('-1,-40,-1,-32,0,16', 'utf8')),
  mime: 'image/jpeg',
  description: '',
  sharing: null
});
const logAsli = console.log;
console.log = () => {};
const hasilPerbaikan = gas.perbaikiFotoDrive();
console.log = logAsli;
const berkasRusak = driveFiles.find((file) => file.id === 'fixture-foto-rusak');
check('foto lama ditulis ulang sebagai gambar asli',
  berkasRusak.bytes.slice(0, 4).join(','), '255,216,255,224');
check('perbaikan melaporkan berkas yang dipulihkan',
  hasilPerbaikan.berkas.some((item) => item.id === 'fixture-foto-rusak'), true);
check('berkas yang sudah gambar tidak dihitung sebagai perbaikan',
  hasilPerbaikan.diperbaiki, 1);

// ------------------------------------------------------------- umpan sosial

check('setup mengenal keempat sheet umpan',
  ['Posts', 'PostMedia', 'Follows', 'Bookmarks'].every((name) => gas.SHEET_SCHEMA.some((entry) => entry[0] === name)),
  true);
/**
 * Penjaga drift: kolom baru di backend wajib ikut ditulis di tabel HEADERS di
 * atas, kalau tidak semua ujian pada sheet itu diam-diam membaca kolom kosong.
 */
check('skema harness sama dengan backend untuk semua sheet',
  gas.SHEET_SCHEMA
    .filter((entry) => JSON.stringify(HEADERS[entry[0]] || null) !== JSON.stringify(entry[1]))
    .map((entry) => entry[0]),
  []);
check('tab umpan sesuai UI', gas.FEED_TAB, ['untuk-anda', 'mengikuti', 'terbaru', 'acara']);
check('jenis postingan umpan', gas.FEED_JENIS, ['teks', 'foto', 'video', 'pengumuman', 'acara', 'berbagi']);

/** Hanya berkas Drive sendiri yang boleh menempel pada postingan. */
check('tautan Drive diterima sebagai media',
  gas.feedTautanMedia_('https://drive.usercontent.google.com/download?id=abcdefghij123456&export=view&authuser=0')
    .split('?')[0],
  'https://drive.usercontent.google.com/download');
check('tautan situs lain ditolak sebagai media', gas.feedTautanMedia_('https://example.com/foto.jpg'), '');
check('video mp4 dikenali dari tanda tangan byte',
  gas.videoKind_([0, 0, 0, 32].concat(Array.from(Buffer.from('ftypmp42', 'ascii')))), 'video/mp4');
check('video webm dikenali dari tanda tangan byte',
  gas.videoKind_([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0x00, 0x00, 0x00]), 'video/webm');
check('bukan video tidak diberi mime', gas.videoKind_([1, 2, 3, 4, 5, 6, 7, 8]), '');
check('nomor kontak tidak boleh masuk postingan',
  captureError(() => gas.feedCekIsi_('sabar ya bro, WA saya 081234567890')),
  'Postingan tidak boleh memuat tautan, email, atau nomor kontak.');

/** Peringkat "Untuk Anda": waktu-paruh 72 jam dan kenaikan untuk akun yang diikuti. */
const jamSkor = Date.now();
const kartuSkor = { author: { id: 'kader-x' }, likes: 4, commentCount: 2, reposts: 0, createdAt: new Date(jamSkor).toISOString() };
const kartuBasah = { ...kartuSkor, createdAt: new Date(jamSkor - 72 * 3600 * 1000).toISOString() };
/** Dua panggilan Date.now() tidak pernah berselang persis nol, jadi dibulatkan. */
check('sehari dua kali umur, skor separuh',
  Math.round(gas.feedSkor_(kartuSkor, {}) / gas.feedSkor_(kartuBasah, {}) * 1000) / 1000, 2);
check('kader yang diikuti dinaikkan 1,6 kali',
  Math.round(gas.feedSkor_(kartuSkor, { 'kader-x': true }) / gas.feedSkor_(kartuSkor, {}) * 1000) / 1000, 1.6);

const IP_ROZAK = '203.0.113.140';
const IP_KUOTA = '203.0.113.141';
const IP_PANJANG = '203.0.113.142';

const umpanTamu = request({ action: 'feedList', ip: IP_ROZAK });
check('umpan dapat dibaca tanpa login', umpanTamu.ok, true);
check('tab bawaan umpan', umpanTamu.data.tab, 'untuk-anda');
check('tamu tidak diberi hak menulis', umpanTamu.data.kemampuan.menulis, false);
check('tamu tidak diberi hak mengunggah', umpanTamu.data.kemampuan.unggah, false);
check('tamu tidak diberi hak berkomentar', umpanTamu.data.kemampuan.komentar, false);
check('tab mengikuti dilayani sebagai daftar terbaru untuk tamu',
  request({ action: 'feedList', tab: 'mengikuti', ip: IP_ROZAK }).data.tab, 'terbaru');
check('tamu tidak dapat memposting',
  request({ action: 'feedPost', token: '', jenis: 'teks', isi: 'Coba tanpa akun', ip: IP_ROZAK }).error,
  'Masuk dulu dengan akun Google kader untuk melanjutkan.');
check('sukanya kader tidak dapat ditulis tanpa akun',
  request({ action: 'feedLike', token: '', id: 'apapun', ip: IP_ROZAK }).code, '');

const sukaAcaraSebelum = request({ action: 'eventThread', eventId: 'act-kadaria', ip: IP_ROZAK }).data.likes;

const posRozak = request({ action: 'feedPost', token: 'ses-rozak', jenis: 'teks', isi: 'Kajian rutin Kamis pagi di sekretariat.', ip: IP_ROZAK });
check('kader dapat memposting teks', posRozak.ok, true);
check('postingan baru langsung milik penulisnya', posRozak.data.post.author.mine, true);
check('kartu menyebut penulisnya kader, jadi UI boleh menawarkan ikuti', posRozak.data.post.author.kind, 'kader');
check('postingan baru belum punya interaksi', [posRozak.data.post.likes, posRozak.data.post.commentCount, posRozak.data.post.reposts], [0, 0, 0]);
const ID_ROZAK = posRozak.data.post.id;

check('postingan berisi tautan ditolak',
  request({ action: 'feedPost', token: 'ses-rozak', jenis: 'teks', isi: 'lihat https://contoh.id/promo ya', ip: IP_ROZAK }).error,
  'Postingan tidak boleh memuat tautan, email, atau nomor kontak.');
check('jenis postingan tak dikenal ditolak',
  request({ action: 'feedPost', token: 'ses-rozak', jenis: 'meme', isi: 'gambar lucu', ip: IP_ROZAK }).error,
  'Jenis postingan tidak dikenal.');
check('video tanpa berkas ditolak sebelum disimpan',
  request({ action: 'feedPost', token: 'ses-rozak', jenis: 'video', isi: 'doktrin', ip: IP_ROZAK }).error,
  'Video belum berhasil diunggah.');
check('postingan berbagi memakai tombol bagikan',
  request({ action: 'feedPost', token: 'ses-rozak', jenis: 'berbagi', isi: 'teruskan', ip: IP_ROZAK }).error,
  'Pakai tombol bagikan untuk membagikan postingan.');
const barisSetelahDitolak = rowsOf('Posts').length;
check('postingan yang ditolak tidak pernah masuk sheet', barisSetelahDitolak, 1);

const unggahFoto = request({ action: 'feedUpload', token: 'ses-kuota', name: 'dokumentasi-kajian', data: 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]).toString('base64'), ip: IP_KUOTA });
check('kader dapat mengunggah fotonya sendiri', unggahFoto.ok, true);
check('hasil unggahan berupa tautan Drive', unggahFoto.data.url.split('?')[0], 'https://drive.usercontent.google.com/download');
check('berkas unggahan dibagikan sebagai tautan lihat',
  driveFiles[driveFiles.length - 1].sharing, { access: 'ANYONE_WITH_LINK', permission: 'VIEW' });
check('unggah berkas non-media ditolak',
  request({ action: 'feedUpload', token: 'ses-kuota', data: Buffer.from('bukan gambar sama sekali', 'utf8').toString('base64'), ip: IP_KUOTA }).error,
  'Gunakan foto JPEG, PNG, WebP atau video MP4, WebM.');
check('unggah media butuh akun', request({ action: 'feedUpload', token: '', data: 'Zm9v', ip: IP_KUOTA }).ok, false);

const posFoto = request({
  action: 'feedPost', token: 'ses-kuota', jenis: 'foto', isi: 'Dokumentasi kajian Kamis.',
  media: [{ url: unggahFoto.data.url, mime: 'image/jpeg' }, { url: 'https://example.com/lain.jpg', mime: 'image/jpeg' }],
  ip: IP_KUOTA
});
check('postingan foto tersimpan dengan media Drive', posFoto.ok && posFoto.data.post.media.length, 1);
check('media dari situs lain dibuang, bukan disalin', posFoto.data.post.media[0].url.split('?')[0], 'https://drive.usercontent.google.com/download');
check('foto tanpa media yang sah ditolak',
  request({ action: 'feedPost', token: 'ses-kuota', jenis: 'foto', isi: 'fotonya mana', media: [{ url: 'https://example.com/a.jpg', mime: 'image/jpeg' }], ip: IP_KUOTA }).error,
  'Foto belum berhasil diunggah.');
check('teks saja tidak boleh membawa berkas',
  request({ action: 'feedPost', token: 'ses-kuota', jenis: 'teks', isi: 'cuma teks', media: [{ url: unggahFoto.data.url, mime: 'image/jpeg' }], ip: IP_KUOTA }).error,
  'Hanya postingan foto atau video yang boleh membawa berkas.');

const posAcara = request({ action: 'feedPost', token: 'ses-kuota', jenis: 'acara', eventId: 'act-kadaria', isi: 'Ajak kawan ke kajian ini.', ip: IP_KUOTA });
check('postingan acara membangun kartu dari data asli', posAcara.data.post.acara.title, 'Kajian Dasar Rohis');
const posAcaraGagal = request({ action: 'feedPost', token: 'ses-kuota', jenis: 'acara', eventId: 'act-draft', ip: IP_KUOTA });
check('acara draf tidak dapat dibagikan ke umpan', posAcaraGagal.error, 'Acara tidak ditemukan atau belum diterbitkan.');
const ID_KUOTA = posAcara.data.post.id;

check('sukanya kader dan suka acara memakai kolom terpisah',
  request({ action: 'eventThread', eventId: 'act-kadaria', ip: IP_ROZAK }).data.likes, sukaAcaraSebelum);

const suka1 = request({ action: 'feedLike', token: 'ses-rozak', id: ID_KUOTA, ip: IP_ROZAK });
check('tombol suka menyalakan hitungan', [suka1.data.liked, suka1.data.likes], [true, 1]);
const suka2 = request({ action: 'feedLike', token: 'ses-rozak', id: ID_KUOTA, ip: IP_ROZAK });
check('suka sekali lagi membatalkan', [suka2.data.liked, suka2.data.likes], [false, 0]);
check('suka pada postingan tidak menggeser suka acara',
  request({ action: 'eventThread', eventId: 'act-kadaria', ip: IP_ROZAK }).data.likes, sukaAcaraSebelum);
request({ action: 'feedLike', token: 'ses-panjang', id: ID_KUOTA, ip: IP_PANJANG });
check('suka dua kader dihitung dua',
  request({ action: 'feedThread', id: ID_KUOTA, ip: IP_ROZAK }).data.likes, 1);
check('suka postingan yang dihapus tidak pernah ada',
  request({ action: 'feedLike', token: 'ses-rozak', id: 'tidak-ada', ip: IP_ROZAK }).error, 'Postingan tidak ditemukan.');

const balas1 = request({ action: 'feedComment', token: 'ses-kuota', id: ID_ROZAK, text: 'Insyaallah hadir, Ka.', ip: IP_KUOTA });
check('kader dapat membalas postingan', balas1.ok, true);
check('balasan pertama tidak punya induk', balas1.data.balasan.parentId, '');
const balas2 = request({ action: 'feedComment', token: 'ses-rozak', id: ID_ROZAK, text: 'Terima kasih atas kehadirannya.', parentId: balas1.data.balasan.id, ip: IP_ROZAK });
check('balasan ke balasan menempel tepat pada komentar yang dibalas', balas2.data.balasan.parentId, balas1.data.balasan.id);
const balas3 = request({ action: 'feedComment', token: 'ses-panjang', id: ID_ROZAK, text: 'Berarti juga untuk kami.', parentId: balas2.data.balasan.id, ip: IP_PANJANG });
check('balasan bersarang mempertahankan induk langsung', balas3.data.balasan.parentId, balas2.data.balasan.id);
check('induk balasan dari postingan lain ditolak',
  request({ action: 'feedComment', token: 'ses-panjang', id: ID_KUOTA, text: 'Salah tempat, Ka.', parentId: balas1.data.balasan.id, ip: IP_PANJANG }).error,
  'Komentar yang dibalas tidak ditemukan.');
check('balasan berisi tautan ditolak',
  request({ action: 'feedComment', token: 'ses-panjang', id: ID_ROZAK, text: '.promo https://x.id', ip: IP_PANJANG }).error,
  'Postingan tidak boleh memuat tautan, email, atau nomor kontak.');
check('balasan terlalu pendek ditolak',
  request({ action: 'feedComment', token: 'ses-panjang', id: ID_ROZAK, text: 'ok', ip: IP_PANJANG }).error,
  'Tulis balasan yang lebih jelas.');
check('balasan pada postingan tak dikenal ditolak',
  request({ action: 'feedComment', token: 'ses-kuota', id: 'tidak-ada', text: 'halo kawan', ip: IP_KUOTA }).error,
  'Postingan tidak ditemukan.');
const utasUmpan = request({ action: 'feedThread', id: ID_ROZAK, token: 'ses-rozak', ip: IP_ROZAK });
check('utas memuat seluruh balasan', utasUmpan.data.balasan.length, 3);
check('balasan milik sendiri ditandai', utasUmpan.data.balasan.filter((item) => item.mine).length, 1);
const petaUtas = new Map(utasUmpan.data.balasan.map((item) => [item.id, item.parentId]));
check('utas menyimpan rantai induk yang benar',
  [petaUtas.get(balas2.data.balasan.id), petaUtas.get(balas3.data.balasan.id)],
  [balas1.data.balasan.id, balas2.data.balasan.id]);
check('jumlah balasan pada kartu sesuai utas',
  request({ action: 'feedList', tab: 'terbaru', token: 'ses-rozak', ip: IP_ROZAK }).data.items
    .find((card) => card.id === ID_ROZAK).commentCount, 3);

const bagikan1 = request({ action: 'feedRepost', token: 'ses-rozak', id: ID_KUOTA, ip: IP_ROZAK });
check('postingan kader lain dapat dibagikan', [bagikan1.data.dibagikan, bagikan1.data.reposts], [true, 1]);
const kartuBagikan = request({ action: 'feedList', tab: 'terbaru', token: 'ses-rozak', ip: IP_ROZAK }).data.items
  .find((card) => card.asal && card.asal.id === ID_KUOTA);
check('kartu berbagi menunjuk postingan asal, bukan menyalin isinya',
  Boolean(kartuBagikan)
    && kartuBagikan.jenis === 'berbagi'
    && kartuBagikan.isi === ''
    && kartuBagikan.asal.id === ID_KUOTA
    && kartuBagikan.asal.jenis === 'acara',
  true);
const bagikanLagi = request({ action: 'feedRepost', token: 'ses-rozak', id: ID_KUOTA, ip: IP_ROZAK });
check('menekan bagikan sekali lagi membatalkannya', [bagikanLagi.data.dibagikan, bagikanLagi.data.reposts], [false, 0]);
check('postingan sendiri tidak dibagikan',
  request({ action: 'feedRepost', token: 'ses-kuota', id: ID_KUOTA, ip: IP_KUOTA }).error,
  'Postingan sendiri tidak perlu dibagikan.');
const bagikanAsal = request({ action: 'feedRepost', token: 'ses-kuota', id: ID_ROZAK, ip: IP_KUOTA });
const kartuTurunan = request({ action: 'feedList', tab: 'terbaru', token: 'ses-rozak', ip: IP_ROZAK }).data.items
  .find((card) => card.asal && card.asal.id === ID_ROZAK);
check('hasil bagikan tidak dapat dibagikan lagi',
  request({ action: 'feedRepost', token: 'ses-rozak', id: kartuTurunan.id, ip: IP_ROZAK }).error,
  'Postingan yang dibagikan tidak bisa dibagikan lagi.');

const simpan1 = request({ action: 'feedBookmark', token: 'ses-rozak', id: ID_KUOTA, ip: IP_ROZAK });
check('penanda baca tersimpan per kader', simpan1.data.bookmarked, true);
check('kartu umpan melaporkan penanda baca milik aktor',
  request({ action: 'feedList', tab: 'terbaru', token: 'ses-rozak', ip: IP_ROZAK }).data.items
    .find((card) => card.id === ID_KUOTA).bookmarked, true);
check('penanda kader lain tidak ikut terlihat',
  request({ action: 'feedList', tab: 'terbaru', token: 'ses-panjang', ip: IP_PANJANG }).data.items
    .find((card) => card.id === ID_KUOTA).bookmarked, false);
check('penanda baca toggel',
  request({ action: 'feedBookmark', token: 'ses-rozak', id: ID_KUOTA, ip: IP_ROZAK }).data.bookmarked, false);

const ikut = request({ action: 'feedFollow', token: 'ses-rozak', kaderId: 'kader-kuota', ip: IP_ROZAK });
check('kader dapat mengikuti kader lain', [ikut.data.mengikuti, ikut.data.pengikut], [true, 1]);
check('tab mengikuti memuat postingan akun yang diikuti dan diri sendiri',
  request({ action: 'feedList', tab: 'mengikuti', token: 'ses-rozak', ip: IP_ROZAK }).data.items
    .every((card) => ['kader-kuota', 'kader-rozak'].includes(card.author.id)), true);
check('mengikuti diri sendiri ditolak',
  request({ action: 'feedFollow', token: 'ses-rozak', kaderId: 'kader-rozak', ip: IP_ROZAK }).error,
  'Tidak bisa mengikuti akun sendiri.');
check('akun yang tidak ada tidak dapat diikuti',
  request({ action: 'feedFollow', token: 'ses-rozak', kaderId: 'kader-asing', ip: IP_ROZAK }).error,
  'Akun yang diikuti tidak dikenal.');
check('membatalkan mengikuti mengurangi pengikut',
  request({ action: 'feedFollow', token: 'ses-rozak', kaderId: 'kader-kuota', ip: IP_ROZAK }).data.pengikut, 0);

const ubahMilikLain = request({ action: 'feedEdit', token: 'ses-kuota', id: ID_ROZAK, isi: 'Diubah kader lain', ip: IP_KUOTA });
check('kader lain tidak dapat mengubah postingan', ubahMilikLain.error, 'Hanya penulisnya yang dapat mengubah postingan ini.');
check('isi postingan tetap seperti semula',
  rowsOf('Posts').find((row) => row.id === ID_ROZAK).isi, 'Kajian rutin Kamis pagi di sekretariat.');
const ubahSah = request({ action: 'feedEdit', token: 'ses-rozak', id: ID_ROZAK, isi: 'Kajian rutin Kamis pagi, pindah ke aula.', ip: IP_ROZAK });
check('penulis dapat mengubah postingannya', ubahSah.data.post.isi, 'Kajian rutin Kamis pagi, pindah ke aula.');
check('perubahan mencatat waktu', ubahSah.data.post.updatedAt === ubahSah.data.post.createdAt, false);
check('perubahan berisi tautan ditolak',
  request({ action: 'feedEdit', token: 'ses-rozak', id: ID_ROZAK, isi: 'kunjungi wa.me/628123', ip: IP_ROZAK }).error,
  'Postingan tidak boleh memuat tautan, email, atau nomor kontak.');
check('admin boleh menertibkan postingan kader', request({ action: 'feedEdit', token: 'ses-admin', id: ID_ROZAK, isi: 'Rapi versi redaksi.', ip: IP_ROZAK }).ok, true);

const tabAcara = request({ action: 'feedList', tab: 'acara', token: 'ses-rozak', ip: IP_ROZAK });
check('tab acara hanya memuat kegiatan terjadwal',
  tabAcara.data.items.every((card) => card.jenis === 'acara' && /^\d{4}-\d{2}-\d{2}$/.test(card.acara.date)), true);
check('satu kegiatan hanya muncul sekali meski ada yang membagikannya',
  tabAcara.data.items.filter((card) => card.acara.id === 'act-kadaria').length, 1);
check('acara draf tidak masuk tab acara',
  tabAcara.data.items.some((card) => card.acara.id === 'act-draft'), false);
check('kartu kegiatan memakai id bentukan agar tidak tertukar dengan postingan',
  tabAcara.data.items[0].id.indexOf('acara:'), 0);
check('kartu kegiatan bukan milik kader sehingga tidak ada tombol ikuti',
  tabAcara.data.items[0].author.kind, 'acara');

const daftarPaginasi = request({ action: 'feedList', tab: 'terbaru', token: 'ses-rozak', batas: 5, mulai: 0, ip: IP_ROZAK });
check('paginasi membatasi jumlah kartu', [daftarPaginasi.data.items.length, daftarPaginasi.data.sisa],
  [Math.min(5, daftarPaginasi.data.total), Math.max(0, daftarPaginasi.data.total - 5)]);

/* Kabar tidak dibatasi jumlahnya per hari. Yang bekerja hanya pembatas laju supaya
   bot tidak membanjiri layanan, dan itu terasa seperti jeda sebentar, bukan jatah habis. */
const beruntun = [];
for (let i = 0; i < 12; i += 1) {
  beruntun.push(request({
    action: 'feedPost', token: 'ses-panjang', jenis: 'teks',
    isi: `Kabar beruntun nomor ${i + 1} dari komisariat.`, ip: IP_PANJANG
  }));
}
check('dua belas kabar dalam satu hari tersimpan semua', beruntun.every((hasil) => hasil.ok), true);
check('umpan tidak mengirim sisa kuota ke layar',
  Object.prototype.hasOwnProperty.call(
    request({ action: 'feedList', token: 'ses-panjang', ip: IP_PANJANG }).data, 'kuota'),
  false);
check('penyetel batas jumlah postingan harian sudah dihapus',
  ['feedPostDailyLimit', 'feedCommentDailyLimit', 'kaderCommentDailyLimit']
    .every((kunci) => rowsOf('Settings').every((baris) => baris.key !== kunci)),
  true);

const umpanDitutup = (() => {
  aturSetting('feedOpen', 'false');
  const hasil = [
    request({ action: 'feedPost', token: 'ses-rozak', jenis: 'teks', isi: 'masih terbuka', ip: '203.0.113.149' }).error,
    request({ action: 'feedComment', token: 'ses-rozak', id: ID_ROZAK, text: 'masih terbuka', ip: '203.0.113.149' }).error,
    request({ action: 'feedRepost', token: 'ses-rozak', id: ID_KUOTA, ip: '203.0.113.149' }).error
  ];
  const kemampuan = request({ action: 'feedList', token: 'ses-rozak', ip: '203.0.113.149' }).data.kemampuan;
  aturSetting('feedOpen', 'true');
  return { hasil, kemampuan };
})();
check('redaksi dapat menutup umpan dari Settings', umpanDitutup.hasil, [
  'Feed kader sedang ditutup oleh PB PII.',
  'Komentar feed sedang ditutup oleh PB PII.',
  'Feed kader sedang ditutup oleh PB PII.'
]);
check('umpan tertutup menyembunyikan tombol menulis', [umpanDitutup.kemampuan.menulis, umpanDitutup.kemampuan.komentar], [false, false]);

const hapusMilikLain = request({ action: 'feedDelete', token: 'ses-kuota', id: ID_ROZAK, ip: IP_KUOTA });
check('kader lain tidak dapat menghapus postingan', hapusMilikLain.error, 'Hanya penulisnya yang dapat mengubah postingan ini.');
const posSementara = request({
  action: 'feedPost', token: 'ses-kuota', jenis: 'foto', isi: 'Foto sementara sebelum dihapus.',
  media: [{ url: unggahFoto.data.url, mime: 'image/jpeg' }], ip: IP_KUOTA
});
const ID_SEMENTARA = posSementara.data.post.id;
request({ action: 'feedRepost', token: 'ses-rozak', id: ID_SEMENTARA, ip: IP_ROZAK });
request({ action: 'feedBookmark', token: 'ses-rozak', id: ID_SEMENTARA, ip: IP_ROZAK });
request({ action: 'feedLike', token: 'ses-rozak', id: ID_SEMENTARA, ip: IP_ROZAK });
request({ action: 'feedComment', token: 'ses-rozak', id: ID_SEMENTARA, isi: 'Bagus, thanks sudah dibagikan.', ip: IP_ROZAK });
const mediaSebelumHapus = rowsOf('PostMedia').filter((row) => row.postId === ID_SEMENTARA).length;
const berkasFoto = driveFiles.find((file) => unggahFoto.data.url.includes('id=' + file.id + '&'));
const hapus = request({ action: 'feedDelete', token: 'ses-kuota', id: ID_SEMENTARA, ip: IP_KUOTA });
check('penulis dapat menghapus postingannya', hapus.data.terhapus, ID_SEMENTARA);
check('media postingan ikut terhapus', [mediaSebelumHapus, rowsOf('PostMedia').filter((row) => row.postId === ID_SEMENTARA).length], [1, 0]);
check('komentar pada postingan yang dihapus ikut hilang',
  rowsOf('Comments').some((row) => row.eventId === ID_SEMENTARA && row.targetType === 'post'), false);
check('suka pada postingan yang dihapus ikut hilang',
  rowsOf('Reactions').some((row) => row.eventId === ID_SEMENTARA && row.targetType === 'post'), false);
check('tautan lihat foto postingan yang dihapus dicabut', berkasFoto.sharing, { access: 'PRIVATE', permission: 'NONE' });
check('foto postingan yang dihapus masuk tempat sampah Drive', berkasFoto.trashed, true);
check('bagikan atas postingan yang dihapus ikut hilang', rowsOf('Posts').some((row) => row.repostOf === ID_SEMENTARA), false);
check('penanda baca pada postingan yang dihapus ikut hilang', rowsOf('Bookmarks').some((row) => row.postId === ID_SEMENTARA), false);
check('postingan yang dihapus tidak muncul di umpan',
  request({ action: 'feedList', tab: 'terbaru', token: 'ses-kuota', ip: IP_KUOTA }).data.items.some((card) => card.id === ID_SEMENTARA),
  false);
check('id internal umpan tidak pernah keluar ke browser',
  JSON.stringify(request({ action: 'feedList', tab: 'terbaru', token: 'ses-rozak', ip: IP_ROZAK }).data.items)
    .includes('_authorKey'), false);

/* Moderasi Feed: hak diambil dari sesi terverifikasi, bukan dari tombol UI. */
const IP_MOD = '203.0.113.150';
const whoKader = request({ action: 'whoami', token: 'ses-rozak' }).data;
check('kader biasa tidak diberi hak moderasi',
  [whoKader.moderator, whoKader.superadmin, whoKader.adminRole], [false, false, '']);
const whoAdmin = request({ action: 'whoami', token: 'ses-admin-kader' }).data;
check('kader admin@pbpii.or.id menjadi moderator',
  [whoAdmin.moderator, whoAdmin.superadmin, whoAdmin.adminRole], [true, false, 'admin']);
const whoSuper = request({ action: 'whoami', token: 'ses-admin' }).data;
check('sesi admin website menjadi superadmin',
  [whoSuper.moderator, whoSuper.superadmin, whoSuper.adminRole], [true, true, 'superadmin']);

const kemampuanKader = request({ action: 'feedList', token: 'ses-rozak', ip: IP_MOD }).data.kemampuan;
check('kader biasa tidak melihat alat moderasi',
  [kemampuanKader.moderasi, kemampuanKader.superadmin, kemampuanKader.lihatDiturunkan], [false, false, false]);
const kemampuanAdmin = request({ action: 'feedList', token: 'ses-admin-kader', ip: IP_MOD }).data.kemampuan;
check('admin melihat alat moderasi tetapi bukan tombol superadmin',
  [kemampuanAdmin.moderasi, kemampuanAdmin.superadmin, kemampuanAdmin.lihatDiturunkan], [true, false, true]);
const kemampuanSuper = request({ action: 'feedList', token: 'ses-admin', ip: IP_MOD }).data.kemampuan;
check('superadmin melihat seluruh alat moderasi',
  [kemampuanSuper.moderasi, kemampuanSuper.superadmin, kemampuanSuper.lihatDiturunkan], [true, true, true]);
check('hak cerita kader biasa tanpa moderasi',
  [request({ action: 'ceritaList', token: 'ses-rozak', ip: IP_MOD }).data.kemampuan.moderasi,
    request({ action: 'ceritaList', token: 'ses-rozak', ip: IP_MOD }).data.kemampuan.superadmin], [false, false]);
check('hak cerita admin membawa izin moderasi',
  [request({ action: 'ceritaList', token: 'ses-admin-kader', ip: IP_MOD }).data.kemampuan.moderasi,
    request({ action: 'ceritaList', token: 'ses-admin-kader', ip: IP_MOD }).data.kemampuan.superadmin], [true, false]);
check('hak cerita superadmin lengkap',
  [request({ action: 'ceritaList', token: 'ses-admin', ip: IP_MOD }).data.kemampuan.moderasi,
    request({ action: 'ceritaList', token: 'ses-admin', ip: IP_MOD }).data.kemampuan.superadmin], [true, true]);

check('kader tidak dapat menurunkan postingan',
  request({ action: 'feedTakeDown', token: 'ses-rozak', id: ID_ROZAK, alasan: 'coba', ip: IP_MOD }).error,
  'Hanya admin PB PII yang dapat melakukan moderasi.');
check('alasan moderasi wajib diisi',
  request({ action: 'feedTakeDown', token: 'ses-admin-kader', id: ID_ROZAK, ip: IP_MOD }).error,
  'Alasan tindakan moderasi wajib diisi.');

const posModerasi = request({ action: 'feedPost', token: 'ses-rozak', jenis: 'teks', isi: 'Kabar untuk diuji moderasi.', ip: IP_MOD });
check('postingan uji moderasi dibuat', posModerasi.ok, true);
const ID_MODERASI = posModerasi.data.post.id;
check('admin dapat menurunkan postingan kader lain',
  request({ action: 'feedTakeDown', token: 'ses-admin-kader', id: ID_MODERASI, alasan: 'Melanggar ketentuan konten', ip: IP_MOD }).data,
  { id: ID_MODERASI, diturunkan: true });
check('postingan diturunkan hilang dari umpan',
  request({ action: 'feedList', tab: 'terbaru', token: 'ses-rozak', ip: IP_MOD }).data.items.some((card) => card.id === ID_MODERASI), false);
check('admin melihat daftar postingan diturunkan',
  request({ action: 'feedTakenDownList', token: 'ses-admin-kader', ip: IP_MOD }).data.items.some((item) => item.id === ID_MODERASI), true);
check('kader tidak melihat daftar postingan diturunkan',
  request({ action: 'feedTakenDownList', token: 'ses-rozak', ip: IP_MOD }).error,
  'Hanya admin PB PII yang dapat melakukan moderasi.');
check('admin tidak dapat membaca audit log',
  request({ action: 'feedModerasiLog', token: 'ses-admin-kader', ip: IP_MOD }).error,
  'Tindakan ini hanya dapat dilakukan superadmin.');
check('audit log mencatat admin, postingan, alasan, dan waktu', (() => {
  const entri = request({ action: 'feedModerasiLog', token: 'ses-admin', ip: IP_MOD }).data.log
    .find((item) => item.targetId === ID_MODERASI && item.jenis === 'post-takedown');
  return entri && [entri.adminRole, entri.alasan, Boolean(entri.waktu)].join('|');
})(), 'admin|Melanggar ketentuan konten|true');
check('admin tidak dapat memulihkan postingan',
  request({ action: 'feedRestore', token: 'ses-admin-kader', id: ID_MODERASI, ip: IP_MOD }).error,
  'Tindakan ini hanya dapat dilakukan superadmin.');
check('superadmin dapat memulihkan postingan',
  request({ action: 'feedRestore', token: 'ses-admin', id: ID_MODERASI, alasan: 'Diterima setelah tinjauan', ip: IP_MOD }).data,
  { id: ID_MODERASI, dipulihkan: true });
check('postingan pulih muncul lagi di umpan',
  request({ action: 'feedList', tab: 'terbaru', token: 'ses-rozak', ip: IP_MOD }).data.items.some((card) => card.id === ID_MODERASI), true);
check('admin menghapus postingan kader lain secara lunak',
  request({ action: 'feedDelete', token: 'ses-admin-kader', id: ID_MODERASI, alasan: 'Duplikat', ip: IP_MOD }).data,
  { terhapus: ID_MODERASI, diturunkan: true });
check('baris postingan tidak dibuang saat dihapus moderator',
  rowsOf('Posts').some((row) => row.id === ID_MODERASI), true);
check('jejak penghapusan moderator masuk audit',
  rowsOf('Moderasi').some((row) => row.targetId === ID_MODERASI && row.jenis === 'post-hapus'), true);

const komod = request({ action: 'feedComment', token: 'ses-rozak', id: ID_ROZAK, text: 'Komentar untuk dimoderasi.', ip: IP_MOD });
check('komentar uji dibuat', komod.ok, true);
const ID_KOMOD = komod.data.balasan.id;
check('admin menyembunyikan komentar',
  request({ action: 'feedModerateComment', token: 'ses-admin-kader', id: ID_KOMOD, alasan: 'Tidak sopan', ip: IP_MOD }).data,
  { id: ID_KOMOD, disembunyikan: true });
check('komentar tersembunyi tidak muncul di utas',
  request({ action: 'feedThread', id: ID_ROZAK, ip: IP_MOD }).data.balasan.some((item) => item.id === ID_KOMOD), false);
check('admin tidak dapat memulihkan komentar',
  request({ action: 'feedModerateComment', token: 'ses-admin-kader', id: ID_KOMOD, pulihkan: true, alasan: 'Ditinjau ulang', ip: IP_MOD }).error,
  'Hanya superadmin yang dapat memulihkan komentar.');
check('superadmin memulihkan komentar',
  request({ action: 'feedModerateComment', token: 'ses-admin', id: ID_KOMOD, pulihkan: true, alasan: 'Ditinjau ulang', ip: IP_MOD }).data,
  { id: ID_KOMOD, disembunyikan: false });
check('komentar pulih muncul lagi di utas',
  request({ action: 'feedThread', id: ID_ROZAK, ip: IP_MOD }).data.balasan.some((item) => item.id === ID_KOMOD), true);

// Sapuan setup(): baris umpan yang kabarnya sudah hilang tidak boleh menumpuk.
rowsOf('Comments').push({ id: 'komentar-yatim', eventId: ID_SEMENTARA, targetType: 'post', isi: 'komentar tanpa induk' });
rowsOf('Reactions').push({ id: 'suka-yatim', eventId: ID_SEMENTARA, targetType: 'post', actorKey: 'k:kader-rozak' });
rowsOf('Comments').push({ id: 'komentar-kegiatan', eventId: 'act-tak-kenal', targetType: 'event', isi: 'komentar kegiatan' });
gas.bersihkanSisaFeed_();
check('sapuan menghapus komentar umpan tanpa kabar', rowsOf('Comments').some((row) => row.id === 'komentar-yatim'), false);
check('sapuan menghapus suka umpan tanpa kabar', rowsOf('Reactions').some((row) => row.id === 'suka-yatim'), false);
check('sapuan tidak menyentuh komentar kegiatan', rowsOf('Comments').some((row) => row.id === 'komentar-kegiatan'), true);
check('sapuan kedua tidak menghapus apa pun lagi',
  Object.values(gas.bersihkanSisaFeed_()).reduce((jumlah, nilai) => jumlah + nilai, 0), 0);

let kenaLaju = 0;
const batasLajuPos = gas.RATE_RULES['feed-post'].limit;
for (let i = 0; i < batasLajuPos + 1; i += 1) {
  const hasil = request({ action: 'feedPost', token: 'ses-admin', jenis: 'teks', isi: 'Pengumuman rapat pengurus ' + (i + 1), ip: '203.0.113.150' });
  if (hasil.code === 'rate_limited') kenaLaju += 1;
}
check('pemosting beruntun dibatasi laju, bukan dimuat semua', [kenaLaju, batasLajuPos], [1, gas.RATE_RULES['feed-post'].limit]);
check('aksi umpan asing ditolak di pintu masuk', request({ action: 'feedTidakAda', token: 'ses-rozak', ip: IP_ROZAK }).error, 'Aksi feed tidak dikenal.');

// ------------------------------------------------------- profil kader

const JPEG_PROFIL = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]).toString('base64');
const barisRozak = () => rowsOf('Kaders').find((row) => row.id === 'kader-rozak');
const barisKuota = () => rowsOf('Kaders').find((row) => row.id === 'kader-kuota');

/**
 * Profil boleh dibaca siapa pun yang punya tautannya, tapi hanya pemiliknya yang
 * boleh menulis. Sengaja memakai jalur doPost yang sama dengan browser.
 */
const profilRozak = request({ action: 'kaderProfil', token: 'ses-rozak', ip: IP_ROZAK });
check('kader membaca profilnya sendiri lewat token', profilRozak.data.profil.id, 'kader-rozak');
check('profil sendiri ditandai boleh dikelola', profilRozak.data.kemampuan.mengelola, true);
check('profil lama belum punya nama akun', profilRozak.data.profil.username, '');
check('pilihan jenjang dibaca dari pengaturan', profilRozak.data.jenjang, ['BATRA', 'INTRA', 'ADVAN']);
const daftarLembagaRozak = profilRozak.data.lembaga_pilihan || [];
check('pemilik profil menerima daftar lembaga untuk dipilih',
  Array.isArray(daftarLembagaRozak) && daftarLembagaRozak.length > 0, true);
check('daftar lembaga disusun dari pohon organisasi',
  (daftarLembagaRozak.find((org) => org.id === 'pk-untan') || {}).jalur,
  'PK Universitas Tanjungpura · PD Kota Pontianak · PW Kalimantan Barat · Pengurus Besar PII');
check('daftar lembaga hanya memuat yang sudah diverifikasi',
  daftarLembagaRozak.every((org) => String(org.nama).length > 0 && String(org.id).length > 0), true);

const simpanRozak = (isi) => request({ action: 'kaderProfilSimpan', token: 'ses-rozak', ip: IP_ROZAK, ...isi });
check('nama akun terlalu pendek ditolak', simpanRozak({ nama: 'Rozak', username: 'ab' }).error,
  'Nama akun 3–20 karakter: huruf kecil, angka, titik, atau garis bawah, dan tidak dimulai/diakhiri titik.');
check('nama akun khusus tidak dipakai', simpanRozak({ nama: 'Rozak', username: 'admin' }).error,
  'Nama akun 3–20 karakter: huruf kecil, angka, titik, atau garis bawah, dan tidak dimulai/diakhiri titik.');
check('nama akun spasi ditolak', simpanRozak({ nama: 'Rozak', username: 'rozak pii' }).error,
  'Nama akun 3–20 karakter: huruf kecil, angka, titik, atau garis bawah, dan tidak dimulai/diakhiri titik.');
check('jenjang di luar daftar ditolak', simpanRozak({ nama: 'Rozak', jenjang: 'Dewan Pembina' }).error,
  'Jenjang kader tidak dikenali.');
check('lembaga tak dikenal ditolak', simpanRozak({ nama: 'Rozak', orgId: 'pk-tak-ada' }).error,
  'Lembaga yang dipilih tidak ditemukan.');
check('tautan lintas layanan ditolak', simpanRozak({ nama: 'Rozak', tautan: { youtube: 'https://tiktok.com/pii' } }).error,
  'Tautan YouTube harus menuju youtube.com.');
check('skrip disangka tautan ditolak', simpanRozak({ nama: 'Rozak', tautan: { website: 'javascript:alert(1)' } }).error,
  'Tautan Situs tidak terbaca sebagai alamat situs.');
check('isian yang ditolak tidak menulis apa pun',
  [barisRozak().username || '', barisRozak().bio || '', barisRozak().orgId || ''], ['', '', '']);

const bioPanjang = 'Kader komisariat yang suka membaca. '.repeat(12);
const isiProfil = {
  nama: 'Rozak Abdurrahman',
  username: 'rozak-pii',
  bio: bioPanjang,
  lokasi: 'Pontianak, Kalimantan Barat',
  jenjang: 'ADVAN',
  orgId: 'pk-untan',
  tautan: { instagram: '@rozak.pii', website: 'http://rozak.dev' }
};
const profilTersimpan = simpanRozak(isiProfil);
check('profil tersimpan lengkap', profilTersimpan.ok, true);
check('bio dipotong sampai batas', barisRozak().bio.length, 240);
check('nama akun dibersihkan dari huruf besar', barisRozak().username, 'rozak-pii');
check('tautan situs dinaikkan ke https', profilTersimpan.data.profil.tautan.website, 'https://rozak.dev');
check('nama akun layanan disimpan sebagai tautan', profilTersimpan.data.profil.tautan.instagram, 'https://instagram.com/rozak.pii');
/* Runtime Apps Script tidak menyediakan konstruktor URL, sedangkan Node punya.
   Uji ini menjaga agar pemeriksa tautan tidak balik memakai global browser. */
check('pemeriksa tautan tidak memakai global URL',
  /new\s+URL\(/.test(String(gas.kaderTautanBersih_)), false);
check('nama akun layanan dengan titik di ujung tetap terbentuk',
  request({ action: 'kaderProfilSimpan', token: 'ses-rozak', ip: IP_ROZAK,
    nama: 'Rozak Abdurrahman', tautan: { instagram: 'pbpii.id' } }).data.profil.tautan.instagram,
  'https://instagram.com/pbpii.id');
check('komisariat disusun dari pohon lembaga', profilTersimpan.data.profil.lembaga.jalur, [
  'PK Universitas Tanjungpura', 'PD Kota Pontianak', 'PW Kalimantan Barat', 'Pengurus Besar PII'
]);
check('alamat email tidak pernah keluar di profil',
  /@|passwordHash|googleSub|passwordSalt/.test(JSON.stringify(profilTersimpan.data.profil)), false);

const profilTamu = request({ action: 'kaderProfil', username: 'rozak-pii', ip: IP_ROZAK });
check('tamu membuka profil lewat nama akun', profilTamu.data.profil.nama, 'Rozak Abdurrahman');
check('tamu tidak boleh mengelola profil orang lain', profilTamu.data.kemampuan.mengelola, false);
check('tamu tidak dapat mengikuti siapa pun', profilTamu.data.kemampuan.mengikuti, false);
check('tamu tidak menerima daftar lembaga untuk dipilih', profilTamu.data.lembaga_pilihan, []);
check('profil kader lain terbaca oleh kader', request({ action: 'kaderProfil', kaderId: 'kader-rozak', token: 'ses-kuota', ip: IP_KUOTA }).data.profil.username, 'rozak-pii');
check('profil tanpa sesi ditolak', request({ action: 'kaderProfilSimpan', token: '', ip: IP_ROZAK }).error,
  'Masuk dulu dengan akun Google kader untuk melanjutkan.');
check('akun lembaga tidak bisa mengubah profil kader',
  request({ action: 'kaderProfilSimpan', token: 'ses-pd', nama: 'PD Pontianak', ip: IP_ROZAK }).error,
  'Profil hanya dapat diubah oleh akun kader.');
check('nama akun tidak boleh dipakai dua kader',
  request({ action: 'kaderProfilSimpan', token: 'ses-kuota', nama: 'Kader Kuota', username: 'rozak-pii', ip: IP_KUOTA }).error,
  'Nama akun itu sudah dipakai kader lain.');
check('pengaturan jenjang diikuti saat menyimpan', (() => {
  aturSetting('kaderJenjang', 'BATRA, INTRA');
  const ditolak = simpanRozak({ nama: 'Rozak Abdurrahman', jenjang: 'ADVAN' }).error;
  aturSetting('kaderJenjang', 'BATRA, INTRA, ADVAN');
  return ditolak;
})(), 'Jenjang kader tidak dikenali.');

/* Foto profil: diunggah kader sendiri, diganti berarti berkas lama dicabut. */
seed('Posts', [{
  id: 'pos-profil-kuota', authorKey: 'k:kader-kuota', authorId: 'kader-kuota', authorName: 'Kader Kuota Lama',
  authorPicture: 'https://lh3.googleusercontent.com/a/kuota-lama', jenis: 'teks', isi: 'Kabar lama sebelum punya foto.',
  eventId: '', repostOf: '', visibel: 'true', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
}]);

const avatarSatu = request({ action: 'kaderUnggah', token: 'ses-kuota', bagian: 'avatar', data: JPEG_PROFIL, ip: IP_KUOTA });
check('kader dapat mengunggah foto profilnya', avatarSatu.ok, true);
check('foto profil ditolak dari akun lembaga',
  request({ action: 'kaderUnggah', token: 'ses-pd', data: JPEG_PROFIL, ip: IP_KUOTA }).error,
  'Gambar profil hanya dapat diunggah akun kader.');
check('video tidak diterima sebagai foto profil',
  request({ action: 'kaderUnggah', token: 'ses-kuota', data: Buffer.from('bukan gambar sama sekali', 'utf8').toString('base64'), ip: IP_KUOTA }).error,
  'Gunakan foto JPEG, PNG, atau WebP.');
check('foto profil dari luar ditolak', request({ action: 'kaderProfilSimpan', token: 'ses-kuota', nama: 'Kader Kuota', avatar: 'https://example.com/p.jpg', ip: IP_KUOTA }).error,
  'Foto profil harus diunggah lebih dulu lewat PB PII.');
const simpanAvatar = request({ action: 'kaderProfilSimpan', token: 'ses-kuota', nama: 'Kader Kuota', username: 'kuota-pii', avatar: avatarSatu.data.url, ip: IP_KUOTA });
check('foto profil tersimpan', barisKuota().picture, avatarSatu.data.url);
const kartuProfil = request({ action: 'feedList', tab: 'terbaru', token: 'ses-rozak', ip: IP_ROZAK }).data.items
  .find((card) => card.id === 'pos-profil-kuota');
check('ganti foto profil langsung terlihat di kartu lama', kartuProfil.author.picture, avatarSatu.data.url);
check('nama akun penulis ikut di kartu umpan', kartuProfil.author.username, 'kuota-pii');
const berkasAvatarSatu = driveFiles.find((file) => avatarSatu.data.url.includes('id=' + file.id + '&'));
check('foto profil diberi izin tautan lihat', berkasAvatarSatu.sharing, { access: 'ANYONE_WITH_LINK', permission: 'VIEW' });
request({ action: 'kaderProfilSimpan', token: 'ses-kuota', nama: 'Kader Kuota', avatar: avatarSatu.data.url, ip: IP_KUOTA });
check('mengirim ulang foto yang sama tidak membuangnya', berkasAvatarSatu.trashed, undefined);

const avatarDua = request({ action: 'kaderUnggah', token: 'ses-kuota', bagian: 'avatar', data: JPEG_PROFIL, ip: IP_KUOTA });
request({ action: 'kaderProfilSimpan', token: 'ses-kuota', nama: 'Kader Kuota', avatar: avatarDua.data.url, ip: IP_KUOTA });
check('foto profil lama dicabut izinnya saat diganti', berkasAvatarSatu.sharing, { access: 'PRIVATE', permission: 'NONE' });
check('foto profil lama masuk tempat sampah Drive', berkasAvatarSatu.trashed, true);
const sampul = request({ action: 'kaderUnggah', token: 'ses-kuota', bagian: 'sampul', data: JPEG_PROFIL, ip: IP_KUOTA });
request({ action: 'kaderProfilSimpan', token: 'ses-kuota', nama: 'Kader Kuota', sampul: sampul.data.url, ip: IP_KUOTA });
check('sampul profil tersimpan', barisKuota().sampul, sampul.data.url);
check('profil menjawab kemampuan unggah', simpanAvatar.data.unggah, true);

/* Jaringan mengikuti: angka, daftar, dan pencarian kader. */
request({ action: 'feedFollow', token: 'ses-kuota', kaderId: 'kader-rozak', ip: IP_KUOTA });
request({ action: 'feedFollow', token: 'ses-rozak', kaderId: 'kader-kuota', ip: IP_ROZAK });
const rozakSetelahIkut = request({ action: 'kaderProfil', username: 'rozak-pii', token: 'ses-kuota', ip: IP_KUOTA });
check('jumlah pengikut dihitung di profil', rozakSetelahIkut.data.statistik.pengikut, 1);
check('status mengikuti terbaca bagi yang mengikuti', rozakSetelahIkut.data.hubungan.diikuti, true);
check('tidak ada tombol ikuti pada profil sendiri',
  request({ action: 'kaderProfil', token: 'ses-rozak', ip: IP_ROZAK }).data.kemampuan.mengikuti, false);
const kuotaSetelahIkut = request({ action: 'kaderProfil', kaderId: 'kader-kuota', token: 'ses-rozak', ip: IP_ROZAK });
check('jumlah yang diikuti dihitung di profil', kuotaSetelahIkut.data.statistik.mengikuti, 1);
check('status mengikuti terbaca dari dua arah', kuotaSetelahIkut.data.hubungan.diikuti, true);
check('kabar milik kader dihitung dari kabar yang masih terlihat', rozakSetelahIkut.data.statistik.kabar,
  rowsOf('Posts').filter((row) => row.authorKey === 'k:kader-rozak' && String(row.visibel) !== 'false').length);
const pengikutRozak = request({ action: 'kaderJaringan', kaderId: 'kader-rozak', ip: IP_ROZAK });
check('daftar pengikut menyebut kader yang mengikuti', pengikutRozak.data.hasil.map((kader) => kader.username), ['kuota-pii']);
const diikutiRozak = request({ action: 'kaderJaringan', kaderId: 'kader-rozak', jenis: 'mengikuti', ip: IP_ROZAK });
check('daftar mengikuti memakai target, bukan penulisnya', diikutiRozak.data.hasil.map((kader) => kader.username), ['kuota-pii']);
check('daftar jaringan tidak membocorkan email', JSON.stringify(pengikutRozak.data.hasil).includes('@'), false);
const cariRozak = request({ action: 'kaderCari', token: 'ses-panjang', kata: 'rozak', ip: IP_KUOTA });
check('pencarian kader menemukan nama akun', cariRozak.data.hasil.some((kader) => kader.username === 'rozak-pii'), true);
check('pencarian menyembunyikan akun yang dicari sendiri',
  request({ action: 'kaderCari', token: 'ses-rozak', kata: 'rozak', ip: IP_ROZAK }).data.hasil.some((kader) => kader.id === 'kader-rozak'), false);
check('tamu tidak dapat mencari daftar kader', request({ action: 'kaderCari', kata: 'rozak', ip: IP_ROZAK }).data.kemampuan.mencari, false);
check('pencarian kata pendek tidak membocorkan daftar', request({ action: 'kaderCari', token: 'ses-panjang', kata: 'r', ip: IP_KUOTA }).data.hasil, []);

/* Ikuti memakai keadaan eksplisit: token browser tidak boleh mengubah arti
   tombol menjadi "pindah" dengan mengirim kaderId yang sama berulang kali. */
const ikutUlang = request({ action: 'feedFollow', token: 'ses-kuota', kaderId: 'kader-rozak', mengikuti: true, ip: IP_KUOTA });
check('meminta ikuti dua kali tidak membuat baris ganda',
  [ikutUlang.data.mengikuti, rowsOf('Follows').filter((row) => row.actorKey === 'k:kader-kuota' && row.targetId === 'kader-rozak').length],
  [true, 1]);
check('membatalkan ikuti yang belum ada ditolak',
  request({ action: 'feedFollow', token: 'ses-panjang', kaderId: 'kader-rozak', mengikuti: false, ip: IP_PANJANG }).error,
  'Anda belum mengikuti akun ini.');
check('akun lembaga tidak dapat mengikuti kader',
  request({ action: 'feedFollow', token: 'ses-pd', kaderId: 'kader-rozak', ip: '198.51.100.210' }).error,
  'Hanya akun kader yang dapat mengikuti kader lain.');
const batalIkut = request({ action: 'feedFollow', token: 'ses-kuota', kaderId: 'kader-rozak', mengikuti: false, ip: IP_KUOTA });
check('membatalkan ikuti mengembalikan keadaan eksplisit',
  [batalIkut.data.mengikuti, batalIkut.data.pengikut], [false, 0]);
request({ action: 'feedFollow', token: 'ses-kuota', kaderId: 'kader-rozak', mengikuti: true, ip: IP_KUOTA });
check('kabar ikuti masuk ke kotak kader yang diikuti',
  request({ action: 'notifList', token: 'ses-rozak', ip: '198.51.100.220' }).data.notifikasi
    .filter((item) => item.jenis === 'ikuti' && item.targetId === 'kader-kuota').length >= 1, true);

const cariCampur = request({ action: 'kaderCari', token: 'ses-panjang', kata: 'KUOTA', ip: IP_KUOTA }).data.hasil;
const cariAwalan = request({ action: 'kaderCari', token: 'ses-panjang', kata: '@kuota', ip: IP_KUOTA }).data.hasil;
const cariNama = request({ action: 'kaderCari', token: 'ses-panjang', kata: 'kader ku', ip: IP_KUOTA }).data.hasil;
check('pencarian nama/username case-insensitive dan tanpa @', [
  cariCampur.some((kader) => kader.username === 'kuota-pii'),
  cariAwalan.map((kader) => kader.username),
  cariNama.some((kader) => kader.username === 'kuota-pii')
], [true, ['kuota-pii'], true]);
check('pencarian mengembalikan ringkasan profil yang dibutuhkan',
  ['id', 'nama', 'username', 'avatar', 'pengikut'].every((kunci) => kunci in cariCampur[0]), true);
check('aksi profil asing ditolak di pintu masuk', request({ action: 'kaderTidakAda', token: 'ses-rozak', ip: IP_ROZAK }).error,
  'Aksi profil kader tidak dikenal.');
check('pengunggah gambar profil memakai pembatas laju sendiri',
  [!!gas.RATE_RULES['kader-profil'], !!gas.RATE_RULES['kader-unggah']], [true, true]);

/* Cerita 24 jam: lingkaran di umpan, hilang sendiri, berkasnya dicabut. */
const URL_LAMA = 'https://drive.usercontent.google.com/download?id=cerita-lama-abcdefghij&export=view&authuser=0';
const ceritaTamu = request({ action: 'ceritaList', ip: IP_ROZAK });
check('cerita dapat dibaca tanpa login', ceritaTamu.ok, true);
check('belum ada cerita saat lembar masih kosong', ceritaTamu.data.cerita, []);
check('tamu tidak diberi hak mengunggah cerita', ceritaTamu.data.kemampuan.unggah, false);
check('pengurus (admin/org) DITANGGAPKAN tombol cerita',
  request({ action: 'ceritaList', token: 'ses-pd', ip: IP_ROZAK }).data.kemampuan.unggah, true);
check('cerita menolak berkas yang bukan foto maupun video',
  request({ action: 'ceritaUnggah', token: 'ses-rozak', data: Buffer.from('bukan gambar sama sekali', 'utf8').toString('base64'), ip: IP_ROZAK }).error,
  'Cerita memakai foto JPEG, PNG, WebP atau video MP4, WebM.');
check('akun lembaga DAPAT mengunggah cerita',
  request({ action: 'ceritaUnggah', token: 'ses-pd', data: JPEG_PROFIL, ip: IP_ROZAK }).ok, true);

const ceritaRozak = request({ action: 'ceritaUnggah', token: 'ses-rozak', data: JPEG_PROFIL, keterangan: 'Selesai ta’lim subuh di sekretariat.', ip: IP_ROZAK });
check('kader dapat mengunggah cerita', ceritaRozak.ok, true);
check('cerita diberi batas sehari',
  Math.round((ceritaRozak.data.cerita.kedaluarsa - Date.now()) / 3600000), 24);
check('sisa jatah cerita ikut dilaporkan', ceritaRozak.data.sisa, gas.APP.CERITA_BATAS_AKTIF - 1);
const berkasCerita = driveFiles.find((file) => ceritaRozak.data.cerita.gambar.includes('id=' + file.id + '&'));
check('foto cerita diberi izin tautan lihat', berkasCerita.sharing, { access: 'ANYONE_WITH_LINK', permission: 'VIEW' });

const lingkaranRozak = request({ action: 'ceritaList', token: 'ses-rozak', ip: IP_ROZAK });
const grupRozak = lingkaranRozak.data.cerita.find((g) => g.kaderId === 'kader-rozak');
check('lingkaran kader-rozak ada', !!grupRozak, true);
check('lingkaran membawa nama dan foto pemiliknya', [
  grupRozak.cerita.length,
  grupRozak.username,
  grupRozak.sendiri
], [1, 'rozak-pii', true]);
check('hak unggah muncul lagi bagi pemilik sesi', lingkaranRozak.data.kemampuan.unggah, true);
check('umpan ikut membawa lingkaran cerita', (() => {
  const umpan = request({ action: 'feedList', tab: 'terbaru', token: 'ses-kuota', ip: IP_KUOTA }).data;
  const g = umpan.cerita.find((grp) => grp.kaderId === 'kader-rozak');
  return [g ? g.cerita.length : 0, g ? g.kaderId : '', umpan.ceritaHak.unggah];
})(), [1, 'kader-rozak', true]);
check('profil kader menampilkan cerita miliknya', (() => {
  const profil = request({ action: 'kaderProfil', username: 'rozak-pii', token: 'ses-rozak', ip: IP_ROZAK }).data;
  return [profil.cerita.length, profil.cerita[0].keterangan];
})(), [1, 'Selesai ta’lim subuh di sekretariat.']);

request({ action: 'ceritaUnggah', token: 'ses-kuota', data: JPEG_PROFIL, ip: IP_KUOTA });
check('cerita kader lain menjadi lingkaran terpisah',
  request({ action: 'ceritaList', ip: IP_ROZAK }).data.cerita.map((grup) => grup.kaderId).length, 3);
check('pengikut tidak boleh menghapus cerita kawannya',
  request({ action: 'ceritaHapus', token: 'ses-panjang', id: ceritaRozak.data.cerita.id, ip: IP_PANJANG }).error,
  'Cerita hanya dapat dihapus oleh pemiliknya.');
check('cerita kader lain terbaca sebagai milik orang lain',
  request({ action: 'ceritaList', token: 'ses-panjang', ip: IP_PANJANG }).data.cerita.some((grup) => grup.sendiri), false);

/* Kedaluwarsa: baris lama tidak ditampilkan dan dibuang pada unggah berikutnya. */
seed('Stories', [{
  id: 'cerita-basi', kaderId: 'kader-rozak', actorKey: 'k:kader-rozak', url: URL_LAMA, mime: 'image/jpeg',
  caption: 'Kabar kemarin.', createdAt: '2026-10-31T04:00:00.000Z', kedaluarsa: '2026-11-01T04:00:00.000Z'
}]);
check('cerita yang lewat batas tidak ditampilkan',
  (request({ action: 'ceritaList', token: 'ses-rozak', ip: IP_ROZAK }).data.cerita
    .find((grup) => grup.kaderId === 'kader-rozak') || {}).cerita.map((item) => item.keterangan),
  ['Selesai ta’lim subuh di sekretariat.']);
request({ action: 'ceritaUnggah', token: 'ses-rozak', data: JPEG_PROFIL, ip: IP_ROZAK });
check('unggah berikutnya membereskan baris yang basi',
  rowsOf('Stories').some((row) => row.id === 'cerita-basi'), false);

/* Penuh: dua belas cerita aktif menutup jatah unggah berikutnya. */
seed('Stories', Array.from({ length: gas.APP.CERITA_BATAS_AKTIF }, (_, i) => ({
  id: `cerita-penuh-${i}`, kaderId: 'kader-panjang', actorKey: 'k:kader-panjang', url: URL_LAMA, mime: 'image/jpeg',
  caption: '', createdAt: `${today}T08:00:00.000Z`,
  kedaluarsa: new Date(Date.now() + 12 * 3600000).toISOString()
})));
check('cerita yang penuh menolak unggah baru',
  request({ action: 'ceritaUnggah', token: 'ses-panjang', data: JPEG_PROFIL, ip: IP_PANJANG }).error,
  `Cerita Anda masih penuh (${gas.APP.CERITA_BATAS_AKTIF}). Hapus satu yang lama lebih dulu.`);
const daftarPenuh = request({ action: 'ceritaList', token: 'ses-panjang', ip: IP_PANJANG }).data.cerita;
// Sekarang ada 4 kader dengan cerita: rozak, kuota, pd-pontianak, panjang
check('setiap kader mendapat lingkarannya sendiri', daftarPenuh.length, 4);
check('isi lingkaran dihitung per kader',
  (daftarPenuh.find((grup) => grup.kaderId === 'kader-panjang') || {}).cerita.length,
  gas.APP.CERITA_BATAS_AKTIF);
check('lingkaran tidak pernah melebihi empat puluh akun', daftarPenuh.length <= 40, true);
check('lingkaran milik sendiri ditandai untuk pemiliknya',
  daftarPenuh.some((grup) => grup.sendiri), true);

const hapusCerita = request({ action: 'ceritaHapus', token: 'ses-rozak', id: ceritaRozak.data.cerita.id, ip: IP_ROZAK });
check('pemilik dapat menghapus ceritanya', hapusCerita.ok, true);
check('baris cerita ikut terhapus', rowsOf('Stories').some((row) => row.id === ceritaRozak.data.cerita.id), false);
check('bingkai foto cerita yang dihapus masuk tempat sampah', berkasCerita.trashed, true);
check('menghapus cerita yang sudah hilang tidak menjadi galat',
  request({ action: 'ceritaHapus', token: 'ses-rozak', id: 'sudah-hilang', ip: IP_ROZAK }).ok, true);
check('unggah cerita memakai pembatas laju sendiri', !!gas.RATE_RULES['cerita-unggah'], true);

/* Cerita video dan moderasinya. */
const MP4_uji = Buffer.from([0, 0, 0, 32].concat(Array.from(Buffer.from('ftypmp42', 'ascii'))));
const ceritaVideo = request({ action: 'ceritaUnggah', token: 'ses-rozak', data: MP4_uji.toString('base64'), keterangan: 'Video singkat kegiatan.', ip: IP_MOD });
check('cerita menerima video MP4', ceritaVideo.ok, true);
check('cerita video diberi mime dan penanda video',
  [ceritaVideo.data.cerita.mime, ceritaVideo.data.cerita.video], ['video/mp4', true]);
const ID_CERITA_VIDEO = ceritaVideo.data.cerita.id;
check('pembaca cerita menerima penanda video',
  (request({ action: 'ceritaList', token: 'ses-rozak', ip: IP_MOD }).data.cerita
    .find((grup) => grup.kaderId === 'kader-rozak') || {}).cerita
    .some((item) => item.id === ID_CERITA_VIDEO && item.video), true);

const ceritaMod = request({ action: 'ceritaUnggah', token: 'ses-kuota', data: JPEG_PROFIL, keterangan: 'Cerita untuk diuji.', ip: IP_MOD });
check('cerita uji moderasi dibuat', ceritaMod.ok, true);
const ID_CERITA_MOD = ceritaMod.data.cerita.id;
check('kader tidak dapat menurunkan cerita',
  request({ action: 'ceritaTurunkan', token: 'ses-rozak', id: ID_CERITA_MOD, alasan: 'coba', ip: IP_MOD }).error,
  'Hanya admin PB PII yang dapat melakukan moderasi.');
check('admin menurunkan cerita kader lain',
  request({ action: 'ceritaTurunkan', token: 'ses-admin-kader', id: ID_CERITA_MOD, alasan: 'Tidak sesuai', ip: IP_MOD }).data,
  { id: ID_CERITA_MOD, diturunkan: true });
check('cerita diturunkan hilang dari lingkaran',
  request({ action: 'ceritaList', ip: IP_MOD }).data.cerita
    .some((grup) => grup.cerita.some((item) => item.id === ID_CERITA_MOD)), false);
check('baris cerita tetap ada setelah diturunkan',
  rowsOf('Stories').some((row) => row.id === ID_CERITA_MOD), true);
check('admin tidak dapat memulihkan cerita',
  request({ action: 'ceritaTurunkan', token: 'ses-admin-kader', id: ID_CERITA_MOD, pulihkan: true, alasan: 'Ditinjau', ip: IP_MOD }).error,
  'Hanya superadmin yang dapat memulihkan cerita.');
check('superadmin memulihkan cerita',
  request({ action: 'ceritaTurunkan', token: 'ses-admin', id: ID_CERITA_MOD, pulihkan: true, alasan: 'Ditinjau', ip: IP_MOD }).data,
  { id: ID_CERITA_MOD, diturunkan: false });
check('jejak moderasi cerita masuk audit',
  rowsOf('Moderasi').some((row) => row.targetId === ID_CERITA_MOD && row.jenis === 'cerita'), true);

/* Interaksi Story: suka dan balasan memakai tabel Reactions/Comments yang sudah
   ada, penonton memakai tabel sendiri dan hanya dibuka untuk pemiliknya. */
const IP_CERITA = '203.0.113.171';
const detailPemilik = request({ action: 'ceritaDetail', token: 'ses-rozak', id: ID_CERITA_VIDEO, ip: IP_CERITA }).data;
const detailOrang = request({ action: 'ceritaDetail', token: 'ses-kuota', id: ID_CERITA_VIDEO, ip: IP_CERITA }).data;
check('daftar penonton hanya diberikan kepada pemilik Story',
  [Array.isArray(detailPemilik.penonton), detailOrang.penonton], [true, null]);
check('Story yang sudah dihapus tidak punya detail',
  request({ action: 'ceritaDetail', token: 'ses-rozak', id: 'cerita-tidak-ada', ip: IP_CERITA }).ok, false);
const lihatPertama = request({ action: 'ceritaLihat', token: 'ses-kuota', id: ID_CERITA_VIDEO, ip: IP_CERITA }).data;
const lihatKedua = request({ action: 'ceritaLihat', token: 'ses-kuota', id: ID_CERITA_VIDEO, ip: IP_CERITA }).data;
check('penonton Story dicatat sekali per akun', [lihatPertama.tercatat, lihatKedua.tercatat], [true, false]);
check('pemilik melihat nama penonton yang benar', (() => {
  const penonton = request({ action: 'ceritaDetail', token: 'ses-rozak', id: ID_CERITA_VIDEO, ip: IP_CERITA }).data.penonton;
  return [penonton.length, penonton[0].nama];
})(), [1, 'Kader Kuota']);
const sukaCerita = request({ action: 'ceritaSuka', token: 'ses-kuota', id: ID_CERITA_VIDEO, ip: IP_CERITA }).data;
check('kader lain dapat menyukai Story', [sukaCerita.liked, sukaCerita.likes], [true, 1]);
check('pemilik mendapat kabar suka Story',
  request({ action: 'notifList', token: 'ses-rozak', ip: '203.0.113.172' }).data.notifikasi
    .filter((item) => item.jenis === 'suka-cerita' && item.targetId === ID_CERITA_VIDEO).length, 1);
const batalSuka = request({ action: 'ceritaSuka', token: 'ses-kuota', id: ID_CERITA_VIDEO, ip: IP_CERITA }).data;
check('suka Story dapat dibatalkan', [batalSuka.liked, batalSuka.likes], [false, 0]);
check('balasan Story menolak teks terlalu pendek',
  request({ action: 'ceritaBalas', token: 'ses-kuota', id: ID_CERITA_VIDEO, teks: 'hi', ip: IP_CERITA }).ok, false);
check('balasan Story menolak tautan',
  request({ action: 'ceritaBalas', token: 'ses-kuota', id: ID_CERITA_VIDEO, teks: 'Buka https://luar.test', ip: IP_CERITA }).ok, false);
const balasCerita = request({ action: 'ceritaBalas', token: 'ses-kuota', id: ID_CERITA_VIDEO, teks: 'Semangat kader!', ip: IP_CERITA }).data;
check('kader lain dapat membalas Story', [balasCerita.jumlah, balasCerita.balasan.nama], [1, 'Kader Kuota']);
check('balasan tampil pada detail Story pemilik', (() => {
  const balasan = request({ action: 'ceritaDetail', token: 'ses-rozak', id: ID_CERITA_VIDEO, ip: IP_CERITA }).data.balasan;
  return [balasan.length, balasan[0].teks, balasan[0].mine];
})(), [1, 'Semangat kader!', false]);
check('pemilik mendapat kabar balasan Story',
  request({ action: 'notifList', token: 'ses-rozak', ip: '203.0.113.173' }).data.notifikasi
    .filter((item) => item.jenis === 'balasan-cerita' && item.targetId === ID_CERITA_VIDEO).length, 1);
check('kabar Story menautkan deep link yang benar',
  request({ action: 'notifList', token: 'ses-rozak', ip: '203.0.113.174' }).data.notifikasi
    .filter((item) => item.targetType === 'story' && item.targetId === ID_CERITA_VIDEO)
    .every((item) => item.tautan === '/app/feed?cerita=' + ID_CERITA_VIDEO), true);
request({ action: 'ceritaHapus', token: 'ses-rozak', id: ID_CERITA_VIDEO, ip: '203.0.113.175' });
check('interaksi Story ikut dibersihkan saat Story dihapus', [
  rowsOf('CeritaTonton').some((row) => row.storyId === ID_CERITA_VIDEO),
  rowsOf('Reactions').some((row) => row.targetType === 'story' && row.eventId === ID_CERITA_VIDEO),
  rowsOf('Comments').some((row) => row.targetType === 'story' && row.eventId === ID_CERITA_VIDEO)
], [false, false, false]);

/* Story teks ala WhatsApp memakai lembar Stories yang sama, tanpa berkas Drive. */
const IP_TEKS = '203.0.113.176';
check('story teks punya pembatas laju sendiri', !!gas.RATE_RULES['cerita-teks'], true);
check('batas panjang story teks sesuai desain', gas.APP.CERITA_TEKS_MAX, 280);
check('pengurus DAPAT membuat story teks',
  request({ action: 'ceritaTeks', token: 'ses-pd', teks: 'Halo', ip: IP_TEKS }).ok, true);
const ceritaTeks = request({
  action: 'ceritaTeks', token: 'ses-rozak', teks: 'x'.repeat(400), warna: '#0f9d58', ip: IP_TEKS
});
check('kader dapat membuat story teks', ceritaTeks.ok, true);
check('story teks memotong isi sampai batas', ceritaTeks.data.cerita.teks.length, gas.APP.CERITA_TEKS_MAX);
check('story teks memakai mime text/plain', ceritaTeks.data.cerita.mime, 'text/plain');
check('warna story teks tersimpan', ceritaTeks.data.cerita.warna, '#0f9d58');
check('story teks tidak punya berkas gambar', ceritaTeks.data.cerita.gambar, '');
check('story teks ikut kedaluarsa sehari',
  Math.round((ceritaTeks.data.cerita.kedaluarsa - Date.now()) / 3600000), 24);
check('baris story teks memakai kolom url untuk warna', (() => {
  const baris = rowsOf('Stories').find((item) => item.id === ceritaTeks.data.cerita.id);
  return [baris.url, baris.mime, baris.caption.length, baris.status];
})(), ['#0f9d58', 'text/plain', gas.APP.CERITA_TEKS_MAX, 'published']);
const daftarTeks = request({ action: 'ceritaList', token: 'ses-rozak', ip: IP_TEKS });
check('story teks tampil di lingkaran dengan teks dan warna', (() => {
  const grup = daftarTeks.data.cerita.find((item) => item.kaderId === 'kader-rozak');
  const item = grup.cerita.find((entry) => entry.id === ceritaTeks.data.cerita.id);
  return [item.teks.length, item.warna, item.keterangan, item.mime];
})(), [gas.APP.CERITA_TEKS_MAX, '#0f9d58', '', 'text/plain']);
const ceritaCadangan = request({
  action: 'ceritaTeks', token: 'ses-kuota', teks: 'Warna cadangan.', warna: 'merah', ip: '203.0.113.177'
});
check('warna di luar palet diganti bawaan', ceritaCadangan.data.cerita.warna, '#6d5dfc');
check('menghapus story teks tidak menyentuh Drive', (() => {
  const sebelum = driveFiles.length;
  const hasil = request({ action: 'ceritaHapus', token: 'ses-rozak', id: ceritaTeks.data.cerita.id, ip: '203.0.113.178' });
  return [hasil.ok, driveFiles.length === sebelum,
    rowsOf('Stories').some((row) => row.id === ceritaTeks.data.cerita.id)];
})(), [true, true, false]);
request({ action: 'ceritaHapus', token: 'ses-kuota', id: ceritaCadangan.data.cerita.id, ip: '203.0.113.179' });

// --------------------------------------------------- riwayat lintas perangkat

check('setup mengenal sheet riwayat', gas.SHEET_SCHEMA.some((entry) => entry[0] === 'Threads'), true);
check('riwayat memakai pembatas laju sendiri',
  ['thread-list', 'thread-baca', 'thread-tulis'].every((rule) => !!gas.RATE_RULES[rule]), true);

const jamRiwayat = Date.now();
const percakapanAsli = {
  id: 'th-lintas-perangkat',
  judul: 'Aturan Kaderisasi',
  dibuat: jamRiwayat - 60000,
  diubah: jamRiwayat - 30000,
  turns: [
    { role: 'user', content: 'Apa syarat menjadi kader PII?' },
    {
      role: 'assistant',
      content: 'Syaratnya tercantum dalam aturan organisasi.',
      rujukan: [{ judul: 'AD ART', kategori: 'Anggaran Dasar', berkas: 'ad-art', bab: 'Bab III', halaman: [12, 13] }],
      rujukanWeb: [
        { judul: 'Situs resmi', url: 'https://pbpii.or.id/tentang' },
        { judul: 'Blog tak aman', url: 'http://contoh.net/promo' }
      ],
      status: 'no_source',
      rasa: 'suka'
    }
  ]
};

const simpanPertama = request({ action: 'threadSimpan', token: 'ses-rozak', thread: percakapanAsli, ip: IP_ROZAK });
check('percakapan pertama tersimpan di akun kader', simpanPertama.data.id, 'th-lintas-perangkat');
check('jumlah balasan ikut tercatat', simpanPertama.data.jumlah, 2);
check('baris riwayat terkunci pada satu pemilik',
  rowsOf('Threads').every((row) => row.actor === 'k:kader-rozak'), true);

const daftarPertama = request({ action: 'threadList', token: 'ses-rozak', ip: IP_ROZAK });
check('daftar riwayat membawa judul tanpa isi',
  daftarPertama.data.threads.every((item) => item.judul && item.isi === undefined), true);
check('daftar riwayat membawa jam server', typeof daftarPertama.data.waktu, 'number');
check('riwayat tidak pernah muncul di akun lain',
  request({ action: 'threadList', token: 'ses-kuota', ip: '198.51.100.71' }).data.threads.length, 0);
check('riwayat kader tidak terbaca pengurus',
  request({ action: 'threadIsi', token: 'ses-pd', id: 'th-lintas-perangkat', ip: '198.51.100.72' }).error,
  'Percakapan tidak ditemukan di akun ini.');
check('tamu tidak boleh menarik riwayat',
  request({ action: 'threadList', ip: '198.51.100.73' }).error,
  'Masuk dulu dengan akun Google kader untuk melanjutkan.');

const isiPertama = request({ action: 'threadIsi', token: 'ses-rozak', id: 'th-lintas-perangkat', ip: IP_ROZAK });
check('isi percakapan terbaca utuh', isiPertama.data.thread.turns.length, 2);
check('judul percakapan bertahan', isiPertama.data.thread.judul, 'Aturan Kaderisasi');
check('rujukan pustaka ikut menyeberang perangkat', isiPertama.data.thread.turns[1].rujukan[0].berkas, 'ad-art');
check('rentang halaman rujukan bertahan', isiPertama.data.thread.turns[1].rujukan[0].halaman, [12, 13]);
check('hanya tautan https yang ikut tersimpan', isiPertama.data.thread.turns[1].rujukanWeb.length, 1);
check('penanda tanpa rujukan bertahan', isiPertama.data.thread.turns[1].status, 'no_source');
check('penanda rasa bertahan', isiPertama.data.thread.turns[1].rasa, 'suka');

const simpanLama = request({
  action: 'threadSimpan',
  token: 'ses-rozak',
  thread: { ...percakapanAsli, diubah: jamRiwayat - 40000, turns: [{ role: 'user', content: 'Salinan ponsel yang tertinggal.' }] },
  ip: IP_ROZAK
});
check('salinan lebih lama dari perangkat lain ditolak', simpanLama.data.ditolak, 'lebih-baru');
check('penolakan membawa stempel server supaya perangkat bisa mengejar',
  simpanLama.data.diubah, percakapanAsli.diubah);
check('salinan lama tidak menimpa isi',
  request({ action: 'threadIsi', token: 'ses-rozak', id: 'th-lintas-perangkat', ip: IP_ROZAK }).data.thread.turns.length, 2);

const simpanBaru = request({
  action: 'threadSimpan',
  token: 'ses-rozak',
  thread: {
    ...percakapanAsli,
    diubah: jamRiwayat + 1000,
    turns: [...percakapanAsli.turns, { role: 'user', content: 'Berapa lama masa kandidatnya?' }]
  },
  ip: IP_ROZAK
});
check('salinan terbaru diterima dan menimpa', simpanBaru.data.jumlah, 3);
check('percakapan terbaru ada di urutan paling atas',
  request({ action: 'threadList', token: 'ses-rozak', ip: IP_ROZAK }).data.threads[0].id, 'th-lintas-perangkat');

const hapusPertama = request({ action: 'threadHapus', token: 'ses-rozak', id: 'th-lintas-perangkat', ip: IP_ROZAK });
check('penghapusan diakui server', hapusPertama.data.dihapus, true);
check('percakapan terhapus tidak terbaca lagi',
  request({ action: 'threadIsi', token: 'ses-rozak', id: 'th-lintas-perangkat', ip: IP_ROZAK }).error,
  'Percakapan tidak ditemukan di akun ini.');
check('penanda hapus ikut dikirim ke perangkat lain',
  request({ action: 'threadList', token: 'ses-rozak', ip: IP_ROZAK }).data.hapus
    .some((item) => item.id === 'th-lintas-perangkat'), true);
check('percakapan yang hilang dari daftar tidak terbaca lagi',
  request({ action: 'threadList', token: 'ses-rozak', ip: IP_ROZAK }).data.threads
    .some((item) => item.id === 'th-lintas-perangkat'), false);
check('menghapus riwayat yang sudah hilang tidak menjadi galat',
  request({ action: 'threadHapus', token: 'ses-rozak', id: 'th-lintas-perangkat', ip: IP_ROZAK }).data.dihapus, true);

/** Penanda hapus hanya berguna selama perangkat lain masih menyimpan salinannya. */
const simpanUlang = request({
  action: 'threadSimpan',
  token: 'ses-rozak',
  thread: { ...percakapanAsli, diubah: hapusPertama.data.diubah + 1000 },
  ip: IP_ROZAK
});
check('percakapan yang disimpan lagi lepas dari penanda hapus', simpanUlang.data.jumlah, 2);
check('status baris kembali normal',
  rowsOf('Threads').find((row) => row.thread === 'th-lintas-perangkat').status, 'ok');
check('menghapus id yang tidak dikenal tetap aman',
  request({ action: 'threadHapus', token: 'ses-rozak', id: 'th-tak-pernah-ada', ip: IP_ROZAK }).data.dihapus, true);


/** Pemangkasan: 40 percakapan terbaru saja yang hidup. */
for (let i = 0; i < 45; i += 1) {
  const jam = jamRiwayat - (45 - i) * 1000;
  seed('Threads', [{
    id: `k:kader-kuota#th-pangkas-${String(i).padStart(3, '0')}`,
    actor: 'k:kader-kuota',
    thread: `th-pangkas-${String(i).padStart(3, '0')}`,
    judul: `Percakapan ${i}`,
    dibuat: jam,
    diubah: jam,
    isi: JSON.stringify([{ role: 'user', content: `Pertanyaan ${i}` }]),
    jumlah: 1,
    status: 'ok'
  }]);
}
gas.threadPangkas_('k:kader-kuota');
const riwayatPenuh = request({ action: 'threadList', token: 'ses-kuota', ip: '198.51.100.74' });
check('riwayat aktif tidak melebihi batas', riwayatPenuh.data.threads.length, gas.APP.THREAD_BATAS_AKTIF);
check('yang dibuang adalah yang paling tua',
  riwayatPenuh.data.threads.every((item) => item.judul !== 'Percakapan 0'), true);
check('percakapan terbaru dipertahankan', riwayatPenuh.data.threads[0].judul, 'Percakapan 44');
check('batas dilaporkan ke browser', riwayatPenuh.data.batas, gas.APP.THREAD_BATAS_AKTIF);
check('baris riwayat ikut dipangkas di sheet',
  rowsOf('Threads').filter((row) => row.actor === 'k:kader-kuota').length, gas.APP.THREAD_BATAS_AKTIF);

/** Penanda hapus hanya berguna selama perangkat lain masih menyimpan salinannya. */
seed('Threads', [
  {
    id: 'k:kader-kuota#th-tua-dikubur', actor: 'k:kader-kuota', thread: 'th-tua-dikubur',
    judul: 'Sudah lama hilang', dibuat: jamRiwayat - 60 * 86400000, diubah: jamRiwayat - 60 * 86400000,
    isi: '', jumlah: 0, status: 'hapus'
  },
  {
    id: 'k:kader-kuota#th-muda-dikubur', actor: 'k:kader-kuota', thread: 'th-muda-dikubur',
    judul: 'Baru saja hilang', dibuat: jamRiwayat - 86400000, diubah: jamRiwayat - 86400000,
    isi: '', jumlah: 0, status: 'hapus'
  }
]);
gas.threadPangkas_('k:kader-kuota');
check('penanda hapus yang lewat sebulan dibuang',
  rowsOf('Threads').some((row) => row.thread === 'th-tua-dikubur'), false);
check('penanda hapus yang masih muda dipertahankan',
  rowsOf('Threads').some((row) => row.thread === 'th-muda-dikubur'), true);
check('penanda hapus tidak ikut dihitung sebagai riwayat aktif',
  request({ action: 'threadList', token: 'ses-kuota', ip: '198.51.100.74' }).data.threads
    .some((item) => item.judul === 'Baru saja hilang'), false);

let tulisLolos = 0;
let tulisGalat = '';
for (let i = 0; i < gas.RATE_RULES['thread-tulis'].limit + 1; i += 1) {
  const hasil = request({
    action: 'threadSimpan',
    token: 'ses-poltek',
    thread: {
      id: 'th-banjir-tulis',
      judul: 'Menembak berulang',
      dibuat: jamRiwayat,
      diubah: jamRiwayat,
      turns: [{ role: 'user', content: `Percobaan ${i}` }]
    },
    ip: '198.51.100.75'
  });
  if (hasil.ok) tulisLolos += 1; else tulisGalat = hasil.code;
}
check('penulisan riwayat punya budget sendiri per akun',
  tulisLolos, gas.RATE_RULES['thread-tulis'].limit);
check('menembak riwayat berlebihan ditandai rate_limited', tulisGalat, 'rate_limited');

/* ---------------- pembersih percakapan (unit) ---------------- */
const bersih = (thread) => gas.threadBersih_({ id: 'th-baku', ...thread });
check('id percakapan yang tidak wajar ditolak',
  gas.threadBersih_({ id: 'ab', turns: [{ role: 'user', content: 'x' }] }), null);
check('percakapan tanpa turn dibuang', gas.threadBersih_({ id: 'th-baku', turns: [] }), null);
check('turn kosong dibuang', bersih({ turns: [{ role: 'user', content: '   ' }] }), null);
check('role asing tidak ikut tersimpan',
  bersih({ turns: [{ role: 'system', content: 'bocor' }, { role: 'user', content: 'y' }] }).turns.length, 1);
check('jam perangkat yang melompat jauh dipangkas',
  bersih({ diubah: Date.now() + 9e12, turns: [{ role: 'user', content: 'y' }] }).diubah <= Date.now() + 300000, true);
check('stempel waktu masa depan yang wajar tetap diterima',
  bersih({ diubah: jamRiwayat + 1000, turns: [{ role: 'user', content: 'y' }] }).diubah, jamRiwayat + 1000);
check('dibuat tidak pernah lebih baru daripada diubah',
  bersih({ dibuat: jamRiwayat + 900000, diubah: jamRiwayat, turns: [{ role: 'user', content: 'y' }] }).dibuat <= jamRiwayat, true);
check('balasan ke-41 dan seterusnya dibuang',
  bersih({ turns: Array.from({ length: 60 }, (v, i) => ({ role: 'user', content: `t${i}` })) }).turns.length,
  gas.THREAD_TURN_MAX);
const gemuk = bersih({
  turns: Array.from({ length: gas.THREAD_TURN_MAX }, () => ({ role: 'user', content: 'x'.repeat(gas.THREAD_KATA_MAX) }))
});
check('percakapan raksasa dimuat dalam satu sel', gemuk.isi.length <= gas.THREAD_SEL_MAKS, true);
check('pemangkasan raksasa membuang turn tertua', gemuk.turns.length < gas.THREAD_TURN_MAX, true);
check('balasan yang panjangnya tak masuk akal dipotong per turn',
  gas.threadBersih_({ id: 'th-baku', turns: [{ role: 'user', content: 'x'.repeat(60000) }] })
    .turns[0].content.length, gas.THREAD_KATA_MAX);
check('rujukan web bukan https dibuang',
  bersih({ turns: [{ role: 'assistant', content: 'y', rujukanWeb: [{ judul: 'a', url: 'javascript:alert(1)' }] }] })
    .turns[0].rujukanWeb.length, 0);
check('rujukan tanpa judul dibuang',
  bersih({ turns: [{ role: 'assistant', content: 'y', rujukan: [{ judul: '', berkas: 'x' }] }] })
    .turns[0].rujukan.length, 0);
check('tingkat kepercayaan rujukan web ikut tersimpan',
  bersih({ turns: [{ role: 'assistant', content: 'y', rujukanWeb: [
    { judul: 'a', url: 'https://pbpii.or.id/a', penerbit: 'pbpii.or.id', tier: 'resmi', tanggal: '2026-10-02' }] }] })
    .turns[0].rujukanWeb[0],
  { judul: 'a', url: 'https://pbpii.or.id/a', penerbit: 'pbpii.or.id', tier: 'resmi', tanggal: '2026-10-02' });
check('tingkat asing menjadi umum, bukan hilang',
  bersih({ turns: [{ role: 'assistant', content: 'y', rujukanWeb: [{ judul: 'a', url: 'https://x.test/a', tier: 'rahasia' }] }] })
    .turns[0].rujukanWeb[0].tier, 'umum');
check('tanggal bukan ISO tidak ikut tersimpan',
  bersih({ turns: [{ role: 'assistant', content: 'y', rujukanWeb: [
    { judul: 'a', url: 'https://x.test/a', tanggal: 'kemarin sore' }] }] })
    .turns[0].rujukanWeb[0].tanggal, '');
check('penerbit panjang dipotong, bukan ditolak',
  bersih({ turns: [{ role: 'assistant', content: 'y', rujukanWeb: [
    { judul: 'a', url: 'https://x.test/a', penerbit: 'y'.repeat(90) }] }] })
    .turns[0].rujukanWeb[0].penerbit.length, 60);
check('penanda rasa yang tidak dikenal dikosongkan',
  bersih({ turns: [{ role: 'assistant', content: 'y', rasa: 'marah' }] }).turns[0].rasa, '');
check('aksi riwayat yang tidak dikenal ditolak',
  captureError(() => gas.threadAksi_('threadAneh', { token: 'ses-rozak' })), 'Aksi riwayat tidak dikenal.');

// ------------------------------------------------------------------ fakta organisasi
check('setup mengenal sheet fakta', gas.SHEET_SCHEMA.some((entry) => entry[0] === 'Fakta'), true);
check('skema fakta harness sama dengan backend',
  JSON.stringify(gas.FAKTA_HEADERS), JSON.stringify(HEADERS.Fakta));
check('penambahan sheet fakta diberi anggaran penulisan', Boolean(gas.RATE_RULES['fakta-tulis']), true);

const hariFakta = gas.todayKey_();
const kemarinFakta = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const besokFakta = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
seed('Fakta', [
  {
    id: 'fakta-ketua-lama', topik: 'kepengurusan ketua umum',
    pernyataan: 'Ketua Umum Pengurus Besar Pelajar Islam Indonesia adalah Ahmad Dachlan, Periode 2012 - 2014.',
    sumber: 'Arsip PB PII', tautan: '', terbit: '2012-01-01',
    berlakuSejak: '2012-01-01', berlakuSampai: '2014-12-31',
    status: 'terkonfirmasi', diperbarui: '2012-01-01', peran: 'admin'
  },
  {
    id: 'fakta-ketua-baru', topik: 'kepengurusan ketua umum',
    pernyataan: 'Ketua Umum Pengurus Besar Pelajar Islam Indonesia adalah Kevin Prayoga, S.H., Periode 2026 - 2028.',
    sumber: 'Pengurus Besar PII', tautan: 'https://pbpii.or.id/kepengurusan', terbit: hariFakta,
    berlakuSejak: hariFakta, berlakuSampai: '',
    status: 'terkonfirmasi', diperbarui: hariFakta, peran: 'admin'
  },
  {
    id: 'fakta-ketua-besok', topik: 'kepengurusan ketua umum',
    pernyataan: 'Ketua Umum Pengurus Besar Pelajar Islam Indonesia adalah nama yang belum dilantik.',
    sumber: 'Rencana Munas', tautan: '', terbit: besokFakta,
    berlakuSejak: besokFakta, berlakuSampai: '',
    status: 'terkonfirmasi', diperbarui: besokFakta, peran: 'admin'
  },
  {
    id: 'fakta-ketua-usang', topik: 'kepengurusan ketua umum',
    pernyataan: 'Ketua Umum Pengurus Besar Pelajar Islam Indonesia adalah ketua yang sudah diganti.',
    sumber: 'Pengurus Besar PII', tautan: '', terbit: kemarinFakta,
    berlakuSejak: kemarinFakta, berlakuSampai: '',
    status: 'usang', diperbarui: kemarinFakta, peran: 'admin'
  }
]);

const ketuaFakta = gas.faktaCocok_('siapa ketua umum pb pii sekarang', 4);
check('hanya fakta yang masih berlaku ikut menjawab',
  ketuaFakta.map((item) => item.id), ['fakta-ketua-baru']);
check('masa berlaku ikut dikirim ke prompt', ketuaFakta[0].sejak, hariFakta);
check('sumber fakta ikut dikirim untuk disebut', ketuaFakta[0].sumber, 'Pengurus Besar PII');
check('separo kata kunci belum cukup untuk memakai fakta',
  gas.faktaCocok_('wartawan ketua', 4).length, 0);
check('fakta yang belum mulai berlaku tidak dipakai',
  gas.faktaBerlaku_({ pernyataan: 'x', status: 'terkonfirmasi', berlakuSejak: besokFakta }, hariFakta), false);
check('fakta tanpa masa berlaku dianggap selalu berjalan',
  gas.faktaBerlaku_({ pernyataan: 'x', status: 'terkonfirmasi' }, hariFakta), true);

const simpanFakta = request({
  action: 'faktaSimpan', token: 'ses-admin', ip: '198.51.100.120',
  fakta: {
    topik: 'Kontak Sekretariat', pernyataan: 'Sekretariat PB PII membuka pelayanan Senin sampai Jumat.',
    sumber: 'Pengurus Besar PII', tautan: 'https://pbpii.or.id/kontak', berlakuSejak: hariFakta
  }
});
check('admin dapat menyimpan fakta', simpanFakta.ok, true);
check('id fakta diturunkan dari topik dan tanggal berlaku',
  simpanFakta.data.id, 'fakta-kontak-sekretariat-' + hariFakta.replace(/-/g, ''));
check('topik disimpan dalam huruf kecil',
  gas.faktaDaftar_().some((item) => item.topik === 'kontak sekretariat'), true);
check('simpan ulang topik yang sama menambah baris, bukan menumpuk',
  request({
    action: 'faktaSimpan', token: 'ses-admin', ip: '198.51.100.120',
    fakta: {
      topik: 'Kontak Sekretariat', pernyataan: 'Sekretariat PB PII membuka pelayanan Selasa sampai Kamis.',
      sumber: 'Pengurus Besar PII', tautan: 'https://pbpii.or.id/kontak', berlakuSejak: hariFakta
    }
  }).data.id, simpanFakta.data.id);
check('fakta yang ditulis admin ikut terpakai',
  /Selasa/.test(String(gas.faktaCocok_('pelayanan sekretariat pb pii', 4)[0].pernyataan)), true);

check('fakta tanpa isi ditolak', request({
  action: 'faktaSimpan', token: 'ses-admin', ip: '198.51.100.121',
  fakta: { topik: 'kepengurusan', pernyataan: '   ', sumber: 'x' }
}).ok, false);
check('fakta tanpa sumber ditolak', /Sumber wajib/.test(String(request({
  action: 'faktaSimpan', token: 'ses-admin', ip: '198.51.100.121',
  fakta: { topik: 'kepengurusan', pernyataan: 'Ada apa ini', sumber: '' }
}).error)), true);
check('tautan bukan https ditolak', /https/.test(String(request({
  action: 'faktaSimpan', token: 'ses-admin', ip: '198.51.100.121',
  fakta: { topik: 'kepengurusan', pernyataan: 'Coba celah', sumber: 'x', tautan: 'javascript:alert(1)' }
}).error)), true);
check('masa berlaku terbalik ditolak', /berakhir setelah/.test(String(request({
  action: 'faktaSimpan', token: 'ses-admin', ip: '198.51.100.121',
  fakta: {
    topik: 'kepengurusan', pernyataan: 'Rentang salah', sumber: 'x',
    berlakuSejak: hariFakta, berlakuSampai: kemarinFakta
  }
}).error)), true);
check('fakta tidak bisa ditulis tanpa sesi admin', request({
  action: 'faktaSimpan', ip: '198.51.100.122',
  fakta: { topik: 'kepengurusan', pernyataan: 'Tanpa token', sumber: 'x' }
}).ok, false);
check('fakta dihapus lewat jalur admin', request({
  action: 'faktaHapus', token: 'ses-admin', id: simpanFakta.data.id
}).data.deleted, true);
check('fakta yang dihapus hilang dari daftar',
  gas.faktaDaftar_().some((item) => item.id === simpanFakta.data.id), false);

check('penanaman fakta tidak menimpa baris yang sudah ada', gas.faktaTanam_(), 0);
SHEETS.Fakta = [];
aturSetting('chairmanName', 'Kevin Prayoga, S.H.');
aturSetting('chairmanRole', 'Periode 2026 - 2028');
aturSetting('heroText', 'Pelajar Islam Indonesia berdiri pada 4 Mei 1947.');
aturSetting('footerText', 'Pengurus Besar — Pelajar Islam Indonesia · Jl. Menteng Raya No. 58, Jakarta Pusat');
aturSetting('tagline', 'Kepelajaran • Keislaman • Keindonesiaan');
const ditanam = gas.faktaTanam_();
check('sheet fakta kosong ditanami keterangan dari Settings', ditanam, 5);
check('hasil tanaman memakai ketua umum yang sekarang',
  /Kevin Prayoga/.test(String(gas.faktaCocok_('siapa ketua umum pb pii', 4)[0].pernyataan)), true);
check('alamat sekretariat ikut ditanam',
  /Menteng Raya/.test(String(gas.faktaCocok_('alamat kantor sekretariat pb pii', 4)[0].pernyataan)), true);
check('slogan ikut ditanam dan menjawab pertanyaan slogan',
  gas.faktaCocok_('apa slogan pb pii', 4)[0].pernyataan,
  'Slogan PB PII adalah Kepelajaran • Keislaman • Keindonesiaan.');
check('kata tagline dan semboyan menemukan baris slogan yang sama',
  [gas.faktaCocok_('apa tagline pb pii', 4)[0].topik, gas.faktaCocok_('semboyan pb pii', 4)[0].topik],
  ['slogan tagline semboyan pb pii', 'slogan tagline semboyan pb pii']);
check('periode kepengurusan ikut ditanam dari kolom peran',
  /Periode 2026 - 2028/.test(String(gas.faktaCocok_('periode kepengurusan pb pii', 4)[0].pernyataan)), true);
check('nama pendek pada Settings tidak menjadi keterangan yang sia-sia',
  gas.faktaDaftar_().some((item) => item.topik === 'nama resmi organisasi pb pii'), false);
check('tanaman kedua tidak menggandakan baris', gas.faktaTanam_(), 0);
check('tanaman beraut sinkron supaya cermin pengaturan bisa memperbaruinya',
  gas.faktaDaftar_().every((item) => item.peran === 'sinkron'), true);

SHEETS.Fakta = [];
aturSetting('chairmanRole', 'Ketua Umum Pengurus Besar Pelajar Islam Indonesia');
gas.faktaTanam_();
const ketuaTanam = String(gas.faktaCocok_('siapa ketua umum pb pii', 4)[0].pernyataan);
check('peran yang mengulang jabatan tidak ditulis dua kali',
  ketuaTanam.toLowerCase().split('ketua umum').length - 1, 1);
check('nama ketua umum tetap lengkap', /Kevin Prayoga, S\.H\.$/.test(ketuaTanam), true);

const tercoerce = gas.faktaDaftar_().find((item) => item.topik === 'sejarah berdiri');
check('tanggal tanaman sejarah tidak bergeser', tercoerce.berlakuSejak, '1947-05-04');
const tengahMalam = new Date(hariFakta + 'T00:00:00');
const barisKetuaTanam = rowsOf('Fakta').find((item) => item.topik === 'kepengurusan ketua umum');
barisKetuaTanam.berlakuSejak = tengahMalam;
barisKetuaTanam.terbit = tengahMalam.toISOString();
const kembali = gas.faktaCocok_('siapa ketua umum pb pii', 4)[0];
check('sel tanggal yang diubah Sheets dibaca sebagai hari yang sama', kembali.sejak, hariFakta);
check('stempel UTC dalam teks dikembalikan ke zona script', kembali.terbit, hariFakta);

check('rujukan tamu berisi fakta, bukan berkas', (() => {
  const tamu = request({ action: 'pustakaKonteks', q: 'siapa ketua umum pb pii', ip: '198.51.100.123' });
  return [tamu.ok, tamu.data.hasil.length, tamu.data.fakta.length > 0];
})(), [true, 0, true]);
check('aksi pustaka lain untuk tamu tetap ditolak', /khusus akun/.test(String(
  request({ action: 'pustakaList', ip: '198.51.100.123' }).error)), true);

/* ------------------------------------------------------------------ #157
   Penyelarasan berkala data resmi dari aplikasi ini sendiri ke sheet Fakta. */
const kemarinSinkron = new Date(Date.now() - 2 * 86400000).toISOString();
const surelLama = 'fakta-email-sekretariat-pb-pii-' + hariFakta.replace(/-/g, '');
const hariSebelumFakta = new Date(Date.parse(hariFakta + 'T12:00:00') - 86400000)
  .toLocaleDateString('en-CA');
SHEETS.Fakta.push({
  id: surelLama,
  topik: 'email sekretariat pb pii',
  pernyataan: 'Surel resmi Pengurus Besar Pelajar Islam Indonesia adalah lama@pbpii.or.id.',
  sumber: 'Pengaturan situs pbpii.or.id', tautan: 'https://pbpii.or.id/',
  terbit: '', berlakuSejak: kemarinSinkron.slice(0, 10), berlakuSampai: '',
  status: 'terkonfirmasi', diperbarui: kemarinSinkron, peran: 'sinkron'
});

aturSetting('contactEmail', 'sekretariat@pbpii.or.id');

/* Satu laporan kegiatan yang menyebut ketua, periode, alamat, dan surel. Tiga
   di antaranya sudah dipegang Settings, jadi hanya periode yang boleh menjadi
   usulan baru — dan usulan artikel tidak pernah mengesahkan dirinya sendiri. */
SHEETS.Articles = [{
  id: 'a-resmi', title: 'Rapat Terbatas PB PII', slug: 'rapat-terbatas', category: 'Berita',
  excerpt: '', coverImage: '', author: 'PB PII', status: 'published', orgId: '',
  createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z',
  content: '<p>Rapat Terbatas membahas agenda kaderisasi Pengurus Besar Periode 2026 &ndash; 2028.</p>'
    + '<p>Ketua Umum adalah Badriah Nur, S.Pd.</p>'
    + '<p>Sekretariat di Jl. Diponegoro No. 12, Jakarta Pusat. Surel: panitia@pbpii.or.id</p>'
}];

check('html laman dibersihkan sebelum dicari polanya',
  gas.faktaTeksHtml_('<p>A &amp; B</p><script>var x=1<\/script><div>C&nbsp;D</div>'), 'A & B C D');
check('nama jabatan bukan nama orang', gas.faktaNama_('Ketua Umum PB'), '');
check('dua kata berhuruf besar diterima sebagai nama', gas.faktaNama_('Kevin Prayoga,'), 'Kevin Prayoga');

const lamanResmi = gas.faktaArtikelResmi_();
check('artikel terbit dibaca dari lembar aplikasi sendiri', lamanResmi.length, 1);
check('tautan artikel memakai alamat baca yang benar-benar dipakai situs',
  lamanResmi[0].tautan, 'https://pbpii.or.id/?artikel=rapat-terbatas');
check('artikel draf tidak ikut dibaca', (() => {
  SHEETS.Articles.push({ ...SHEETS.Articles[0], id: 'a-draf', slug: 'draf', status: 'draft' });
  const jumlah = gas.faktaArtikelResmi_().length;
  SHEETS.Articles.pop();
  return jumlah;
})(), 1);
check('settings dibaca sebagai nilai berstruktur, bukan ditebak dari teks',
  gas.faktaIdentitas_({ tagline: 'Uji Slogan', chairmanName: '', chairmanRole: '' })
    .map((item) => [item.topik, item.pernyataan, item.status]),
  [['slogan tagline semboyan pb pii', 'Slogan PB PII adalah Uji Slogan.', 'terkonfirmasi']]);

const panggilanSebelum = http.calls.length;
const sinkronSatu = request({ action: 'faktaSinkron', token: 'ses-admin', ip: '198.51.100.190' });
check('penyelarasan data resmi berjalan dari dasbor', sinkronSatu.ok, true);
check('penyelarasan tidak memanggil keluar sama sekali', http.calls.length, panggilanSebelum);
check('keterangan baru ditambah, yang tergantikan ditandai usang',
  [sinkronSatu.data.baru, sinkronSatu.data.diganti, sinkronSatu.data.sama], [1, 1, 3]);
check('penyelarasan pertama tidak mengusulkan apa pun untuk ditinjau',
  sinkronSatu.data.tinjauan.length, 0);
check('baris hasil penyelarasan ditandai sinkron dan menunjuk pengaturan situs', (() => {
  const surel = gas.faktaDaftar_().find((item) =>
    item.topik === 'email sekretariat pb pii' && item.status === 'terkonfirmasi');
  return [surel.peran, surel.sumber, surel.tautan];
})(), ['sinkron', 'Pengaturan situs pbpii.or.id', 'https://pbpii.or.id/']);
check('baris baru tidak menimpa arsip yang id-nya mirip', (() => {
  const baru = gas.faktaDaftar_().find((item) =>
    item.topik === 'email sekretariat pb pii' && item.status === 'terkonfirmasi');
  return [baru.id === surelLama, baru.id.indexOf(surelLama) === 0];
})(), [false, true]);
check('baris sinkron lama ditandai usang, bukan dihapus', (() => {
  const lama = gas.faktaDaftar_().find((item) => /lama@pbpii/.test(item.pernyataan));
  return [lama.status, lama.berlakuSampai, lama.id === surelLama];
})(), ['usang', hariSebelumFakta, true]);
check('keterangan usang tidak lagi menjawab pertanyaan',
  /lama@pbpii/.test(JSON.stringify(gas.faktaCocok_('email sekretariat pb pii', 4))), false);
check('surel terbaru yang menjawab pertanyaan',
  /sekretariat@pbpii\.or\.id/.test(String(gas.faktaCocok_('email sekretariat pb pii', 4)[0].pernyataan)), true);

const periodeUsulan = gas.faktaDaftar_().find((item) => item.topik === 'periode kepengurusan pb pii');
check('periode yang hanya disebut artikel masuk sebagai usulan menunggu',
  [periodeUsulan.status, periodeUsulan.peran, periodeUsulan.sumber, periodeUsulan.berlaku],
  ['menunggu', 'sinkron', 'Artikel resmi pbpii.or.id', false]);
check('usulan artikel belum boleh menjawab pertanyaan',
  gas.faktaCocok_('periode kepengurusan pb pii', 4).length, 0);
check('pengaturan situs mengalahkan artikel untuk topik yang sama',
  [/Badriah/, /Diponegoro/, /panitia@pbpii/].map((pola) => pola.test(JSON.stringify(gas.faktaDaftar_()))),
  [false, false, false]);
check('keterangan ketua umum tetap milik pengurus besar, bukan laporan kegiatan', (() => {
  const ketua = gas.faktaDaftar_().find((item) =>
    item.topik === 'kepengurusan ketua umum' && item.status === 'terkonfirmasi');
  return [ketua.peran, /Kevin Prayoga/.test(ketua.pernyataan)];
})(), ['sinkron', true]);

const sahPeriode = request({
  action: 'faktaSimpan', token: 'ses-admin', ip: '198.51.100.194',
  fakta: {
    id: periodeUsulan.id, topik: periodeUsulan.topik, pernyataan: periodeUsulan.pernyataan,
    sumber: periodeUsulan.sumber, tautan: periodeUsulan.tautan, status: 'terkonfirmasi'
  }
});
check('usulan artikel baru menjawab setelah pengurus mengesahkannya',
  [sahPeriode.ok, gas.faktaCocok_('periode kepengurusan pb pii', 4)[0].topik],
  [true, 'periode kepengurusan pb pii']);

/* Usulan yang belum disahkan tidak boleh memensiunkan keterangan yang hidup. */
const konteksUji = gas.faktaKonteks_(hariFakta);
const hasilUji = { baru: 0, diganti: 0, sama: 0, tinjauan: [] };
const barisSebelumUji = rowsOf('Fakta').length;
gas.faktaTerapkan_({
  topik: 'email sekretariat pb pii',
  pernyataan: 'Surel resmi Pengurus Besar Pelajar Islam Indonesia adalah panitia@pbpii.or.id.',
  inti: 'panitia@pbpii.or.id', sumber: 'Artikel resmi pbpii.or.id',
  tautan: 'https://pbpii.or.id/?artikel=rapat-terbatas', terbit: hariFakta, status: 'menunggu'
}, konteksUji, hasilUji);
check('usulan artikel tidak memensiunkan surel yang sudah terkonfirmasi',
  [hasilUji.baru, hasilUji.diganti, hasilUji.tinjauan.length, rowsOf('Fakta').length],
  [0, 0, 1, barisSebelumUji]);
check('surel terkonfirmasi tetap yang menjawab setelah usulan masuk',
  /sekretariat@pbpii\.or\.id/.test(String(gas.faktaCocok_('email sekretariat pb pii', 4)[0].pernyataan)), true);

const panggilanDua = http.calls.length;
check('pacu harian tidak menyelaraskan ulang pada hari yang sama', gas.faktaSinkron().lewat, true);
check('jalur otomatis hemat: tidak ada permintaan keluar', http.calls.length, panggilanDua);
check('penyelarasan paksa dari dasbor tetap berjalan',
  request({ action: 'faktaSinkron', token: 'ses-admin', ip: '198.51.100.191' }).data.sama > 0, true);

aturSetting('faktaSinkronAktif', 'false');
const barisSebelumMati = rowsOf('Fakta').length;
const panggilanTiga = http.calls.length;
const mati = request({ action: 'faktaSinkron', token: 'ses-admin', ip: '198.51.100.192' });
check('sakelar dasbor menghentikan penyelarasan otomatis', mati.data.aktif, false);
check('sakelar mati tidak menulis baris dan tidak memanggil keluar',
  [rowsOf('Fakta').length, http.calls.length], [barisSebelumMati, panggilanTiga]);
aturSetting('faktaSinkronAktif', 'true');

/* Menyimpan pengaturan adalah tindakan langsung pengurus, jadi cerminnya ikut
   diperbarui saat itu juga — slogan baru tidak perlu menunggu job pagi. */
const simpanCermin = request({
  action: 'saveSettings', token: 'ses-admin', ip: '198.51.100.195',
  settings: { tagline: 'PII Level Up' }
});
check('menyimpan pengaturan berhasil', simpanCermin.ok, true);
check('slogan baru langsung dipakai Tanya PII tanpa menunggu job pagi',
  gas.faktaCocok_('apa slogan pb pii', 4)[0].pernyataan, 'Slogan PB PII adalah PII Level Up.');
check('slogan lama diarsipkan, bukan dihapus', (() => {
  const lama = rowsOf('Fakta').find((item) => /Kepelajaran/.test(String(item.pernyataan)));
  return [lama.status, lama.berlakuSampai];
})(), ['usang', hariSebelumFakta]);
const barisSebelumCermin = rowsOf('Fakta').length;
request({
  action: 'saveSettings', token: 'ses-admin', ip: '198.51.100.196',
  settings: { tagline: 'PII Level Up' }
});
check('menyimpan nilai yang sama tidak menulis baris baru', rowsOf('Fakta').length, barisSebelumCermin);
request({
  action: 'saveSettings', token: 'ses-admin', ip: '198.51.100.197',
  settings: { tagline: 'Kepelajaran • Keislaman • Keindonesiaan' }
});
check('cermin mengikuti pengaturan yang dikembalikan',
  gas.faktaCocok_('apa slogan pb pii', 4)[0].pernyataan,
  'Slogan PB PII adalah Kepelajaran • Keislaman • Keindonesiaan.');
check('cermin pengaturan tidak mengusulkan artikel untuk ditinjau',
  request({ action: 'notifList', token: 'ses-admin', ip: '198.51.100.214' }).data.notifikasi
    .filter((item) => item.jenis === 'fakta').length, 0);

const pemicuSebelum = pemicu.length;
check('pacu dipasang sekali dengan nama fungsi yang benar',
  [gas.pastikanPacuFakta_(), pemicu.length - pemicuSebelum], ['terpasang', 1]);
check('pemasangan ulang tidak menghasilkan job ganda',
  [gas.pastikanPacuFakta_(), pemicu.length - pemicuSebelum], ['sudah terpasang', 1]);
check('pacu dijadwalkan harian', [pemicu[pemicu.length - 1].hari, pemicu[pemicu.length - 1].jam], [1, 3]);

// ------------------------------------------------------------------ laporan

function captureError(run) {
  try {
    run();
    return null;
  } catch (error) {
    return String(error && error.message ? error.message : error);
  }
}

/* --------------------------------------------- notifikasi internal */

check('setup mengenal sheet notifikasi',
  gas.SHEET_SCHEMA.some((entry) => entry[0] === 'Notifikasi'), true);

const IP_KABAR = '198.51.100.210';
const kotakAwal = request({ action: 'notifList', token: 'ses-pd', ip: IP_KABAR });
const suratMasuk = kotakAwal.data.notifikasi.filter((item) => item.jenis === 'surat');
check('surat yang terkirim muncul di kotak lembaga tujuan', suratMasuk.length, 2);
check('kabar surat membawa subjek aslinya',
  suratMasuk.some((item) => item.isi === 'Permohonan koordinasi'), true);
const RUTE_KANONIK = /^\/(?:app(?:\/(?:feed|profil|acara|ibadah|tanya|pustaka|notifikasi))?|admin|lembaga)(?:[?#]|$)/;
check('kabar hanya menautkan rute kanonik aplikasi',
  kotakAwal.data.notifikasi.every((item) => !item.tautan || RUTE_KANONIK.test(item.tautan)), true);
check('tautan lama dinormalisasi sebelum sampai ke browser', [
  gas.notifTautan_('feed.html?kabar=abc'),
  gas.notifTautan_('profil.html?u=uji'),
  gas.notifTautan_('admin.html?halaman=lembaga'),
  gas.notifTautan_('lembaga.html?halaman=surat&letter=L1'),
  gas.notifTautan_('acara.html?event=act-1')
], ['/app/feed?kabar=abc', '/app/profil?u=uji', '/admin?halaman=lembaga',
  '/lembaga?halaman=surat&letter=L1', '/app/acara?event=act-1']);
check('tautan berbahaya dan rute asing ditolak', [
  gas.notifTautan_('https://luar.test/app'),
  gas.notifTautan_('javascript:alert(1)'),
  gas.notifTautan_('data:text/html,a'),
  gas.notifTautan_('//luar.test'),
  gas.notifTautan_('feed.html?kabar=x&u=https://luar.test'),
  gas.notifTautan_('halaman-baru.html')
], ['', '', '', '', '', '']);
check('hitung belum dibaca memakai baris yang belum bertanggal baca',
  kotakAwal.data.belumDibaca, kotakAwal.data.notifikasi.length);

const satuKabar = suratMasuk[0].id;
const dibacaSatu = request({ action: 'notifRead', token: 'ses-pd', id: satuKabar, ip: IP_KABAR });
check('satu kabar dapat ditandai dibaca',
  [dibacaSatu.data.ditandai, dibacaSatu.data.belumDibaca],
  [1, kotakAwal.data.belumDibaca - 1]);
check('tanggal baca tersimpan pada barisnya',
  rowsOf('Notifikasi').find((baris) => baris.id === satuKabar).dibaca !== '', true);
check('kabar yang sudah dibaca tidak dihitung ulang',
  request({ action: 'notifRead', token: 'ses-pd', id: satuKabar, ip: IP_KABAR }).data.ditandai, 0);
check('lembaga lain tidak dapat menandai kabar bukan miliknya',
  request({ action: 'notifRead', token: 'ses-poltek', id: satuKabar, ip: IP_KABAR }).data.ditandai, 0);
check('kotak lembaga lain tidak menampung surat yang bukan tujuannya',
  request({ action: 'notifList', token: 'ses-poltek', ip: IP_KABAR }).data.notifikasi
    .filter((item) => item.jenis === 'surat').length, 0);

/* Id kabar sosial memuat jenis, target, dan kunci actor. Panjangnya bisa 86
   karakter (notif-suka-<uuid>-k:<uuid>), jadi pemotongan 80 karakter dulu
   membuat notifRead gagal diam-diam pada notifikasi Feed/Story. */
const idSosialPanjang = 'notif-suka-' + 'a'.repeat(36) + '-k:' + 'b'.repeat(36);
gas.notifKirim_('o:pd-pontianak', {
  judul: 'Suka cerita', isi: 'Uji id panjang', tautan: 'feed.html?cerita=x', jenis: 'suka-cerita'
}, idSosialPanjang);
check('id notifikasi sosial panjang tetap dikenal saat ditandai dibaca', [
  request({ action: 'notifRead', token: 'ses-pd', id: idSosialPanjang, ip: IP_KABAR }).data.ditandai,
  rowsOf('Notifikasi').find((baris) => baris.id === idSosialPanjang).dibaca !== ''
], [1, true]);

const kotakAdmin = request({ action: 'notifList', token: 'ses-admin', ip: '198.51.100.215' });
check('tamu tidak dapat membuka kotak kabar',
  request({ action: 'notifList', ip: '198.51.100.216' }).ok, false);

/* Pengurus menyunting alamat sekretariat lewat dasbor dengan nilai yang berbeda
   dari pengaturan situs; penyelarasan berikutnya tidak menimpa barisnya tetapi
   wajib mengabari admin. */
const alamatKelola = gas.faktaDaftar_().find((item) =>
  item.topik === 'kantor sekretariat pb pii alamat' && item.status === 'terkonfirmasi');
const suntingAlamat = request({
  action: 'faktaSimpan', token: 'ses-admin', ip: '198.51.100.198',
  fakta: {
    id: alamatKelola.id, topik: alamatKelola.topik,
    pernyataan: 'Sekretariat PB PII di Jl. Diponegoro No. 1, Jakarta Pusat.',
    sumber: 'Notulen rapat pengurus', status: 'terkonfirmasi'
  }
});
check('suntingan pengurus menjadikan baris itu miliknya, bukan mesin',
  [suntingAlamat.ok, gas.faktaDaftar_().find((item) => item.id === alamatKelola.id).peran],
  [true, 'admin']);
const tinjauanSinkron = request({ action: 'faktaSinkron', token: 'ses-admin', ip: '198.51.100.193' });
check('penyelarasan melaporkan selisih dengan baris kelolaan pengurus',
  tinjauanSinkron.data.tinjauan.length, 1);
check('baris kelolaan pengurus tidak ditimpa meskipun berbeda',
  /Diponegoro No\. 1,/.test(String(gas.faktaCocok_('alamat kantor sekretariat pb pii', 4)[0].pernyataan)), true);
check('kotak admin berisi kabar bahwa ada data resmi yang perlu ditinjau',
  request({ action: 'notifList', token: 'ses-admin', ip: '198.51.100.215' }).data.notifikasi
    .filter((item) => item.jenis === 'fakta').length, 1);
check('penyelarasan ulang pada hari yang sama tidak menambah kabar kedua', (() => {
  request({ action: 'faktaSinkron', token: 'ses-admin', ip: '198.51.100.193' });
  return request({ action: 'notifList', token: 'ses-admin', ip: '198.51.100.215' }).data.notifikasi
    .filter((item) => item.jenis === 'fakta').length;
})(), 1);

/* Kabar yang tidak membuka apa pun sama saja dengan tombol mati, jadi alamat
   halamannya ikut diperiksa terhadap HTML dasbor yang sebenarnya. */
const halamanBacan = new Map();
const bacaHalaman = (nama) => {
  if (!halamanBacan.has(nama)) {
    try {
      halamanBacan.set(nama, readFileSync(new URL('../' + nama, import.meta.url), 'utf8'));
    } catch {
      halamanBacan.set(nama, '');
    }
  }
  return halamanBacan.get(nama);
};
const HALAMAN_KANONIK = {
  '/app': 'index.html', '/app/feed': 'feed.html', '/app/profil': 'profil.html',
  '/app/acara': 'acara.html', '/app/ibadah': 'ibadah.html', '/app/tanya': 'tanya.html',
  '/app/pustaka': 'pustaka.html', '/app/notifikasi': 'index.html',
  '/admin': 'admin.html', '/lembaga': 'lembaga.html'
};
const daftarTautan = [...new Set(rowsOf('Notifikasi')
  .map((baris) => gas.notifTautan_(baris.tautan)).filter(Boolean))];
const tautanPatah = daftarTautan.filter((tautan) => {
  const [path, tanya = ''] = tautan.split('?');
  const isi = bacaHalaman(HALAMAN_KANONIK[path] || path.replace(/^\//, ''));
  if (!isi) return true;
  const halaman = new URLSearchParams(tanya).get('halaman');
  return halaman ? !isi.includes('id="page-' + halaman + '"') : false;
});
check('tautan kabar menunjuk halaman serta tab yang benar-benar ada',
  [...new Set(tautanPatah)].join(', '), '');
check('kabar surat membuka tab surat tempat surat itu berada',
  daftarTautan.filter((tautan) => tautan.indexOf('/lembaga?halaman=surat&letter=') === 0).length >= 2, true);

const jumlahJenis = (hasil, jenis) => hasil.data.notifikasi.filter((item) => item.jenis === jenis).length;
const sukaSebelum = jumlahJenis(request({ action: 'notifList', token: 'ses-kuota', ip: IP_KUOTA }), 'suka');
request({ action: 'feedLike', token: 'ses-rozak', id: 'pos-profil-kuota', ip: IP_ROZAK });
check('suka pada kabar kader masuk ke kotak penulisnya',
  jumlahJenis(request({ action: 'notifList', token: 'ses-kuota', ip: IP_KUOTA }), 'suka') - sukaSebelum, 1);
request({ action: 'feedLike', token: 'ses-kuota', id: 'pos-profil-kuota', ip: IP_ROZAK });
check('menyukai kabar sendiri tidak menghasilkan kabar',
  jumlahJenis(request({ action: 'notifList', token: 'ses-kuota', ip: IP_KUOTA }), 'suka') - sukaSebelum, 1);
const balasSebelum = jumlahJenis(request({ action: 'notifList', token: 'ses-kuota', ip: IP_KUOTA }), 'balasan');
request({ action: 'feedComment', token: 'ses-rozak', id: 'pos-profil-kuota', text: 'Insight bagus', ip: IP_ROZAK });
check('balasan pada kabar ikut mengabari penulisnya',
  jumlahJenis(request({ action: 'notifList', token: 'ses-kuota', ip: IP_KUOTA }), 'balasan') - balasSebelum, 1);

/* Kabar sosial membawa identitas pengirim dan target dari server, bukan dari
   judul yang ditebak browser. */
gas.notifKirim_('k:kader-kuota', {
  jenis: 'suka', judul: 'Kabar Anda disukai', isi: 'Cuplikan kabar',
  tautan: 'feed.html?kabar=pos-profil-kuota', actorKey: 'k:kader-rozak',
  actorName: 'Kader Rozak', actorPicture: 'https://example.test/ava.png',
  targetType: 'post', targetId: 'pos-profil-kuota',
  grupKunci: 'suka:post:pos-profil-kuota'
}, 'notif-metadata-uji');
const kabarMeta = gas.notifTampilan_([rowsOf('Notifikasi')
  .find((baris) => baris.id === 'notif-metadata-uji')])[0];
check('kabar sosial menyimpan pengirim, target, dan kunci grup', [
  kabarMeta.actorKey, kabarMeta.actorName, kabarMeta.targetType,
  kabarMeta.targetId, kabarMeta.grupKunci, kabarMeta.tautan, kabarMeta.targetHilang
], ['k:kader-rozak', 'Kader Rozak', 'post', 'pos-profil-kuota',
  'suka:post:pos-profil-kuota', '/app/feed?kabar=pos-profil-kuota', false]);
gas.notifKirim_('k:kader-kuota', {
  jenis: 'suka', judul: 'Kabar lama', isi: 'Cuplikan', tautan: 'feed.html?kabar=hilang',
  targetType: 'post', targetId: 'pos-tidak-ada', grupKunci: 'suka:post:pos-tidak-ada'
}, 'notif-hilang-uji');
const kabarHilang = gas.notifTampilan_([rowsOf('Notifikasi')
  .find((baris) => baris.id === 'notif-hilang-uji')])[0];
check('kabar dengan target terhapus ditandai dan dialihkan ke umpan',
  [kabarHilang.targetHilang, kabarHilang.tautan], [true, '/app/feed']);
check('kabar menyebut kader memakai daftar username yang sebenarnya', (() => {
  const kotak = () => rowsOf('Notifikasi').filter((baris) => baris.untuk === 'k:kader-kuota').length;
  const sebelum = kotak();
  const terkirim = gas.notifSebut_('Halo @kuota-pii, mari diskusi.', gas.actorOf_('ses-rozak'), {
    judul: 'Uji sebutan', tautan: 'feed.html?kabar=x', targetType: 'post', targetId: 'x'
  });
  const kabar = rowsOf('Notifikasi').find((baris) => baris.id === 'notif-sebut-kader-kuota');
  return [terkirim, kotak() - sebelum, kabar && kabar.actorName, kabar && kabar.tautan];
})(), [1, 1, 'Rozak Abdurrahman', '/app/feed?kabar=x']);

/* Riwayat kabar dibaca per halaman: badge memakai hitungan seluruh kotak,
   daftar hanya memuat potongan yang diminta. */
seed('Notifikasi', Array.from({ length: 35 }, (_, i) => ({
  id: `notif-halaman-${i}`, untuk: 'k:kader-panjang', jenis: 'info',
  judul: `Kabar ${i}`, isi: 'Isi kabar', tautan: '/app/feed',
  dibuat: `${today}T09:${String(i % 60).padStart(2, '0')}:00.000Z`, dibaca: ''
})));
const halaman1 = request({ action: 'notifList', token: 'ses-panjang', ip: '198.51.100.231', batas: 30, offset: 0 }).data;
const halaman2 = request({ action: 'notifList', token: 'ses-panjang', ip: '198.51.100.232', batas: 30, offset: 30 }).data;
check('riwayat notifikasi dibagi per halaman', [
  halaman1.notifikasi.length, halaman1.punyaLebih, halaman2.notifikasi.length,
  halaman2.punyaLebih, halaman2.offset
], [30, true, 5, false, 30]);
check('badge tetap menghitung seluruh kabar yang belum dibaca',
  [halaman1.belumDibaca, halaman2.belumDibaca], [halaman1.belumDibaca, halaman1.belumDibaca]);
const idsHalaman = halaman1.notifikasi.slice(0, 2).map((item) => item.id);
const tandaiBeberapa = request({
  action: 'notifRead', token: 'ses-panjang', ip: '198.51.100.233', ids: idsHalaman
}).data;
check('beberapa kabar dapat ditandai dibaca sekaligus',
  [tandaiBeberapa.ditandai, tandaiBeberapa.belumDibaca],
  [2, halaman1.belumDibaca - 2]);

const sebelumUji = rowsOf('Notifikasi').length;
gas.notifKirim_('o:pb-pii', { judul: 'Uji kotak', isi: 'Isi uji', tautan: 'https://luar.example' }, 'notif-uji-1');
gas.notifKirim_('o:pb-pii', { judul: 'Uji kotak', isi: 'Isi uji', tautan: 'https://luar.example' }, 'notif-uji-1');
check('satu pemicu yang berjalan ulang tidak menumpuk kabar yang sama',
  rowsOf('Notifikasi').length, sebelumUji + 1);
check('tautan luar tidak pernah dipakai sebagai alamat kabar',
  rowsOf('Notifikasi').find((baris) => baris.id === 'notif-uji-1').tautan, '');
check('pembatas laju disiapkan untuk pembacaan kotak',
  Boolean(gas.RATE_RULES['notif-baca']), true);

let kotakLolos = 0;
let kotakTerbatas = 0;
for (let i = 0; i < gas.RATE_RULES['notif-baca'].limit + 2; i += 1) {
  const hasil = request({ action: 'notifList', token: 'ses-admin', ip: '198.51.100.219' });
  if (hasil.ok) kotakLolos += 1;
  else kotakTerbatas += 1;
}
check('membuka kotak kabar dibatasi per alamat IP',
  [kotakLolos, kotakTerbatas], [gas.RATE_RULES['notif-baca'].limit, 2]);

/* ------------------------------------------- pesan langsung antar kader */

const namaRozakDm = rowsOf('Kaders').find((row) => row.id === 'kader-rozak').name;
check('setup mengenal sheet pesan kader',
  gas.SHEET_SCHEMA.some((entry) => entry[0] === gas.APP.SHEET_CHAT_KADER), true);
check('pembatas laju pesan kader disiapkan', [
  Boolean(gas.RATE_RULES['dm-baca']), Boolean(gas.RATE_RULES['dm-tulis']), Boolean(gas.RATE_RULES['dm-tulis-ip'])
], [true, true, true]);
check('tamu tidak dapat membuka daftar pesan',
  request({ action: 'dmList', ip: IP_ROZAK }).ok, false);
check('lembaga dapat memakai pesan langsung',
  request({ action: 'dmList', token: 'ses-pd', ip: IP_KABAR }).ok, true);
check('aksi pesan asing ditolak di pintu masuk',
  request({ action: 'dmHalo', token: 'ses-rozak', ip: IP_ROZAK }).error,
  'Aksi pesan tidak dikenal.');
check('kader tidak dapat mengirim pesan ke diri sendiri',
  request({ action: 'dmSend', token: 'ses-rozak', kaderId: 'kader-rozak', isi: 'Halo', ip: IP_ROZAK }).error,
  'Tidak bisa mengirim pesan ke diri sendiri.');
check('penerima yang tidak terdaftar ditolak',
  request({ action: 'dmSend', token: 'ses-rozak', kaderId: 'kader-tidak-ada', isi: 'Halo', ip: IP_ROZAK }).error,
  'Penerima pesan tidak dikenal.');
check('isi pesan kosong ditolak',
  request({ action: 'dmSend', token: 'ses-rozak', kaderId: 'kader-kuota', isi: '   ', ip: IP_ROZAK }).error,
  'Isi pesan wajib diisi.');
check('daftar pesan awal kosong',
  request({ action: 'dmList', token: 'ses-kuota', ip: IP_KUOTA }).data.daftar.length, 0);

const dmKirimPertama = request({
  action: 'dmSend', token: 'ses-rozak', kaderId: 'kader-kuota',
  isi: 'Halo, ini pesan langsung.', ip: IP_ROZAK
});
check('pesan lintas kader tersimpan',
  [dmKirimPertama.ok, dmKirimPertama.data.pesan.mine, dmKirimPertama.data.pesan.isi],
  [true, true, 'Halo, ini pesan langsung.']);
const barisDmPertama = rowsOf('ChatKader').find((row) => row.id === dmKirimPertama.data.pesan.id);
check('identitas pengirim dan penerima berasal dari token', [
  barisDmPertama.dari, barisDmPertama.kepada, barisDmPertama.status
], ['k:kader-rozak', 'k:kader-kuota', 'terkirim']);

const dmDaftarKuota = request({ action: 'dmList', token: 'ses-kuota', ip: IP_KUOTA }).data;
check('penerima melihat satu pesan belum dibaca', dmDaftarKuota.belum, 1);
check('daftar memakai nama dan fields yang dipakai antarmuka', [
  dmDaftarKuota.daftar.length, dmDaftarKuota.daftar[0].id,
  dmDaftarKuota.daftar[0].name, dmDaftarKuota.daftar[0].last
], [1, 'kader-rozak', namaRozakDm, 'Halo, ini pesan langsung.']);

const dmUtasKuota = request({
  action: 'dmThread', token: 'ses-kuota', kaderId: 'kader-rozak', ip: IP_KUOTA
}).data;
check('utas memakai bentuk respons frontend', [
  dmUtasKuota.kader.id, dmUtasKuota.pesan.length,
  dmUtasKuota.pesan[0].mine, dmUtasKuota.pesan[0].isi,
  Date.parse(dmUtasKuota.pesan[0].waktu) > 0
], ['kader-rozak', 1, false, 'Halo, ini pesan langsung.', true]);
check('pesan masuk ditandai dibaca oleh penerima',
  request({ action: 'dmRead', token: 'ses-kuota', kaderId: 'kader-rozak', ip: IP_KUOTA }).data.ditandai, 1);
check('penandaan dibaca tidak dihitung ulang',
  request({ action: 'dmRead', token: 'ses-kuota', kaderId: 'kader-rozak', ip: IP_KUOTA }).data.ditandai, 0);

const dmBalasan = request({
  action: 'dmSend', token: 'ses-kuota', kaderId: 'kader-rozak',
  isi: 'Halo balik, siap.', ip: IP_KUOTA
});
const dmUtasRozak = request({
  action: 'dmThread', token: 'ses-rozak', kaderId: 'kader-kuota', ip: IP_ROZAK
}).data;
check('balasan masuk ke percakapan yang sama', [
  dmBalasan.ok, dmUtasRozak.pesan.length, dmUtasRozak.pesan[1].mine, dmUtasRozak.pesan[1].isi
], [true, 2, false, 'Halo balik, siap.']);
check('daftar pengirim menampilkan balasan terakhir',
  request({ action: 'dmList', token: 'ses-rozak', ip: IP_ROZAK }).data.daftar[0].last,
  'Halo balik, siap.');
check('kader lain tidak dapat menandai percakapan orang lain',
  request({ action: 'dmRead', token: 'ses-kuota', kaderId: 'kader-rozak', ip: IP_KUOTA }).data.ditandai, 0);

const kabarDm = request({ action: 'notifList', token: 'ses-kuota', ip: IP_KUOTA })
  .data.notifikasi.filter((item) => item.jenis === 'pesan');
check('pesan langsung memberi kabar ke kotak penerima', [
  kabarDm.length, kabarDm[0].actorName, kabarDm[0].grupKunci.indexOf('pesan:k:') === 0
], [1, namaRozakDm, true]);
check('tautan kabar pesan memakai rute kanonik', kabarDm[0].tautan, '/app/feed?chat=kader-rozak');

/* Voice note DM: berkas diunggah dulu, lalu penandanya dikirim lewat dmSend. */
check('pembatas laju rekaman suara disiapkan', [
  Boolean(gas.RATE_RULES['dm-audio']), Boolean(gas.RATE_RULES['dm-audio-ip'])
], [true, true]);
const suaraUji = Buffer.from('isi rekaman uji webm').toString('base64');
const vnUnggah = request({
  action: 'dmAudio', token: 'ses-rozak', data: suaraUji,
  mime: 'audio/webm', durasi: 6, ip: IP_ROZAK
});
check('rekaman suara DM tersimpan sebagai berkas', [
  vnUnggah.ok, vnUnggah.data.mime, vnUnggah.data.durasi,
  /^https:\/\/drive\.usercontent\.google\.com\/download\?id=/.test(vnUnggah.data.url || '')
], [true, 'audio/webm', 6, true]);
check('jenis berkas rekaman asing ditolak', request({
  action: 'dmAudio', token: 'ses-rozak', data: suaraUji,
  mime: 'video/mp4', durasi: 6, ip: IP_ROZAK
}).error, 'Jenis rekaman suara tidak dikenal.');
check('durasi rekaman di luar batas ditolak', request({
  action: 'dmAudio', token: 'ses-rozak', data: suaraUji,
  mime: 'audio/webm', durasi: 121, ip: IP_ROZAK
}).error, 'Waktu rekaman tidak valid.');
const vnIsi = 'VN|6|' + vnUnggah.data.url;
const vnKirim = request({
  action: 'dmSend', token: 'ses-rozak', kaderId: 'kader-kuota', isi: vnIsi, ip: IP_ROZAK
});
check('penanda voice note dikirim apa adanya', [
  vnKirim.ok, vnKirim.data.pesan.isi
], [true, vnIsi]);
const kabarVn = request({ action: 'notifList', token: 'ses-kuota', ip: IP_KUOTA })
  .data.notifikasi.filter((item) => item.jenis === 'pesan')[0];
check('kabar voice note tidak membocorkan tautan berkas', [
  kabarVn?.isi, Boolean(kabarVn?.isi?.includes(vnUnggah.data.url))
], ['Voice note (6 detik)', false]);

const gagalKesehatan = request({ action: 'kesehatanSistem', token: 'ses-bukan-admin' });
check('pemeriksaan kesehatan khusus pengelola', [gagalKesehatan.ok, /sesi berakhir/i.test(gagalKesehatan.error || '')], [false, true]);

const kesehatan = request({ action: 'kesehatanSistem', token: 'ses-admin' }).data;
const teksKesehatan = JSON.stringify(kesehatan);
check('temuan kesehatan memakai kalimat pengurus, bukan istilah teknis',
  [/SPREADSHEET_ID/i, /Apps Script/i, /Vercel/i, /setup\(\)/i, /PB PII >/i, /proxy/i].map((pola) => pola.test(teksKesehatan)),
  [false, false, false, false, false, false]);
check('pemeriksaan kesehatan tidak pernah membuka ID basis data',
  ['spreadsheetId' in kesehatan, teksKesehatan.includes(String(properti[gas.APP.PROP_SPREADSHEET_ID] || '∅'))],
  [false, false]);
check('angka kesehatan memakai label yang dikenali pengurus',
  kesehatan.angka.map((item) => item.label).slice(0, 3),
  ['artikel dan sambutan', 'akun kader', 'lembaga dan wilayah']);
check('jumlah berkas pustaka terbaca dari lembar indeks',
  kesehatan.angka.find((item) => item.label === 'berkas pustaka').jumlah, rowsOf('PustakaBerkas').length);
check('kesehatan tidak lagi menyinggung Turnstile',
  [/turnstile/i, /verifikasi manusia/i].map((pola) => pola.test(teksKesehatan)), [false, false]);

// Pemetaan PostgREST ikut menentukan apakah "" ditulis sebagai teks kosong atau
// NULL. Tanpa kata kunci NOT NULL, memulihkan postingan mengirim NULL ke kolom
// yang wajib diisi dan seluruh tulisan dibatalkan meski log audit sudah masuk.
check('peta kolom moderasi mempertahankan batas NOT NULL',
  [META.Posts.tipe.slice(12).every((tipe) => /not null/.test(tipe)), META.Stories.tipe[8]],
  [true, "text not null default 'published'"]);

/* ------------------------------------------------- daftar & kelola akun */

const akunUji = request({
  action: 'kaderRegister', email: 'uji-admin@example.com', name: 'Kader Uji Admin',
  password: 'sandiku123', ip: '198.51.100.70'
});
check('akun uji untuk dasbor admin dibuat', akunUji.ok, true);
const idAkunUji = akunUji.data.kader.id;

const daftarAkun = request({ action: 'adminAccounts', token: 'ses-admin' });
const teksAkun = JSON.stringify(daftarAkun.data || {});
check('daftar seluruh akun berhasil dimuat', daftarAkun.ok, true);
check('daftar memuat kader dan lembaga', [
  daftarAkun.data.accounts.some((item) => item.kind === 'kader'),
  daftarAkun.data.accounts.some((item) => item.kind === 'org')
], [true, true]);
check('hitung akun tersedia untuk dasbor', [
  daftarAkun.data.counts.total > 0,
  daftarAkun.data.counts.kader > 0,
  daftarAkun.data.counts.lembaga > 0
], [true, true, true]);
check('hash kata sandi, salt, googleSub, dan nomor baris tidak dikirim',
  ['passwordHash', 'passwordSalt', 'googleSub', '_row'].some((key) => teksAkun.includes('"' + key + '"')), false);
check('penanda keberadaan kata sandi dan Google tetap dikirim',
  ['hasPassword', 'googleLinked'].every((key) => teksAkun.includes('"' + key + '"')), true);

const daftarAkunPalsu = request({ action: 'adminAccounts', token: 'ses-tidak-ada' });
check('daftar akun menolak token bukan admin', [
  daftarAkunPalsu.ok, /sesi berakhir/i.test(daftarAkunPalsu.error || '')
], [false, true]);
const aksiAkunPalsu = request({
  action: 'adminAccountBlock', token: 'ses-tidak-ada', kind: 'kader', id: idAkunUji, blocked: true
});
check('blokir akun menolak token bukan admin', aksiAkunPalsu.ok, false);
const akunJenisAsing = request({
  action: 'adminAccountVerify', token: 'ses-admin', kind: 'admin', id: idAkunUji, verified: true
});
check('jenis akun selain kader dan lembaga ditolak', /jenis akun tidak dikenal/i.test(akunJenisAsing.error || ''), true);

const verifUji = request({
  action: 'adminAccountVerify', token: 'ses-admin', kind: 'kader', id: idAkunUji, verified: true
});
check('badge verified kader terpasang', verifUji.data.verified, true);
check('waktu dan pengverifikasi tercatat', [
  verifUji.data.verifiedBy, Boolean(verifUji.data.verifiedAt)
], ['admin', true]);
check('badge verified terbaca ulang dari daftar',
  request({ action: 'adminAccounts', token: 'ses-admin' }).data.accounts
    .find((item) => item.id === idAkunUji).verified, true);
const cabutUji = request({
  action: 'adminAccountVerify', token: 'ses-admin', kind: 'kader', id: idAkunUji, verified: false
});
check('badge verified kader bisa dicabut', cabutUji.data.verified, false);

const blokirUji = request({
  action: 'adminAccountBlock', token: 'ses-admin', kind: 'kader', id: idAkunUji, blocked: true
});
check('kader dapat diblokir', blokirUji.data.blocked, true);
check('sesi kader langsung gugur saat diblokir',
  request({ action: 'whoami', token: akunUji.data.token }).data.role, 'tamu');
const pesanKaderBlokir = 'Akun kader ini telah diblokir. Hubungi PB PII untuk informasi lebih lanjut.';
check('kader diblokir tidak bisa masuk dengan kata sandi',
  request({ action: 'kaderEmailLogin', email: 'uji-admin@example.com', password: 'sandiku123', ip: '198.51.100.71' }).error,
  pesanKaderBlokir);
check('kader diblokir tidak bisa lewat SSO',
  request({ action: 'ssoLogin', email: 'uji-admin@example.com', password: 'sandiku123', ip: '198.51.100.72' }).error,
  pesanKaderBlokir);
const bukaBlokirUji = request({
  action: 'adminAccountBlock', token: 'ses-admin', kind: 'kader', id: idAkunUji, blocked: false
});
check('blokir kader dapat dibuka', bukaBlokirUji.data.blocked, false);
check('kader bisa masuk lagi setelah dibuka',
  request({ action: 'kaderEmailLogin', email: 'uji-admin@example.com', password: 'sandiku123', ip: '198.51.100.73' }).ok, true);

const kaderPengurus = daftarAkun.data.accounts.find((item) =>
  item.kind === 'kader' && String(item.email).toLowerCase() === 'admin@pbpii.or.id');
check('akun admin kader tampil di daftar', Boolean(kaderPengurus), true);
check('akun admin kader ditandai dikunci', kaderPengurus.protected, true);
check('akun admin kader tidak bisa diblokir', /pengurus/i.test(String(request({
  action: 'adminAccountBlock', token: 'ses-admin', kind: 'kader', id: kaderPengurus.id, blocked: true
}).error || '')), true);
check('akun admin kader tidak bisa dihapus', request({
  action: 'adminAccountDelete', token: 'ses-admin', kind: 'kader', id: kaderPengurus.id
}).ok, false);
check('akun induk PB tidak bisa diblokir', /pengurus/i.test(String(request({
  action: 'adminAccountBlock', token: 'ses-admin', kind: 'org', id: gas.APP.PB_ORG_ID, blocked: true
}).error || '')), true);
check('akun induk PB tidak bisa dihapus', request({
  action: 'adminAccountDelete', token: 'ses-admin', kind: 'org', id: gas.APP.PB_ORG_ID
}).ok, false);

const verifOrg = request({
  action: 'adminAccountVerify', token: 'ses-admin', kind: 'org', id: daftarLolos.data.id, verified: true
});
check('verifikasi lembaga mengubah statusnya', verifOrg.data.status, 'verified');
check('badge verified lembaga terbaca', verifOrg.data.verified, true);
const blokirOrg = request({
  action: 'adminAccountBlock', token: 'ses-admin', kind: 'org', id: daftarLolos.data.id, blocked: true
});
check('lembaga dapat diblokir', blokirOrg.data.blocked, true);
check('lembaga diblokir tidak bisa masuk lewat SSO',
  request({ action: 'ssoLogin', email: 'PK-BARU@Example.com', password: 'rahasia123', ip: '198.51.100.74' }).error,
  'Akun lembaga ini telah diblokir. Hubungi PB PII untuk informasi lebih lanjut.');

const hapusUji = request({
  action: 'adminAccountDelete', token: 'ses-admin', kind: 'kader', id: idAkunUji
});
check('akun kader dapat dihapus', hapusUji.data.deleted, true);
check('akun yang dihapus tidak muncul lagi',
  request({ action: 'adminAccounts', token: 'ses-admin' }).data.accounts
    .some((item) => item.id === idAkunUji), false);

/* ------------------------------------------- konversi kader menjadi lembaga */

const kaderKonversi = request({
  action: 'kaderRegister', email: 'konversi@example.com', name: 'Kader Konversi',
  password: 'sandikonversi', ip: '198.51.100.80'
});
check('kader untuk uji konversi dibuat', kaderKonversi.ok, true);

const konversiGoogle = request({
  action: 'adminAccountToOrg', token: 'ses-admin', id: 'kader-rozak',
  jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak',
  subdistrict: 'Pontianak Timur', verify: true, ip: '198.51.100.81'
});
check('konversi akun Google-only tanpa kata sandi berhasil', [konversiGoogle.ok, konversiGoogle.data.verified], [true, true]);
check('googleSub dipindah ke lembaga hasil konversi', [
  konversiGoogle.data.googleLinked, konversiGoogle.data.passwordlessGoogle
], [true, true]);
check('akun Google-only tidak diberi kata sandi buatan', rowsOf('Orgs')
  .find((row) => row.id === 'kader-rozak').passwordHash, '');
check('googleSub tidak ikut dikirim ke dasbor admin',
  JSON.stringify(request({ action: 'adminAccounts', token: 'ses-admin' }).data.accounts)
    .includes('"googleSub"'), false);

http.google = { ...klaimGoogle, sub: 'sub-rozak', email: 'rozak@example.com', name: 'Rozak' };
const masukLembagaGoogle = request({ action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.95' });
check('Google pasca-konversi masuk sebagai lembaga', [
  masukLembagaGoogle.ok, masukLembagaGoogle.data.role, masukLembagaGoogle.data.org.id
], [true, 'org', 'kader-rozak']);
check('whoami lembaga hasil konversi membawa verified',
  request({ action: 'whoami', token: masukLembagaGoogle.data.token }).data.verified, true);
http.google = { ...klaimGoogle, sub: 'sub-asing', email: 'rozak@example.com' };
check('sub Google asing tidak dipakai untuk mengambil alih lembaga',
  /tertaut dengan akun google lain/i.test(String(request({
    action: 'kaderLogin', idToken: 'head.payload.sig', ip: '198.51.100.96'
  }).error || '')), true);
http.google = klaimGoogle;
check('login kata sandi lembaga Google-only memberi petunjuk',
  /memakai google/i.test(String(request({
    action: 'orgLogin', email: 'rozak@example.com', password: 'salah', ip: '198.51.100.97'
  }).error || '')), true);
check('SSO lembaga Google-only memberi petunjuk',
  /memakai google/i.test(String(request({
    action: 'ssoLogin', email: 'rozak@example.com', password: 'salah', ip: '198.51.100.98'
  }).error || '')), true);

const konversiAdmin = request({
  action: 'adminAccountToOrg', token: 'ses-admin', id: kaderKonversi.data.kader.id,
  jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak',
  subdistrict: 'Pontianak Kota', phone: '08123456789', verify: true, ip: '198.51.100.82'
});
check('admin dapat mengubah akun kader menjadi lembaga', konversiAdmin.ok, true);
check('lembaga hasil konversi memakai email dan induk yang benar', [
  konversiAdmin.data.org.email,
  konversiAdmin.data.org.parentId,
  konversiAdmin.data.org.status
], ['konversi@example.com', 'pd-pontianak', 'verified']);
check('kata sandi lama dipakai ulang saat konversi',
  konversiAdmin.data.usedExistingPassword, true);
check('baris kader hilang setelah dikonversi',
  request({ action: 'adminAccounts', token: 'ses-admin' }).data.accounts
    .some((item) => item.kind === 'kader' && item.id === kaderKonversi.data.kader.id), false);
check('sesi kader lama gugur setelah konversi',
  request({ action: 'whoami', token: kaderKonversi.data.token }).data.role, 'tamu');
check('lembaga hasil konversi dapat masuk dengan kata sandi lama',
  request({ action: 'orgLogin', email: 'konversi@example.com', password: 'sandikonversi', ip: '198.51.100.83' }).ok, true);
check('lembaga hasil konversi dapat masuk lewat SSO',
  request({ action: 'ssoLogin', email: 'konversi@example.com', password: 'sandikonversi', ip: '198.51.100.84' }).data.role, 'org');

const kaderDuplikat = request({
  action: 'kaderRegister', email: 'konversi-duplikat@example.com', name: 'Kader Duplikat',
  password: 'sandiduplikat', ip: '198.51.100.85'
});
const konversiDuplikat = request({
  action: 'adminAccountToOrg', token: 'ses-admin', id: kaderDuplikat.data.kader.id,
  jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak',
  subdistrict: 'Pontianak Kota', ip: '198.51.100.86'
});
check('wilayah yang sudah terdaftar tidak bisa dikonversi ganda',
  /sudah terdaftar atau sedang menunggu/i.test(konversiDuplikat.error || ''), true);

const kaderPb = request({
  action: 'kaderRegister', email: 'konversi-pb@example.com', name: 'Kader Konversi PB',
  password: 'sandipbkonversi', ip: '198.51.100.87'
});
const konversiBukanPb = request({
  action: 'orgConvertKader', token: 'ses-pd', id: kaderPb.data.kader.id,
  jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak',
  subdistrict: 'Pontianak Selatan', ip: '198.51.100.88'
});
check('hanya akun resmi PB yang boleh mengonversi lewat dasbor lembaga',
  /hanya akun resmi pb pii/i.test(konversiBukanPb.error || ''), true);
check('daftar konversi tersedia untuk PB',
  gas.orgData_({ id: 'pb-pii' }).conversion.canConvert, true);
check('daftar konversi tidak tersedia untuk PD',
  gas.orgData_({ id: 'pd-pontianak' }).conversion.canConvert, false);
const konversiPb = request({
  action: 'orgConvertKader', token: 'ses-pb', id: kaderPb.data.kader.id,
  jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak',
  subdistrict: 'Pontianak Selatan', verify: true, ip: '198.51.100.89'
});
check('akun resmi PB dapat mengubah kader menjadi lembaga', konversiPb.ok, true);
check('verifikasi otomatis mencatat PB sebagai pemverifikasi', [
  konversiPb.data.org.status, konversiPb.data.org.verifiedBy
], ['verified', 'PB PII']);
check('akun admin pengurus tetap dilindungi dari konversi',
  /pengurus/i.test(String(request({
    action: 'adminAccountToOrg', token: 'ses-admin', id: kaderPengurus.id,
    jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak',
    subdistrict: 'Pontianak Timur', ip: '198.51.100.90'
  }).error || '')), true);
check('konversi menolak token bukan admin', request({
  action: 'adminAccountToOrg', token: 'ses-tidak-ada', id: kaderDuplikat.data.kader.id,
  jenjang: 'PK', province: 'Kalimantan Barat', district: 'Kota Pontianak',
  subdistrict: 'Pontianak Utara', ip: '198.51.100.91'
}).ok, false);

/* ----------------------------- centang biru, pencarian, dan chat lintas akun */

const sekarangIso = new Date().toISOString();
seed('Posts', [{
  id: 'pos-lembaga-terverifikasi', authorKey: 'o:kader-rozak', authorId: 'kader-rozak',
  authorName: 'Rozak', authorPicture: '', jenis: 'teks',
  isi: 'Kabar dari lembaga terverifikasi.', visibel: 'true',
  createdAt: sekarangIso, updatedAt: sekarangIso, status: 'published'
}]);
const kartuLembaga = request({
  action: 'feedList', tab: 'terbaru', token: 'ses-kuota', ip: '198.51.100.92'
}).data.items.find((item) => item.id === 'pos-lembaga-terverifikasi');
check('penulis feed lembaga membawa penanda verified', [
  Boolean(kartuLembaga), kartuLembaga?.author.verified, kartuLembaga?.author.kind
], [true, true, 'pengurus']);

const cariLembaga = request({
  action: 'kaderCari', token: 'ses-kuota', kata: 'pontianak timur', ip: '198.51.100.93'
}).data.hasil;
check('lembaga terverifikasi muncul di pencarian feed', cariLembaga.some((item) => [
  item.id, item.kind, item.verified
].join('|') === 'kader-rozak|lembaga|true'), true);
check('lembaga belum terverifikasi tidak ikut dicari', request({
  action: 'kaderCari', token: 'ses-kuota', kata: 'konversi-duplikat', ip: '198.51.100.94'
}).data.hasil.length, 0);

const dmKeLembaga = request({
  action: 'dmSend', token: 'ses-kuota', kaderId: 'kader-rozak', kind: 'lembaga',
  isi: 'Halo, lembaga terverifikasi.', ip: '198.51.100.103'
});
check('kader dapat menghubungi lembaga', dmKeLembaga.ok, true);
check('pesan ke lembaga memakai kunci o:', rowsOf('ChatKader')
  .find((row) => row.id === dmKeLembaga.data.pesan.id).kepada, 'o:kader-rozak');
const dmDariLembaga = request({
  action: 'dmSend', token: masukLembagaGoogle.data.token, kaderId: 'kader-kuota', kind: 'kader',
  isi: 'Halo kader, ini balasan lembaga.', ip: '198.51.100.104'
});
check('lembaga dapat membalas pesan kader', dmDariLembaga.ok, true);
check('daftar percakapan kader mengenali lawan lembaga', request({
  action: 'dmList', token: 'ses-kuota', ip: '198.51.100.105'
}).data.daftar.some((item) => [
  item.id, item.kind, item.verified
].join('|') === 'kader-rozak|lembaga|true'), true);
check('utas lembaga membawa identitas kader', request({
  action: 'dmThread', token: masukLembagaGoogle.data.token, kaderId: 'kader-kuota', ip: '198.51.100.106'
}).data.kader.kind, 'kader');
check('pesan masuk sampai ke kotak lembaga', request({
  action: 'notifList', token: masukLembagaGoogle.data.token, ip: '198.51.100.107'
}).data.notifikasi.some((item) => item.jenis === 'pesan'), true);
check('tautan kabar dari lembaga memakai prefiks o:', request({
  action: 'notifList', token: 'ses-kuota', ip: '198.51.100.108'
}).data.notifikasi.some((item) => item.jenis === 'pesan' &&
  item.tautan.indexOf('/app/feed?chat=o%3A') === 0), true);
check('admin tetap tidak dapat memakai pesan langsung', /kader dan lembaga/i.test(String(request({
  action: 'dmList', token: 'ses-admin', ip: '198.51.100.109'
}).error || '')), true);

const failed = checks.filter((item) => !item.ok);
checks.forEach((item) => {
  const mark = item.ok ? 'OK  ' : 'GAG ';
  console.log(`${mark}${item.label}${item.ok ? '' : `\n     dapat: ${item.actual}\n     harus: ${item.expected}`}`);
});
console.log(`\n${checks.length - failed.length}/${checks.length} pemeriksaan gas/Code.gs lulus.`);
if (failed.length) process.exitCode = 1;
