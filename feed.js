/**
 * Feed sosial kader PB PII.
 *
 * Semuanya lewat satu pintu /api/pii seperti halaman lain, jadi sesi yang sudah
 * ada dipakai tanpa minta login ulang. Kartu kegiatan pada tab "Acara" dibangun
 * dari data acara asli: suka dan komentarnya memakai mesin acara yang sudah
 * berjalan, bukan salinan baru.
 */
(() => {
  const API = window.PBPII_CONFIG?.apiEndpoint || '/api/pii';
  const CACHE_KEY = 'pbpii_feed_cache';
  const PAGE = 12;
  const MEDIA_MAX = 4;
  const MAX_BYTES = 3 * 1024 * 1024;
  const MAX_CHARS = 1800;
  const CEK_BARU_JARAK = 60000;

  const listEl = document.querySelector('#feedList');
  if (!listEl) return;

  const tabsEl = document.querySelector('#feedTabs');
  const countEl = document.querySelector('#feedCount');
  const emptyEl = document.querySelector('#feedEmpty');
  const moreEl = document.querySelector('#feedMore');
  const stateEl = document.querySelector('#feedState');
  const loginEl = document.querySelector('#feedLogin');
  const composerEl = document.querySelector('#feedComposer');
  const openComposerEl = document.querySelector('#feedOpenComposer');
  const textEl = document.querySelector('#feedText');
  const kindsEl = document.querySelector('#feedKinds');
  const counterEl = document.querySelector('#feedCounter');
  const noteEl = document.querySelector('#feedNote');
  const previewsEl = document.querySelector('#feedPreviews');
  const eventRowEl = document.querySelector('#feedEventRow');
  const eventSelectEl = document.querySelector('#feedEvent');
  const submitEl = document.querySelector('#feedSubmit');
  const photoInputEl = document.querySelector('#feedPhoto');
  const videoInputEl = document.querySelector('#feedVideo');
  const pickPhotoEl = document.querySelector('#feedPickPhoto');
  const pickVideoEl = document.querySelector('#feedPickVideo');
  const videoKindEl = document.querySelector('#feedKindVideo');
  const lightboxEl = document.querySelector('#feedLightbox');
  const meAvaEl = document.querySelector('#feedMeAva');
  const ceritaEl = document.querySelector('#ceritaStrip');
  const startRowEl = document.querySelector('#feedStartRow');
  const startAvaEl = document.querySelector('#feedStartAva');
  const baruEl = document.querySelector('#feedBaru');
  const sideEl = document.querySelector('#feedSide');
  const shellEl = document.querySelector('.feed-shell');
  const railOpenEl = document.querySelector('#feedOpenRail');
  const railCloseEl = document.querySelector('#feedCloseRail');
  const searchFormEl = document.querySelector('#feedSearchForm');
  const searchEl = document.querySelector('#feedSearch');
  const searchResultEl = document.querySelector('#feedSearchResults');
  const sideTutupEl = document.querySelector('#feedSideTutup');
  const meEl = document.querySelector('#feedMe');
  const suggestListEl = document.querySelector('#feedSuggestList');
  const suggestEmptyEl = document.querySelector('#feedSuggestEmpty');
  const sideNoteEl = document.querySelector('#feedSideNote');
  const sideAgendaEl = document.querySelector('#feedSideAgenda');
  const sideAgendaListEl = document.querySelector('#feedSideAgendaList');
  const sideKabarEl = document.querySelector('#feedSideKabar');
  const sideKabarListEl = document.querySelector('#feedSideKabarList');
  const kosongEl = document.querySelector('#feedKosong');
  const kosongTeksEl = document.querySelector('#feedKosongTeks');
  const kosongCtaEl = document.querySelector('#feedKosongCta');
  const unhideEl = document.querySelector('#feedUnhide');
  const lightboxPrevEl = document.querySelector('#feedLightboxPrev');
  const lightboxNextEl = document.querySelector('#feedLightboxNext');
  const lightboxCountEl = document.querySelector('#feedLightboxCount');
  const startWriteEl = document.querySelector('#feedStartWrite');
  const fabEl = document.querySelector('#feedFab');
  const sortNoteEl = document.querySelector('#feedSortNote');
  const composerCloseEl = document.querySelector('#feedComposerClose');
  const modToolsEl = document.querySelector('#feedModTools');
  const modLogToolEl = document.querySelector('#feedModLogTool');
  const modDialogEl = document.querySelector('#feedModDialog');
  const modTitleEl = document.querySelector('#feedModTitle');
  const modDescEl = document.querySelector('#feedModDesc');
  const modReasonEl = document.querySelector('#feedModReason');
  const modReasonLabelEl = document.querySelector('#feedModReasonLabel');
  const modReasonGroupEl = document.querySelector('#feedModReasonGroup');
  const modErrorEl = document.querySelector('#feedModError');
  const modConfirmEl = document.querySelector('#feedModConfirm');
  const modPanelEl = document.querySelector('#feedModPanel');
  const modPanelTitleEl = document.querySelector('#feedModPanelTitle');
  const modPanelDescEl = document.querySelector('#feedModPanelDesc');
  const modPanelBodyEl = document.querySelector('#feedModPanelBody');
  const chatOpenEl = document.querySelector('#feedChatOpen');
  const chatBadgeEl = document.querySelector('#feedChatBadge');
  const chatEl = document.querySelector('#feedChat');
  const chatBackEl = document.querySelector('#feedChatBack');
  const chatAvaEl = document.querySelector('#feedChatAva');
  const chatTitleEl = document.querySelector('#feedChatTitle');
  const chatSubEl = document.querySelector('#feedChatSub');
  const chatBodyEl = document.querySelector('#feedChatBody');
  const chatCariWrapEl = document.querySelector('#feedChatCariWrap');
  const chatCariFormEl = document.querySelector('#feedChatCariForm');
  const chatCariEl = document.querySelector('#feedChatCari');
  const chatCariHasilEl = document.querySelector('#feedChatCariHasil');
  const chatRekamEl = document.querySelector('#feedChatRekam');
  const chatFormEl = document.querySelector('#feedChatForm');
  const chatTextEl = document.querySelector('#feedChatText');
  const chatMicEl = document.querySelector('#feedChatMic');
  const chatKirimEl = document.querySelector('#feedChatKirim');
  const chatErrorEl = document.querySelector('#feedChatError');

  const tokenSaya = () => window.PBPIIAkun?.sessionToken?.() || window.PBPIIAkun?.token?.() || '';
  /* Token ada di cookie HttpOnly; penanda peran cukup untuk tahu ada sesi. */
  const penandaSesi = () => /(?:^|;\s*)pbpii_sesi=/.test(String(document.cookie || ''));
  const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LOGO = 'assets/logo-pii.webp';

  const state = {
    tab: 'untuk-anda',
    items: [],
    total: 0,
    sisa: 0,
    mulai: 0,
    kemampuan: {},
    sesiMuat: false,
    events: null,
    loading: false,
    kinds: 'teks',
    media: [],
    editing: '',
    threads: new Map(),
    /* Virtualization untuk daftar feed — hanya item di viewport yang dirender. */
    virtual: {
      offset: 0,
      limit: 20,
      totalRendered: 0,
      rendering: new Set(),
    },
    expanded: new Map(),
    open: new Set(),
    /* Ikutan dibaca sekali per kunjungan dari sheet Follows; tanpa daftar ini
       tombol "Ikuti" pada kartu tidak bisa tahu siapa yang sudah diikuti. */
    mengikuti: new Set(),
    saya: null,
    cekBaruPada: 0,
    sisiSedangMuat: false,
    sisiPublik: null,
    chat: {
      terbuka: false,
      daftar: [],
      lawan: null,
      pesan: [],
      belum: 0,
      memuat: false,
      penggaris: null,
      cariUrutan: 0,
      rekam: {
        aktif: false,
        media: null,
        aliran: null,
        potongan: [],
        mulai: 0,
        mime: '',
        lawanId: '',
        batal: false,
        penggaris: null
      }
    }
  };

  const JENIS_LABEL = {
    teks: 'Kabar', foto: 'Foto', video: 'Video', pengumuman: 'Pengumuman', acara: 'Kegiatan', berbagi: 'Dibagikan'
  };

  const IKON = {
    suka: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2s-7.4-4.5-7.4-9.4A4.1 4.1 0 0 1 12 8.1a4.1 4.1 0 0 1 7.4 2.7c0 4.9-7.4 9.4-7.4 9.4Z"/></svg>',
    balas: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5a2.5 2.5 0 0 1-2.5 2.5H9l-4 3.2V17a2.5 2.5 0 0 1-1-2V7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5Z"/></svg>',
    sebar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.8 8.6h9.9l-2.6-2.8M19.2 15.4H9.3l2.6 2.8"/></svg>',
    kirim: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="12" r="2.6"/><circle cx="17.4" cy="6.6" r="2.6"/><circle cx="17.4" cy="17.4" r="2.6"/><path d="m9.4 10.8 5.8-3M9.4 13.2l5.8 3"/></svg>',
    simpan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 4.8h9.2v14.4l-4.6-3.4-4.6 3.4z"/></svg>',
    terverifikasi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.9l2.3 1.8 3-.2.8 2.9 2.5 1.6-.9 2.9.9 2.9-2.5 1.6-.8 2.9-3-.2-2.3 1.8-2.3-1.8-3 .2-.8-2.9-2.5-1.6.9-2.9-.9-2.9 2.5-1.6.8-2.9 3 .2Z"/><path d="M8.7 12l2.2 2.2 4.5-4.7"/></svg>',
    obrolan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5a2.5 2.5 0 0 1-2.5 2.5H9l-4 3.2V17a2.5 2.5 0 0 1-1-2V7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5Z"/><path d="M8.6 10.4h6.8M8.6 13.2h4.6"/></svg>'
  };

  const repostsOn = (card) => (Number(card.reposts) || 0) > 0;
  const diPonsel = () => window.matchMedia('(max-width: 680px)').matches;

  /* Kabar yang disembunyikan pembaca disimpan di perangkat ini saja; server
     tidak perlu tahu, dan tombol "Tampilkan lagi" memulihkan semuanya. */
  const HIDDEN_KEY = 'pbpii_feed_hidden';
  const hidden = (() => {
    try {
      const raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]');
      return new Set(Array.isArray(raw) ? raw.map(String) : []);
    } catch {
      return new Set();
    }
  })();

  function simpanTersembunyi() {
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden]));
    } catch {
      /* penyimpanan penuh: sembunyikan tetap berlaku selama halaman terbuka */
    }
    if (!unhideEl) return;
    unhideEl.hidden = hidden.size === 0;
    unhideEl.textContent = `Tampilkan ${hidden.size.toLocaleString('id-ID')} kabar yang disembunyikan`;
  }

  /* ------------------------------------------------------------------ api */

  async function api(body) {
    const response = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const result = await response.json().catch(() => null);
    if (!result || !result.ok) {
      const error = new Error(result?.error || 'Feed belum dapat dihubungi.');
      error.code = String(result?.code || '');
      error.retryAfter = Number(result?.retryAfter) || 0;
      throw error;
    }
    return result.data;
  }

  function toast(anchor, message) {
    /* Tindakan moderasi menghapus kartu dari layar sebelum notifikasi muncul,
       jadi jangkar yang sudah lepas dari dokumen diganti ke daftar feed. */
    const sasaran = anchor?.isConnected ? anchor : listEl;
    if (!sasaran) return;
    const box = document.createElement('span');
    box.className = 'feed-toast';
    box.setAttribute('role', 'status');
    box.textContent = message;
    sasaran.insertAdjacentElement('afterend', box);
    setTimeout(() => box.remove(), 5200);
  }

  function note(message, tone = 'err') {
    noteEl.textContent = message;
    noteEl.hidden = !message;
    noteEl.classList.toggle('is-ok', tone === 'ok');
  }

  async function requireLogin(message) {
    if (!window.PBPIIAkun?.requireAccount) {
      // Panel akun belum terpasang: form masuk biasa tetap jalan, dan pengguna
      // dikembalikan ke halaman ini setelah masuk.
      location.href = 'sso.html?next=' + encodeURIComponent((location.pathname || '/') + (location.search || ''));
      return null;
    }
    try {
      return await window.PBPIIAkun.requireAccount(message);
    } catch {
      return null;
    }
  }

  /* --------------------------------------------------------------- tampilan */

  function timeAgo(value) {
    const time = Date.parse(String(value || ''));
    if (!isFinite(time)) return '';
    const menit = Math.round((Date.now() - time) / 60000);
    if (menit < 1) return 'baru saja';
    if (menit < 60) return `${menit} menit lalu`;
    const jam = Math.round(menit / 60);
    if (jam < 24) return `${jam} jam lalu`;
    const hari = Math.round(jam / 24);
    if (hari < 30) return `${hari} hari lalu`;
    return new Date(time).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  const initials = (name) => String(name || 'K').trim().charAt(0).toUpperCase() || 'K';

  const longDate = (value) => {
    const date = new Date(`${String(value || '').slice(0, 10)}T00:00:00`);
    return isNaN(date.getTime()) ? '' : date.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  /** Gambar Drive diuji lewat beberapa bentuk URL; satu CDN bisa diblokir jaringan. */
  const driveForms = [
    (id) => '/api/pii?imageId=' + encodeURIComponent(id),
    (id) => 'https://drive.usercontent.google.com/download?id=' + id + '&export=view&authuser=0',
    (id) => 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1200'
  ];
  const driveId = (value) => {
    const url = String(value || '').trim();
    if (!/^https:\/\//i.test(url)) return '';
    try {
      const parsed = new URL(url);
      if (['drive.google.com', 'drive.usercontent.google.com'].includes(parsed.hostname)) {
        return parsed.searchParams.get('id') || '';
      }
      if (parsed.hostname === 'lh3.googleusercontent.com') return parsed.pathname.match(/^\/d\/([A-Za-z0-9_-]+)/i)?.[1] || '';
      return '';
    } catch {
      return '';
    }
  };
  const safeImage = (value) => {
    const url = String(value || '').trim();
    if (!/^https:\/\//i.test(url)) return LOGO;
    const id = driveId(url);
    if (id) return '/api/pii?imageId=' + encodeURIComponent(id);
    try {
      return escapeHTML(new URL(url).href);
    } catch {
      return LOGO;
    }
  };
  /* Video butuh permintaan rentang supaya bisa diurut; proksi gambar hanya
     menyalin berkas utuh. Tautan Drive lama dan berkas Supabase Storage baru
     dipakai langsung, dengan daftar izin supaya atribut src tidak bisa diisi
     sembarangan dari data sheet. */
  const mediaDasar = () => {
    const buatan = String(window.PBPII_CONFIG?.mediaBaseUrl || '').replace(/\/+$/, '');
    if (/^https:\/\//i.test(buatan)) return buatan;
    return '';
  };
  const safeVideo = (value) => {
    const url = String(value || '').trim();
    if (!/^https:\/\//i.test(url)) return '';
    try {
      const parsed = new URL(url);
      const host = parsed.hostname;
      const drive = ['drive.google.com', 'drive.usercontent.google.com'].includes(host);
      const storage = /\/storage\/v1\/object\/public\/media\//.test(parsed.pathname);
      const custom = mediaDasar() && url.startsWith(mediaDasar() + '/');
      const berkasVideo = /\.(mp4|webm|ogg|mov|m4v)$/i.test(parsed.pathname);
      return drive || storage || custom || berkasVideo ? escapeHTML(parsed.href) : '';
    } catch {
      return '';
    }
  };
  /* Pratinjau unggahan memakai URL lokal sebelum berkas selesai dikirim. */
  const safePreviewVideo = (value) => {
    const url = String(value || '').trim();
    return /^(blob:https?:\/\/|data:video\/)/i.test(url) ? escapeHTML(url) : safeVideo(url);
  };
  const imageAttrs = (value) => {
    const id = driveId(value);
    return id ? ` data-drive="${id}" data-coba="0"` : '';
  };
  window.feedPhotoFailed = (img) => {
    const id = img.dataset.drive;
    const sudah = Number(img.dataset.coba || 0);
    if (id && sudah < driveForms.length) {
      img.dataset.coba = String(sudah + 1);
      img.src = driveForms[sudah](id);
      return;
    }
    img.onerror = null;
    img.src = LOGO;
  };

  function videoHtml(item, card) {
    const src = safeVideo(item.url);
    if (!src) {
      return `<div class="feed-video-wrap is-error">
        <span class="feed-video-error">Video tidak dapat ditampilkan karena tautan berkas tidak dikenal.</span>
      </div>`;
    }
    const poster = item.poster ? safeImage(item.poster) : LOGO;
    return `<div class="feed-video-wrap" data-rasio="16 / 9">
      <video class="feed-video" data-src="${src}" controls playsinline loading="lazy" preload="metadata" poster="${poster}"
        aria-label="Video pada kabar ${escapeHTML(JENIS_LABEL[card.jenis] || 'kader')}">
        <span class="feed-video-fallback">Peramban ini tidak mendukung pemutaran video.</span>
      </video>
      <span class="feed-video-loading" aria-hidden="true">Memuat video…</span>
      <span class="feed-video-error" hidden>Video gagal dimuat. Periksa koneksi, lalu muat ulang halaman.</span>
    </div>`;
  }

  function mediaHtml(card) {
    if (!card.media?.length) return '';
    const video = card.jenis === 'video';
    return `<div class="feed-media${video ? ' is-video' : ''}" data-count="${card.media.length}">
      ${card.media.map((item) => (video
        ? videoHtml(item, card)
        : `<button type="button" class="feed-shot" data-zoom="${safeImage(item.url)}">
            <img src="${safeImage(item.url)}" alt="Foto pada kabar ${escapeHTML(JENIS_LABEL[card.jenis] || 'kader')}" loading="lazy"${imageAttrs(item.url)} onerror="feedPhotoFailed(this)">
          </button>`)).join('')}
    </div>`;
  }

  /* Video dimuat saat hampir terlihat. Memakai src langsung (bukan proksi
     gambar) penting karena pemutaran butuh permintaan rentang dari Storage. */
  let pengamatVideo = null;
  function videoGagal(video) {
    video.classList.add('is-gagal');
    video.closest('.feed-video-wrap')?.classList.add('is-error');
    const pesan = video.closest('.feed-video-wrap')?.querySelector('.feed-video-error');
    if (pesan) pesan.hidden = false;
    const loading = video.closest('.feed-video-wrap')?.querySelector('.feed-video-loading');
    if (loading) loading.hidden = true;
  }

  function muatVideo(video) {
    if (!video.dataset.src || video.dataset.muat === '1') return;
    video.dataset.muat = '1';
    const bungkus = video.closest('.feed-video-wrap');
    video.addEventListener('loadedmetadata', () => {
      if (video.videoWidth && video.videoHeight) {
        bungkus?.style.setProperty('--rasio', `${video.videoWidth} / ${video.videoHeight}`);
      }
      video.classList.add('is-siap');
      const loading = bungkus?.querySelector('.feed-video-loading');
      if (loading) loading.hidden = true;
    });
    video.addEventListener('error', () => videoGagal(video), { once: true });
    video.src = video.dataset.src;
    video.load();
  }

  function pantauVideo(scope = listEl) {
    const semua = [...scope.querySelectorAll('video.feed-video[data-src]')];
    if (!('IntersectionObserver' in window)) {
      semua.forEach(muatVideo);
      return;
    }
    pengamatVideo ||= new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        muatVideo(entry.target);
      });
    }, { rootMargin: '250px 0px' });
    semua.forEach((video) => pengamatVideo.observe(video));
  }

  function jedaVideo(scope = listEl) {
    scope.querySelectorAll('video').forEach((video) => {
      try { video.pause(); } catch { /* video belum siap */ }
    });
  }

  function eventHtml(detail) {
    return `<a class="feed-event" href="${escapeHTML(detail.tautan)}">
      <span class="feed-event-cover">
        <img src="${safeImage(detail.coverImage)}" alt="${escapeHTML(detail.title)}" loading="lazy"${imageAttrs(detail.coverImage)} onerror="feedPhotoFailed(this)">
      </span>
      <span class="feed-event-copy">
        <b>${escapeHTML(detail.title)}</b>
        <small>${escapeHTML(longDate(detail.date))}</small>
        <small>${escapeHTML(detail.location || 'Lokasi menyusul')} · ${escapeHTML(detail.category || 'Kegiatan')}</small>
        ${detail.excerpt ? `<p>${escapeHTML(detail.excerpt)}</p>` : ''}
        <span class="feed-event-cta">${detail.upcoming ? 'Lihat &amp; daftar' : 'Lihat dokumentasi'} ↗</span>
      </span>
    </a>`;
  }

  function actionBar(card) {
    const eventCard = String(card.id).indexOf('acara:') === 0;
    const id = escapeHTML(card.id);
    const angka = (nilai) => (Number(nilai) || 0).toLocaleString('id-ID');
    const buttons = [];

    buttons.push(`<button class="feed-like${card.liked ? ' is-on' : ''}" type="button" data-like="${id}"
      aria-pressed="${card.liked ? 'true' : 'false'}" aria-label="Suka kabar ini">${IKON.suka}<span data-likes>${angka(card.likes)}</span></button>`);

    buttons.push(`<button class="feed-talk" type="button" data-thread="${id}" aria-expanded="false"
      aria-label="Komentar">${IKON.balas}<span data-comments>${angka(card.commentCount)}</span></button>`);

    if (eventCard) {
      buttons.push(`<button class="feed-repost" type="button" data-share-event="${escapeHTML(card.acara?.id || '')}"
        aria-label="Bagikan kegiatan ke feed">${IKON.sebar}<span data-reposts>${angka(card.reposts)}</span></button>`);
    } else {
      if (!card.author.mine) {
        buttons.push(`<button class="feed-repost${repostsOn(card) ? ' is-on' : ''}" type="button" data-repost="${id}"
          aria-label="Bagikan ulang kabar ini">${IKON.sebar}<span data-reposts>${angka(card.reposts)}</span></button>`);
      }
      buttons.push(`<button class="feed-share" type="button" data-share-post="${id}"
        aria-label="Sebarkan tautan kabar">${IKON.kirim}</button>`);
    }

    if (!eventCard) {
      buttons.push(`<button class="feed-save${card.bookmarked ? ' is-on' : ''}" type="button" data-bookmark="${id}"
        aria-pressed="${card.bookmarked ? 'true' : 'false'}" aria-label="Simpan kabar">${IKON.simpan}</button>`);
    }
    return `<div class="feed-actions">${buttons.join('')}</div>`;
  }

  /** Foto kader menjadi penanda kolom kabar; kabarnya sendiri dibuka lewat utas. */
  function avatarHtml(author, kelas = '') {
    const initial = escapeHTML(initials(author.name));
    const foto = author.picture
      ? `<img src="${safeImage(author.picture)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`
      : '';
    return `<span class="feed-ava${kelas}" aria-hidden="true">${initial}${foto}</span>`;
  }

  /* Centang biru mengikuti penanda `verified` dari backend, bukan tebakan dari
     jenis akun. Kader yang diverifikasi admin pun mendapat lencana yang sama. */
  function verifiedHtml(who) {
    if (!who || who.verified !== true) return '';
    return `<span class="feed-verified" role="img" aria-label="Akun terverifikasi" title="Akun terverifikasi">${IKON.terverifikasi}</span>`;
  }

  function railHtml(card) {
    const author = card.author || {};
    const ava = avatarHtml(author);
    return `<div class="feed-rail" aria-hidden="true">
      ${author.username
        ? `<a class="feed-author-ava" href="/profil.html?u=${escapeHTML(author.username)}" tabindex="-1">${ava}</a>`
        : ava}
      <i class="feed-sambung"></i>
    </div>`;
  }

  /** Satu tombol ikut dipakai kartu kabar, daftar saran, dan hasil pencarian. */
  function tombolIkut(kaderId) {
    const id = escapeHTML(kaderId);
    const sudah = state.mengikuti.has(String(kaderId));
    return `<button type="button" class="feed-follow${sudah ? ' is-on' : ''}" data-follow="${id}"
      aria-pressed="${sudah ? 'true' : 'false'}">${sudah ? 'Mengikuti' : 'Ikuti'}</button>`;
  }

  /* Semua tombol untuk orang yang sama diubah bersama, termasuk yang ada di
     panel samping, supaya statusnya tidak bercabang. */
  function catIkut(kaderId, mengikuti) {
    const id = String(kaderId);
    if (mengikuti) state.mengikuti.add(id);
    else state.mengikuti.delete(id);
    document.querySelectorAll(`[data-follow="${id.replace(/"/g, '\\"')}"]`).forEach((button) => {
      button.textContent = mengikuti ? 'Mengikuti' : 'Ikuti';
      button.classList.toggle('is-on', mengikuti);
      button.setAttribute('aria-pressed', mengikuti ? 'true' : 'false');
    });
  }

  function authorRow(card) {
    const author = card.author || {};
    const eventCard = String(card.id).indexOf('acara:') === 0;
    const menu = [];
    if (author.kind === 'kader' && !author.mine && author.id) {
      menu.push(tombolIkut(author.id));
    }
    if (!eventCard) {
      menu.push('<button type="button" class="feed-menu" data-menu aria-expanded="false" aria-label="Pilihan postingan">⋯</button>');
    }
    const ubah = card.updatedAt && card.updatedAt !== card.createdAt ? ' · diubah' : '';
    const jenis = ['pengumuman', 'acara'].indexOf(card.jenis) >= 0
      ? `<em class="feed-jenis">${escapeHTML(JENIS_LABEL[card.jenis] || 'Kabar')}</em>`
      : '';
    const nama = escapeHTML(author.name || 'Kader PII');
    const terverifikasi = verifiedHtml(author);
    const bawah = [escapeHTML(timeAgo(card.createdAt)), author.username ? '@' + escapeHTML(author.username) : '', ubah ? 'diubah' : '']
      .filter(Boolean).join(' · ');
    return `<div class="feed-author">
      <span class="feed-author-name">
        <span class="feed-author-line">
          ${author.username
            ? `<a class="feed-author-taut" href="/profil.html?u=${escapeHTML(author.username)}"><b>${nama}</b></a>`
            : `<b>${nama}</b>`}${terverifikasi}${jenis}
        </span>
        <small>${bawah}</small>
      </span>
      <span class="feed-author-side">${menu.join('')}</span>
    </div>`;
  }

  function bodyHtml(card) {
    if (state.editing === card.id) {
      return `<div class="feed-editing">
        <textarea data-edit-text maxlength="${MAX_CHARS}">${escapeHTML(card.isi || '')}</textarea>
        <div class="feed-editing-actions">
          <button type="button" class="button button-solid" data-edit-save="${escapeHTML(card.id)}">Simpan perubahan</button>
          <button type="button" class="text-link" data-edit-cancel>Batal</button>
        </div>
      </div>`;
    }
    const bagian = [];
    if (card.isi) bagian.push(`<p class="feed-text">${escapeHTML(card.isi)}</p>`);
    if (card.acara) bagian.push(eventHtml(card.acara));
    bagian.push(mediaHtml(card));
    if (card.asal) {
      bagian.push(`<div class="feed-origin">
        <span class="feed-origin-label">Kabar yang dibagikan</span>
        <b>${escapeHTML(card.asal.author?.name || 'Kader PII')}</b>
        ${card.asal.isi ? `<p>${escapeHTML(card.asal.isi)}</p>` : ''}
        ${card.asal.acara ? eventHtml(card.asal.acara) : ''}
        ${card.asal.media?.length ? mediaHtml({ ...card.asal, jenis: card.asal.media[0].mime?.indexOf('video') === 0 ? 'video' : 'foto' }) : ''}
      </div>`);
    }
    return bagian.join('');
  }

  function cardHtml(card) {
    const id = escapeHTML(card.id);
    return `<article class="feed-card" data-post="${id}">
      ${railHtml(card)}
      <div class="feed-col">
        ${authorRow(card)}
        <div class="feed-body">${bodyHtml(card)}</div>
        ${actionBar(card)}
        <div class="feed-thread" data-thread-panel="${id}" hidden></div>
      </div>
    </article>`;
  }

  /* ------------------------------------------------------------- algoritma

     "Untuk Anda" disusun seperti linimasa media sosial pada umumnya:
     kesegaran, bobot interaksi, kedekatan penulis, keragaman penulis, dan
     kabar yang sudah pernah dilihat. Tab lain tetap kronologis supaya
     perilakunya mudah ditebak. Semua sinyal dihitung di perangkat, jadi
     tidak menambah permintaan ke server. */
  const SEEN_KEY = 'pbpii_feed_seen';
  const seen = (() => {
    try {
      const raw = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  })();

  function simpanDilihat() {
    try {
      const terbaru = Object.keys(seen).sort((a, b) => seen[b] - seen[a]).slice(0, 250);
      const rapi = {};
      terbaru.forEach((key) => { rapi[key] = seen[key]; });
      localStorage.setItem(SEEN_KEY, JSON.stringify(rapi));
    } catch {
      /* penyimpanan penuh: ranking tetap jalan tanpa riwayat lihat */
    }
  }

  /* Angka acak yang stabil per kabar: memberi variasi tanpa mengubah urutan
     setiap kali daftar digambar ulang. */
  function acakStabil(id) {
    const teks = String(id);
    let nilai = 0;
    for (let i = 0; i < teks.length; i += 1) nilai = (nilai * 31 + teks.charCodeAt(i)) % 100003;
    return .94 + ((nilai % 1000) / 1000) * .12;
  }

  function skorKabar(card) {
    const waktu = Date.parse(String(card.createdAt || '')) || 0;
    const usiaJam = Math.max(0, (Date.now() - waktu) / 3600000);
    const segar = Math.pow(.5, usiaJam / 36);
    const interaksi =
      (Number(card.likes) || 0) +
      (Number(card.commentCount) || 0) * 2.4 +
      (Number(card.reposts) || 0) * 3.2 +
      (card.bookmarked ? 2.2 : 0) +
      (card.liked ? .5 : 0);
    const diikuti = state.mengikuti.has(String(card.author?.id || ''));
    const afinitas = diikuti ? 1.55 : card.author?.mine ? 1.06 : 1;
    const media = (card.media?.length || card.acara) ? 1.08 : 1;
    const jenis = card.jenis === 'pengumuman' ? 1.12 : 1;
    const sudahDilihat = seen[String(card.id)] ? .58 : 1;
    return (1 + interaksi) * Math.pow(segar, 1.18) * afinitas * media * jenis * sudahDilihat * acakStabil(card.id);
  }

  /* Urutan greedy: skor tertinggi dipilih lebih dulu, tetapi penulis yang
     sama diberi penalti berulang agar satu kader tidak memenuhi satu layar. */
  function urutkanUntukAnda(items) {
    if (state.tab !== 'untuk-anda' || items.length < 2) return items;
    const sisa = items.slice();
    const hasil = [];
    const skor = new Map(items.map((card) => [String(card.id), skorKabar(card)]));
    const perPenulis = new Map();
    while (sisa.length) {
      let pilih = 0;
      let terbaik = -Infinity;
      sisa.forEach((card, index) => {
        const penulis = String(card.author?.id || card.author?.name || '');
        const ulang = perPenulis.get(penulis) || 0;
        const nilai = (skor.get(String(card.id)) || 0) * Math.pow(.55, ulang);
        if (nilai > terbaik) {
          terbaik = nilai;
          pilih = index;
        }
      });
      const card = sisa.splice(pilih, 1)[0];
      hasil.push(card);
      const penulis = String(card.author?.id || card.author?.name || '');
      perPenulis.set(penulis, (perPenulis.get(penulis) || 0) + 1);
    }
    return hasil;
  }

  let pengamatDilihat = null;
  function pantauDilihat() {
    if (!('IntersectionObserver' in window)) return;
    pengamatDilihat?.disconnect();
    pengamatDilihat = new IntersectionObserver((entries) => {
      let berubah = false;
      entries.forEach((entry) => {
        if (!entry.isIntersecting || entry.intersectionRatio < .6) return;
        const id = entry.target.dataset.post;
        if (!id || seen[id]) return;
        seen[id] = Date.now();
        berubah = true;
        pengamatDilihat?.unobserve(entry.target);
      });
      if (berubah) simpanDilihat();
    }, { threshold: [.6] });
    listEl.querySelectorAll('.feed-card').forEach((node) => pengamatDilihat.observe(node));
  }

  function getVisibleRange() {
    const rect = listEl.getBoundingClientRect();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    const scrollBottom = scrollTop + viewportHeight;
    
    // Calculate which items are visible considering the list position
    const listTop = rect.top + scrollTop;
    const listBottom = listTop + rect.height;
    
    const visibleItems = [];
    for (let i = 0; i < state.items.length; i++) {
      const start = i * CARD_APPROX_HEIGHT;
      const end = start + CARD_APPROX_HEIGHT;
      if (end > listTop && start < listBottom) {
        visibleItems.push(state.items[i]);
      }
    }
    return visibleItems;
  }
  
  const CARD_APPROX_HEIGHT = 85; // rata-rata tinggi kartu feed dalam px
  
  function renderVirtual() {
    const visible = getVisibleRange();
    listEl.innerHTML = visible.map(cardHtml).join('');
    // Update data atribut untuk elemen yang tetap ada
    const existingNodes = listEl.querySelectorAll('.feed-card');
    // Pastikan counter dan event listeners tetap kerja
    visible.forEach((card, idx) => {
      const node = existingNodes[idx];
      if (node) {
        syncCounters(card);
      }
    });
    const tersisa = Number(state.sisa) || 0;
    moreEl.hidden = tersisa <= 0;
    paintKosong();
    pantauDilihat();
    pantauVideo();
  }
  
  function paintCards() {
    // Saat items sedikit, render semua
    if (state.items.length <= 20) {
      renderVirtual();
      return;
    }
    // Untuk banyak items, render virtual
    renderVirtual();
  }

  /** Keadaan kosong digambar sebagai satu ajakan bertindak, bukan teks lepas. */
  function paintKosong() {
    const kosong = state.items.length === 0;
    emptyEl.hidden = true;
    if (!kosongEl) {
      if (kosong) {
        emptyEl.hidden = false;
        emptyEl.textContent = 'Belum ada kabar di feed. Jadilah yang pertama menuliskannya.';
      }
      return;
    }
    kosongEl.hidden = !kosong;
    if (!kosong) return;
    kosongTeksEl.textContent = state.tab === 'acara'
      ? 'Belum ada kegiatan terjadwal. Kegiatan yang dibagikan pengurus dan lembaga akan muncul di sini.'
      : state.tab === 'mengikuti'
        ? 'Anda belum mengikuti kader mana pun. Jelajahi kabar terbaru, lalu tekan Ikuti pada kader yang ingin Anda baca.'
        : 'Belum ada kabar dari kader. Bagikan gagasan atau kegiatanmu untuk memulai percakapan.';
    kosongCtaEl.textContent = state.tab === 'acara'
      ? 'Bagikan kegiatan'
      : state.tab === 'mengikuti'
        ? 'Lihat kabar terbaru'
        : 'Buat Kabar';
    kosongCtaEl.hidden = !adaSesi();
  }

  function appendCards(items) {
    jedaVideo(listEl);
    state.items = state.items.concat(items);
    moreEl.hidden = (Number(state.sisa) || 0) <= 0;
    // Re-render virtual list to include new items
    renderVirtual();
    paintKosong();
    pantauDilihat();
    pantauVideo();
  }

  const cardFor = (id) => listEl.querySelector(`.feed-card[data-post="${CSS.escape(String(id))}"]`);
  const panelFor = (id) => listEl.querySelector(`[data-thread-panel="${CSS.escape(String(id))}"]`);
  const cardData = (id) => state.items.find((card) => String(card.id) === String(id));

  function syncCounters(card) {
    const node = cardFor(card.id);
    if (!node) return;
    const like = node.querySelector('[data-likes]');
    if (like) like.textContent = (Number(card.likes) || 0).toLocaleString('id-ID');
    const talk = node.querySelector('[data-comments]');
    if (talk) talk.textContent = (Number(card.commentCount) || 0).toLocaleString('id-ID');
    const rep = node.querySelector('[data-reposts]');
    if (rep) rep.textContent = (Number(card.reposts) || 0).toLocaleString('id-ID');
    node.querySelector('[data-like]')?.classList.toggle('is-on', Boolean(card.liked));
    node.querySelector('[data-like]')?.setAttribute('aria-pressed', card.liked ? 'true' : 'false');
    node.querySelector('[data-bookmark]')?.classList.toggle('is-on', Boolean(card.bookmarked));
    node.querySelector('[data-bookmark]')?.setAttribute('aria-pressed', card.bookmarked ? 'true' : 'false');
    node.querySelector('[data-repost]')?.classList.toggle('is-on', (Number(card.reposts) || 0) > 0);
  }

  /* ------------------------------------------------------------------ utas */

  /** Build threaded comment tree from flat list (backend returns parentId). */
  function buildThreadTree(comments) {
    const byId = new Map();
    const roots = [];
    comments.forEach((c) => {
      byId.set(String(c.id), { ...c, replies: [] });
    });
    comments.forEach((c) => {
      const node = byId.get(String(c.id));
      const parentId = String(c.parentId || '');
      if (parentId && byId.has(parentId)) {
        byId.get(parentId).replies.push(node);
      } else {
        roots.push(node);
      }
    });
    // Urutkan akar dan semua balasan dari yang tertua agar alur diskusi
    // terbaca atas-bawah seperti utas X/Threads.
    roots.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    roots.forEach(sortReplies);
    return roots;
  }

  function sortReplies(node) {
    node.replies.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    node.replies.forEach(sortReplies);
  }

  /** Render a comment node (parent or reply) recursively. */
  function renderCommentNode(node, depth = 0) {
    const foto = avatarHtml({ name: node.author, picture: node.picture }, depth > 0 ? ' is-small' : '');
    const isReply = depth > 0;
    const hasReplies = node.replies.length > 0;
    const replyCount = countAllReplies(node);
    const toggleHtml = hasReplies
      ? `<button type="button" class="feed-comment-toggle" data-toggle="${escapeHTML(node.id)}" aria-expanded="false" aria-label="Tampilkan ${replyCount} balasan">
           <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
         </button>`
      : '';
    const summaryHtml = hasReplies
      ? `<button type="button" class="feed-comment-summary" data-summary="${escapeHTML(node.id)}">
           <svg viewBox="0 0 24 24" aria-hidden="true" width="14" height="14"><path d="M20 14.5a2.5 2.5 0 0 1-2.5 2.5H9l-4 3.2V17a2.5 2.5 0 0 1-1-2V7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5Z"/></svg>
           <span>${replyCount} balasan</span>
         </button>`
      : '';

    const toolsHtml = `
      <span class="feed-comment-tools">
        <button type="button" class="feed-reply-to" data-reply="${escapeHTML(node.id)}" data-depth="${depth}">Balas</button>
        ${state.kemampuan.moderasi ? `<button type="button" class="feed-comment-mod" data-comment-hide="${escapeHTML(node.id)}">Sembunyikan</button>` : ''}
      </span>`;

    const repliesHtml = hasReplies
      ? `<ul class="feed-replies" data-replies="${escapeHTML(node.id)}" hidden>${node.replies.map((r) => renderCommentNode(r, depth + 1)).join('')}</ul>`
      : '';

    return `<li class="feed-comment${isReply ? ' is-reply' : ''}${node.mine ? ' is-mine' : ''}${hasReplies ? ' has-replies' : ''}" data-comment="${escapeHTML(node.id)}" data-depth="${depth}">
      <div class="feed-comment-head">
        ${foto}
        <div>
          <b>${escapeHTML(node.author || 'Kader PII')}${node.mine ? ' <small>Anda</small>' : ''}</b>
          <p>${escapeHTML(node.text)}</p>
          <small>${escapeHTML(timeAgo(node.createdAt))}</small>
          ${toolsHtml}
        </div>
        ${toggleHtml}
      </div>
      ${repliesHtml}
      ${summaryHtml}
    </li>`;
  }

  function countAllReplies(node) {
    let count = node.replies.length;
    node.replies.forEach((r) => { count += countAllReplies(r); });
    return count;
  }

  /** Simpan status buka/tutup tiap cabang supaya tidak hilang saat utas di-refresh. */
  function setExpanded(id, commentId, expanded) {
    let set = state.expanded.get(id);
    if (!set) {
      set = new Set();
      state.expanded.set(id, set);
    }
    if (expanded) set.add(String(commentId));
    else set.delete(String(commentId));
  }

  function applyExpanded(id, list) {
    const set = state.expanded.get(id);
    if (!set || !list) return;
    set.forEach((cid) => {
      const toggle = list.querySelector(`.feed-comment-toggle[data-toggle="${CSS.escape(cid)}"]`);
      const replies = list.querySelector(`.feed-replies[data-replies="${CSS.escape(cid)}"]`);
      const summary = list.querySelector(`.feed-comment-summary[data-summary="${CSS.escape(cid)}"]`);
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
      if (replies) replies.hidden = false;
      if (summary) summary.hidden = true;
    });
  }

  function paintThread(id) {
    const panel = panelFor(id);
    const data = state.threads.get(id);
    if (!panel || !data) return;
    const list = panel.querySelector('.feed-comments');
    if (list) {
      const tree = buildThreadTree(data.balasan);
      list.innerHTML = tree.length
        ? tree.map((node) => renderCommentNode(node)).join('')
        : '<li class="feed-empty-comment">Belum ada komentar. Sapa Kawan dengan kabar baik.</li>';
      list.querySelectorAll('.feed-comment-toggle').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const cid = btn.dataset.toggle;
          const replies = list.querySelector(`.feed-replies[data-replies="${CSS.escape(cid)}"]`);
          const summary = list.querySelector(`.feed-comment-summary[data-summary="${CSS.escape(cid)}"]`);
          const expanded = btn.getAttribute('aria-expanded') === 'true';
          btn.setAttribute('aria-expanded', String(!expanded));
          if (replies) replies.hidden = expanded;
          if (summary) summary.hidden = !expanded;
          setExpanded(id, cid, !expanded);
        });
      });
      list.querySelectorAll('.feed-comment-summary').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.dataset.summary;
          const toggle = list.querySelector(`.feed-comment-toggle[data-toggle="${CSS.escape(cid)}"]`);
          if (toggle) toggle.click();
        });
      });
      applyExpanded(id, list);
    }
    const total = panel.querySelector('[data-total]');
    if (total) total.textContent = data.balasan.length ? `${data.balasan.length} komentar` : 'Diskusi';
  }

  function buildThread(id) {
    const panel = panelFor(id);
    if (!panel) return;
    const akun = window.PBPIIAkun?.account?.();
    const saya = akun && akun.role !== 'tamu' ? initials(akun.name || 'K') : '·';
    const card = cardData(id);
    const foto = card?.media?.find((item) => !/^video\//i.test(item.mime || ''));
    panel.innerHTML = `<div class="feed-thread-inner">
        <div class="feed-thread-bar">
          <button type="button" class="feed-thread-back" data-thread-close aria-label="Tutup utas">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>
          </button>
          <b>Utas</b>
          <span data-total>Diskusi</span>
        </div>
        ${card ? `<div class="feed-thread-asal">
          ${avatarHtml(card.author || {}, ' is-small')}
          <div class="feed-thread-asal-copy">
            <span class="feed-author-line"><b>${escapeHTML(card.author?.name || 'Kader PII')}</b>${verifiedHtml(card.author)}</span>
            <small>${escapeHTML(timeAgo(card.createdAt))}${card.author?.username ? ' · @' + escapeHTML(card.author.username) : ''}</small>
            ${card.isi ? `<p>${escapeHTML(card.isi)}</p>` : ''}
            ${card.acara ? `<span class="feed-thread-acara">${escapeHTML(card.acara.title || 'Kegiatan PII')}</span>` : ''}
            ${foto ? `<button type="button" class="feed-thread-thumb" data-zoom="${safeImage(foto.url)}">
              <img src="${safeImage(foto.url)}" alt="Foto pada utas" loading="lazy"${imageAttrs(foto.url)} onerror="feedPhotoFailed(this)">
            </button>` : ''}
          </div>
        </div>` : ''}
        <ul class="feed-comments"><li class="feed-empty-comment">Memuat komentar…</li></ul>
        <form class="feed-reply" data-reply-form="${escapeHTML(id)}">
          <div class="feed-reply-context" data-reply-context hidden></div>
          <span class="feed-ava is-small" aria-hidden="true">${escapeHTML(saya)}</span>
          <input type="text" placeholder="Tulis balasan…" aria-label="Tulis balasan" maxlength="600" data-reply-text>
          <button type="submit" class="button button-solid">Kirim</button>
        </form>
        <p class="feed-note" data-reply-note hidden></p>
      </div>`;
    panel.dataset.built = '1';
  }

  async function openThread(id) {
    const panel = panelFor(id);
    if (!panel) return;
    if (!panel.hidden && panel.dataset.built) {
      closeThread(id);
      return;
    }
    if (diPonsel()) state.open.forEach((lain) => { if (lain !== id) closeThread(lain, true); });
    buildThread(id);
    panel.hidden = false;
    panel.classList.add('is-open');
    cardFor(id)?.classList.add('is-open');
    state.open.add(id);
    document.body.classList.add('feed-thread-open');
    syncFeedViewport();
    if (diPonsel() && history.pushState) history.pushState({ feedThread: id }, '');
    cardFor(id)?.querySelector('[data-thread]')?.setAttribute('aria-expanded', 'true');
    if (!state.threads.has(id)) await loadThread(id);
    else paintThread(id);
    const input = panel.querySelector('[data-reply-text]');
    if (input && !diPonsel()) input.focus();
  }

  function closeThread(id, dariRiwayat = false) {
    const panel = panelFor(id);
    state.open.delete(id);
    cardFor(id)?.classList.remove('is-open');
    if (!state.open.size) {
      document.body.classList.remove('feed-thread-open');
      syncFeedViewport();
    }
    if (!panel) return;
    panel.hidden = true;
    panel.classList.remove('is-open');
    delete panel.dataset.built;
    cardFor(id)?.querySelector('[data-thread]')?.setAttribute('aria-expanded', 'false');
    /* Tombol kembali di layar utas memakai riwayat peramban supaya tombol
       Back ponsel menutup utas, bukan meninggalkan halaman feed. */
    if (diPonsel() && !dariRiwayat && history.state?.feedThread === id) history.back();
  }

  window.addEventListener('popstate', () => {
    [...state.open].forEach((id) => closeThread(id, true));
  });

  /* Papan ketik ponsel hanya mengecilkan visual viewport; tinggi utas dan
     kolom balasan harus ikut nilai itu supaya isian tidak tertutup. */
  function syncFeedViewport() {
    const akar = document.documentElement;
    const vv = window.visualViewport;
    if (!document.body.classList.contains('feed-thread-open') || !vv) {
      akar.style.removeProperty('--feed-vv-h');
      akar.style.removeProperty('--feed-vv-top');
      return;
    }
    akar.style.setProperty('--feed-vv-h', Math.round(vv.height) + 'px');
    akar.style.setProperty('--feed-vv-top', Math.round(vv.offsetTop) + 'px');
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncFeedViewport);
    window.visualViewport.addEventListener('scroll', () => {
      pengawasSesi = 0; // reset sesi watcher
      renderVirtual();
    });
  }
  window.addEventListener('orientationchange', () => {
    pengawasSesi = 0; // reset sesi watcher
    renderVirtual();
  });
  window.addEventListener('scroll', () => {
    pengawasSesi = 0; // reset sesi watcher
    renderVirtual();
  });

  /** Kartu tab Acara berasal dari sheet kegiatan, jadi utasnya memakai mesin acara. */
  const isEventCard = (id) => String(id).indexOf('acara:') === 0;
  const eventKey = (id) => String(id).slice('acara:'.length);

  async function loadThread(id) {
    try {
      const data = isEventCard(id)
        ? await api({ action: 'eventThread', eventId: eventKey(id), token: tokenSaya() })
        : await api({ action: 'feedThread', id, token: tokenSaya() });
      state.threads.set(id, {
        balasan: (data.balasan || data.comments || []).slice().reverse(),
        likes: Number(data.likes) || 0,
        liked: Boolean(data.liked)
      });
      paintThread(id);
    } catch {
      const panel = panelFor(id);
      panel?.querySelector('.feed-comments')?.replaceChildren(
        Object.assign(document.createElement('li'), {
          className: 'feed-empty-comment',
          textContent: 'Komentar belum dapat dimuat. Periksa koneksi Anda, lalu coba lagi.'
        })
      );
    }
  }

  function replyTarget(id) {
    const panel = panelFor(id);
    return panel?.querySelector('[data-reply-form]')?.dataset.parent || '';
  }

  /* ------------------------------------------------------------------ muat */

  function applyMeta(data) {
    state.total = Number(data.total) || 0;
    state.sisa = Number(data.sisa) || 0;
    state.kemampuan = data.kemampuan || {};
    countEl.textContent = `${state.total.toLocaleString('id-ID')} kabar`;
    if (modToolsEl) modToolsEl.hidden = !state.kemampuan.moderasi;
    if (modLogToolEl) modLogToolEl.hidden = !state.kemampuan.superadmin;
    paintComposer();
  }

  /* Kemampuan menulis dan mengunggah dilaporkan server bersama isi feed.
     Selama respons pertama belum datang, sesi yang sudah ada yang dipakai —
     kader yang sudah login tidak boleh disuruh masuk lagi hanya karena feed-nya
     telat dimuat. */
  function adaSesi() {
    const akun = window.PBPIIAkun?.account?.();
    return Boolean(akun && akun.role !== 'tamu');
  }

  /* Pesan langsung dipakai kader dan lembaga. Admin sengaja tidak diberi jalur
     ini, walaupun sesi admin sedang masuk. */
  function adaChat() {
    const peran = window.PBPIIAkun?.account?.()?.role;
    return peran === 'kader' || peran === 'org';
  }

  function bolehTulis() {
    return Object.keys(state.kemampuan).length
      ? Boolean(state.kemampuan.menulis)
      : adaSesi();
  }

  function bolehUnggah() {
    return Object.keys(state.kemampuan).length
      ? Boolean(state.kemampuan.unggah)
      : adaSesi();
  }

  function isiAva(el, nama, foto) {
    if (!el) return;
    el.textContent = initials(nama || 'K');
    if (foto && !el.querySelector('img')) {
      el.insertAdjacentHTML('beforeend', `<img src="${safeImage(foto)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`);
    }
  }

  function paintComposer() {
    const boleh = bolehTulis();
    const unggah = bolehUnggah();
    const terbuka = composerEl.classList.contains('is-open');
    openComposerEl.hidden = !boleh;
    startRowEl.hidden = !boleh || terbuka;
    if (startWriteEl) startWriteEl.hidden = !boleh || terbuka;
    if (fabEl) fabEl.hidden = !boleh || terbuka;
    document.body.classList.toggle('feed-composing', terbuka);
    loginEl.hidden = boleh || !window.PBPIIAkun;
    videoKindEl.hidden = !unggah;
    if (adaSesi()) {
      const akun = window.PBPIIAkun.account();
      isiAva(meAvaEl, akun.name, akun.picture);
      isiAva(startAvaEl, akun.name, akun.picture);
    }
    paintSisi();
    paintChatBadge();
    /* Jenis yang sedang dipilih yang menentukan tombol berkasnya, jadi
       sinkronisasi komposer tetap dijalankan setelah hak unggah berubah. */
    syncComposer();
  }

  /* ------------------------------------------------------------ panel samping */

  /** Ringkasan akun untuk hasil pencarian dan daftar saran. */
  function barisOrang(orang) {
    const lembaga = orang.kind === 'lembaga' || orang.kind === 'org';
    const nama = escapeHTML(orang.nama || (lembaga ? 'Lembaga PII' : 'Kader PII'));
    const username = String(orang.username || '');
    const ava = `<span class="feed-ava">${escapeHTML(initials(orang.nama))}${orang.avatar
      ? `<img src="${safeImage(orang.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`
      : ''}</span>`;
    const ket = username ? '@' + escapeHTML(username) : (lembaga ? 'Lembaga PII' : 'Kader PII');
    const pengikut = Number(orang.pengikut) || 0;
    /* Identitasnya hyperlink, tombol aksi tetap di luar agar tidak ikut
       navigation saat diketuk. */
    const alamat = username && !lembaga
      ? `/app/profil?u=${encodeURIComponent(username)}`
      : `/app/profil?kader=${encodeURIComponent(orang.id || '')}`;
    return `<div class="feed-orang">
      <a class="feed-orang-ident" href="${escapeHTML(alamat)}">${ava}
        <span class="feed-orang-isi"><b>${nama}${verifiedHtml(orang)}</b><small>${ket}${pengikut ? ` · ${pengikut.toLocaleString('id-ID')} pengikut` : ''}</small></span>
      </a>
      <span class="feed-orang-aksi">${tombolChat(orang)}${lembaga ? '' : tombolIkut(orang.id)}</span></div>`;
  }

  function paintSaya() {
    if (!meEl || !adaSesi() || !state.saya) {
      if (meEl) meEl.hidden = true;
      return;
    }
    /* Username belum ikut di whoami; kartu kabar milik sendiri bisa
       melengkapinya tanpa permintaan tambahan. */
    const milik = state.items.find((card) => card.author?.mine && card.author?.kind === 'kader')?.author;
    const username = String(milik?.username || '');
    const foto = state.saya.picture || milik?.picture || '';
    meEl.innerHTML = `<div class="feed-saya-atas">
        <span class="feed-ava">${escapeHTML(initials(state.saya.nama))}${foto
          ? `<img src="${safeImage(foto)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">`
          : ''}</span>
        <span class="feed-saya-ident"><b>${escapeHTML(state.saya.nama || 'Kader PII')}${verifiedHtml(state.saya)}</b>
          <small>${username ? '@' + escapeHTML(username) : state.saya.kind === 'lembaga' ? 'Lembaga PII' : 'Kader PII'}</small></span>
      </div>
      <a href="/profil.html?id=${encodeURIComponent(state.saya.id)}">Lihat profil saya</a>`;
    meEl.hidden = false;
  }

  function paintSaran() {
    if (!suggestListEl || !adaSesi()) return;
    const kandidat = new Map();
    state.items.forEach((card) => {
      const author = card.author || {};
      const id = String(author.id || '');
      if (author.kind !== 'kader' || !id || author.mine) return;
      if (state.mengikuti.has(id) || kandidat.has(id)) return;
      kandidat.set(id, author);
    });
    const daftar = [...kandidat.values()].slice(0, 5);
    suggestListEl.innerHTML = daftar.map((author) => barisOrang({
      id: author.id, kind: 'kader', verified: author.verified === true,
      nama: author.name, username: author.username, avatar: author.picture
    })).join('');
    suggestEmptyEl.hidden = daftar.length > 0;
    if (!daftar.length) suggestEmptyEl.textContent = 'Belum ada saran. Cari kawan lewat kotak pencarian.';
  }

  /** Agenda dan artikel resmi memberi konteks organisasi di rel kanan. */
  function paintSisiOrganisasi(publik) {
    if (sideAgendaEl && sideAgendaListEl) {
      const mulaiHariIni = new Date();
      mulaiHariIni.setHours(0, 0, 0, 0);
      const agenda = (Array.isArray(publik?.events) ? publik.events : [])
        .filter((event) => {
          const waktu = Date.parse(String(event.date || '').slice(0, 10) + 'T00:00:00');
          return isFinite(waktu) && waktu >= mulaiHariIni.getTime();
        })
        .slice(0, 3);
      sideAgendaListEl.innerHTML = agenda.length
        ? agenda.map((event) => {
          const tanggal = new Date(String(event.date || '').slice(0, 10) + 'T00:00:00');
          const hari = isNaN(tanggal.getTime()) ? '—' : String(tanggal.getDate()).padStart(2, '0');
          const bulan = isNaN(tanggal.getTime()) ? '' : tanggal.toLocaleDateString('id-ID', { month: 'short' });
          return `<a class="feed-agenda" href="acara.html?event=${encodeURIComponent(event.id)}">
            <span class="feed-agenda-tgl"><b>${escapeHTML(hari)}</b><small>${escapeHTML(bulan)}</small></span>
            <span class="feed-agenda-isi"><b>${escapeHTML(event.title || 'Kegiatan PII')}</b>
              <small>${escapeHTML(event.location || 'Lokasi menyusul')}</small></span>
          </a>`;
        }).join('')
        : '<p class="feed-side-kosong muted">Belum ada agenda terbit. Kegiatan baru akan muncul di sini.</p>';
      sideAgendaEl.hidden = false;
    }

    if (sideKabarEl && sideKabarListEl) {
      const artikel = (Array.isArray(publik?.articles) ? publik.articles : []).slice(0, 3);
      sideKabarListEl.innerHTML = artikel.length
        ? artikel.map((item) => `<a class="feed-kabar-item" href="/app/artikel">
            <b>${escapeHTML(item.title || 'Artikel PII')}</b>
            <small>${escapeHTML(item.category || 'Artikel')}${item.createdAt
              ? ' · ' + escapeHTML(new Date(item.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }))
              : ''}</small>
          </a>`).join('')
        : '<p class="feed-side-kosong muted">Belum ada artikel terbit. Kabar resmi PB PII akan tampil di sini.</p>';
      sideKabarEl.hidden = false;
    }
  }

  /* Sesi bisa selesai diverifikasi sesudah feed.js terpasang, dan pemberitahuan
     akun.js untuk hasil itu tidak selalu sampai ke halaman ini. Selama token
     tersimpan tetapi peran belum terbaca, rel kanan menunggu sebentar lalu
     dicat ulang — tanpa permintaan tambahan, karena muatSisi memakai cache. */
  let pengawasSesi = 0;

  function tungguSesi() {
    if (adaSesi() || !penandaSesi() || pengawasSesi) return;
    const mulai = Date.now();
    pengawasSesi = setInterval(() => {
      if (adaSesi()) {
        clearInterval(pengawasSesi);
        pengawasSesi = 0;
        paintComposer();
        muatSisi();
        return;
      }
      if (Date.now() - mulai > 15000) {
        clearInterval(pengawasSesi);
        pengawasSesi = 0;
      }
    }, 250);
  }

  function paintSisi() {
    const sesi = adaSesi();
    if (!sesi) tungguSesi();
    if (railOpenEl) railOpenEl.hidden = !sesi;
    shellEl?.classList.toggle('is-tanpa-sisi', !sesi);
    if (sideEl) {
      sideEl.hidden = !sesi;
      if (!sesi) tutupRail();
    }
    if (searchFormEl) searchFormEl.hidden = !sesi;
    if (sideNoteEl) sideNoteEl.hidden = true;
    if (!sesi) return;
    state.mengikuti.forEach((id) => catIkut(id, true));
    paintSaya();
    paintSaran();
    /* Sesi baru diketahui setelah whoami menjawab, sedangkan muatSisi sudah
       dipanggil lebih awal saat akun masih tamu. Pemicu ini memastikan rel
       kanan tetap terisi walau whoami datang belakangan. */
    muatSisi();
  }

  /* Relasi dimuat sekali saat panel dibutuhkan, bukan setiap kali kartu
     digambar, supaya kuota baca backend tidak habis oleh panel samping. */
  async function muatSisi() {
    if (!adaSesi() || state.sisiSedangMuat) return;
    if (state.sisiPublik) {
      paintSisiOrganisasi(state.sisiPublik);
      return;
    }
    state.sisiSedangMuat = true;
    try {
      const token = tokenSaya();
      const [who, jaringan, publik] = await Promise.all([
        api({ action: 'whoami', token }).catch(() => null),
        /* Akun lembaga tidak punya jaringan kader; kegagalan ini tidak boleh
           mengosongkan panel sampingnya. */
        api({ action: 'kaderJaringan', jenis: 'mengikuti', token }).catch(() => ({ hasil: [] })),
        api({ action: 'public', token }).catch(() => null)
      ]);
      if (who?.role === 'kader') {
        state.saya = { id: who.id, kind: 'kader', nama: who.name, picture: who.picture || '', verified: who.verified === true };
      } else if (who?.role === 'org') {
        state.saya = { id: 'o:' + who.id, kind: 'lembaga', nama: who.name, picture: '', verified: who.verified === true };
      }
      state.mengikuti = new Set((jaringan?.hasil || []).map((kader) => String(kader.id)));
      state.sisiPublik = publik || {};
      paintSisi();
      paintSisiOrganisasi(state.sisiPublik);
    } catch {
      state.sisiPublik = {};
      paintSisi();
      paintSisiOrganisasi(state.sisiPublik);
    } finally {
      state.sisiSedangMuat = false;
    }
  }

  /* Pencarian: '#' urutan menjamin respons lama tidak menimpa kata kunci baru,
     cache singkat menghindari permintaan yang sama berulang. */
  const cariCache = new Map();
  const CARI_TTL = 60000;
  let cariUrutan = 0;

  function kataCari(nilai) {
    return String(nilai || '').trim().replace(/^@+/, '').trim().slice(0, 40);
  }

  function paintCari(hasil) {
    searchResultEl.innerHTML = hasil.length
      ? hasil.map((orang) => barisOrang({
        id: orang.id, kind: orang.kind, verified: orang.verified === true,
        nama: orang.nama, username: orang.username,
        avatar: orang.avatar, pengikut: orang.pengikut
      })).join('')
      : '<p class="feed-side-kosong muted">Tidak ada akun dengan nama itu.</p>';
    searchResultEl.hidden = false;
  }

  async function cariKader(nilai) {
    if (!adaSesi() || !searchResultEl) return;
    const kata = kataCari(nilai);
    if (kata.length < 2) {
      searchResultEl.hidden = true;
      searchResultEl.innerHTML = '';
      return;
    }
    const kunci = kata.toLowerCase();
    const nomor = ++cariUrutan;
    const tersimpan = cariCache.get(kunci);
    if (tersimpan && Date.now() - tersimpan.pada < CARI_TTL) {
      paintCari(tersimpan.hasil);
      return;
    }
    searchResultEl.hidden = false;
    searchResultEl.innerHTML = '<p class="feed-side-kosong muted">Mencari…</p>';
    try {
      const data = await api({ action: 'kaderCari', kata, token: tokenSaya() });
      if (nomor !== cariUrutan) return;
      const hasil = data.hasil || [];
      cariCache.set(kunci, { hasil, pada: Date.now() });
      if (cariCache.size > 30) cariCache.delete(cariCache.keys().next().value);
      paintCari(hasil);
    } catch (error) {
      if (nomor !== cariUrutan) return;
      searchResultEl.innerHTML = `<p class="feed-side-kosong muted">${escapeHTML(error.message)}</p>`;
      searchResultEl.hidden = false;
    }
  }

  /* Pencarian di dalam panel pesan memakai cache dan aksi yang sama dengan
     pencarian di panel samping, tetapi hasilnya langsung membuka utas DM. */
  let chatCariTunda = 0;

  function renderChatCariHasil(hasil) {
    if (!chatCariHasilEl) return;
    chatCariHasilEl.innerHTML = hasil.length
      ? hasil.map((orang) => {
        const lembaga = orang.kind === 'lembaga' || orang.kind === 'org';
        const id = escapeHTML(orang.id || '');
        const kind = escapeHTML(lembaga ? 'org' : 'kader');
        return `<button type="button" class="feed-chat-cari-baris" data-chat-buka="${id}"
          data-chat-buka-kind="${kind}">
          <span class="feed-chat-foto" aria-hidden="true">${escapeHTML(initials(orang.nama))}${orang.avatar
            ? `<img src="${safeImage(orang.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`
            : ''}</span>
          <span class="feed-chat-cari-teks">
            <b>${escapeHTML(orang.nama || (lembaga ? 'Lembaga PII' : 'Kader PII'))}</b>
            <small>${orang.username ? '@' + escapeHTML(orang.username) : (lembaga ? 'Akun lembaga' : 'Akun kader')}</small>
          </span>
        </button>`;
      }).join('')
      : '<p class="feed-chat-kosong-teks">Tidak ada akun dengan nama itu.</p>';
    chatCariHasilEl.hidden = false;
  }

  function cariChatAkun() {
    if (!chatCariEl || !chatCariHasilEl) return;
    window.clearTimeout(chatCariTunda);
    const kata = kataCari(chatCariEl.value);
    if (kata.length < 2) {
      chatCariHasilEl.hidden = true;
      chatCariHasilEl.innerHTML = '';
      return;
    }
    chatCariTunda = window.setTimeout(async () => {
      const kunci = kata.toLowerCase();
      const nomor = ++state.chat.cariUrutan;
      const tersimpan = cariCache.get(kunci);
      if (tersimpan && Date.now() - tersimpan.pada < CARI_TTL) {
        renderChatCariHasil(tersimpan.hasil);
        return;
      }
      chatCariHasilEl.hidden = false;
      chatCariHasilEl.innerHTML = '<p class="feed-chat-kosong-teks">Mencari…</p>';
      try {
        const data = await api({ action: 'kaderCari', kata, token: tokenSaya() });
        if (nomor !== state.chat.cariUrutan) return;
        const hasil = Array.isArray(data.hasil) ? data.hasil : [];
        cariCache.set(kunci, { hasil, pada: Date.now() });
        if (cariCache.size > 30) cariCache.delete(cariCache.keys().next().value);
        renderChatCariHasil(hasil);
      } catch (error) {
        if (nomor !== state.chat.cariUrutan) return;
        chatCariHasilEl.innerHTML = `<p class="feed-chat-kosong-teks">${escapeHTML(error.message)}</p>`;
      }
    }, 260);
  }

  function bukaRail(buka) {
    if (!sideEl || sideEl.hidden) return;
    sideEl.classList.toggle('is-open', buka);
    document.body.classList.toggle('feed-side-open', buka);
    if (sideTutupEl) sideTutupEl.hidden = !buka;
    railOpenEl?.setAttribute('aria-expanded', String(buka));
    if (buka) {
      muatSisi();
      setTimeout(() => searchEl?.focus({ preventScroll: true }), 120);
    }
  }

  function tutupRail() {
    if (!sideEl) return;
    sideEl.classList.remove('is-open');
    document.body.classList.remove('feed-side-open');
    if (sideTutupEl) sideTutupEl.hidden = true;
    railOpenEl?.setAttribute('aria-expanded', 'false');
  }

  /* Kabar baru diperiksa saat pengunjung kembali ke tab ini, bukan lewat
     pengumuman langsung: Apps Script punya kuota harian yang harus dijaga. */
  async function cekBaru() {
    if (state.loading || !state.items.length || state.tab === 'acara') return;
    const sekarang = Date.now();
    if (sekarang - state.cekBaruPada < CEK_BARU_JARAK) return;
    state.cekBaruPada = sekarang;
    try {
      const data = await api({ action: 'feedList', tab: 'terbaru', mulai: 0, batas: 1, token: tokenSaya() });
      const teratas = data.items?.[0];
      if (!teratas) {
        baruEl.hidden = true;
        return;
      }
      const teratasBaru = Date.parse(String(teratas.createdAt || ''));
      /* Urutan kartu tidak lagi bisa dijadikan patokan karena tab "Untuk
         Anda" sudah di-ranking; bandingkan waktu terbit paling baru. */
      const terbaruDimuat = state.items.reduce((palingBaru, card) => {
        const waktu = Date.parse(String(card.createdAt || ''));
        return waktu > palingBaru ? waktu : palingBaru;
      }, 0);
      baruEl.hidden = !(teratasBaru > terbaruDimuat);
      if (!baruEl.hidden) baruEl.textContent = 'Kabar baru tersedia — ketuk untuk memuat';
    } catch {
      /* pemeriksaan latar belakang tidak perlu mengganggu pembaca */
    }
  }

  /* Tab bisa ditekan lagi sebelum permintaan sebelumnya selesai. Nomor urut
     memastikan respons tab lama dibuang, bukan menimpa tab yang sedang dibaca
     atau meninggalkan kerangka muat yang tak pernah terisi. */
  let urutanMuat = 0;

  async function loadFeed({ lebih = false } = {}) {
    if (lebih && state.loading) return;
    const nomor = ++urutanMuat;
    const tab = state.tab;
    state.loading = true;
    stateEl.textContent = lebih ? 'Memuat kabar berikutnya…' : '';
    /* Offset memakai jumlah baris mentah server, bukan jumlah kartu yang
       tampil: kabar tersembunyi tidak boleh menggeser halaman berikutnya. */
    const mulai = lebih ? state.mulai : 0;
    /* "Untuk Anda" butuh lebih banyak kandidat agar ranking punya pilihan;
       tab lain tetap memakai satu halaman pendek seperti sebelumnya. */
    const batas = !lebih && tab === 'untuk-anda' ? 20 : PAGE;
    const token = tokenSaya();
    try {
      const data = await api({ action: 'feedList', tab, mulai, batas, token });
      if (nomor !== urutanMuat) return;
      state.sesiMuat = adaSesi();
      state.mulai = mulai + (data.items || []).length;
      applyMeta(data);
      if (!lebih) window.PBPIICerita?.pasang(ceritaEl, data);
      const items = urutkanUntukAnda((data.items || []).filter((card) => !hidden.has(String(card.id))));
      if (lebih) appendCards(items);
      else {
        state.items = items;
        paintCards();
        baruEl.hidden = true;
        paintSaran();
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ tab: data.tab, items: state.items.slice(0, 8), pada: Date.now() }));
        } catch {
          /* penyimpanan penuh; feed tetap dibaca dari jaringan */
        }
      }
    } catch (error) {
      if (nomor !== urutanMuat) return;
      if (!lebih) {
        state.items = [];
        jedaVideo(listEl);
        pengamatVideo?.disconnect();
        pengamatVideo = null;
        listEl.innerHTML = '';
        if (kosongEl) kosongEl.hidden = true;
        emptyEl.hidden = false;
        emptyEl.textContent = 'Feed belum dapat dimuat. Periksa koneksi Anda, lalu muat ulang halaman.';
        countEl.textContent = 'Kabar harian kader';
      } else {
        toast(moreEl, error.message);
      }
    } finally {
      if (nomor === urutanMuat) {
        state.loading = false;
        stateEl.textContent = '';
      }
    }
  }

  function cachedFeed() {
    try {
      const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (!raw || !Array.isArray(raw.items) || Date.now() - Number(raw.pada) > 86400000) return null;
      return raw;
    } catch {
      return null;
    }
  }

  /* --------------------------------------------------------------- komposer */

  function activeKind() {
    return kindsEl.querySelector('.is-active')?.dataset.jenis || 'teks';
  }

  function syncComposer() {
    const jenis = activeKind();
    const sisa = MAX_CHARS - textEl.value.length;
    counterEl.textContent = String(sisa);
    counterEl.classList.toggle('is-low', sisa < 120);
    eventRowEl.hidden = jenis !== 'acara';
    previewsEl.hidden = jenis !== 'foto' && jenis !== 'video';
    pickPhotoEl.hidden = jenis !== 'foto' || !bolehUnggah();
    pickVideoEl.hidden = jenis !== 'video' || !bolehUnggah();
    textEl.placeholder = jenis === 'pengumuman'
      ? 'Tulis pengumuman untuk kader…'
      : jenis === 'acara'
        ? 'Tambahkan pesan singkat (boleh dikosongkan)…'
        : 'Apa yang ingin kamu bagikan, Kawan?';
  }

  function paintPreviews() {
    previewsEl.hidden = !state.media.length;
    previewsEl.innerHTML = state.media.map((item, index) => `
      <div class="feed-preview">
        ${item.mime?.indexOf('video') === 0
          ? `<video src="${safePreviewVideo(item.url)}" muted playsinline preload="metadata"></video>`
          : `<img src="${safeImage(item.url)}" alt="" referrerpolicy="no-referrer"${imageAttrs(item.url)} onerror="feedPhotoFailed(this)">`}
        <button type="button" data-drop-media="${index}" aria-label="Keluarkan berkas">×</button>
        ${item.busy ? '<span class="feed-preview-busy" aria-hidden="true"></span>' : ''}
      </div>`).join('');
  }

  function bacaBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
      reader.onerror = () => reject(new Error('Berkas tidak dapat dibaca.'));
      reader.readAsDataURL(file);
    });
  }

  async function unggah(file) {
    if (file.size > MAX_BYTES) {
      note('Berkas melebihi 3 MB. Kecilkan dulu supaya kader lain tidak lama menunggu.');
      return null;
    }
    const slot = { name: file.name, mime: file.type, busy: true, url: URL.createObjectURL(file) };
    state.media.push(slot);
    paintPreviews();
    try {
      const data = await bacaBase64(file);
      const hasil = await api({ action: 'feedUpload', token: tokenSaya(), name: file.name, data });
      slot.url = hasil.url;
      slot.mime = hasil.mime;
      slot.busy = false;
      note('');
      return slot;
    } catch (error) {
      state.media = state.media.filter((item) => item !== slot);
      slot.busy = false;
      note(error.message);
      return null;
    } finally {
      paintPreviews();
    }
  }

  async function tambahBerkas(input) {
    const files = Array.from(input.files || []);
    if (!files.length) return;
    const ruang = MEDIA_MAX - state.media.length;
    if (ruang <= 0) {
      note(`Maksimal ${MEDIA_MAX} berkas dalam satu kabar.`);
      input.value = '';
      return;
    }
    submitEl.disabled = true;
    for (const file of files.slice(0, ruang)) await unggah(file);
    submitEl.disabled = false;
    input.value = '';
    syncComposer();
  }

  async function muatEvent() {
    if (state.events) return state.events;
    try {
      const data = await api({ action: 'public' });
      state.events = (data.events || []).filter((event) => /^\d{4}-\d{2}-\d{2}$/.test(String(event.date || '')));
      eventSelectEl.innerHTML = state.events.length
        ? state.events.map((event) => `<option value="${escapeHTML(event.id)}">${escapeHTML(event.title)} — ${escapeHTML(longDate(event.date))}</option>`).join('')
        : '<option value="">Belum ada kegiatan terjadwal</option>';
    } catch {
      eventSelectEl.innerHTML = '<option value="">Kegiatan belum dapat dimuat</option>';
    }
    return state.events;
  }

  async function kirim(event) {
    event.preventDefault();
    const jenis = activeKind();
    const isi = textEl.value.trim();
    if ((jenis === 'foto' || jenis === 'video') && !state.media.length) {
      note(jenis === 'video' ? 'Pilih video lebih dulu.' : 'Pilih foto lebih dulu.');
      return;
    }
    if (jenis === 'acara' && !eventSelectEl.value) {
      note('Belum ada kegiatan terjadwal yang bisa dibagikan. Tulis kabar biasa dulu.');
      return;
    }
    if (jenis !== 'acara' && isi.length < 4) {
      note('Tulis kabar yang lebih jelas.');
      return;
    }
    submitEl.disabled = true;
    note('');
    try {
      const body = { action: 'feedPost', token: tokenSaya(), jenis, isi };
      if (jenis === 'acara') body.eventId = eventSelectEl.value;
      if (jenis === 'foto' || jenis === 'video') {
        body.media = state.media.map((item) => ({ url: item.url, mime: item.mime }));
      }
      const data = await api(body);
      state.items.unshift(data.post);
      listEl.insertAdjacentHTML('afterbegin', cardHtml(data.post));
      const kartuBaru = cardFor(data.post.id);
      if (kartuBaru) pantauVideo(kartuBaru);
      emptyEl.hidden = true;
      textEl.value = '';
      state.media = [];
      paintPreviews();
      kindsEl.querySelector('[data-jenis="teks"]')?.click();
      composerEl.classList.remove('is-open');
      composerEl.hidden = true;
      startRowEl.hidden = !bolehTulis();
      paintComposer();
      note('Kabar Anda terbit di feed.', 'ok');
      setTimeout(() => note(''), 4200);
      loadFeed();
    } catch (error) {
      note(error.message);
    } finally {
      submitEl.disabled = false;
      syncComposer();
    }
  }

  /* ------------------------------------------------------------- interaksi */

  function denyut(button) {
    if (!button) return;
    button.classList.add('is-pop');
    setTimeout(() => button.classList.remove('is-pop'), 340);
    const node = button.closest('.feed-card');
    if (!node) return;
    const heart = document.createElement('span');
    heart.className = 'feed-heart-burst';
    heart.setAttribute('aria-hidden', 'true');
    heart.innerHTML = IKON.suka;
    const kotak = button.getBoundingClientRect();
    const induk = node.getBoundingClientRect();
    heart.style.left = `${kotak.left - induk.left + kotak.width / 2}px`;
    heart.style.top = `${kotak.top - induk.top + kotak.height / 2}px`;
    node.appendChild(heart);
    setTimeout(() => heart.remove(), 720);
  }

  async function toggleLike(button) {
    const id = button.dataset.like;
    const card = cardData(id);
    if (!card || button.disabled) return;
    if (!adaSesi()) {
      const account = await requireLogin('Masuk sebagai kader untuk menyukai kabar pada feed.');
      if (!account) return;
    }
    button.disabled = true;
    /* Tampilkan perubahan seketika; balasan server hanya mengonfirmasi angka
       akhirnya. Backend Apps Script bisa butuh beberapa detik, dan jeda itu
       membuat tombol suka terasa rusak. */
    const sebelum = { liked: Boolean(card.liked), likes: Number(card.likes) || 0 };
    card.liked = !sebelum.liked;
    card.likes = Math.max(0, sebelum.likes + (card.liked ? 1 : -1));
    syncCounters(card);
    if (card.liked) denyut(button);
    try {
      const data = isEventCard(id)
        ? await api({ action: 'eventLike', eventId: eventKey(id), token: tokenSaya() })
        : await api({ action: 'feedLike', id, token: tokenSaya() });
      card.liked = data.liked;
      card.likes = data.likes;
      syncCounters(card);
      const thread = state.threads.get(id);
      if (thread) { thread.liked = data.liked; thread.likes = data.likes; }
    } catch (error) {
      card.liked = sebelum.liked;
      card.likes = sebelum.likes;
      syncCounters(card);
      toast(button, error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function toggleRepost(button) {
    const id = button.dataset.repost;
    const card = cardData(id);
    if (!card || button.disabled) return;
    const account = await requireLogin('Masuk sebagai kader untuk membagikan kabar.');
    if (!account) return;
    button.disabled = true;
    try {
      const data = await api({ action: 'feedRepost', id, token: tokenSaya() });
      card.reposts = data.reposts;
      syncCounters(card);
      toast(button, data.dibagikan ? 'Kabar kawan tampil di feed Anda.' : 'Bagikan dibatalkan.');
      if (data.dibagikan) setTimeout(() => loadFeed(), 700);
    } catch (error) {
      toast(button, error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function bagikanAcaraKeFeed(button) {
    const eventId = button.dataset.shareEvent;
    if (!eventId || button.disabled) return;
    const account = await requireLogin('Masuk sebagai kader untuk membagikan kegiatan ke feed.');
    if (!account) return;
    button.disabled = true;
    try {
      await api({ action: 'feedPost', token: tokenSaya(), jenis: 'acara', eventId, isi: '' });
      toast(button, 'Kegiatan dibagikan ke feed.');
    } catch (error) {
      toast(button, error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function toggleBookmark(button) {
    const id = button.dataset.bookmark;
    const card = cardData(id);
    if (!card) return;
    const account = await requireLogin('Masuk sebagai kader untuk menyimpan kabar.');
    if (!account) return;
    try {
      const data = await api({ action: 'feedBookmark', id, token: tokenSaya() });
      card.bookmarked = data.bookmarked;
      syncCounters(card);
    } catch (error) {
      toast(button, error.message);
    }
  }

  async function toggleFollow(button) {
    const kaderId = button.dataset.follow;
    if (!kaderId || button.disabled) return;
    const account = await requireLogin('Masuk sebagai kader untuk mengikuti kawan.');
    if (!account) return;
    button.disabled = true;
    try {
      const data = await api({ action: 'feedFollow', kaderId, token: tokenSaya() });
      const mengikuti = Boolean(data.mengikuti);
      catIkut(kaderId, mengikuti);
      paintSaran();
      const card = button.closest('.feed-card');
      card?.classList.toggle('is-following', mengikuti);
      /* Menyusutnya daftar orang yang diikuti berarti tab tersebut perlu muat
         ulang; tidak dilakukan sendiri agar pengguna tidak kehilangan posisi. */
    } catch (error) {
      toast(button, error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function kirimBalas(form) {
    const id = form.dataset.replyForm;
    const input = form.querySelector('[data-reply-text]');
    const panel = panelFor(id);
    const box = panel?.querySelector('[data-reply-note]');
    const text = input.value.trim();
    if (text.length < 3) return;
    const account = await requireLogin('Masuk sebagai kader untuk mengomentari kabar.');
    if (!account) return;
    form.querySelector('button').disabled = true;
    try {
      const parent = replyTarget(id);
      const data = isEventCard(id)
        ? await api({ action: 'eventComment', eventId: eventKey(id), text, token: tokenSaya() })
        : await api({ action: 'feedComment', id, text, parentId: parent, token: tokenSaya() });
      const balasan = data.balasan || data.comment;
      // Backend lama masih melipat balasan bersarang ke leluhur teratas. Paksa
      // induk sesuai tombol yang diketuk agar tampilan tidak salah tempat;
      // backend yang sudah diperbarui mengembalikan nilai yang sama.
      if (balasan && parent) balasan.parentId = parent;
      const thread = state.threads.get(id) || { balasan: [] };
      thread.balasan = (thread.balasan || []).concat(balasan);
      state.threads.set(id, thread);
      // Balasan baru harus langsung terlihat di bawah komentar yang dibalas,
      // jadi buka semua cabang leluhurnya sebelum menggambar ulang utas.
      if (parent) bukaLeluhur(id, parent);
      paintThread(id);
      const daftar = panel?.querySelector('.feed-comments');
      const baru = daftar?.querySelector(`[data-comment="${CSS.escape(balasan?.id || '')}"]`);
      if (baru) baru.scrollIntoView({ block: 'nearest' });
      else if (diPonsel() && daftar) daftar.scrollTop = daftar.scrollHeight;
      const card = cardData(id);
      if (card) {
        card.commentCount = Number(data.commentCount ?? data.total ?? thread.balasan.length);
        syncCounters(card);
      }
      input.value = '';
      hapusKontekBalas(form);
      if (box) box.hidden = true;
    } catch (error) {
      if (box) {
        box.textContent = error.message;
        box.hidden = false;
        box.classList.remove('is-ok');
      }
    } finally {
      form.querySelector('button').disabled = false;
      input.focus();
    }
  }

  /** Buka semua induk dari sebuah komentar agar balasan baru tidak tersembunyi. */
  function bukaLeluhur(id, commentId) {
    const data = state.threads.get(id);
    if (!data) return;
    const byId = new Map(data.balasan.map((c) => [String(c.id), c]));
    let cursor = byId.get(String(commentId));
    while (cursor) {
      setExpanded(id, cursor.id, true);
      cursor = cursor.parentId ? byId.get(String(cursor.parentId)) : null;
    }
  }

  function hapusKontekBalas(form) {
    delete form.dataset.parent;
    const context = form.querySelector('[data-reply-context]');
    if (context) {
      context.hidden = true;
      context.replaceChildren();
    }
    const input = form.querySelector('[data-reply-text]');
    if (input) input.placeholder = 'Tulis balasan…';
    form.querySelectorAll('.feed-reply-to.is-on').forEach((node) => node.classList.remove('is-on'));
  }

  function bukaBalas(button) {
    const li = button.closest('.feed-comment');
    const panel = panelFor(li?.closest('[data-thread-panel]')?.dataset.threadPanel);
    if (!panel) return;
    const form = panel.querySelector('[data-reply-form]');
    const input = form?.querySelector('[data-reply-text]');
    if (!form || !input) return;
    if (form.dataset.parent === button.dataset.reply) {
      hapusKontekBalas(form);
      return;
    }
    const nama = li?.querySelector('b')?.textContent?.replace(/\bAnda\b/g, '').replace(/\s+/g, ' ').trim() || 'kader ini';
    form.dataset.parent = button.dataset.reply;
    panel.querySelectorAll('.feed-reply-to').forEach((node) => node.classList.remove('is-on'));
    button.classList.add('is-on');
    const context = form.querySelector('[data-reply-context]');
    if (context) {
      context.hidden = false;
      context.replaceChildren();
      const label = document.createElement('span');
      label.append('Membalas ');
      const kuat = document.createElement('strong');
      kuat.textContent = nama;
      label.append(kuat);
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'feed-reply-close';
      close.dataset.replyClose = '';
      close.setAttribute('aria-label', 'Batalkan balasan');
      close.textContent = '×';
      close.addEventListener('click', (event) => {
        event.stopPropagation();
        hapusKontekBalas(form);
        input.focus();
      });
      context.append(label, close);
    }
    input.placeholder = `Balas ${nama}…`;
    input.focus();
  }

  function tutupMenu() {
    document.querySelectorAll('.feed-menu-pop').forEach((node) => node.remove());
    document.querySelectorAll('[data-menu][aria-expanded="true"]')
      .forEach((node) => node.setAttribute('aria-expanded', 'false'));
  }

  const tautanKabar = (cardId) => `${location.origin}/feed.html?kabar=${encodeURIComponent(cardId)}`;

  async function salinTautan(cardId, anchor) {
    const url = tautanKabar(cardId);
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        toast(anchor, 'Tautan kabar disalin.');
        return;
      } catch {
        /* clipboard bisa diblokir peramban; tautan tetap ditunjukkan */
      }
    }
    toast(anchor, url);
  }

  function sembunyikan(cardId) {
    hidden.add(String(cardId));
    simpanTersembunyi();
    state.items = state.items.filter((item) => String(item.id) !== String(cardId));
    state.threads.delete(String(cardId));
    const kartu = cardFor(cardId);
    if (kartu) {
      jedaVideo(kartu);
      kartu.remove();
    }
    if (!state.items.length) paintCards();
    toast(listEl, 'Kabar disembunyikan dari feed Anda.');
  }

  function tampilkanTersembunyi() {
    hidden.clear();
    simpanTersembunyi();
    loadFeed();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------------------------------------- chat kader dan lembaga */

  const CHAT_AKSI = {
    daftar: 'dmList',
    buka: 'dmThread',
    kirim: 'dmSend',
    baca: 'dmRead'
  };

  /** Kunci aktor memakai prefiks k:/o: supaya ID yang sama tidak tertukar. */
  function kunciChat(orang) {
    const mentah = String(orang?.id || '');
    const cocok = /^[ko]:/.exec(mentah);
    const id = (cocok ? mentah.slice(2) : mentah).replace(/^[ko]:/, '');
    if (!id) return '';
    const lembaga = orang?.kind === 'lembaga' || orang?.kind === 'org' || orang?.kind === 'pengurus' || cocok?.[0] === 'o:';
    return (lembaga ? 'o:' : 'k:') + id;
  }

  function samaDenganSaya(orang) {
    const kunci = kunciChat(orang);
    return Boolean(kunci && kunci === kunciChat(state.saya || {
      id: String(state.saya?.id || ''), kind: state.saya?.kind
    }));
  }

  function tokohChat(orang) {
    const mentah = String(orang?.id || '');
    const cocok = /^[ko]:/.exec(mentah);
    const mentahJenis = orang?.kind
      || (cocok ? (cocok[0] === 'o:' ? 'lembaga' : 'kader') : 'kader');
    return {
      id: cocok ? mentah.slice(2) : mentah,
      kind: mentahJenis === 'org' || mentahJenis === 'pengurus' ? 'lembaga' : mentahJenis,
      verified: orang?.verified === true,
      name: String(orang?.name || orang?.nama || (mentahJenis === 'lembaga' ? 'Lembaga PII' : 'Kader PII')),
      username: String(orang?.username || ''),
      picture: String(orang?.picture || orang?.avatar || '')
    };
  }

  function tombolChat(orang) {
    if (!adaChat()) return '';
    const lawan = tokohChat(orang);
    if (!lawan.id || samaDenganSaya(lawan)) return '';
    return `<button type="button" class="feed-chat-orang" data-chat="${escapeHTML(lawan.id)}"
      data-chat-kind="${escapeHTML(lawan.kind)}" data-chat-nama="${escapeHTML(lawan.name)}"
      data-chat-username="${escapeHTML(lawan.username)}" data-chat-foto="${escapeHTML(lawan.picture)}"
      aria-label="Chat dengan ${escapeHTML(lawan.name)}">${IKON.obrolan}</button>`;
  }

  function isiFotoChat(node, orang) {
    if (!node) return;
    node.textContent = initials(orang.name || 'K');
    if (orang.picture) {
      const gambar = document.createElement('img');
      gambar.src = safeImage(orang.picture);
      gambar.alt = '';
      gambar.loading = 'lazy';
      gambar.referrerPolicy = 'no-referrer';
      gambar.addEventListener('error', () => gambar.remove(), { once: true });
      node.append(gambar);
    }
  }

  function paintChatBadge() {
    if (!chatOpenEl) return;
    chatOpenEl.hidden = !adaChat();
    if (!chatBadgeEl) return;
    const belum = Number(state.chat.belum) || 0;
    chatBadgeEl.textContent = belum > 99 ? '99+' : String(belum);
    chatBadgeEl.hidden = belum <= 0;
  }

  function chatKesalahan(pesan) {
    if (!chatErrorEl) return;
    chatErrorEl.textContent = pesan || '';
    chatErrorEl.hidden = !pesan;
  }

  function mulaiPenggarisChat() {
    if (state.chat.penggaris) window.clearInterval(state.chat.penggaris);
    state.chat.penggaris = window.setInterval(() => {
      if (!state.chat.terbuka) {
        window.clearInterval(state.chat.penggaris);
        state.chat.penggaris = null;
        return;
      }
      if (state.chat.lawan) void muatChatThread(state.chat.lawan.id, true, state.chat.lawan.kind);
      else void muatChatDaftar(true);
    }, 8000);
  }

  function bukaChatOverlay(orang) {
    if (!chatEl) return;
    const lawanKunci = orang ? kunciChat(orang) : '';
    if (state.chat.rekam.aktif && state.chat.rekam.lawanId !== lawanKunci) batalRekamVN();
    state.chat.terbuka = true;
    chatEl.hidden = false;
    chatKesalahan('');
    document.body.classList.add('feed-chat-buka');
    const adaLawan = Boolean(orang);
    chatBackEl.hidden = !adaLawan;
    chatFormEl.hidden = !adaLawan;
    if (chatCariWrapEl) chatCariWrapEl.hidden = adaLawan || !adaChat();
    if (!adaLawan && chatCariEl) {
      chatCariEl.value = '';
      if (chatCariHasilEl) {
        chatCariHasilEl.hidden = true;
        chatCariHasilEl.innerHTML = '';
      }
    }
    if (chatMicEl) {
      chatMicEl.hidden = !adaLawan || !rekamDidukung();
      chatMicEl.disabled = false;
    }
    if (!state.chat.rekam.aktif && chatRekamEl) chatRekamEl.hidden = true;
    chatTitleEl.textContent = adaLawan ? orang.name : 'Pesan';
    chatSubEl.textContent = adaLawan
      ? (orang.username ? '@' + orang.username : orang.kind === 'lembaga' ? 'Akun lembaga' : 'Akun kader')
      : 'Percakapan kader dan lembaga';
    if (adaLawan) isiFotoChat(chatAvaEl, orang);
    else {
      chatAvaEl.textContent = 'P';
      chatAvaEl.querySelectorAll('img').forEach((gambar) => gambar.remove());
    }
    mulaiPenggarisChat();
  }

  function tutupChatOverlay() {
    if (!chatEl) return;
    batalRekamVN();
    state.chat.terbuka = false;
    state.chat.lawan = null;
    chatEl.hidden = true;
    document.body.classList.remove('feed-chat-buka');
    chatKesalahan('');
    chatTextEl.value = '';
    if (chatCariEl) chatCariEl.value = '';
    if (chatCariHasilEl) {
      chatCariHasilEl.hidden = true;
      chatCariHasilEl.innerHTML = '';
    }
    if (state.chat.penggaris) {
      window.clearInterval(state.chat.penggaris);
      state.chat.penggaris = null;
    }
  }

  function renderChatDaftar() {
    if (!chatBodyEl) return;
    const daftar = state.chat.daftar;
    if (!daftar.length) {
      chatBodyEl.innerHTML = '<div class="feed-chat-kosong"><b>Belum ada percakapan</b><small>Buka menu postingan lalu pilih Chat, atau cari akun di panel samping.</small></div>';
      return;
    }
    chatBodyEl.innerHTML = '<div class="feed-chat-daftar">' + daftar.map((orang) => {
      const belum = Number(orang.belum) || 0;
      const lawan = tokohChat(orang);
      return `<button type="button" class="feed-chat-baris" data-chat-buka="${escapeHTML(lawan.id)}"
        data-chat-buka-kind="${escapeHTML(lawan.kind)}">
        <span class="feed-chat-foto" aria-hidden="true">${escapeHTML(initials(lawan.name))}${lawan.picture
          ? `<img src="${safeImage(lawan.picture)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`
          : ''}</span>
        <span class="feed-chat-baris-isi">
          <b>${escapeHTML(lawan.name)}${verifiedHtml(lawan)}</b>
          <small>${escapeHTML(orang.last || 'Belum ada pesan')}</small>
        </span>
        <span class="feed-chat-baris-samping">
          ${orang.waktu ? `<time>${escapeHTML(timeAgo(orang.waktu))}</time>` : ''}
          ${belum ? `<i class="feed-chat-bilang" aria-label="${belum} pesan belum dibaca">${belum > 99 ? '99+' : belum}</i>` : ''}
        </span>
      </button>`;
    }).join('') + '</div>';
  }

  /** Hanya tautan same-origin/Drive yang boleh diputar sebagai pesan suara. */
  function urlAudioAman(nilai) {
    try {
      const url = new URL(String(nilai || ''), location.href);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
      const sama = url.origin === location.origin;
      const drive = url.hostname === 'drive.google.com'
        || url.hostname === 'drive.usercontent.google.com'
        || url.hostname === 'docs.google.com';
      return sama || drive ? url.href : '';
    } catch {
      return '';
    }
  }

  function suaraDariIsi(isi) {
    const cocok = /^VN\|(\d+)\|(https?:\/\/\S+)$/.exec(String(isi || ''));
    if (!cocok) return null;
    const url = urlAudioAman(cocok[2]);
    if (!url) return null;
    return { url, durasi: Math.min(120, Number(cocok[1]) || 0) };
  }

  function formatDurasiVN(detik) {
    const nilai = Math.max(0, Math.min(120, Math.round(Number(detik) || 0)));
    return Math.floor(nilai / 60) + ':' + String(nilai % 60).padStart(2, '0');
  }

  function renderChatPesan() {
    if (!chatBodyEl) return;
    const pesan = state.chat.pesan;
    chatBodyEl.innerHTML = '<div class="feed-chat-utas">' + (pesan.length
      ? pesan.map((item) => {
        const suara = suaraDariIsi(item.isi);
        return `<div class="feed-chat-item${item.mine ? ' is-mine' : ''}">
          ${suara
            ? `<div class="feed-chat-vn">
                 <audio controls preload="none" src="${escapeHTML(suara.url)}"></audio>
                 <small>Pesan suara · ${formatDurasiVN(suara.durasi)}</small>
               </div>`
            : `<p>${escapeHTML(item.isi || '')}</p>`}
          ${item.waktu ? `<time>${escapeHTML(timeAgo(item.waktu))}</time>` : ''}
        </div>`;
      }).join('')
      : '<p class="feed-chat-kosong-teks">Belum ada pesan. Sapa kawan dengan salam.</p>') + '</div>';
    chatBodyEl.scrollTop = chatBodyEl.scrollHeight;
  }

  async function muatChatDaftar(diam = false) {
    if (state.chat.memuat || !adaChat()) return;
    state.chat.memuat = true;
    if (!diam) chatBodyEl.innerHTML = '<p class="feed-chat-kosong-teks">Memuat pesan…</p>';
    try {
      const data = await api({ action: CHAT_AKSI.daftar, token: tokenSaya() });
      state.chat.daftar = Array.isArray(data.daftar) ? data.daftar : [];
      state.chat.belum = Number(data.belum) || 0;
      paintChatBadge();
      if (!state.chat.lawan) renderChatDaftar();
    } catch (error) {
      chatKesalahan(error.message);
      if (!state.chat.lawan) renderChatDaftar();
    } finally {
      state.chat.memuat = false;
    }
  }

  async function muatChatThread(id, diam = false, kind = '') {
    if (state.chat.memuat || !adaChat()) return;
    const calon = tokohChat({ id, kind });
    const lawan = state.chat.lawan && kunciChat(state.chat.lawan) === kunciChat(calon)
      ? state.chat.lawan
      : calon;
    const tujuan = String(id || '').replace(/^[ko]:/, '');
    state.chat.memuat = true;
    if (!diam) chatBodyEl.innerHTML = '<p class="feed-chat-kosong-teks">Memuat percakapan…</p>';
    try {
      const data = await api({
        action: CHAT_AKSI.buka, kaderId: tujuan,
        kind: lawan.kind, token: tokenSaya()
      });
      state.chat.lawan = tokohChat(data.kader || lawan);
      state.chat.pesan = Array.isArray(data.pesan) ? data.pesan : [];
      bukaChatOverlay(state.chat.lawan);
      chatTitleEl.textContent = state.chat.lawan.name;
      chatSubEl.textContent = state.chat.lawan.username
        ? '@' + state.chat.lawan.username
        : state.chat.lawan.kind === 'lembaga' ? 'Akun lembaga' : 'Akun kader';
      isiFotoChat(chatAvaEl, state.chat.lawan);
      renderChatPesan();
      try {
        await api({
          action: CHAT_AKSI.baca, kaderId: tujuan,
          kind: state.chat.lawan.kind, token: tokenSaya()
        });
      } catch {
        /* pesan tetap terbaca di layar walaupun penandaan gagal */
      }
      void muatChatDaftar(true);
    } catch (error) {
      chatKesalahan(error.message);
      if (!diam) renderChatPesan();
    } finally {
      state.chat.memuat = false;
    }
  }

  function bukaChat(orang) {
    if (!adaChat()) {
      const akun = window.PBPIIAkun?.account?.();
      if (akun && akun.role !== 'tamu') {
        toast(listEl, 'Pesan langsung hanya untuk akun kader dan lembaga.');
        return;
      }
      void requireLogin('Masuk sebagai kader atau lembaga untuk mengirim pesan.');
      return;
    }
    const lawan = tokohChat(orang);
    if (!lawan.id || samaDenganSaya(lawan)) return;
    state.chat.lawan = lawan;
    state.chat.pesan = [];
    bukaChatOverlay(lawan);
    renderChatPesan();
    void muatChatThread(lawan.id, false, lawan.kind);
  }

  async function kirimPesanChat() {
    const lawan = state.chat.lawan;
    const isi = String(chatTextEl?.value || '').trim();
    if (!lawan || !isi || state.chat.memuat) return;
    chatKirimEl.disabled = true;
    chatKesalahan('');
    try {
      const data = await api({
        action: CHAT_AKSI.kirim,
        kaderId: lawan.id,
        kind: lawan.kind,
        isi,
        token: tokenSaya()
      });
      chatTextEl.value = '';
      if (data && data.pesan) state.chat.pesan.push(data.pesan);
      renderChatPesan();
      void muatChatDaftar(true);
    } catch (error) {
      chatKesalahan(error.message);
    } finally {
      chatKirimEl.disabled = false;
      chatTextEl.focus();
    }
  }

  /* -------------------------------------------------- pesan suara (VN) DM */

  function pilihMimeVN() {
    const MR = window.MediaRecorder;
    if (!MR || typeof MR.isTypeSupported !== 'function') return null;
    if (MR.isTypeSupported('audio/webm;codecs=opus')) {
      return { rekam: 'audio/webm;codecs=opus', api: 'audio/webm' };
    }
    if (MR.isTypeSupported('audio/webm')) return { rekam: 'audio/webm', api: 'audio/webm' };
    if (MR.isTypeSupported('audio/mp4')) return { rekam: 'audio/mp4', api: 'audio/mp4' };
    return null;
  }

  function rekamDidukung() {
    return Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && pilihMimeVN());
  }

  function tulisStatusRekam(detik) {
    if (!chatRekamEl) return;
    chatRekamEl.textContent = `Merekam ${formatDurasiVN(detik)} · ketuk mikrofon lagi untuk mengirim`;
    chatRekamEl.hidden = false;
  }

  function tampilkanStatusRekam(aktif) {
    if (!chatRekamEl) return;
    chatRekamEl.hidden = !aktif;
    if (aktif) chatRekamEl.textContent = '';
    if (!chatMicEl) return;
    chatMicEl.classList.toggle('is-rekam', aktif);
    chatMicEl.setAttribute('aria-pressed', String(aktif));
    chatMicEl.setAttribute('aria-label', aktif ? 'Hentikan dan kirim rekaman' : 'Rekam pesan suara');
    chatMicEl.title = aktif ? 'Hentikan dan kirim rekaman' : 'Rekam pesan suara';
  }

  function bersihkanRekam() {
    const rekam = state.chat.rekam;
    if (rekam.penggaris) window.clearInterval(rekam.penggaris);
    if (rekam.aliran) rekam.aliran.getTracks().forEach((track) => track.stop());
    state.chat.rekam = {
      aktif: false, media: null, aliran: null, potongan: [], mulai: 0,
      mime: '', lawanId: '', batal: false, penggaris: null
    };
    tampilkanStatusRekam(false);
    if (chatRekamEl) chatRekamEl.textContent = '';
  }

  function batalRekamVN() {
    const rekam = state.chat.rekam;
    if (!rekam.aktif) {
      bersihkanRekam();
      return;
    }
    rekam.batal = true;
    if (rekam.media && rekam.media.state !== 'inactive') rekam.media.stop();
    else bersihkanRekam();
  }

  function hentikanRekamVN(batal = false) {
    const rekam = state.chat.rekam;
    if (!rekam.aktif || !rekam.media) return;
    rekam.batal = Boolean(batal);
    if (rekam.media.state !== 'inactive') rekam.media.stop();
  }

  function blobKeBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || '').replace(/^data:[^,]*;base64,/i, ''));
      reader.onerror = () => reject(new Error('Rekaman tidak dapat dibaca.'));
      reader.readAsDataURL(blob);
    });
  }

  async function kirimVN(rekaman) {
    if (!rekaman || rekaman.batal) {
      bersihkanRekam();
      return;
    }
    const lawan = state.chat.lawan;
    if (!lawan || kunciChat(lawan) !== rekaman.lawanId) {
      bersihkanRekam();
      chatKesalahan('Percakapan berubah, rekaman suara dibatalkan.');
      return;
    }
    bersihkanRekam();
    const blob = new Blob(rekaman.potongan, { type: rekaman.mime });
    if (!blob.size) {
      chatKesalahan('Rekaman kosong. Coba sekali lagi.');
      return;
    }
    const durasi = Math.max(1, Math.min(120, Math.round((Date.now() - rekaman.mulai) / 1000)));
    if (chatKirimEl) chatKirimEl.disabled = true;
    if (chatMicEl) chatMicEl.disabled = true;
    chatKesalahan('');
    if (chatRekamEl) {
      chatRekamEl.textContent = 'Mengirim pesan suara…';
      chatRekamEl.hidden = false;
    }
    try {
      const data = await blobKeBase64(blob);
      const unggah = await api({
        action: 'dmAudio', token: tokenSaya(), data, mime: rekaman.mime, durasi
      });
      const url = urlAudioAman(unggah?.url);
      if (!url) throw new Error('Tautan rekaman tidak valid.');
      const isi = `VN|${durasi}|${url}`;
      const hasil = await api({
        action: CHAT_AKSI.kirim,
        kaderId: lawan.id,
        kind: lawan.kind,
        isi,
        token: tokenSaya()
      });
      if (hasil && hasil.pesan) state.chat.pesan.push(hasil.pesan);
      else state.chat.pesan.push({ id: 'vn-' + Date.now(), isi, waktu: new Date().toISOString(), mine: true });
      renderChatPesan();
      void muatChatDaftar(true);
    } catch (error) {
      chatKesalahan(error.message);
    } finally {
      if (chatKirimEl) chatKirimEl.disabled = false;
      if (chatMicEl) chatMicEl.disabled = false;
      if (chatRekamEl) chatRekamEl.hidden = true;
    }
  }

  async function mulaiRekamVN() {
    if (!state.chat.lawan || state.chat.memuat || state.chat.rekam.aktif) return;
    const pilihan = pilihMimeVN();
    if (!pilihan || !navigator.mediaDevices?.getUserMedia) {
      chatKesalahan('Perangkat ini belum mendukung pesan suara.');
      return;
    }
    chatKesalahan('');
    let aliran = null;
    try {
      aliran = await navigator.mediaDevices.getUserMedia({ audio: true });
      const media = new MediaRecorder(aliran, { mimeType: pilihan.rekam });
      Object.assign(state.chat.rekam, {
        aktif: true,
        media,
        aliran,
        potongan: [],
        mulai: Date.now(),
        mime: pilihan.api,
        lawanId: kunciChat(state.chat.lawan),
        batal: false,
        penggaris: null
      });
      media.ondataavailable = (event) => {
        if (event.data && event.data.size) state.chat.rekam.potongan.push(event.data);
      };
      media.onstop = () => {
        const rekam = state.chat.rekam;
        void kirimVN({
          potongan: rekam.potongan.slice(),
          mulai: rekam.mulai,
          mime: rekam.mime,
          lawanId: rekam.lawanId,
          batal: rekam.batal
        });
      };
      media.start();
      tampilkanStatusRekam(true);
      const detik = () => {
        if (!state.chat.rekam.aktif) return;
        const berlalu = Math.min(120, Math.floor((Date.now() - state.chat.rekam.mulai) / 1000));
        tulisStatusRekam(berlalu);
        if (berlalu >= 120) hentikanRekamVN(false);
      };
      state.chat.rekam.penggaris = window.setInterval(detik, 250);
      detik();
    } catch (error) {
      if (aliran) aliran.getTracks().forEach((track) => track.stop());
      bersihkanRekam();
      chatKesalahan(error?.name === 'NotAllowedError'
        ? 'Izin mikrofon belum diberikan untuk merekam suara.'
        : 'Rekaman suara belum dapat dimulai.');
    }
  }

  function menu(cardId) {
    const card = cardData(cardId);
    const node = cardFor(cardId);
    if (!card || !node) return;
    const menuWrap = node.querySelector('.feed-author-side');
    if (!menuWrap) return;
    if (menuWrap.querySelector('.feed-menu-pop')) {
      tutupMenu();
      return;
    }
    tutupMenu();
    const punyaSendiri = Boolean(card.author?.mine);
    const butir = punyaSendiri
      ? [
        '<button type="button" data-do-edit>Ubah kabar</button>',
        '<button type="button" data-do-share>Salin tautan</button>',
        '<button type="button" class="is-danger" data-do-delete>Hapus Postingan</button>'
      ]
      : [
        ...(!punyaSendiri && card.author?.id
          ? [`<button type="button" data-do-chat>Chat ${escapeHTML(card.author.name || 'akun ini')}</button>`]
          : []),
        '<button type="button" data-do-share>Salin tautan</button>',
        `<button type="button" data-do-save>${card.bookmarked ? 'Hapus dari simpanan' : 'Simpan kabar'}</button>`,
        '<button type="button" data-do-hide>Sembunyikan dari feed</button>'
      ];
    if (state.kemampuan.moderasi) {
      if (!punyaSendiri) butir.push('<button type="button" class="is-danger" data-do-delete>Hapus Postingan</button>');
      butir.push('<button type="button" class="is-danger" data-do-takedown>Take Down</button>');
    }
    const pop = document.createElement('div');
    pop.className = 'feed-menu-pop';
    pop.innerHTML = butir.join('');
    menuWrap.appendChild(pop);
    menuWrap.querySelector('[data-menu]')?.setAttribute('aria-expanded', 'true');
    pop.addEventListener('click', (event) => {
      const tombol = event.target.closest('button');
      if (!tombol) return;
      if (tombol.matches('[data-do-edit]')) {
        tutupMenu();
        mulaiUbah(cardId);
        return;
      }
      if (tombol.matches('[data-do-delete]')) {
        mintaHapus(cardId);
        return;
      }
      if (tombol.matches('[data-do-takedown]')) {
        mintaTakeDown(cardId);
        return;
      }
      if (tombol.matches('[data-do-chat]')) {
        tutupMenu();
        bukaChat(card.author);
        return;
      }
      if (tombol.matches('[data-do-share]')) {
        tutupMenu();
        salinTautan(cardId, node);
        return;
      }
      if (tombol.matches('[data-do-save]')) {
        tutupMenu();
        const simpan = node.querySelector('[data-bookmark]');
        if (simpan) toggleBookmark(simpan);
        return;
      }
      if (tombol.matches('[data-do-hide]')) {
        tutupMenu();
        sembunyikan(cardId);
      }
    });
  }

  function mulaiUbah(cardId) {
    state.editing = cardId;
    paintCards();
    state.open.forEach((id) => {
      const panel = panelFor(id);
      if (panel) {
        panel.hidden = false;
        panel.dataset.built && buildThread(id);
        paintThread(id);
      }
    });
    cardFor(cardId)?.querySelector('[data-edit-text]')?.focus();
  }

  async function simpanUbah(button) {
    const id = button.dataset.editSave;
    const card = cardData(id);
    const textarea = cardFor(id)?.querySelector('[data-edit-text]');
    if (!card || !textarea) return;
    button.disabled = true;
    try {
      const data = await api({ action: 'feedEdit', id, isi: textarea.value.trim(), token: tokenSaya() });
      Object.assign(card, data.post);
      state.editing = '';
      paintCards();
      state.open.forEach(openThread);
      toast(listEl, 'Kabar diperbarui.');
    } catch (error) {
      toast(button, error.message);
    } finally {
      button.disabled = false;
    }
  }

  /* -------------------------------------------------------------- moderasi */

  let aksiDialog = null;
  let jangkarDialog = null;

  function tutupDialogMod() {
    if (modDialogEl) modDialogEl.hidden = true;
    document.body.classList.remove('feed-mod-buka');
    aksiDialog = null;
    jangkarDialog = null;
    if (modErrorEl) modErrorEl.hidden = true;
  }

  function bukaDialogMod({ judul, deskripsi, alasan = true, label = 'Alasan moderasi', teksTombol = 'Ya, lanjutkan', anchor, aksi }) {
    if (!modDialogEl) return;
    modPanelEl && (modPanelEl.hidden = true);
    aksiDialog = aksi;
    jangkarDialog = anchor || listEl;
    modTitleEl.textContent = judul;
    modDescEl.textContent = deskripsi;
    modReasonGroupEl.hidden = !alasan;
    modReasonLabelEl.textContent = alasan ? `${label} *` : `${label} (opsional)`;
    modReasonEl.value = '';
    modReasonEl.placeholder = alasan
      ? 'Tuliskan alasan agar tercatat di audit log.'
      : 'Boleh dikosongkan; akan dicatat bila diisi.';
    modErrorEl.hidden = true;
    modConfirmEl.textContent = teksTombol;
    modDialogEl.hidden = false;
    document.body.classList.add('feed-mod-buka');
    modReasonEl.focus();
  }

  function buangDariLayar(cardId) {
    state.items = state.items.filter((item) => String(item.id) !== String(cardId));
    state.threads.delete(String(cardId));
    const kartu = cardFor(cardId);
    if (kartu) {
      jedaVideo(kartu);
      kartu.remove();
    }
    if (!state.items.length) paintCards();
    loadFeed();
  }

  function mintaHapus(cardId) {
    const card = cardData(cardId);
    if (!card) return;
    const moderator = Boolean(state.kemampuan.moderasi) && !card.author?.mine;
    tutupMenu();
    bukaDialogMod({
      judul: moderator ? 'Hapus postingan kader' : 'Hapus kabar ini?',
      deskripsi: moderator
        ? `Postingan ${card.author?.name || 'kader'} akan diturunkan tetapi barisnya disimpan supaya dapat dipulihkan. Tindakan ini tercatat di audit log.`
        : 'Kabar Anda akan dihapus dari feed.',
      alasan: moderator,
      label: 'Alasan penghapusan',
      teksTombol: 'Ya, hapus postingan',
      anchor: cardFor(cardId) || listEl,
      aksi: async (alasan) => {
        await api({ action: 'feedDelete', id: cardId, alasan, token: tokenSaya() });
        buangDariLayar(cardId);
        return moderator ? 'Postingan dihapus dan tercatat di audit log.' : 'Kabar dihapus.';
      }
    });
  }

  function mintaTakeDown(cardId) {
    const card = cardData(cardId);
    if (!card) return;
    tutupMenu();
    bukaDialogMod({
      judul: 'Take down postingan',
      deskripsi: `Postingan ${card.author?.name || 'kader'} akan disembunyikan dari feed tanpa membuang datanya. Alasan wajib diisi dan akan tercatat bersama nama Anda.`,
      label: 'Alasan take down',
      teksTombol: 'Ya, turunkan postingan',
      anchor: cardFor(cardId) || listEl,
      aksi: async (alasan) => {
        await api({ action: 'feedTakeDown', id: cardId, alasan, token: tokenSaya() });
        buangDariLayar(cardId);
        return 'Postingan diturunkan dan tercatat di audit log.';
      }
    });
  }

  function mintaModerasiKomentar(button) {
    const id = button.dataset.commentHide;
    const cardId = button.closest('[data-thread-panel]')?.dataset.threadPanel;
    if (!id) return;
    bukaDialogMod({
      judul: 'Sembunyikan komentar',
      deskripsi: 'Komentar akan dikeluarkan dari utas, tetapi barisnya tetap disimpan dan dapat dipulihkan oleh superadmin.',
      label: 'Alasan penyembunyian',
      teksTombol: 'Ya, sembunyikan',
      anchor: button,
      aksi: async (alasan) => {
        await api({ action: 'feedModerateComment', id, alasan, token: tokenSaya() });
        const data = state.threads.get(cardId);
        if (data) {
          data.balasan = (data.balasan || []).filter((item) => String(item.id) !== String(id));
          paintThread(cardId);
        }
        return 'Komentar disembunyikan.';
      }
    });
  }

  function tutupPanelMod() {
    if (modPanelEl) modPanelEl.hidden = true;
    document.body.classList.remove('feed-mod-buka');
  }

  const LABEL_MODERASI = {
    'post-takedown': 'Postingan diturunkan',
    'post-hapus': 'Postingan dihapus moderator',
    'post-pulihkan': 'Postingan dipulihkan',
    'komentar': 'Komentar disembunyikan',
    'komentar-pulihkan': 'Komentar dipulihkan',
    'cerita': 'Cerita diturunkan',
    'cerita-pulihkan': 'Cerita dipulihkan'
  };

  function daftarDiturunkanHtml(items) {
    if (!items.length) return '<p class="feed-mod-kosong">Belum ada postingan yang diturunkan.</p>';
    return items.map((item) => `<article class="feed-mod-item">
      <div class="feed-mod-item-head">
        <b>${escapeHTML(item.penulis || 'Kader PII')}</b>
        <span class="feed-mod-status">${escapeHTML(item.status || 'taken-down')}</span>
      </div>
      <p class="feed-mod-isi">${escapeHTML(item.isi || '')}</p>
      ${item.alasan ? `<p class="feed-mod-alasan"><b>Alasan:</b> ${escapeHTML(item.alasan)}</p>` : ''}
      <small>${escapeHTML(timeAgo(item.waktu))}${item.oleh ? ' · ' + escapeHTML(item.oleh) : ''}</small>
      ${state.kemampuan.superadmin && item.status !== 'deleted'
        ? `<button class="feed-mod-pulih" type="button" data-mod-restore="${escapeHTML(item.id)}">Pulihkan postingan</button>` : ''}
    </article>`).join('');
  }

  function daftarLogHtml(log) {
    if (!log.length) return '<p class="feed-mod-kosong">Belum ada tindakan moderasi yang tercatat.</p>';
    const dipulihkan = new Set(log.filter((item) => String(item.jenis).indexOf('pulihkan') >= 0).map((item) => String(item.targetId)));
    return log.map((item) => `<article class="feed-mod-item">
      <div class="feed-mod-item-head">
        <b>${escapeHTML(LABEL_MODERASI[item.jenis] || item.jenis)}</b>
        <span class="feed-mod-status">${escapeHTML(item.adminRole || '')}</span>
      </div>
      <p class="feed-mod-isi">${escapeHTML(item.alasan || 'Tanpa alasan tercatat.')}</p>
      <small>${escapeHTML(item.admin || 'Admin')} · ${escapeHTML(timeAgo(item.waktu))} · ${escapeHTML(item.targetId)}</small>
      ${state.kemampuan.superadmin && item.jenis === 'komentar' && !dipulihkan.has(String(item.targetId))
        ? `<button class="feed-mod-pulih" type="button" data-mod-restore-comment="${escapeHTML(item.targetId)}">Pulihkan komentar</button>` : ''}
    </article>`).join('');
  }

  function bukaPanelMod(jenis) {
    if (!modPanelEl || !state.kemampuan.moderasi) return;
    modDialogEl && (modDialogEl.hidden = true);
    modPanelEl.hidden = false;
    document.body.classList.add('feed-mod-buka');
    modPanelTitleEl.textContent = jenis === 'log' ? 'Catatan moderasi' : 'Postingan diturunkan';
    modPanelDescEl.textContent = jenis === 'log'
      ? 'Riwayat tindakan moderasi: siapa melakukan, pada postingan apa, kapan, dan mengapa. Hanya superadmin yang melihat halaman ini.'
      : 'Postingan yang disembunyikan moderator. Superadmin dapat memulihkannya dari sini.';
    modPanelBodyEl.innerHTML = '<p class="feed-mod-kosong">Memuat…</p>';
    const aksi = jenis === 'log' ? 'feedModerasiLog' : 'feedTakenDownList';
    api({ action: aksi, token: tokenSaya(), batas: 50 })
      .then((data) => {
        modPanelBodyEl.innerHTML = jenis === 'log'
          ? daftarLogHtml(data.log || [])
          : daftarDiturunkanHtml(data.items || []);
      })
      .catch((error) => {
        modPanelBodyEl.innerHTML = `<p class="feed-mod-error">${escapeHTML(error.message)}</p>`;
      });
  }

  function pulihkanPostingan(id) {
    bukaDialogMod({
      judul: 'Pulihkan postingan',
      deskripsi: 'Postingan akan tampil kembali di feed. Tindakan ini hanya tersedia untuk superadmin dan tetap dicatat.',
      alasan: false,
      label: 'Catatan pemulihan',
      teksTombol: 'Ya, pulihkan',
      anchor: modPanelEl,
      aksi: async (alasan) => {
        await api({ action: 'feedRestore', id, alasan, token: tokenSaya() });
        await loadFeed();
        bukaPanelMod('diturunkan');
        return 'Postingan dipulihkan.';
      }
    });
  }

  function pulihkanKomentar(id) {
    bukaDialogMod({
      judul: 'Pulihkan komentar',
      deskripsi: 'Komentar akan muncul kembali pada utasnya. Tindakan ini hanya tersedia untuk superadmin.',
      alasan: false,
      label: 'Catatan pemulihan',
      teksTombol: 'Ya, pulihkan',
      anchor: modPanelEl,
      aksi: async (alasan) => {
        await api({ action: 'feedModerateComment', id, pulihkan: true, alasan, token: tokenSaya() });
        bukaPanelMod('log');
        return 'Komentar dipulihkan.';
      }
    });
  }

  async function sebarkanKeluar(button) {
    const card = cardData(button.dataset.sharePost);
    if (!card) return;
    const payload = {
      title: 'Feed Kader PB PII',
      text: String(card.isi || 'Kabar dari kader Pelajar Islam Indonesia').slice(0, 200),
      url: tautanKabar(card.id)
    };
    if (navigator.share) {
      try {
        await navigator.share(payload);
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }
    salinTautan(card.id, button);
  }

  function pilihTab(button) {
    /* Mengetuk tab yang sudah aktif berarti "segarkan", seperti aplikasi
       media sosial: tidak mengganti saringan, hanya memuat ulang. */
    if (button.classList.contains('is-active') && button.dataset.tab === state.tab) {
      loadFeed();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    tabsEl.querySelectorAll('button').forEach((node) => {
      const aktif = node === button;
      node.classList.toggle('is-active', aktif);
      node.setAttribute('aria-selected', aktif ? 'true' : 'false');
    });
    state.tab = button.dataset.tab;
    state.editing = '';
    state.open.clear();
    document.body.classList.remove('feed-thread-open');
    moreEl.hidden = true;
    if (sortNoteEl) sortNoteEl.hidden = state.tab !== 'untuk-anda';
    countEl.textContent = 'Memuat kabar…';
    jedaVideo(listEl);
    pengamatVideo?.disconnect();
    pengamatVideo = null;
    listEl.innerHTML = '<div class="feed-skeleton" aria-hidden="true"><span class="skeleton"></span><span class="skeleton"></span><span class="skeleton"></span></div>';
    loadFeed();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ------------------------------------------------------------------ event */

  tabsEl?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-tab]');
    if (button) pilihTab(button);
  });

  listEl.addEventListener('click', async (event) => {
    const target = event.target;
    const tutupUtas = target.closest('[data-thread-close]');
    if (tutupUtas) {
      const panel = tutupUtas.closest('[data-thread-panel]');
      if (panel) closeThread(panel.dataset.threadPanel);
      return;
    }
    const like = target.closest('[data-like]');
    if (like) return toggleLike(like);
    const talk = target.closest('[data-thread]');
    if (talk) return openThread(talk.dataset.thread);
    const repost = target.closest('[data-repost]');
    if (repost) return toggleRepost(repost);
    const shareEvent = target.closest('[data-share-event]');
    if (shareEvent) return bagikanAcaraKeFeed(shareEvent);
    const sharePost = target.closest('[data-share-post]');
    if (sharePost) return sebarkanKeluar(sharePost);
    const bookmark = target.closest('[data-bookmark]');
    if (bookmark) return toggleBookmark(bookmark);
    const follow = target.closest('[data-follow]');
    if (follow) return toggleFollow(follow);
    const menuButton = target.closest('[data-menu]');
    if (menuButton) return menu(menuButton.closest('.feed-card').dataset.post);
    const replyTo = target.closest('[data-reply]');
    if (replyTo) return bukaBalas(replyTo);
    const hideComment = target.closest('[data-comment-hide]');
    if (hideComment) return mintaModerasiKomentar(hideComment);
    const zoom = target.closest('[data-zoom]');
    if (zoom) return ketukZoom(zoom);
    if (target.closest('[data-edit-cancel]')) {
      state.editing = '';
      paintCards();
      state.open.forEach(openThread);
      return;
    }
    const save = target.closest('[data-edit-save]');
    if (save) return simpanUbah(save);
    const drop = target.closest('[data-drop-media]');
    if (drop) {
      state.media.splice(Number(drop.dataset.dropMedia), 1);
      paintPreviews();
      syncComposer();
    }
  });

  listEl.addEventListener('submit', (event) => {
    const form = event.target.closest('[data-reply-form]');
    if (!form) return;
    event.preventDefault();
    kirimBalas(form);
  });

  moreEl?.addEventListener('click', () => loadFeed({ lebih: true }));
  unhideEl?.addEventListener('click', tampilkanTersembunyi);

  modToolsEl?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-mod-panel]');
    if (button) bukaPanelMod(button.dataset.modPanel);
  });
  modDialogEl?.addEventListener('click', (event) => {
    if (event.target.closest('[data-mod-close]')) tutupDialogMod();
  });
  modConfirmEl?.addEventListener('click', async () => {
    if (!aksiDialog) return;
    const jalankan = aksiDialog;
    const anchor = jangkarDialog;
    const alasan = modReasonEl.value.trim();
    modErrorEl.hidden = true;
    modConfirmEl.disabled = true;
    try {
      const pesan = await jalankan(alasan);
      tutupDialogMod();
      toast(anchor, pesan);
    } catch (error) {
      modErrorEl.textContent = error.message || 'Tindakan moderasi gagal.';
      modErrorEl.hidden = false;
    } finally {
      modConfirmEl.disabled = false;
    }
  });
  modPanelEl?.addEventListener('click', (event) => {
    if (event.target.closest('[data-mod-panel-close]')) {
      tutupPanelMod();
      return;
    }
    const pulih = event.target.closest('[data-mod-restore]');
    if (pulih) return pulihkanPostingan(pulih.dataset.modRestore);
    const pulihKomentar = event.target.closest('[data-mod-restore-comment]');
    if (pulihKomentar) return pulihkanKomentar(pulihKomentar.dataset.modRestoreComment);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) jedaVideo(document);
  });

  /* Kabar berikutnya ditarik begitu ujung daftar terlihat, seperti gulir
     tanpa batas pada aplikasi media sosial; tombol tetap ada untuk yang
     menjalankan peramban tanpa IntersectionObserver. */
  if (moreEl && 'IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      if (moreEl.hidden || state.loading) return;
      loadFeed({ lebih: true });
    }, { rootMargin: '320px' }).observe(moreEl);
  }

  railOpenEl?.addEventListener('click', () => bukaRail(true));
  railCloseEl?.addEventListener('click', () => tutupRail());
  sideTutupEl?.addEventListener('click', () => tutupRail());

  let cariJeda = 0;
  searchEl?.addEventListener('input', () => {
    clearTimeout(cariJeda);
    const kata = kataCari(searchEl.value);
    if (kata.length < 2) {
      cariUrutan += 1;
      searchResultEl.hidden = true;
      searchResultEl.innerHTML = '';
      return;
    }
    searchResultEl.hidden = false;
    searchResultEl.innerHTML = '<p class="feed-side-kosong muted">Mencari…</p>';
    cariJeda = setTimeout(() => cariKader(kata), 320);
  });
  searchFormEl?.addEventListener('submit', (event) => {
    event.preventDefault();
    clearTimeout(cariJeda);
    cariKader(searchEl.value);
  });

  sideEl?.addEventListener('click', (event) => {
    const chat = event.target.closest('[data-chat]');
    if (chat) {
      bukaChat({
        id: chat.dataset.chat,
        kind: chat.dataset.chatKind,
        name: chat.dataset.chatNama,
        username: chat.dataset.chatUsername,
        picture: chat.dataset.chatFoto
      });
      return;
    }
    const follow = event.target.closest('[data-follow]');
    if (follow) toggleFollow(follow);
  });

  chatOpenEl?.addEventListener('click', () => {
    state.chat.lawan = null;
    bukaChatOverlay(null);
    renderChatDaftar();
    void muatChatDaftar();
  });
  chatBackEl?.addEventListener('click', () => {
    state.chat.lawan = null;
    bukaChatOverlay(null);
    renderChatDaftar();
    void muatChatDaftar();
  });
  chatEl?.querySelector('#feedChatClose')?.addEventListener('click', tutupChatOverlay);
  chatEl?.addEventListener('click', (event) => {
    const buka = event.target.closest('[data-chat-buka]');
    if (buka) bukaChat({ id: buka.dataset.chatBuka, kind: buka.dataset.chatBukaKind });
  });
  chatCariFormEl?.addEventListener('submit', (event) => event.preventDefault());
  chatCariEl?.addEventListener('input', cariChatAkun);
  chatMicEl?.addEventListener('click', () => {
    if (state.chat.rekam.aktif) hentikanRekamVN(false);
    else void mulaiRekamVN();
  });
  chatFormEl?.addEventListener('submit', (event) => {
    event.preventDefault();
    kirimPesanChat();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.chat.terbuka) tutupChatOverlay();
  });

  baruEl?.addEventListener('click', () => {
    baruEl.hidden = true;
    loadFeed();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') cekBaru();
  });
  window.addEventListener('focus', cekBaru);

  openComposerEl?.addEventListener('click', async () => {
    const account = await requireLogin('Masuk sebagai kader untuk menulis kabar di feed.');
    if (!account) return;
    composerEl.hidden = false;
    composerEl.classList.add('is-open');
    paintComposer();
    startRowEl.hidden = true;
    textEl.focus();
    if (activeKind() === 'acara') await muatEvent();
  });

  function tutupKomposer() {
    composerEl.classList.remove('is-open');
    composerEl.hidden = true;
    paintComposer();
  }

  startWriteEl?.addEventListener('click', () => openComposerEl?.click());
  fabEl?.addEventListener('click', () => openComposerEl?.click());
  composerCloseEl?.addEventListener('click', tutupKomposer);

  document.querySelector('#feedLoginOpen')?.addEventListener('click', async () => {
    await requireLogin('Masuk sebagai kader untuk memakai feed.');
  });

  /* Ajakan pada keadaan kosong selalu berujung pada tindakan yang benar-benar
     tersedia: pindah tab, atau membuka komposer dengan jenis yang sesuai. */
  kosongCtaEl?.addEventListener('click', () => {
    if (state.tab === 'mengikuti') {
      tabsEl?.querySelector('[data-tab="terbaru"]')?.click();
      return;
    }
    if (state.tab === 'acara') {
      kindsEl?.querySelectorAll('button').forEach((node) => node.classList.toggle('is-active', node.dataset.jenis === 'acara'));
      state.media = [];
      paintPreviews();
    }
    openComposerEl?.click();
  });

  textEl?.addEventListener('input', syncComposer);
  composerEl?.addEventListener('submit', kirim);

  kindsEl?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-jenis]');
    if (!button) return;
    kindsEl.querySelectorAll('button').forEach((node) => node.classList.toggle('is-active', node === button));
    state.media = [];
    paintPreviews();
    syncComposer();
    if (button.dataset.jenis === 'acara') await muatEvent();
  });

  pickPhotoEl?.addEventListener('click', () => photoInputEl.click());
  pickVideoEl?.addEventListener('click', () => videoInputEl.click());
  photoInputEl?.addEventListener('change', () => tambahBerkas(photoInputEl));
  videoInputEl?.addEventListener('change', () => tambahBerkas(videoInputEl));

  document.addEventListener('click', (event) => {
    /* Path diambil lebih dulu: membuka dialog konfirmasi mengganti isi menu,
       sehingga event.target sudah lepas dari dokumen saat handler ini jalan. */
    const jalur = typeof event.composedPath === 'function'
      ? event.composedPath()
      : [event.target];
    if (jalur.some((node) => node?.nodeType === 1 && node.matches?.('.feed-menu-pop, .feed-author-side, [data-menu]'))) return;
    tutupMenu();
  });

  let galeri = [];
  let galeriIndex = 0;

  function paintLightbox() {
    const img = lightboxEl?.querySelector('img');
    if (!img || !galeri.length) return;
    img.src = galeri[galeriIndex];
    const banyak = galeri.length > 1;
    if (lightboxCountEl) {
      lightboxCountEl.textContent = banyak ? `${galeriIndex + 1}/${galeri.length}` : '';
      lightboxCountEl.hidden = !banyak;
    }
    if (lightboxPrevEl) lightboxPrevEl.hidden = !banyak;
    if (lightboxNextEl) lightboxNextEl.hidden = !banyak;
  }

  /* Satu kabar bisa memuat sampai empat foto; panah, geser, dan tombol papan
     tuts memindahkan penampil tanpa perlu menutupnya. */
  function bukaLightbox(url, shot) {
    const img = lightboxEl?.querySelector('img');
    if (!img) return;
    const kartu = shot?.closest('.feed-card');
    galeri = kartu
      ? [...kartu.querySelectorAll('[data-zoom]')].map((node) => node.dataset.zoom).filter(Boolean)
      : [];
    if (!galeri.length) galeri = [url];
    const posisi = galeri.indexOf(url);
    galeriIndex = posisi >= 0 ? posisi : 0;
    paintLightbox();
    lightboxEl.hidden = false;
    lightboxEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('feed-zoomed');
  }

  function geserLightbox(arah) {
    if (!lightboxEl || lightboxEl.hidden || galeri.length < 2) return;
    galeriIndex = (galeriIndex + arah + galeri.length) % galeri.length;
    paintLightbox();
  }

  function tutupLightbox() {
    if (!lightboxEl || lightboxEl.hidden) return;
    lightboxEl.hidden = true;
    lightboxEl.setAttribute('aria-hidden', 'true');
    lightboxEl.querySelector('img').removeAttribute('src');
    galeri = [];
    galeriIndex = 0;
    document.body.classList.remove('feed-zoomed');
  }

  /* Ketuk dua kali pada foto menyukai kabar, seperti X. Ketuk sekali tetap
     membuka penampil penuh, tetapi ditunda sebentar di perangkat sentuh agar
     ketukan kedua sempat terdeteksi. */
  const perangkatSentuh = () => window.matchMedia('(hover: none), (pointer: coarse)').matches;
  let jedaZoom = 0;
  let ketukZoomTerakhir = 0;
  let ketukZoomId = '';

  function ketukZoom(shot) {
    if (!perangkatSentuh()) {
      bukaLightbox(shot.dataset.zoom, shot);
      return;
    }
    const id = shot.closest('.feed-card')?.dataset.post || '';
    const sekarang = Date.now();
    if (sekarang - ketukZoomTerakhir < 330 && ketukZoomId === id) {
      clearTimeout(jedaZoom);
      ketukZoomTerakhir = 0;
      ketukZoomId = '';
      const card = cardData(id);
      const like = cardFor(id)?.querySelector('[data-like]');
      if (!card || !like) return;
      if (card.liked) denyut(like);
      else toggleLike(like);
      return;
    }
    ketukZoomTerakhir = sekarang;
    ketukZoomId = id;
    jedaZoom = setTimeout(() => {
      ketukZoomTerakhir = 0;
      ketukZoomId = '';
      bukaLightbox(shot.dataset.zoom, shot);
    }, 300);
  }

  lightboxEl?.addEventListener('click', (event) => {
    if (event.target.matches('#feedLightboxClose') || event.target === lightboxEl) {
      tutupLightbox();
      return;
    }
    if (event.target.closest('#feedLightboxPrev')) {
      geserLightbox(-1);
      return;
    }
    if (event.target.closest('#feedLightboxNext')) geserLightbox(1);
  });

  let sentuhAwalX = null;
  lightboxEl?.addEventListener('touchstart', (event) => {
    sentuhAwalX = event.touches[0]?.clientX ?? null;
  }, { passive: true });
  lightboxEl?.addEventListener('touchend', (event) => {
    if (sentuhAwalX === null) return;
    const jarak = (event.changedTouches[0]?.clientX ?? sentuhAwalX) - sentuhAwalX;
    sentuhAwalX = null;
    if (Math.abs(jarak) > 46) geserLightbox(jarak < 0 ? 1 : -1);
  }, { passive: true });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (modDialogEl && !modDialogEl.hidden) {
        tutupDialogMod();
        return;
      }
      if (modPanelEl && !modPanelEl.hidden) {
        tutupPanelMod();
        return;
      }
    }
    if (!lightboxEl?.hidden) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        geserLightbox(-1);
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        geserLightbox(1);
        return;
      }
    }
    if (event.key !== 'Escape') return;
    if (!lightboxEl?.hidden) {
      tutupLightbox();
      return;
    }
    if (state.open.size) {
      [...state.open].forEach((id) => closeThread(id));
      return;
    }
    if (sideEl?.classList.contains('is-open')) {
      tutupRail();
      return;
    }
    if (composerEl.classList.contains('is-open')) {
      tutupKomposer();
      return;
    }
    tutupMenu();
  });

  window.PBPIIAkun?.onChange?.(() => {
    paintComposer();
    muatSisi();
    /* Kemampuan menulis dilaporkan server beserta isinya, jadi identitas yang
       baru selesai diverifikasi butuh muat ulang, bukan sekadar cat ulang komposer. */
    if (adaSesi() !== state.sesiMuat) loadFeed();
    if (composerEl.classList.contains('is-open')) composerEl.hidden = false;
  });

  /* ------------------------------------------------------------------ mulai */

  /* Tab lengket berhenti tepat di bawah kepala halaman. Tingginya diukur
     karena perangkat berponi menambah safe-area di atas 68px. */
  function ukurKepala() {
    const kepala = document.querySelector('.site-header');
    const tampil = kepala && getComputedStyle(kepala).display !== 'none';
    const tinggi = tampil ? Math.round(kepala.getBoundingClientRect().height) : 0;
    document.documentElement.style.setProperty('--feed-head-h', `${tinggi}px`);
  }
  ukurKepala();
  window.addEventListener('resize', ukurKepala);

  simpanTersembunyi();

  const cache = cachedFeed();
  if (cache?.items?.length) {
    state.items = cache.items.filter((card) => !hidden.has(String(card.id)));
    paintCards();
    countEl.textContent = `${state.items.length.toLocaleString('id-ID')} kabar terbaru dimuat dari perangkat…`;
  }

  const parameter = new URLSearchParams(location.search);
  const ingin = parameter.get('kabar');
  const inginCerita = parameter.get('cerita');
  const inginChat = parameter.get('chat');

  function bersihkanParam(nama) {
    try {
      const url = new URL(location.href);
      url.searchParams.delete(nama);
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch {
      /* URL tetap boleh memuat parameter bila riwayat tidak tersedia */
    }
  }

  function bersihkanParamCerita() {
    bersihkanParam('cerita');
  }

  loadFeed().then(async () => {
    if (inginCerita) {
      let dibuka = false;
      try {
        const hasil = window.PBPIICerita?.bukaId?.(inginCerita);
        dibuka = hasil && typeof hasil.then === 'function' ? await hasil : Boolean(hasil);
      } catch {
        dibuka = false;
      }
      if (!dibuka) {
        toast(listEl, 'Cerita ini sudah tidak tersedia — mungkin sudah berakhir atau diturunkan.');
        bersihkanParamCerita();
      }
    }
    if (inginChat) {
      if (adaChat()) {
        const cocok = /^[ko]:/.exec(inginChat);
        bukaChat({
          id: cocok ? inginChat.slice(2) : inginChat,
          kind: cocok && cocok[0] === 'o:' ? 'lembaga' : 'kader'
        });
      }
      bersihkanParam('chat');
    }
    if (!ingin) return;
    const panel = panelFor(ingin);
    if (panel) {
      openThread(ingin);
      panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
  /* Cerita memakai jembatan ini supaya balasan juga masuk ke pesan langsung. */
  window.PBPIIFeed = { bukaChat, tutupChat: tutupChatOverlay };
  paintComposer();
  muatSisi();
  if (adaChat()) void muatChatDaftar();
})();
