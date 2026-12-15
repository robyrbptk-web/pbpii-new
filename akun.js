/**
 * Akun & hak akses â€” dimuat di semua halaman publik (beranda, acara, ibadah,
 * tanya, situasi, formulir, daftar).
 *
 * Kader masuk lewat Google atau lewat email + kata sandi yang dibuat sendiri.
 * Untuk Google, browser hanya menyerahkan ID token dan server yang
 * memverifikasinya; peran hasil /api/pii action "whoami" dipakai untuk
 * menyembunyikan tautan dashboard dan PII Situation Room dari yang bukan pengurus.
 * Token disimpan di HttpOnly cookie (dikelola server), tidak di localStorage.
 */
(() => {
  'use strict';

  const API = window.PBPII_CONFIG?.apiEndpoint || '/api/pii';
  const GIS_SRC = 'https://accounts.google.com/gsi/client';
  const listeners = new Set();

  // Bootstrap CSRF cookie on module load
  const csrfBootstrap = fetch(API + '?csrf=1', { credentials: 'include' }).catch(() => {});

  /** Read CSRF double-submit cookie (awaits bootstrap). */
  async function readCsrfCookie() {
    await csrfBootstrap;
    const cookies = (document.cookie || '').split(';');
    for (const part of cookies) {
      const [k, ...v] = part.trim().split('=');
      if (k === '__Host-csrf') return v.join('=');
    }
    return '';
  }

  /**
   * Global fetch wrapper: inject CSRF header + credentials on every POST to the
   * PB PII API so feature modules don't each need their own CSRF plumbing.
   */
  (function patchFetch() {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = String((init && init.method) ||
        (typeof input !== 'string' && input && input.method) || 'GET').toUpperCase();
      if (url.includes('/api/pii') && method === 'POST') {
        init = init || {};
        const headers = new Headers(init.headers || {});
        const csrf = await readCsrfCookie();
        if (csrf && !headers.has('X-CSRF-Token')) headers.set('X-CSRF-Token', csrf);
        init.headers = headers;
        init.credentials = 'include';
      }
      return nativeFetch(input, init);
    };
  })();

  /* Ikon garis mengikuti bahasa ikon rel aplikasi, supaya menu akun tidak
     terasa seperti potongan dari halaman lain. */
  const IKON_MENU = {
    profil: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c.7-3.6 3.2-5.6 7-5.6s6.3 2 7 5.6"/></svg>',
    atur: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3.2v2.1M12 18.7v2.1M4.6 7.8l1.8 1M17.6 15.2l1.8 1M4.6 16.2l1.8-1M17.6 8.8l1.8-1"/></svg>',
    pustaka: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5h5.5A2.5 2.5 0 0 1 12 8v11a2 2 0 0 0-2-2H5zM19 5.5h-5.5A2.5 2.5 0 0 0 12 8v11a2 2 0 0 1 2-2h5z"/></svg>',
    ibadah: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.6 4.6a7.4 7.4 0 1 0 0 14.8 6.1 6.1 0 0 1 0-14.8Z"/><path d="M18.6 8.1h.01"/></svg>',
    situasi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s6.4-5.3 6.4-10a6.4 6.4 0 1 0-12.8 0c0 4.7 6.4 10 6.4 10Z"/><circle cx="12" cy="10.3" r="2.3"/></svg>',
    artikel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.75h14v14.5H5zM8 8h8M8 11.5h8M8 15h5"/></svg>',
    pengurus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13.5h7V4H4zM13 4v9.5h7V4zM4 20h7v-4.5H4zM13 15.5h7V20h-7z"/></svg>',
    lembaga: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 20h15M7 20V9.5l5-4 5 4V20"/><path d="M10.5 12.5h3M10.5 16h3"/></svg>',
    keluar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4.5H6.8A1.8 1.8 0 0 0 5 6.3v11.4a1.8 1.8 0 0 0 1.8 1.8H14"/><path d="M17 8.5 20.5 12 17 15.5M10.5 12h10"/></svg>'
  };

  let account = { role: 'tamu', name: '' };
  let clientId = '';
  let emailAuth = false;
  let gsiPromise = null;
  let captchaAssets = null;
  const verifikasi = { google: null, email: null, daftar: null };
  let activeTab = 'email';
  let panelOpen = false;

  /** Jalur akun yang benar-benar bisa dipakai: jangan tawarkan yang pasti gagal. */
  const tabTersedia = (tab) => (tab === 'google' ? !!clientId : emailAuth);
  const adaJalurMasuk = () => !!(clientId || emailAuth);
  const tabAwal = () => (clientId ? 'google' : 'email');

  /** Read CSRF token from cookie. */
  const getCsrfToken = readCsrfCookie;

  /** Sesi peran mana pun — token dikelola server via HttpOnly cookie.
      Fungsi ini dipakai untuk kompatibilitas; nilai aktual tidak dibaca dari sini. */
  function sessionToken() {
    // Token ada di HttpOnly cookie, tidak bisa dibaca JS.
    // Return empty string; backend akan baca dari cookie otomatis.
    return '';
  }

  /** Dipakai halaman lain: "token" = sesi aktif peran apa pun. */
  const token = sessionToken;

  function buangToken(nilai) {
    // No-op: cookies are HttpOnly, cleared by server on logout
  }

  /** Tautan Drive langsung sering ditolak browser (kunjungan lintas akun Google),
      jadi avatar chip memakai perantara gambar yang sama dengan halaman lain. */
  function gambarSaya(nilai) {
    const url = String(nilai || '').trim();
    if (!/^https:\/\//i.test(url)) return url;
    try {
      const u = new URL(url);
      const driveHost = u.hostname === 'drive.google.com' ||
        u.hostname === 'drive.usercontent.google.com' ||
        u.hostname === 'lh3.googleusercontent.com';
      if (!driveHost) return url;
      const id = u.searchParams.get('id') ||
        (u.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/i) || [])[1] ||
        (u.pathname.match(/\/d\/([A-Za-z0-9_-]+)/i) || [])[1] || '';
      return id ? API + '?imageId=' + encodeURIComponent(id) : url;
    } catch {
      return url;
    }
  }

  async function api(body) {
    const headers = { 'Content-Type': 'application/json' };
    const csrf = await getCsrfToken();
    if (csrf) headers['X-CSRF-Token'] = csrf;
    const response = await fetch(API, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      credentials: 'include' // Important: send cookies with request
    });
    const result = await response.json().catch(() => null);
    if (!result || !result.ok) {
      const error = new Error(result?.error || 'Layanan akun PB PII belum dapat dihubungi.');
      error.code = String(result?.code || '');
      error.retryAfter = Number(result?.retryAfter) || 0;
      throw error;
    }
    return result.data;
  }

  function emit() {
    listeners.forEach((callback) => {
      try { callback(account); } catch (error) { console.warn('Pemantau akun gagal.', error); }
    });
  }

  function onChange(callback) {
    listeners.add(callback);
    callback(account);
    return () => listeners.delete(callback);
  }

  async function refresh() {
    try {
      const who = await api({ action: 'whoami' });
      account = { ...who };
    } catch (error) {
      // Server belum versi baru: jangan paksa pengunjung login berulang kali.
      console.warn('Cek akun gagal:', error.message);
      account = { role: 'tamu', name: '', unknown: true };
    }
    emit();
    return account;
  }

  /** Isi sesi yang baru saja dibuat server, lalu tutup panel. */
  function applySession(data) {
    // Token is set via HttpOnly cookie by server; we just update account state
    account = {
      role: data.role || 'kader',
      id: data.kader?.id || data.org?.id || '',
      name: data.kader?.name || data.org?.name || '',
      picture: data.kader?.picture || data.org?.picture || ''
    };
    emit();
    // Jawaban Turnstile sekali pakai: jangan dipakai ulang pada login berikutnya.
    if (verifikasi.google) {
      verifikasi.google = null;
      document.querySelector('[data-captcha-slot="google"]')?.replaceChildren();
    }
    closePanel();
    return account;
  }

  async function signIn(idToken) {
    const jebak = document.querySelector('.kader-pane[data-pane="google"] [name="pii_hp"]')?.value || '';
    return applySession(await api({
      action: 'kaderLogin',
      idToken,
      pii_hp: jebak,
      ...(verifikasi.google?.fields?.() || {})
    }));
  }

  async function signOut() {
    try {
      await api({ action: 'logout' }); // Server will clear cookies
    } catch (e) {
      console.warn('Logout API call failed:', e);
    }
    account = { role: 'tamu', name: '' };
    if (window.google?.accounts?.id) window.google.accounts.id.disableAutoSelect();
    emit();
  }

  function loadGis() {
    if (gsiPromise) return gsiPromise;
    gsiPromise = new Promise((resolve, reject) => {
      if (window.google?.accounts?.id) return resolve(window.google.accounts.id);
      const script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(window.google?.accounts?.id || null);
      script.onerror = () => reject(new Error('Tombol Google tidak dapat dimuat. Periksa koneksi lalu muat ulang.'));
      document.head.append(script);
    });
    return gsiPromise;
  }

  /** Tombol standar Google Identity Services, dirender ke dalam panel login. */
  async function renderGoogleButton(host) {
    if (!clientId) {
      host.hidden = true;
      return;
    }
    try {
      const gsi = await loadGis();
      if (!gsi) throw new Error('gsi');
      gsi.initialize({
        client_id: clientId,
        ux_mode: 'popup',
        callback: (response) => {
          signIn(response.credential).catch(async (error) => {
            setNotice(error.message);
            if (error.code === 'captcha' || /verifikasi/i.test(String(error.message))) {
              await ulangiVerifikasi('google');
            }
          });
        }
      });
      host.replaceChildren();
      gsi.renderButton(host, { theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', logo_alignment: 'left' });
    } catch (error) {
      host.innerHTML = `<p class="kader-hint">${escapeHTML(error.message || 'Tombol Google gagal dimuat. Muat ulang halaman lalu coba lagi.')}</p>`;
    }
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function setNotice(message) {
    const box = document.querySelector('.kader-notice');
    if (!box) return;
    box.textContent = message || '';
    box.hidden = !message;
  }

  /** Berkas captcha hanya diambil saat panel akun pertama kali dibuka. */
  function loadAsset(tag, src, attributes) {
    const selector = tag === 'link' ? `link[href="${src}"]` : `script[src="${src}"]`;
    const existing = document.querySelector(selector);
    if (existing) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const node = document.createElement(tag);
      Object.entries(attributes).forEach(([key, value]) => { node[key] = value; });
      node.onload = () => resolve();
      node.onerror = () => reject(new Error('Verifikasi formulir gagal dimuat. Muat ulang halaman lalu coba lagi.'));
      document.head.append(node);
    });
  }

  function captchaAssetsReady() {
    if (window.PBPIICaptcha) return Promise.resolve(window.PBPIICaptcha);
    if (!captchaAssets) {
      captchaAssets = Promise.all([
        loadAsset('link', '/captcha.css', { rel: 'stylesheet', href: '/captcha.css' }),
        loadAsset('script', '/captcha.js', { src: '/captcha.js' })
      ]).then(() => window.PBPIICaptcha || null, (error) => { captchaAssets = null; throw error; });
    }
    return captchaAssets;
  }

  const captchaSiap = {};

  async function ensureCaptcha(pane) {
    const host = document.querySelector(`[data-captcha-slot="${pane}"]`);
    if (!host || verifikasi[pane] || captchaSiap[pane]) return;
    captchaSiap[pane] = true;
    host.innerHTML = '<p class="captcha-loading" role="status">Menyiapkan verifikasiâ€¦</p>';
    try {
      const modul = await captchaAssetsReady();
      if (!modul) throw new Error('Verifikasi formulir gagal dimuat. Muat ulang halaman lalu coba lagi.');
      verifikasi[pane] = modul.attach(host);
      await verifikasi[pane].ready();
    } catch (error) {
      host.innerHTML = `<p class="captcha-help is-error">${escapeHTML(error.message)}</p>`;
    } finally {
      captchaSiap[pane] = false;
    }
  }

  /** Token lama tidak berlaku lagi: widget diambil ulang setiap kali ditolak. */
  async function ulangiVerifikasi(pane) {
    const state = verifikasi[pane];
    if (!state) return;
    state.reset();
    await state.reload?.().catch(() => {});
  }

  function buildPanel() {
    if (document.querySelector('.kader-dialog')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'kader-dialog';
    dialog.innerHTML = `
      <div class="kader-card">
        <button class="kader-close" type="button" aria-label="Tutup">Ã—</button>
        <img class="kader-mark" src="/assets/logo-pii.webp" alt="" onerror="this.onerror=null;this.src='assets/logo-pii.png'">
        <h2>Masuk sebagai kader</h2>
        <p class="kader-lead">Pakai akun kader untuk menyukai dan mengomentari acara serta memperbesar jatah Tanya PII. Dasbor pengurus tetap tertutup.</p>
        <div class="kader-tabs" role="tablist" aria-label="Pilih cara masuk">
          <button class="kader-tab" type="button" role="tab" data-tab="google">Google</button>
          <button class="kader-tab" type="button" role="tab" data-tab="email">Email</button>
          <button class="kader-tab" type="button" role="tab" data-tab="daftar">Daftar</button>
        </div>
        <div class="kader-pane" data-pane="google">
          <div class="kader-google" data-google-slot></div>
          <div class="kader-captcha" data-captcha-slot="google"></div>
          <input class="pii-hp" type="text" name="pii_hp" tabindex="-1" autocomplete="off" aria-hidden="true">
          <p class="kader-hint">Masuk dengan akun Google tanpa membuat kata sandi baru.</p>
        </div>
        <div class="kader-pane" data-pane="email" hidden>
          <form class="kader-form" data-form-email novalidate>
            <label class="kader-field"><span>Email</span>
              <input type="email" name="email" autocomplete="email" inputmode="email" required placeholder="nama@email.com">
            </label>
            <label class="kader-field"><span>Kata sandi</span>
              <span class="kader-pass">
                <input type="password" name="password" autocomplete="current-password" required placeholder="Kata sandi akun Anda">
                <button class="kader-eye" type="button" aria-pressed="false">Lihat</button>
              </span>
            </label>
            <div class="kader-captcha" data-captcha-slot="email"></div>
            <input class="pii-hp" type="text" name="pii_hp" tabindex="-1" autocomplete="off" aria-hidden="true">
            <button class="kader-go" type="submit">Masuk</button>
            <p class="kader-alt">Belum punya akun? <button class="kader-link" type="button" data-tab="daftar">Daftar dulu</button></p>
          </form>
        </div>
        <div class="kader-pane" data-pane="daftar" hidden>
          <form class="kader-form" data-form-daftar novalidate>
            <label class="kader-field"><span>Nama</span>
              <input type="text" name="name" autocomplete="name" required placeholder="Nama yang tampil pada komentar">
            </label>
            <label class="kader-field"><span>Email</span>
              <input type="email" name="email" autocomplete="email" inputmode="email" required placeholder="nama@email.com">
            </label>
            <label class="kader-field"><span>Kata sandi</span>
              <span class="kader-pass">
                <input type="password" name="password" autocomplete="new-password" minlength="8" required placeholder="Minimal 8 karakter">
                <button class="kader-eye" type="button" aria-pressed="false">Lihat</button>
              </span>
            </label>
            <div class="kader-captcha" data-captcha-slot="daftar"></div>
            <input class="pii-hp" type="text" name="pii_hp" tabindex="-1" autocomplete="off" aria-hidden="true">
            <label class="kader-consent">
              <input type="checkbox" name="consent" required>
              <span>Saya menyetujui <a href="/privasi.html" target="_blank" rel="noopener">Kebijakan Privasi</a> SuperApp PB PII.</span>
            </label>
            <p class="kader-hint">Simpan kata sandi Anda dengan baik. Bila lupa, pemulihan dilakukan lewat pengurus PB PII.</p>
            <button class="kader-go" type="submit">Buat akun kader</button>
            <p class="kader-alt">Sudah punya akun? <button class="kader-link" type="button" data-tab="email">Masuk</button></p>
          </form>
        </div>
        <p class="kader-notice" role="status" aria-live="polite" hidden></p>
        <p class="kader-fine">Dengan masuk, Anda bersedia menampilkan nama pada komentar acara PB PII.</p>
      </div>`;
    document.body.append(dialog);

    dialog.querySelector('.kader-close').addEventListener('click', closePanel);
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closePanel();
    });
    dialog.querySelectorAll('[data-tab]').forEach((button) => {
      button.addEventListener('click', () => setActive(button.dataset.tab));
    });
    dialog.querySelectorAll('.kader-eye').forEach((button) => {
      button.addEventListener('click', () => {
        const input = button.parentElement.querySelector('input');
        const shown = input.type === 'text';
        input.type = shown ? 'password' : 'text';
        button.setAttribute('aria-pressed', String(!shown));
        button.textContent = shown ? 'Lihat' : 'Sembunyi';
      });
    });
    dialog.querySelector('[data-form-email]').addEventListener('submit', (event) => {
      event.preventDefault();
      kirim(event.target, () => {
        const data = new FormData(event.target);
        return api({
          action: 'kaderEmailLogin',
          email: String(data.get('email') || '').trim(),
          password: String(data.get('password') || ''),
          pii_hp: String(data.get('pii_hp') || ''),
          ...(verifikasi.email?.fields?.() || {})
        });
      }, 'email');
    });
    dialog.querySelector('[data-form-daftar]').addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(event.target);
      const name = String(data.get('name') || '').trim();
      const email = String(data.get('email') || '').trim();
      const password = String(data.get('password') || '');
      if (name.length < 3) { setNotice('Tulis nama minimal 3 karakter.'); return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setNotice('Alamat email belum benar.'); return; }
      if (password.length < 8) { setNotice('Kata sandi minimal 8 karakter.'); return; }
      if (!data.get('consent')) { setNotice('Setujui Kebijakan Privasi sebelum membuat akun.'); return; }
      kirim(event.target, () => api({
        action: 'kaderRegister', name, email, password,
        pii_hp: String(data.get('pii_hp') || ''),
        ...(verifikasi.daftar?.fields?.() || {})
      }), 'daftar');
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && panelOpen) closePanel();
    });
  }

  /** Kirim salah satu formulir panel dengan status tombol yang jelas. */
  async function kirim(form, jalankan, pane) {
    const button = form.querySelector('button[type="submit"]');
    const label = button.textContent;
    button.disabled = true;
    button.textContent = 'Mengirimâ€¦';
    setNotice('');
    try {
      applySession(await jalankan());
      // Kredensial dan jawaban verifikasi tidak boleh tertinggal di perangkat.
      form.reset();
      if (pane) {
        verifikasi[pane] = null;
        document.querySelector(`[data-captcha-slot="${pane}"]`)?.replaceChildren();
      }
    } catch (error) {
      setNotice(error.message || 'Belum berhasil masuk. Coba lagi.');
      if (pane && (error.code === 'captcha' || /verifikasi/i.test(String(error.message)))) {
        await ulangiVerifikasi(pane);
      }
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = label;
      }
    }
  }

  let keyboardWatch = null;

  /** Safari iOS tidak mengecilkan viewport tata letak saat papan ketik muncul,
      jadi lembar diangkat sendiri supaya tombol kirim tidak tertutup. */
  function watchKeyboard() {
    const viewport = window.visualViewport;
    if (!viewport || keyboardWatch) return;
    const ukur = () => {
      const naik = window.innerHeight - viewport.height - viewport.offsetTop;
      const tinggi = naik > 60 ? Math.round(naik) : 0;
      document.documentElement.style.setProperty('--kader-keyboard', `${tinggi}px`);
    };
    keyboardWatch = ukur;
    viewport.addEventListener('resize', ukur);
    viewport.addEventListener('scroll', ukur);
    ukur();
  }

  function releaseKeyboard() {
    if (!keyboardWatch) return;
    window.visualViewport?.removeEventListener('resize', keyboardWatch);
    window.visualViewport?.removeEventListener('scroll', keyboardWatch);
    keyboardWatch = null;
    document.documentElement.style.removeProperty('--kader-keyboard');
  }

  function setActive(tab) {
    const dialog = document.querySelector('.kader-dialog');
    if (!dialog) return;
    const diminta = tab || activeTab;
    activeTab = tabTersedia(diminta) ? diminta : (tabTersedia(activeTab) ? activeTab : tabAwal());
    const jalur = ['google', 'email', 'daftar'].filter(tabTersedia).length;
    dialog.querySelectorAll('[data-tab]').forEach((button) => {
      const on = button.dataset.tab === activeTab;
      button.classList.toggle('is-active', on);
      if (button.getAttribute('role') === 'tab') button.setAttribute('aria-selected', String(on));
      button.toggleAttribute('hidden', !tabTersedia(button.dataset.tab));
    });
    /* Satu jalur saja tidak perlu dijadikan pilihan tab. */
    dialog.querySelector('.kader-tabs')?.toggleAttribute('hidden', jalur < 2);
    dialog.querySelectorAll('[data-pane]').forEach((pane) => {
      pane.hidden = pane.dataset.pane !== activeTab;
    });
    setNotice('');
    if (activeTab === 'google') {
      renderGoogleButton(dialog.querySelector('[data-google-slot]'));
      ensureCaptcha('google');
    }
    if (activeTab === 'email') ensureCaptcha('email');
    if (activeTab === 'daftar') ensureCaptcha('daftar');
  }

  function openPanel(notice, tab) {
    if (!adaJalurMasuk()) return false;
    buildPanel();
    const dialog = document.querySelector('.kader-dialog');
    panelOpen = true;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    document.body.classList.add('has-kader-dialog');
    setActive(tab || tabAwal());
    setNotice(notice);
    watchKeyboard();
    return true;
  }

  function closePanel() {
    panelOpen = false;
    releaseKeyboard();
    const dialog = document.querySelector('.kader-dialog');
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
    document.body.classList.remove('has-kader-dialog');
  }

  /** Dipakai tombol suka/komentar: kembalikan akun, atau buka login dulu. */
  async function requireAccount(notice) {
    if (account.role !== 'tamu') return account;
    if (!openPanel(notice)) throw new Error('Masuk kader belum dibuka.');
    return new Promise((resolve) => {
      const stop = onChange((current) => {
        if (current.role === 'tamu') return;
        stop();
        resolve(current);
      });
    });
  }

function paintChip() {
    const slots = document.querySelectorAll('[data-account]');
    if (!slots.length) return;
    const isStaff = account.role === 'admin' || account.role === 'org';
    slots.forEach((slot) => {
      if (account.role === 'tamu') {
        slot.innerHTML = adaJalurMasuk() ? `<button class="account-button is-guest" type="button" data-account-open>
          <span class="account-avatar" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="8.4" r="3.4"/><path d="M5.4 19.2c.6-3.2 2.8-5.1 6.6-5.1s6 1.9 6.6 5.1"/></svg>
          </span>
          <span class="account-label">Masuk kader</span>
        </button>` : '';
      } else {
        const initial = (account.name || 'K').trim().charAt(0).toUpperCase();
        const photo = account.picture
          ? `<img class="account-avatar" src="${escapeHTML(gambarSaya(account.picture))}" alt="" referrerpolicy="no-referrer">`
          : `<span class="account-avatar" aria-hidden="true">${escapeHTML(initial)}</span>`;
        /* Halaman profil hanya punya arti untuk akun kader; pengurus dan
           lembaga masuk lewat dasbor masing-masing. */
        const profilSaya = account.role === 'kader'
          ? `<a class="account-menu-item" href="/profil.html" data-account-profile>${IKON_MENU.profil}Profil saya</a>
            <a class="account-menu-item" href="/profil.html?ubah=1" data-account-settings>${IKON_MENU.atur}Pengaturan akun</a>`
          : '';

        /* Fitur tambahan di dropdown akun: Pustaka, Ibadah, Situasi, Artikel.
           Dasbor Pengurus/Lembaga hanya untuk staf. */
        const fiturLain = [
          { ikon: IKON_MENU.pustaka, label: 'Pustaka', href: '/pustaka.html' },
          { ikon: IKON_MENU.ibadah, label: 'Ibadah', href: '/ibadah.html' },
          { ikon: IKON_MENU.situasi, label: 'Situasi', href: '/situasi.html' },
          { ikon: IKON_MENU.artikel, label: 'Artikel', href: '/artikel.html' }
        ].map((m) => `<a class="account-menu-item" href="${m.href}">${m.ikon}${m.label}</a>`).join('');

        const stafMenu = isStaff
          ? `<a class="account-menu-item" href="/admin.html">${IKON_MENU.pengurus}Dasbor Pengurus</a>
            <a class="account-menu-item" href="/lembaga.html">${IKON_MENU.lembaga}Dasbor Lembaga</a>`
          : '';

        slot.innerHTML = `${photo}
          <button class="account-name" type="button" data-account-open="">${escapeHTML(account.name || (isStaff ? 'Pengurus' : 'Kader'))}</button>
          <span class="account-menu">
            ${profilSaya}
            ${fiturLain}
            ${stafMenu}
            <button class="account-menu-item account-signout" type="button" data-account-out">${IKON_MENU.keluar}Keluar</button>
          </span>`;
      }

      slot.querySelector('[data-account-open]')?.addEventListener('click', () => {
        if (account.role === 'tamu') { openPanel(); return; }
        const terbuka = slot.classList.contains('is-open');
        document.querySelectorAll('.account-slot.is-open').forEach((lain) => lain.classList.remove('is-open'));
        if (!terbuka) slot.classList.add('is-open');
      });
      slot.querySelector('[data-account-out]')?.addEventListener('click', signOut);
    });

    /* Penanda untuk CSS: chip akun sudah terpasang, jadi tautan "Masuk"
       statis di navigasi tidak perlu lagi tampil di layar lebar. */
    const adaChip = Array.from(slots).some((slot) => slot.querySelector('.account-button, .account-name'));
    document.body.classList.toggle('akun-siap', adaChip);
  }
  function applyGating() {
    const kader = account.role === 'kader';
    document.querySelectorAll('[data-requires="pengurus"]').forEach((node) => {
      node.classList.toggle('is-locked', kader);
      node.toggleAttribute('hidden', kader);
      if (kader) node.removeAttribute('aria-current');
    });
  }

  async function init() {
    // Bootstrap CSRF cookie (GET route sets it) before state-changing calls.
    try { await fetch(API + '?csrf=1', { credentials: 'include' }); } catch (e) { /* offline */ }
    const slots = document.querySelectorAll('[data-account]');
    if (!slots.length) return;

    slots.forEach((slot) => {
      slot.classList.add('account-slot');
      slot.setAttribute('data-account', '');
    });
    document.addEventListener('click', (event) => {
      if (event.target.closest('.account-slot')) return;
      document.querySelectorAll('.account-slot.is-open').forEach((slot) => slot.classList.remove('is-open'));
    });
    paintChip();
    onChange(paintChip);

    applyGating();
    onChange(applyGating);

    try {
      const data = await api({ action: 'public' });
      clientId = String(data?.settings?.googleClientId || '').trim();
      emailAuth = data?.capabilities?.kaderEmail === true;
      paintChip();
    } catch {
      clientId = '';
      emailAuth = false;
    }

    await refresh();
  }

  window.PBPIIAkun = {
    init,
    refresh,
    onChange,
    account: () => account,
    token,
    sessionToken,
    requireAccount,
    canSignIn: adaJalurMasuk,
    openPanel,
    closePanel,
    signOut,
    isStaff: () => account.role === 'admin' || account.role === 'org'
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();






