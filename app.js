const API = window.PBPII_CONFIG?.apiEndpoint || '/api/pii';
// Relative so the same value works over http(s) and when the page is opened with file:
const LOGO_URL = 'assets/logo-pii.webp';
const $ = (selector) => document.querySelector(selector);

function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function formatLines(value = '') {
  return escapeHTML(value).replace(/\n/g, '<br>');
}

/** Naskah sambutan memakai paragraf, bukan satu blok <br> bertumpuk. */
function formatGreeting(value = '') {
  return String(value).trim().split(/\n{2,}/)
    .map((paragraph) => `<p>${formatLines(paragraph)}</p>`)
    .join('');
}

/**
 * Potong sambutan panjang pada batas kata terdekat. Versi lengkap tetap
 * disimpan supaya tombol "Baca selengkapnya" bisa membukanya kembali tanpa
 * memuat ulang data.
 */
function ringkasSambutan(value = '', batas = 160) {
  const penuh = String(value || '').trim();
  const rata = penuh.replace(/\s+/g, ' ').trim();
  if (rata.length <= batas) return { pendek: penuh, penuh, terpotong: false };

  let potong = rata.slice(0, batas);
  const spasi = potong.lastIndexOf(' ');
  if (spasi > batas * 0.6) potong = potong.slice(0, spasi);
  potong = potong.replace(/[\s,;:.–—]+$/, '');
  return { pendek: `${potong}…`, penuh, terpotong: true };
}

function pasangTombolSambutan() {
  const kotak = $('#chairmanGreeting');
  const tombol = $('#greetingMore');
  if (!kotak || !tombol || tombol.dataset.siap === '1') return;
  tombol.dataset.siap = '1';

  tombol.addEventListener('click', () => {
    const terbuka = kotak.dataset.terbuka === 'true';
    const buka = !terbuka;
    kotak.innerHTML = formatGreeting(buka ? kotak.dataset.penuh || '' : kotak.dataset.ringkas || '');
    kotak.dataset.terbuka = String(buka);
    tombol.setAttribute('aria-expanded', String(buka));
    tombol.classList.toggle('is-open', buka);
    const label = tombol.querySelector('.greeting-more-label');
    if (label) label.textContent = buka ? 'Tutup sambutan' : 'Baca selengkapnya';
  });
}

function aturSambutanTeks(isian = '') {
  const kotak = $('#chairmanGreeting');
  const tombol = $('#greetingMore');
  if (!kotak || !tombol) return;
  pasangTombolSambutan();

  const { pendek, penuh, terpotong } = ringkasSambutan(isian);
  kotak.dataset.penuh = penuh;
  kotak.dataset.ringkas = pendek;
  kotak.dataset.terbuka = 'false';
  kotak.innerHTML = formatGreeting(terpotong ? pendek : penuh);

  tombol.hidden = !terpotong;
  tombol.setAttribute('aria-expanded', 'false');
  tombol.classList.remove('is-open');
  const label = tombol.querySelector('.greeting-more-label');
  if (label) label.textContent = 'Baca selengkapnya';
}

/**
 * Bentuk URL Drive yang dicoba berurutan. lh3.googleusercontent.com/d/<id> dan
 * drive.google.com/thumbnail sekarang 404 untuk berkas "siapa pun dengan tautan",
 * dan sebagian jaringan operator memblokir salah satu CDN, jadi kalau satu bentuk
 * gagal, bentuk berikutnya masih punya peluang menampilkan fotonya.
 */
const DRIVE_URL_FORMS = [
  (id) => 'https://drive.usercontent.google.com/download?id=' + id + '&export=view&authuser=0',
  (id) => 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1600',
  (id) => 'https://lh3.googleusercontent.com/d/' + id + '=w1600'
];

function driveIdFromUrl(value) {
  const url = String(value || '').trim();
  if (!/^https:\/\//i.test(url)) return '';
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'lh3.googleusercontent.com') {
      return parsed.pathname.match(/^\/d\/([A-Za-z0-9_-]+)/i)?.[1] || '';
    }
    if (['drive.google.com', 'drive.usercontent.google.com'].includes(parsed.hostname)) {
      return parsed.searchParams.get('id') ||
        parsed.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/i)?.[1] || '';
    }
    return '';
  } catch {
    return '';
  }
}

function safeImageUrl(value) {
  const url = String(value || '').trim();
  if (!/^https:\/\//i.test(url)) return LOGO_URL;
  const id = driveIdFromUrl(url);
  if (id) return '/api/pii?imageId=' + encodeURIComponent(id);
  try {
    return escapeHTML(new URL(url).href);
  } catch {
    return LOGO_URL;
  }
}

/** Atribut yang dibutuhkan <img> supaya bisa berpindah bentuk URL saat gagal. */
function photoAttributes(value) {
  const id = driveIdFromUrl(value);
  return id ? ` data-drive="${id}" data-coba="0"` : '';
}

function photoFailed(img) {
  const id = img.dataset.drive;
  const sudah = Number(img.dataset.coba || 0);
  // Sumber awal adalah proksi /api/pii, jadi rantai percobaan mulai dari bentuk
  // Drive langsung: proksi bisa gagal bila fungsi serverless tidak tersedia.
  if (id && sudah < DRIVE_URL_FORMS.length) {
    img.dataset.coba = String(sudah + 1);
    img.src = DRIVE_URL_FORMS[sudah](id);
    return;
  }
  img.onerror = null;
  img.src = LOGO_URL;
}

/* Foto sambutan bukan milik lambang organisasi. Selama foto belum diunggah atau
   sedang gagal dimuat, yang tampil adalah inisial Ketua Umum dalam bingkai,
   supaya wajah yang dilihat kader tetap wajah manusia. */
function inisialNama(nama) {
  const kata = String(nama || '').split(/\s+/).filter((bagian) => /^[A-Za-zÀ-ÿ]{2,}$/.test(bagian));
  const huruf = kata.slice(0, 2).map((bagian) => bagian.charAt(0).toUpperCase());
  return huruf.length ? huruf.join('') : 'PII';
}

function sambutanMonogram(nama) {
  const gambar = document.getElementById('chairPhoto');
  const papan = document.getElementById('chairMonogram');
  if (gambar) {
    gambar.onerror = null;
    gambar.hidden = true;
    gambar.removeAttribute('src');
  }
  if (papan) {
    papan.textContent = inisialNama(nama);
    papan.hidden = false;
  }
}

function sambutanGagal(gambar, nama) {
  const id = gambar.dataset.drive;
  const sudah = Number(gambar.dataset.coba || 0);
  if (id && sudah < DRIVE_URL_FORMS.length) {
    gambar.dataset.coba = String(sudah + 1);
    gambar.src = DRIVE_URL_FORMS[sudah](id);
    return;
  }
  /* Foto resmi yang ikut dikirim bersama halaman menjadi jaring terakhir
     sebelum inisial: wajah Ketua Umum tetap tampil walau Drive menolak. */
  if (gambar.dataset.cadangan !== '1') {
    gambar.dataset.cadangan = '1';
    gambar.src = '/assets/ketua-umum-2026.jpg';
    return;
  }
  try {
    localStorage.removeItem('pbpii_ketum_foto');
  } catch (galat) {
    /* Mode privat: alamat lama memang tidak akan terpakai lagi. */
  }
  sambutanMonogram(nama);
}

/**
 * Alamat foto diingat di perangkat ini dan dipasang lebih dulu oleh skrip inline
 * di #sambutan, jadi kunjungan kedua tidak lagi menunjukkan lambang PII sebelum
 * datanya sampai.
 */
function pasangSambutan(gambar, settings) {
  const papan = document.getElementById('chairMonogram');
  const alamat = settings.chairmanPhoto ? safeImageUrl(settings.chairmanPhoto) : '';
  try {
    localStorage.setItem('pbpii_ketum_nama', String(settings.chairmanName || ''));
  } catch (galat) {
    /* Inisial saja yang tidak diingat; sambutan tetap tampil. */
  }
  /* Lambang organisasi bukan foto: kalau alamat pengaturan kosong atau tidak
     bisa dipakai, sambutan memakai inisial supaya yang pertama tampil tetap
     wajah manusia, bukan logo PII. */
  if (!alamat || alamat === LOGO_URL) {
    sambutanMonogram(settings.chairmanName);
    return;
  }
  gambar.dataset.drive = driveIdFromUrl(settings.chairmanPhoto);
  gambar.dataset.coba = '0';
  gambar.onerror = () => sambutanGagal(gambar, settings.chairmanName);
  gambar.onload = () => {
    gambar.hidden = false;
    if (papan) papan.hidden = true;
  };
  gambar.src = alamat;
  gambar.hidden = false;
  /* Skrip inline bisa selesai sebelum pengait ini terpasang; kalau browser sudah
     menandai berkasnya cacat, perbaiki sekarang juga tanpa menunggu kejadian error. */
  if (gambar.complete && !gambar.naturalWidth) {
    sambutanGagal(gambar, settings.chairmanName);
    return;
  }
  try {
    localStorage.setItem('pbpii_ketum_foto', alamat);
  } catch (galat) {
    /* Penyimpanan penuh atau mode privat: foto tetap tampil, hanya tidak diingat. */
  }
}

function renderFooterLinks(settings) {
  const links = [];
  const email = String(settings.contactEmail || '').trim();

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    links.push(`<a href="mailto:${escapeHTML(email)}">${escapeHTML(email)}</a>`);
  }

  [
    ['instagramUrl', 'Instagram'],
    ['youtubeUrl', 'YouTube']
  ].forEach(([key, label]) => {
    const url = String(settings[key] || '').trim();
    if (/^https:\/\//i.test(url)) {
      links.push(`<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`);
    }
  });

  links.push('<a href="privasi.html">Kebijakan Privasi</a>');

  $('#footerLinks').innerHTML = links.join('');
}

async function callApi(action) {
  const response = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action })
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Server mengirim respons yang tidak valid.');
  }

  if (!response.ok || !result.ok) {
    throw new Error(result.error || 'Konten website gagal dimuat.');
  }

  return result.data;
}

function renderArticle(article, index) {
  const title = escapeHTML(article.title);
  const cover = article.coverImage
    ? `<img class="article-cover" src="${safeImageUrl(article.coverImage)}" alt="${title}" loading="lazy"${photoAttributes(article.coverImage)} onerror="photoFailed(this)">`
    : `<div class="article-cover placeholder-cover"><img src="${LOGO_URL}" alt=""></div>`;
  const date = article.createdAt
    ? new Date(article.createdAt).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    })
    : '';

  return `
    <article class="article-card">
      ${cover}
      <div class="article-body">
        <div class="article-meta">
          <span>${escapeHTML(article.category || 'Berita')}</span>
          <span>${escapeHTML(date)}</span>
        </div>
        <h3>${title}</h3>
        <p>${escapeHTML(article.excerpt || 'Baca kabar dan gagasan terbaru dari Pelajar Islam Indonesia.')}</p>
        <button class="button button-ghost article-open" type="button" data-index="${index}">
          Baca selengkapnya <span aria-hidden="true">↗</span>
        </button>
      </div>
    </article>`;
}

/* ------------------------------------------------------ pembaca layar penuh */

let publishedArticles = [];
let activeArticleSlug = '';
let originalArticleMetadata = null;

function articleParagraphs(content) {
  return String(content || '')
    .split(/\n{2,}|\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${formatLines(paragraph)}</p>`)
    .join('');
}

/**
 * Gambar artikel datang dengan ukuran apa pun. Yang potret dibatasi tingginya
 * supaya judul tidak terdorong jauh ke bawah; yang resolusi aslinya besar
 * dikeluarkan dari kolom teks agar isinya terbaca. Tidak ada gambar yang
 * dipotong — ukuran element dibuat mengikuti rasio asli, bukan rasio bingkai.
 */
function cocokkanGambarArtikel(image) {
  const lebar = image.naturalWidth || 0;
  const tinggi = image.naturalHeight || 0;
  if (!lebar || !tinggi) return;
  const potret = tinggi / lebar > 1.15;
  image.classList.toggle('is-potret', potret);
  if (potret || lebar < 900) return;
  const kolom = image.closest('.reader-article');
  if (!kolom) return;
  let anak = image;
  while (anak.parentElement && anak.parentElement !== kolom) anak = anak.parentElement;
  anak.classList.add('is-lebar');
}

function articleContentHtml(content) {
  const raw = String(content || '');
  if (!/<\s*[a-z/][^>]*>/i.test(raw)) return articleParagraphs(raw);

  const parsed = new DOMParser().parseFromString(raw, 'text/html');
  const allowed = new Set(['p','div','br','hr','h2','h3','h4','strong','b','em','i','u','s','del','sub','sup','ul','ol','li','blockquote','a','img','span','font','table','thead','tbody','tr','td','th']);
  const blocked = new Set(['script','style','iframe','object','svg','math','template','form','link','meta','button']);
  const voids = new Set(['br','hr','img']);
  const safeHref = (value) => {
    const href = String(value || '').trim();
    if (/^https:\/\/[^\s]+$/i.test(href) || /^mailto:[^\s@]+@[^\s@]+$/i.test(href)) return href;
    return /^(?:\/(?!\/)|#|\.\/|\.\.\/)[^\s]*$/.test(href) && !/[\\\u0000-\u001f]/.test(href) ? href : '';
  };
  /* Lebar kolom tabel ditahan sebagai bilangan bulat kecil; atribut lain,
     termasuk yang bisa membawa gaya, tidak ikut tersalin. */
  const spanSel = (nama, nilai) => {
    const angka = parseInt(String(nilai || '').trim(), 10);
    return Number.isFinite(angka) && angka >= 1 && angka <= 20 ? String(angka) : '';
  };
  const copy = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent || '');
    if (node.nodeType !== Node.ELEMENT_NODE) return document.createDocumentFragment();
    const sourceTag = node.tagName.toLowerCase();
    if (blocked.has(sourceTag)) return document.createDocumentFragment();
    const tag = sourceTag === 'font' ? 'span' : sourceTag;
    if (!allowed.has(sourceTag)) {
      const fragment = document.createDocumentFragment();
      node.childNodes.forEach((child) => fragment.append(copy(child)));
      return fragment;
    }

    const element = document.createElement(tag);
    if (tag === 'a') {
      const href = safeHref(node.getAttribute('href'));
      if (href) {
        element.setAttribute('href', href);
        element.setAttribute('rel', 'noopener noreferrer');
        if (/^https:\/\//i.test(href)) element.setAttribute('target', '_blank');
      }
    } else if (tag === 'img') {
      const src = String(node.getAttribute('src') || '').trim();
      if (!/^https:\/\/[^\s]+$/i.test(src)) return document.createDocumentFragment();
      element.setAttribute('src', safeImageUrl(src));
      element.setAttribute('alt', String(node.getAttribute('alt') || '').slice(0, 300));
      element.setAttribute('loading', 'lazy');
      element.dataset.drive = driveIdFromUrl(src);
      element.dataset.coba = '0';
      element.addEventListener('error', () => photoFailed(element));
      return element;
    } else if (tag === 'span') {
      const size = sourceTag === 'font'
        ? (['1','2'].includes(node.getAttribute('size')) ? 'small' : ['4','5','6','7'].includes(node.getAttribute('size')) ? 'large' : '')
        : node.getAttribute('data-size');
      const font = sourceTag === 'font'
        ? (/georgia|times|serif/i.test(node.getAttribute('face') || '') ? 'serif' : /arial|sans/i.test(node.getAttribute('face') || '') ? 'sans' : '')
        : node.getAttribute('data-font');
      if (['small','normal','large'].includes(size)) element.dataset.size = size;
      if (['serif','sans'].includes(font)) element.dataset.font = font;
    } else if (tag === 'td' || tag === 'th') {
      ['colspan', 'rowspan'].forEach((nama) => {
        const nilai = spanSel(nama, node.getAttribute(nama));
        if (nilai) element.setAttribute(nama, nilai);
      });
    }
    if (['p','div','h2','h3','h4','blockquote','li','td','th'].includes(tag)) {
      const alignment = String(node.style.textAlign || '').toLowerCase();
      if (['left','center','right','justify'].includes(alignment)) {
        element.style.textAlign = alignment;
      }
    }
    if (!voids.has(tag)) node.childNodes.forEach((child) => element.append(copy(child)));
    return element;
  };
  const output = document.createElement('div');
  parsed.body.childNodes.forEach((node) => output.append(copy(node)));
  return output.innerHTML;
}

function setArticleMetadata(article) {
  const selectors = [
    ['description', 'name'],
    ['keywords', 'name'],
    ['og:title', 'property'],
    ['og:description', 'property'],
    ['og:image', 'property']
  ];
  if (!originalArticleMetadata) {
    originalArticleMetadata = {
      title: document.title,
      elements: selectors.map(([value, attribute]) => {
        const selector = `meta[${attribute}="${value}"]`;
        const element = document.querySelector(selector);
        return { selector, element, content: element?.getAttribute('content') || '' };
      }),
      canonical: document.querySelector('link[rel="canonical"]'),
      canonicalHref: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || ''
    };
  }
  const title = String(article.seoTitle || article.title || 'Artikel PB PII');
  const description = String(article.seoDescription || article.excerpt || '')
    .replace(/\s+/g, ' ').trim().slice(0, 180);
  document.title = `${title} | PB PII`;
  const values = {
    description,
    keywords: String(article.seoKeywords || '').slice(0, 300),
    'og:title': title,
    'og:description': description,
    'og:image': /^https:\/\//i.test(String(article.coverImage || '')) ? String(article.coverImage) : ''
  };
  selectors.forEach(([key, attribute]) => {
    let element = document.querySelector(`meta[${attribute}="${key}"]`);
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute(attribute, key);
      document.head.appendChild(element);
    }
    element.setAttribute('content', values[key]);
  });
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  const url = new URL(location.href);
  url.searchParams.set('artikel', String(article.slug || ''));
  canonical.href = url.href;
}

function restoreArticleMetadata() {
  if (!originalArticleMetadata) return;
  document.title = originalArticleMetadata.title;
  originalArticleMetadata.elements.forEach(({ selector, element, content }) => {
    const current = document.querySelector(selector);
    if (element) element.setAttribute('content', content);
    else current?.remove();
  });
  const canonical = document.querySelector('link[rel="canonical"]');
  if (originalArticleMetadata.canonical) {
    originalArticleMetadata.canonical.setAttribute('href', originalArticleMetadata.canonicalHref);
  } else canonical?.remove();
  originalArticleMetadata = null;
}

function readerDialog() {
  let dialog = document.querySelector('#articleReader');
  if (dialog) return dialog;

  dialog = document.createElement('dialog');
  dialog.id = 'articleReader';
  dialog.className = 'article-reader';
  dialog.innerHTML = `
    <div class="reader-shell">
      <header class="reader-bar">
        <button class="reader-close" type="button" aria-label="Tutup artikel">✕ Tutup</button>
        <button class="reader-expand" type="button" aria-pressed="false">⤢ Layar penuh</button>
      </header>
      <div class="reader-scroll"></div>
    </div>
    <div class="reader-zoom feed-lightbox" id="readerZoom" hidden aria-hidden="true">
      <button class="feed-lightbox-close" type="button" aria-label="Tutup gambar"></button>
      <img alt="">
    </div>`;
  document.body.appendChild(dialog);

  // Sebagian WebView (Electron) tidak memasang event "open"/"close" pada <dialog>,
  // jadi status buka selalu diselesaikan sendiri, bukan menunggu event.
  const shutdown = () => {
    if (dialog.open) dialog.close();
    document.body.classList.remove('is-locked');
    tutupZoom();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    restoreArticleMetadata();
    const url = new URL(location.href);
    if (url.searchParams.get('artikel') === activeArticleSlug
      || history.state?.pbpiiArticle === activeArticleSlug) {
      url.searchParams.delete('artikel');
      const state = { ...(history.state || {}) };
      delete state.pbpiiArticle;
      history.replaceState(state, '', url);
    }
    activeArticleSlug = '';
  };
  dialog.closeArticleReader = shutdown;

  dialog.querySelector('.reader-close').addEventListener('click', shutdown);
  const expand = dialog.querySelector('.reader-expand');
  // Elemen <dialog> tidak boleh dijadikan target fullscreen, jadi yang diperbesar
  // adalah dokumen; dialog tetap tampil karena berada di top layer.
  if (!document.documentElement.requestFullscreen) expand.hidden = true;
  expand.addEventListener('click', () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    document.documentElement.requestFullscreen().catch(() => {});
  });
  document.addEventListener('fullscreenchange', () => {
    const on = Boolean(document.fullscreenElement);
    expand.textContent = on ? '⤡ Keluar layar penuh' : '⤢ Layar penuh';
    expand.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  // Clicking the dimmed edge closes the reader, the way a modal is expected to.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) shutdown();
  });

  const zoom = dialog.querySelector('#readerZoom');
  const gambarZoom = zoom.querySelector('img');
  const tutupZoom = () => {
    if (zoom.hidden) return;
    zoom.hidden = true;
    zoom.setAttribute('aria-hidden', 'true');
    gambarZoom.removeAttribute('src');
  };

  /* Setiap gambar dibaca pada layar penuh, apa pun resolusi aslinya, jadi foto
     besar tidak perlu ditebak isinya dari kolom teks yang sempit. */
  dialog.querySelector('.reader-scroll').addEventListener('click', (event) => {
    const image = event.target.closest('img');
    if (!image || !image.getAttribute('src')) return;
    gambarZoom.alt = image.alt || '';
    gambarZoom.src = image.currentSrc || image.src;
    zoom.hidden = false;
    zoom.setAttribute('aria-hidden', 'false');
  });
  zoom.addEventListener('click', (event) => {
    if (event.target === zoom || event.target.matches('.feed-lightbox-close')) tutupZoom();
  });

  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (!zoom.hidden) {
      tutupZoom();
      return;
    }
    shutdown();
  });
  return dialog;
}

function openReader(index, directLink = false) {
  const article = publishedArticles[index];
  if (!article) return;
  const dialog = readerDialog();
  const slug = String(article.slug || '');
  activeArticleSlug = slug;
  if (slug) {
    const url = new URL(location.href);
    url.searchParams.set('artikel', slug);
    history[directLink ? 'replaceState' : 'pushState'](
      { ...(history.state || {}), pbpiiArticle: slug },
      '',
      url
    );
    setArticleMetadata(article);
  }
  const date = article.createdAt
    ? new Date(article.createdAt).toLocaleDateString('id-ID', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    })
    : '';

  const scroll = dialog.querySelector('.reader-scroll');
  scroll.innerHTML = `
    ${article.coverImage
      ? `<img class="reader-cover" src="${safeImageUrl(article.coverImage)}" alt="${escapeHTML(article.title)}"${photoAttributes(article.coverImage)} onerror="photoFailed(this)">`
      : ''}
    <div class="reader-article">
      <div class="article-meta">
        <span>${escapeHTML(article.category || 'Berita')}</span>
        <span>${escapeHTML(date)}</span>
      </div>
      <h2>${escapeHTML(article.title)}</h2>
      ${article.excerpt ? `<p class="reader-lead">${escapeHTML(article.excerpt)}</p>` : ''}
      ${articleContentHtml(article.content || article.excerpt || '')}
      <p class="reader-byline">${escapeHTML(article.author || 'Redaksi PB PII')}</p>
    </div>`;
  /* Rantai percobaan URL Drive sudah terpasang pada tiap <img> — penangan
     kesalahan di bawah ini tidak boleh melompat ke logo sebelum rantai itu
     habis. Yang disesuaikan di sini hanya cara gambar ditampilkan. Penangan
     `load` dibiarkan aktif karena cadangan Drive bisa berganti ukuran. */
  scroll.querySelectorAll('img').forEach((image) => {
    image.addEventListener('load', () => cocokkanGambarArtikel(image));
    if (image.complete && image.naturalWidth) cocokkanGambarArtikel(image);
  });
  if (dialog.open) dialog.close();
  dialog.showModal();
  document.body.classList.add('is-locked');
  scroll.scrollTop = 0;
}

function bindArticleReader() {
  document.querySelectorAll('.article-open').forEach((button) => {
    button.addEventListener('click', () => openReader(Number(button.dataset.index)));
  });
}

window.addEventListener('popstate', () => {
  document.querySelector('#articleReader')?.closeArticleReader?.();
});

function showLoadError(title, description) {
  $('#articles').innerHTML = `
    <div class="empty-state">
      <h3>${escapeHTML(title)}</h3>
      <p>${escapeHTML(description)}</p>
    </div>`;
  $('#gallery').innerHTML = `
    <div class="empty-state">
      <h3>Galeri belum tersedia</h3>
      <p>${escapeHTML(description)}</p>
    </div>`;
}

/**
 * Runs a job the first time an element nears the viewport. The data strip only
 * shows four counts, so fetching four public datasets before the reader has
 * scrolled that far just competes with the content above it on a phone.
 */
function jalankanSaatTerlihat(el, jalankan) {
  if (!el || !('IntersectionObserver' in window)) {
    jalankan();
    return;
  }
  const pemantau = new IntersectionObserver((entries, observer) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      observer.disconnect();
      jalankan();
    }
  }, { rootMargin: '200px' });
  pemantau.observe(el);
}

/**
 * Angka strip data berjalan naik sekali saat jawabannya datang, supaya strip
 * terasa hidup tanpa menunda pembacaan. Pembaca yang meminta gerak dikurangi
 * langsung melihat angka finalnya.
 */
function animateCount(el, target) {
  if (!el) return;
  const final = target.toLocaleString('id-ID');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = final;
    return;
  }
  const duration = 1100;
  const start = performance.now();
  const frame = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(target * eased).toLocaleString('id-ID');
    if (progress < 1) requestAnimationFrame(frame);
    else el.textContent = final;
  };
  requestAnimationFrame(frame);
}

async function loadDataStrip() {
  const note = $('#dataStripNote');  const sources = [
    ['schools', '/api/sekolah', (body) => body?.data],
    ['volcanoes', '/api/volcanoes', (body) => (Array.isArray(body) ? body : body?.data)],
    ['hospitals', '/api/indonesia/hospitals', (body) => body?.data],
    ['transjakarta', '/api/indonesia/transjakarta', (body) => body?.data]
  ];
  const targets = sources
    .map(([key, url, pickRows]) => ({ key, url, pickRows, cell: document.querySelector(`[data-stat="${key}"]`) }))
    .filter((target) => target.cell);
  if (!targets.length) return;

  let answered = 0;

  await Promise.all(targets.map(async ({ url, pickRows, cell }) => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
      const body = await response.json().catch(() => null);
      const rows = pickRows(body);
      if (!response.ok || !Array.isArray(rows) || !rows.length) {
        throw new Error(body?.error || `HTTP ${response.status}`);
      }
      animateCount(cell.querySelector('strong'), rows.length);
      answered += 1;
    } catch {
      // A missing key or an offline upstream must not look like a real zero.
      cell.classList.add('is-muted');
      cell.querySelector('strong').textContent = '—';
    }
  }));

  if (!note) return;
  const time = new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  });
  note.textContent = answered === targets.length
    ? `Diperbarui ${time} WIB dari ${answered} sumber data publik.`
    : `${answered} dari ${targets.length} sumber data aktif per ${time} WIB; sisanya belum dapat dihubungi.`;
}

function renderEventTeaser(events) {
  const host = $('#events');
  if (!host) return;
  const rows = (Array.isArray(events) ? events : [])
    .filter((event) => event.upcoming)
    .slice(0, 3);

  if (!rows.length) {
    host.innerHTML = `<div class="empty-state"><h3>Belum ada agenda yang tampil di sini</h3><p>Daftar kegiatan diisi otomatis ketika pengurus PW, PD, atau PK menerbitkan acara di dashboard lembaga.</p></div>`;
    return;
  }

  host.innerHTML = rows.map((event) => {
    const form = event.form;
    const open = form && form.status === 'open';
    const cta = open
      ? `<a class="button button-solid acara-cta" href="${escapeHTML(form.url)}">Daftar</a>`
      : form
        ? `<a class="button button-ghost acara-cta" href="${escapeHTML(form.url)}">Formulir ditutup</a>`
        : '<span class="acara-nofom">Pendaftaran lewat panitia</span>';
    const day = String(event.date || '').slice(8, 10);
    const month = new Date(`${String(event.date || '').slice(0, 10)}T00:00:00`)
      .toLocaleDateString('id-ID', { month: 'short' });
    const lintang = Number(event.latitude);
    const bujur = Number(event.longitude);
    const peta = event.latitude !== '' && event.latitude != null && event.longitude !== '' && event.longitude != null
      && Number.isFinite(lintang) && Number.isFinite(bujur)
      ? `/situasi.html#kegiatan&lat=${lintang.toFixed(5)}&lon=${bujur.toFixed(5)}` : '';

    return `
      <article class="acara-card">
        <div class="acara-cover">
          <img src="${safeImageUrl(event.coverImage)}" alt="${escapeHTML(event.title)}" loading="lazy"${photoAttributes(event.coverImage)} onerror="photoFailed(this)">
          <span class="acara-date"><b>${escapeHTML(day)}</b><small>${escapeHTML(month)}</small></span>
        </div>
        <div class="acara-body">
          <div class="acara-meta">
            <span>${escapeHTML(event.category || 'Kegiatan')}</span>
            <span class="acara-jenjang">${escapeHTML(event.host?.jenjangLabel || event.host?.name || 'PII')}</span>
          </div>
          <h3>${escapeHTML(event.title)}</h3>
          ${event.location || peta ? `<p class="acara-where">${escapeHTML(event.location || '')}${peta ? ` <a class="acara-titik" href="${peta}">Lihat di peta</a>` : ''}</p>` : ''}
          <div class="acara-actions">${cta}</div>
        </div>
      </article>`;
  }).join('');
}

async function init() {
  $('#year').textContent = new Date().getFullYear();

  if (location.protocol === 'file:') {
    showLoadError(
      'Mode pratinjau lokal',
      'Konten dimuat melalui layanan data, jadi halaman ini perlu dibuka lewat alamat website, bukan berkas langsung.'
    );
    return;
  }

  jalankanSaatTerlihat(document.querySelector('#dataStrip'), loadDataStrip);

  try {
    const data = await callApi('public');
    const settings = data.settings || {};

    [
      ['#siteName', 'siteName'],
      ['#footerSiteName', 'siteName'],
      ['#siteTagline', 'tagline'],
      ['#footerTagline', 'tagline'],
      ['#heroTitle', 'heroTitle'],
      ['#heroText', 'heroText'],
      ['#chairmanName', 'chairmanName'],
      ['#chairmanRole', 'chairmanRole'],
      ['#aboutText', 'aboutText'],
      ['#footerText', 'footerText']
    ].forEach(([selector, key]) => {
      let value = String(settings[key] || '');
      if (key === 'heroTitle') {
        // Identitas merek yang diminta tidak boleh dikalahkan oleh salinan lama
        // yang masih tersimpan di Sheet. Naskah hasil suntingan redaksi tetap
        // dihormati selama bukan salah satu judul bawaan lama.
        const lawas = [
          'Membina Pelajar, Menguatkan Pendidikan dan Kebudayaan',
          'Organisasi Pelajar Tertua di Indonesia, Bergerak Sejak 4 Mei 1947'
        ];
        if (!value || lawas.indexOf(value) >= 0) {
          value = 'MEMBENTUK PELAJAR, MENYIAPKAN PEMIMPIN MASA DEPAN.';
        }
      }
      const target = $(selector);
      if (value && target) target.textContent = value;
    });
    const siteName = String(settings.siteName || '').trim();
    // Judul halaman publik bukan milik aplikasi: AppLayout sudah menamai
    // Beranda/Artikel/Notifikasi sesuai tampilannya sendiri.
    if (siteName && !document.body.classList.contains('aplikasi')) {
      const tagline = String(settings.tagline || '').trim();
      document.title = tagline && tagline !== siteName ? `${siteName} | ${tagline}` : siteName;
    }
    renderFooterLinks(settings);

    if (settings.chairmanGreetingVisible === 'false') {
      $('#sambutan').classList.add('hidden');
    } else {
      aturSambutanTeks(settings.chairmanGreeting || '');
    }

    const chairPhoto = $('#chairPhoto');
    pasangSambutan(chairPhoto, settings);

    const articles = Array.isArray(data.articles) ? data.articles : [];
    publishedArticles = articles;
    $('#articles').innerHTML = articles.length
      ? articles.slice(0, 6).map((article, index) => renderArticle(article, index)).join('')
      : `<div class="empty-state"><h3>Artikel segera hadir</h3><p>Ruang ini akan memuat berita, opini, dan kabar kegiatan PB PII.</p></div>`;
    bindArticleReader();
    const requestedArticle = new URLSearchParams(location.search).get('artikel');
    const requestedIndex = requestedArticle
      ? publishedArticles.findIndex((article) => String(article.slug || '') === requestedArticle)
      : -1;
    if (requestedIndex >= 0) openReader(requestedIndex, true);

    const gallery = Array.isArray(data.gallery) ? data.gallery : [];
    $('#gallery').innerHTML = gallery.length
      ? gallery.map((item) => `
        <figure class="gallery-item">
        <img src="${safeImageUrl(item.imageUrl)}" alt="${escapeHTML(item.title)}" loading="lazy"${photoAttributes(item.imageUrl)} onerror="photoFailed(this)">
          <figcaption>
            <b>${escapeHTML(item.title)}</b>
            ${item.caption ? `<span>${escapeHTML(item.caption)}</span>` : ''}
          </figcaption>
        </figure>`).join('')
      : `<div class="empty-state"><h3>Galeri kegiatan</h3><p>Foto pilihan akan ditampilkan di sini oleh admin PB PII.</p></div>`;

    renderEventTeaser(data.events);
  } catch (error) {
    showLoadError(
      'Konten belum tersedia',
      'Berita dan galeri akan tampil otomatis begitu kontennya diterbitkan. Coba muat ulang beberapa saat lagi.'
    );
    console.error(error);
  }
}

document.addEventListener('DOMContentLoaded', init);
