// Pengujian daftar putih pesan galat di api/pii.js (H8).
//   node scripts/check-api-errors.mjs
import assert from 'node:assert/strict';
import { bersihkanGalat } from '../api/pii.js';

const UMUM = 'Permintaan tidak dapat diproses. Silakan coba lagi.';

// Pesan yang memang ditulis untuk pengguna tetap sampai, lengkap dengan kode
// yang dipakai halaman masuk untuk mereset widget captcha.
assert.deepEqual(bersihkanGalat({
  ok: false,
  error: 'Sesi berakhir atau token tidak valid. Silakan login kembali.'
}), { ok: false, error: 'Sesi berakhir atau token tidak valid. Silakan login kembali.' });

assert.deepEqual(bersihkanGalat({
  ok: false,
  error: 'Verifikasi captcha ditolak. Muat ulang halaman lalu coba lagi.',
  code: 'captcha'
}), {
  ok: false,
  error: 'Verifikasi captcha ditolak. Muat ulang halaman lalu coba lagi.',
  code: 'captcha'
});

assert.deepEqual(bersihkanGalat({
  ok: false,
  error: 'Terlalu banyak percobaan masuk. Coba lagi dalam 30 detik.',
  code: 'login_locked',
  retryAfter: 30
}), {
  ok: false,
  error: 'Terlalu banyak percobaan masuk. Coba lagi dalam 30 detik.',
  code: 'login_locked',
  retryAfter: 30
});

assert.deepEqual(bersihkanGalat({
  ok: false,
  error: 'Terlalu sering mengirim permintaan. Tunggu 12 detik lalu coba lagi.',
  code: 'rate_limited',
  retryAfter: 12
}).code, 'rate_limited');

// Contoh alamat https sengaja diizinkan karena bagian dari petunjuk pengguna.
assert.equal(bersihkanGalat({
  ok: false,
  error: 'Tautan sumber harus alamat https yang lengkap, misalnya https://pbpii.or.id/berita.'
}).error, 'Tautan sumber harus alamat https yang lengkap, misalnya https://pbpii.or.id/berita.');

// Galat infrastruktur, kunci, dan stack tidak boleh keluar dari proxy.
const internal = [
  'PostgREST error: permission denied for table kader',
  'fetch failed: ECONNRESET at /var/task/server/supa.mjs:42:11',
  'Supabase service_role key tidak ditemukan',
  'Error: token=secret-abc yang dikirim browser',
  'Berkas Pustaka tidak dapat dibaca (http://127.0.0.1:54321/rest/v1)'
];
internal.forEach((pesan) => {
  assert.deepEqual(bersihkanGalat({ ok: false, error: pesan }), { ok: false, error: UMUM }, pesan);
});

// Kode tak dikenal dan retryAfter di luar batas dibuang.
assert.deepEqual(bersihkanGalat({
  ok: false,
  error: 'Data tidak ditemukan.',
  code: 'internal_debug',
  retryAfter: 999999
}), { ok: false, error: 'Data tidak ditemukan.' });

// Balasan sukses tidak diubah.
const sukses = { ok: true, data: { token: 'x' } };
assert.equal(bersihkanGalat(sukses), sukses);

console.log('OK  daftar putih galat api/pii.js menjaga UX tanpa membocorkan detail internal.');
