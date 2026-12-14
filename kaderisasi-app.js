/**
 * Kerangka Dashboard Manajemen Kaderisasi PB PII.
 *
 * Modul-modul (kader, program, peta, impor, laporan, akun) didaftarkan oleh
 * berkas terpisah lewat KD.modul. Berkas ini hanya menangani sesi, navigasi,
 * tata letak, dan utilitas bersama. Tidak ada token sesi atau kunci Supabase
 * yang pernah menyentuh JavaScript ini.
 */
(function () {
  const KD = window.KD = window.KD || {};
  const api = KD.api;

  /* --------------------------------------------------------------- utilitas */

  const $ = (sel, akar) => (akar || document).querySelector(sel);
  const $$ = (sel, akar) => Array.from((akar || document).querySelectorAll(sel));
  const el = (id) => document.getElementById(id);

  function esc(nilai) {
    return String(nilai == null ? '' : nilai).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function angka(n) {
    return new Intl.NumberFormat('id-ID').format(Number(n) || 0);
  }

  function tanggal(iso, pendek) {
    if (!iso) return '—';
    const teks = String(iso);
    const d = new Date(teks.length <= 10 ? teks + 'T00:00:00' : teks);
    if (Number.isNaN(d.getTime())) return esc(teks);
    return d.toLocaleDateString('id-ID', pendek
      ? { day: '2-digit', month: 'short', year: 'numeric' }
      : { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function tanggalWaktu(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  }

  function inisial(nama) {
    return String(nama || 'K').trim().split(/\s+/).slice(0, 2)
      .map((w) => w[0] || '').join('').toUpperCase() || 'K';
  }

  function pesanKotak(judul, teks) {
    return `<div class="kd-kartu"><div class="kd-kosong"><b>${esc(judul)}</b>${esc(teks)}</div></div>`;
  }

  function memuatKotak(teks) {
    return `<div class="kd-kartu"><div class="kd-kosong"><b>Memuat</b>${esc(teks || 'Mengambil data dari server…')}</div></div>`;
  }

  function kosongKotak(judul, teks) {
    return `<div class="kd-kosong"><b>${esc(judul)}</b>${esc(teks || '')}</div>`;
  }

  function opsi(daftar, terpilih, kosong) {
    const awal = kosong === undefined ? '' : `<option value="">${esc(kosong)}</option>`;
    return awal + daftar.map((d) => {
      const nilai = typeof d === 'string' ? d : d.nilai;
      const label = typeof d === 'string' ? d : d.label;
      return `<option value="${esc(nilai)}"${String(nilai) === String(terpilih) ? ' selected' : ''}>${esc(label)}</option>`;
    }).join('');
  }

  function debounce(fn, jeda) {
    let t = null;
    return function () {
      const args = arguments;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(null, args), jeda || 320);
    };
  }

  /* ------------------------------------------------------------------ toast */

  let toastTimer = null;
  function toast(pesan, galat) {
    const kotak = el('kdToast');
    if (!kotak) return;
    kotak.textContent = pesan;
    kotak.classList.toggle('galat', Boolean(galat));
    kotak.classList.add('tampil');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => kotak.classList.remove('tampil'), 3600);
  }

  /* ------------------------------------------------------------------ modal */

  let modalTutup = null;
  function bukaModal({ judul, sub, isi, kaki, sempit }) {
    const kotak = el('kdModal');
    const bingkai = el('kdModalKotak');
    el('kdModalJudul').textContent = judul || 'Detail';
    el('kdModalSub').textContent = sub || '';
    el('kdModalIsi').innerHTML = isi || '';
    el('kdModalKaki').innerHTML = kaki || '';
    el('kdModalKaki').style.display = kaki ? '' : 'none';
    bingkai.classList.toggle('sempit', Boolean(sempit));
    kotak.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
      const fokus = el('kdModalIsi').querySelector('input, select, textarea, button');
      if (fokus) fokus.focus();
    }, 40);
  }

  function tutupModal() {
    el('kdModal').hidden = true;
    el('kdModalIsi').innerHTML = '';
    el('kdModalKaki').innerHTML = '';
    document.body.style.overflow = '';
    if (typeof modalTutup === 'function') {
      const fn = modalTutup;
      modalTutup = null;
      try { fn(); } catch (e) { /* diabaikan */ }
    }
  }

  function konfirmasi({ judul, teks, label, bahaya }) {
    return new Promise((resolve) => {
      bukaModal({
        judul: judul || 'Konfirmasi',
        sub: 'Tindakan ini dicatat di jejak audit.',
        sempit: true,
        isi: `<p style="margin:0;font-size:13px;color:#3b4b5a;line-height:1.6">${esc(teks || '')}</p>`,
        kaki: `<button class="kd-btn garis" type="button" data-tutup>Batal</button>
               <button class="kd-btn ${bahaya ? 'merah' : ''}" type="button" data-ya>${esc(label || 'Lanjutkan')}</button>`
      });
      $('[data-tutup]', el('kdModalKaki')).onclick = () => { tutupModal(); resolve(false); };
      $('[data-ya]', el('kdModalKaki')).onclick = () => { tutupModal(); resolve(true); };
    });
  }

  /* -------------------------------------------------------------------- sesi */

  const state = {
    akun: null,
    route: 'ringkasan',
    nav: [],
    siap: false
  };

  function tampilkan(id) {
    ['kdMasuk', 'kdGanti', 'kdUndangan', 'kdApp'].forEach((bagian) => {
      el(bagian).hidden = bagian !== id;
    });
    document.body.classList.toggle('kd-masuk-aktif', id !== 'kdApp');
  }

  function navBawaan() {
    const dasar = [
      { id: 'ringkasan', label: 'Dashboard', ikon: 'grid', judul: 'Dashboard', sub: 'Ringkasan kaderisasi nasional PB PII' },
      { id: 'kader', label: 'Database Kader', ikon: 'users', judul: 'Database Kader', sub: 'Identitas, biodata, dan wilayah kader' },
      { id: 'training', label: 'Riwayat Training', ikon: 'flag', judul: 'Riwayat Training', sub: 'LBT, LIT, LAT seluruh kader' },
      { id: 'talim', label: "Riwayat Ta'lim", ikon: 'book', judul: "Riwayat Ta'lim", sub: "Ta'lim Awwal, Wusthom, Ali" },
      { id: 'kursus', label: 'Riwayat Kursus', ikon: 'award', judul: 'Riwayat Kursus', sub: 'KP2M, PID, Brigade, Isteecomah' },
      { id: 'lembaga', label: 'Kelembagaan', ikon: 'building', judul: 'Kelembagaan', sub: 'Riwayat kepengurusan PK, PD, PW, PB' },
      { id: 'organisasi', label: 'Manajemen Organisasi', ikon: 'building', judul: 'Manajemen Organisasi', sub: 'Struktur PB/PW/PD/PK dan penugasan pengelola' },
      { id: 'undangan', label: 'Manajemen Undangan', ikon: 'inbox', judul: 'Manajemen Undangan', sub: 'Undangan pengelola Kaderisasi bertingkat' },
      { id: 'program', label: 'Program Kaderisasi', ikon: 'calendar', judul: 'Program Kaderisasi', sub: 'Kegiatan berkategori Kaderisasi' },
      { id: 'pendaftar', label: 'Pendaftar Program', ikon: 'inbox', judul: 'Pendaftar Program', sub: 'Verifikasi dan pemetaan peserta ke kader' },
      { id: 'peta', label: 'Peta Persebaran Kader', ikon: 'map', judul: 'Peta Persebaran Kader', sub: 'Marker lokasi kader, pencarian, dan kartu profil' },
      { id: 'impor', label: 'Import & Ekspor Data', ikon: 'upload', judul: 'Import & Ekspor Data', sub: 'XLSX/CSV dengan pratinjau dan laporan' },
      { id: 'laporan', label: 'Laporan dan Statistik', ikon: 'chart', judul: 'Laporan dan Statistik', sub: 'Rekap TTK, kelembagaan, dan program' },
      { id: 'akun', label: 'Pengaturan Akun', ikon: 'shield', judul: 'Pengaturan Akun', sub: 'Kata sandi dan keamanan akun' }
    ];
    const kaderisasi = [
      { id: 'training', label: 'Riwayat Training', ikon: 'flag', judul: 'Riwayat Training', sub: 'LBT, LIT, LAT seluruh kader' },
      { id: 'talim', label: "Riwayat Ta'lim", ikon: 'book', judul: "Riwayat Ta'lim", sub: "Ta'lim Awwal, Wusthom, Ali" },
      { id: 'kursus', label: 'Riwayat Kursus', ikon: 'award', judul: 'Riwayat Kursus', sub: 'KP2M, PID, Brigade, Isteecomah' }
    ];
    if (state.akun && state.akun.superadmin) {
      dasar.push(
        { id: 'pengguna', label: 'Manajemen Pengguna', ikon: 'key', judul: 'Manajemen Pengguna', sub: 'Peran dan kata sandi akun khusus', superadmin: true },
        { id: 'audit', label: 'Jejak Audit', ikon: 'list', judul: 'Jejak Audit', sub: 'Aktivitas sensitif Dashboard Kaderisasi', superadmin: true }
      );
    }
    return dasar;
  }

  const IKON = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    flag: '<path d="M4 22V4"/><path d="M4 4h11l-1.5 3L15 10H4"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 13 17 22l-5-3-5 3 1.5-9"/>',
    building: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 22v-5h6v5M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    map: '<path d="M9 18 3 21V6l6-3 6 3 6-3v15l-6 3-6-3z"/><path d="M9 3v15M15 6v15"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5M12 3v12"/>',
    chart: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6"/><rect x="12" y="9" width="3" height="9"/><rect x="17" y="5" width="3" height="13"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'
  };

  const NAV_BAWAH = [
    { id: 'ringkasan', label: 'Home', ikon: 'grid' },
    { id: 'kader', label: 'Kader', ikon: 'users' },
    { id: 'program', label: 'Program', ikon: 'calendar' },
    { id: 'peta', label: 'Peta', ikon: 'map' }
  ];

  function gambarBawah() {
    const host = el('kdBawah');
    if (!host) return;
    const tombol = NAV_BAWAH.map((i) => {
      const ikon = `<svg viewBox="0 0 24 24" aria-hidden="true">${IKON[i.ikon] || IKON.grid}</svg>`;
      return `<button type="button" data-route="${i.id}" class="${state.route === i.id ? 'aktif' : ''}">${ikon}<span>${esc(i.label)}</span></button>`;
    }).join('');
    const menuIkon = `<svg viewBox="0 0 24 24" aria-hidden="true">${IKON.list}</svg>`;
    host.innerHTML = tombol + `<button type="button" data-menu="1">${menuIkon}<span>Menu</span></button>`;
    $$('#kdBawah button[data-route]').forEach((b) => {
      b.onclick = () => pindah(b.dataset.route);
    });
    const menu = host.querySelector('button[data-menu]');
    if (menu) menu.onclick = bukaSide;
  }

  function bukaSide() {
    el('kdSide').classList.add('terbuka');
    el('kdTirai').classList.add('tampil');
    document.body.classList.add('kd-laci');
  }

  function gambarNav() {
    const items = navBawaan();
    state.nav = items;
    const khusus = items.filter((i) => !i.superadmin);
    const admin = items.filter((i) => i.superadmin);
    const tombol = (i) => {
      const ikon = `<svg viewBox="0 0 24 24" aria-hidden="true">${IKON[i.ikon] || IKON.grid}</svg>`;
      return `<button type="button" data-route="${i.id}" class="${state.route === i.id ? 'aktif' : ''}">${ikon}<span>${esc(i.label)}</span></button>`;
    };
    el('kdNav').innerHTML =
      `<div class="kd-nav-label">Manajemen</div>` +
      khusus.map(tombol).join('') +
      (admin.length ? `<div class="kd-nav-label">Superadmin</div>` + admin.map(tombol).join('') : '');
    $$('#kdNav button').forEach((b) => {
      b.onclick = () => { pindah(b.dataset.route); tutupSide(); };
    });
    gambarBawah();
  }

  function tutupSide() {
    el('kdSide').classList.remove('terbuka');
    el('kdTirai').classList.remove('tampil');
    document.body.classList.remove('kd-laci');
  }

  function pindah(route, tanpaHash) {
    const item = state.nav.find((i) => i.id === route) || state.nav[0];
    state.route = item.id;
    if (!tanpaHash) {
      try { history.replaceState(null, '', '#' + item.id); } catch (e) { /* diabaikan */ }
    }
    $$('#kdNav button, #kdBawah button[data-route]').forEach((b) => b.classList.toggle('aktif', b.dataset.route === item.id));
    el('kdJudul').textContent = item.judul;
    el('kdSub').textContent = item.sub;
    el('kdTopAksi').innerHTML = '';
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    const isi = el('kdIsi');
    const modul = KD.modul[item.id];
    if (!modul) {
      isi.innerHTML = pesanKotak('Modul belum siap', 'Berkas modul tidak termuat. Muat ulang halaman.');
      return;
    }
    isi.innerHTML = memuatKotak();
    isi.setAttribute('tabindex', '-1');
    Promise.resolve()
      .then(() => modul.render(isi))
      .catch((error) => {
        if (error && error.kode === 'sesi_berakhir') return paksaMasuk();
        isi.innerHTML = pesanKotak('Data tidak dapat dimuat', error.message || 'Coba muat ulang.');
      });
  }

  /* ------------------------------------------------------------------- masuk */

  let turnstileWidget = null;
  let captchaEnabled = false;
  let captchaErrorCount = 0;
  const MAX_CAPTCHA_ERRORS = 3;

  async function siapkanCaptcha() {
    try {
      const konfig = await api('konfig');
      const kunci = konfig && konfig.turnstileSiteKey;
      if (!kunci) { captchaEnabled = false; return; }

      // Coba muat Turnstile, tapi jangan blokir login kalau gagal
      try {
        if (!window.turnstile) {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
            s.async = true;
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
          });
        }
        captchaEnabled = true;
        const kotak = el('kdCaptcha');
        kotak.hidden = false;
        turnstileWidget = window.turnstile.render(kotak, { sitekey: kunci, theme: 'light' });
        // Reset widget setelah digunakan sekali (expired callback akan dipakai)
        turnstileWidget = null;
      } catch (e) {
        // Turnstile gagal muat — tetap boleh login tanpa token
        captchaEnabled = false;
        el('kdCaptcha').hidden = true;
        el('kdPesanMasuk').textContent = 'Captcha tidak dapat dimuat. Lanjutkan tanpa verifikasi (server akan diverifikasi).';
        el('kdPesanMasuk').className = 'kd-info-kecil msg ok';
      }
    } catch (e) {
      captchaEnabled = false;
      el('kdCaptcha').hidden = true;
    }
  }

  async function kirimMasuk(ev) {
    ev.preventDefault();
    const pesan = el('kdPesanMasuk');
    pesan.textContent = '';
    const email = el('kdEmail').value.trim();
    const password = el('kdSandi').value;
    if (!email || !password) { pesan.textContent = 'Email dan kata sandi wajib diisi.'; return; }
    const tombol = el('kdTombolMasuk');
    tombol.disabled = true;
    tombol.textContent = 'Memeriksa…';

    // Ambil token Turnstile jika tersedia, tapi jangan gagal kalau tidak ada
    let captchaResponse = '';
    if (captchaEnabled && turnstileWidget !== null && window.turnstile) {
      try {
        captchaResponse = window.turnstile.getResponse(turnstileWidget) || '';
      } catch (e) {
        captchaResponse = '';
      }
    }

    try {
      const data = await api('masuk', { email, password, captchaToken: captchaResponse });
      el('kdSandi').value = '';
      await mulaiSesi({
        nama: data.nama, email: data.email, role: data.role,
        orgRole: data.orgRole, orgTingkat: data.orgTingkat, orgIds: data.orgIds,
        picture: data.picture, superadmin: data.role === 'SUPERADMIN',
        mustChangePassword: data.mustChangePassword
      });
    } catch (error) {
      // Jika server menolak karena captcha, tampilkan pesan yang jelas
      if (error.code === 'captcha') {
        captchaErrorCount++;
        if (captchaErrorCount >= MAX_CAPTCHA_ERRORS) {
          pesan.textContent = 'Captcha gagal terlalu banyak kali. Muat ulang halaman untuk reset percobaan.';
          el('kdPesanMasuk').className = 'kd-info-kecil msg err';
        } else {
          pesan.textContent = 'Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi, atau lanjutkan tanpa centang.';
          el('kdPesanMasuk').className = 'kd-info-kecil msg err';
          // Reset captcha widget untuk dicek ulang
          if (turnstileWidget !== null && window.turnstile) {
            try { window.turnstile.reset(turnstileWidget); } catch (e) {}
          }
          turnstileWidget = null;
          captchaEnabled = false;
          el('kdCaptcha').hidden = true;
        }
      } else {
        pesan.textContent = error.message || 'Tidak dapat masuk.';
        el('kdPesanMasuk').className = 'kd-info-kecil msg err';
      }
    } finally {
      tombol.disabled = false;
      tombol.textContent = 'Masuk';
    }
  }

  async function mulaiSesi(akun) {
    state.akun = akun;
    if (akun.mustChangePassword) {
      tampilkan('kdGanti');
      el('kdSandiLama').focus();
      return;
    }
    tampilkan('kdApp');
    gambarAkun();
    gambarNav();
    const awal = (location.hash || '').replace('#', '');
    pindah(state.nav.some((n) => n.id === awal) ? awal : 'ringkasan', true);
  }

  function gambarAkun() {
    const akun = state.akun || {};
    el('kdNamaAkun').textContent = akun.nama || 'Bidang Kaderisasi';
    const labelPeran = {
      KADERISASI_PB: 'Kaderisasi PB',
      KADERISASI_PW: 'Kaderisasi PW',
      KADERISASI_PD: 'Kaderisasi PD',
      KADERISASI_PK: 'Kaderisasi PK'
    };
    el('kdPeranAkun').textContent = akun.superadmin
      ? 'Superadmin'
      : (labelPeran[akun.orgRole] || 'Bidang Kaderisasi');
    const avatar = el('kdAvatar');
    if (akun.picture) {
      avatar.innerHTML = `<img src="${esc(akun.picture)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;
    } else {
      avatar.textContent = inisial(akun.nama);
    }
  }

  async function kirimGanti(ev) {
    ev.preventDefault();
    const pesan = el('kdPesanGanti');
    pesan.textContent = '';
    const lama = el('kdSandiLama').value;
    const baru = el('kdSandiBaru').value;
    const ulang = el('kdSandiUlang').value;
    if (baru !== ulang) { pesan.textContent = 'Ulangi kata sandi baru dengan tepat.'; return; }
    if (baru.length < 10) { pesan.textContent = 'Kata sandi baru minimal 10 karakter.'; return; }
    const tombol = ev.submitter || $('#kdFormGanti button[type=submit]');
    if (tombol) { tombol.disabled = true; tombol.textContent = 'Menyimpan…'; }
    try {
      await api('gantiSandi', { sandiLama: lama, sandiBaru: baru });
      state.akun.mustChangePassword = false;
      el('kdFormGanti').reset();
      toast('Kata sandi berhasil diganti.');
      tampilkan('kdApp');
      gambarAkun();
      gambarNav();
      pindah('ringkasan', true);
    } catch (error) {
      pesan.textContent = error.message || 'Gagal mengganti kata sandi.';
    } finally {
      if (tombol) { tombol.disabled = false; tombol.textContent = 'Simpan Kata Sandi Baru'; }
    }
  }

  function paksaMasuk() {
    state.akun = null;
    state.siap = false;
    tampilkan('kdMasuk');
    const pesan = el('kdPesanMasuk');
    pesan.textContent = 'Sesi berakhir. Silakan masuk kembali.';
    el('kdSandi').value = '';
  }

  async function keluar() {
    try { await api('keluar'); } catch (e) { /* tetap keluar di klien */ }
    state.akun = null;
    tampilkan('kdMasuk');
    el('kdFormMasuk').reset();
  }

  /* ------------------------------------------------------------------- mulai */

  async function bukaUndangan(token) {
    const pesan = el('kdPesanUndangan');
    const tombol = el('kdUndanganKirim');
    pesan.textContent = '';
    let info;
    try {
      info = await api('undanganLihat', { token });
    } catch (error) {
      tampilkan('kdMasuk');
      el('kdPesanMasuk').textContent = error.message || 'Undangan tidak ditemukan.';
      return;
    }
    el('kdUndanganInfo').textContent = `${info.email} → ${info.organisasi} (${info.role})`;
    el('kdUndanganEmail').value = info.email || '';
    el('kdUndanganNama').value = info.nama || '';
    if (!info.bisaDiterima) {
      pesan.textContent = info.status === 'kedaluwarsa'
        ? 'Undangan sudah kedaluwarsa. Minta pengelola mengirim ulang.'
        : `Undangan berstatus "${info.status}" dan tidak dapat diterima.`;
      tombol.disabled = true;
    }
    tampilkan('kdUndangan');
    el('kdFormTerimaUndangan').onsubmit = async (ev) => {
      ev.preventDefault();
      pesan.textContent = '';
      const sandi = el('kdUndanganSandi').value;
      const ulang = el('kdUndanganSandi2').value;
      if (sandi !== ulang) {
        pesan.textContent = 'Kata sandi dan ulangannya tidak sama.';
        return;
      }
      tombol.disabled = true;
      tombol.textContent = 'Memproses…';
      try {
        const hasil = await api('undanganTerima', {
          token, sandiBaru: sandi, nama: el('kdUndanganNama').value
        });
        el('kdFormTerimaUndangan').reset();
        history.replaceState(null, '', location.pathname);
        tampilkan('kdMasuk');
        el('kdEmail').value = hasil.email || info.email || '';
        el('kdPesanMasuk').textContent = hasil.akunBaru
          ? 'Undangan diterima. Silakan masuk dengan email dan kata sandi yang baru Anda buat.'
          : 'Undangan diterima. Silakan masuk dengan kata sandi akun Anda yang sudah ada.';
      } catch (error) {
        pesan.textContent = error.message || 'Undangan gagal diterima.';
      } finally {
        tombol.disabled = false;
        tombol.textContent = 'Terima Undangan';
      }
    };
  }

  async function mulai() {
    el('kdFormMasuk').addEventListener('submit', kirimMasuk);
    el('kdFormGanti').addEventListener('submit', kirimGanti);
    el('kdBatalGanti').addEventListener('click', keluar);
    el('kdKeluar').addEventListener('click', keluar);
    el('kdModalTutup').addEventListener('click', tutupModal);
    el('kdModal').addEventListener('click', (e) => { if (e.target === el('kdModal')) tutupModal(); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!el('kdModal').hidden) tutupModal();
      else if (el('kdSide').classList.contains('terbuka')) tutupSide();
    });
    el('kdToggleSide').addEventListener('click', bukaSide);
    el('kdTirai').addEventListener('click', tutupSide);
    window.addEventListener('hashchange', () => {
      const r = (location.hash || '').replace('#', '');
      if (state.siap && r && r !== state.route) pindah(r, true);
    });

    siapkanCaptcha();

    await KD.siapkanCsrf();
    const tokenUndangan = new URLSearchParams(location.search).get('undangan');
    if (tokenUndangan) {
      state.siap = true;
      await bukaUndangan(tokenUndangan);
      return;
    }

    try {
      const akun = await api('aku');
      state.siap = true;
      await mulaiSesi(akun);
    } catch (error) {
      state.siap = true;
      tampilkan('kdMasuk');
      if (error && error.kode === 'sesi_berakhir') {
        el('kdPesanMasuk').textContent = 'Sesi berakhir. Silakan masuk kembali.';
      }
    }
  }

  /* ------------------------------------------------------------------- ekspor */

  Object.assign(KD, {
    esc, angka, tanggal, tanggalWaktu, inisial, opsi, debounce,
    toast, bukaModal, tutupModal, konfirmasi, pindah, paksaMasuk,
    state, $, $$, el,
    pesanKotak, memuatKotak, kosongKotak,
    uid: () => 'x-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
  });
  KD.modul = KD.modul || {};

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mulai);
  } else {
    mulai();
  }
})();
