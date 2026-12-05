/**
 * Klien data Dashboard Kaderisasi.
 *
 * Semua permintaan menuju /api/kaderisasi (same-origin). Token sesi hidup di
 * cookie HttpOnly, jadi skrip ini tidak pernah membaca atau menyimpan token.
 * CSRF memakai pola double-submit yang sama dengan /api/pii.
 */
(function () {
  const KD = window.KD = window.KD || {};

  function cookie(nama) {
    const cocok = document.cookie.match(new RegExp('(?:^|; )' + nama.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
    return cocok ? decodeURIComponent(cocok[1]) : '';
  }

  async function siapkanCsrf() {
    try {
      await fetch('/api/kaderisasi?csrf=1', { credentials: 'include' });
    } catch (e) {
      // Halaman tetap bisa memuat; permintaan tulis akan mencoba lagi.
    }
  }

  async function api(action, tambahan, opsi) {
    const headers = { 'Content-Type': 'application/json' };
    const csrf = cookie('__Host-csrf');
    if (csrf) headers['X-CSRF-Token'] = csrf;
    if (opsi && opsi.token) headers['X-Kaderisasi-Token'] = opsi.token;

    let res;
    try {
      res = await fetch('/api/kaderisasi', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(Object.assign({ action }, tambahan || {}))
      });
    } catch (e) {
      const galat = new Error('Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.');
      galat.jaringan = true;
      throw galat;
    }

    let hasil = null;
    try { hasil = await res.json(); } catch (e) { hasil = null; }
    if (!hasil) throw new Error('Jawaban server tidak dapat dibaca.');

    if (!res.ok || !hasil.ok) {
      const galat = new Error(hasil.error || 'Permintaan gagal.');
      galat.kode = hasil.code || '';
      if (res.status === 429) galat.kode = 'rate_limited';
      throw galat;
    }
    return hasil.data;
  }

  const cacheWilayah = new Map();
  async function wilayah(level, parent) {
    const kunci = level + '|' + (parent || '');
    if (cacheWilayah.has(kunci)) return cacheWilayah.get(kunci);
    const alamat = '/api/wilayah?level=' + encodeURIComponent(level) +
      (parent ? '&parent=' + encodeURIComponent(parent) : '');
    const res = await fetch(alamat, { credentials: 'same-origin' });
    if (!res.ok) throw new Error('Data wilayah sedang tidak tersedia.');
    const hasil = await res.json();
    const data = Array.isArray(hasil && hasil.data) ? hasil.data : [];
    cacheWilayah.set(kunci, data);
    return data;
  }

  KD.api = api;
  KD.siapkanCsrf = siapkanCsrf;
  KD.wilayah = wilayah;
  KD.cookie = cookie;
})();
