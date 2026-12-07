/**
 * App-shell cache for the PB PII site. Content from /api/ always goes to the
 * network; this worker only keeps the shell so the installed app opens
 * instantly and survives a lost connection.
 */
const CACHE_NAME = 'pbpii-shell-v122';
const APP_SHELL = [
  '/',
  '/index.html',
  '/app',
  '/app/acara',
  '/app/artikel',
  '/app/feed',
  '/app/ibadah',
  '/app/notifikasi',
  '/app/profil',
  '/app/pustaka',
  '/app/tanya',
  '/ibadah.html',
  '/situasi',
  '/situasi.html',
  '/tanya.html',
  '/pustaka.html',
  '/pustaka',
  '/acara.html',
  '/feed.html',
  '/profil.html',
  '/sso.html',
  '/login.html',
  '/admin.html',
  '/kaderisasi',
  '/kaderisasi.html',
  '/kaderisasi-dashboard.css?v=2026-12-07.1',
  '/kaderisasi-berkas.js?v=2026-12-05.2',
  '/kaderisasi-api.js?v=2026-12-05.2',
  '/kaderisasi-app.js?v=2026-12-05.2',
  '/kaderisasi-kader.js?v=2026-12-07.1',
  '/kaderisasi-riwayat.js?v=2026-12-05.2',
  '/kaderisasi-program.js?v=2026-12-05.2',
  '/kaderisasi-ringkasan.js?v=2026-12-05.2',
  '/kaderisasi-peta.js?v=2026-12-05.2',
  '/kaderisasi-organisasi.js?v=2026-12-07.1',
  '/kaderisasi-impor.js?v=2026-12-05.2',
  '/kaderisasi-laporan.js?v=2026-12-05.2',
  '/kaderisasi-superadmin.js?v=2026-12-05.2',
  '/daftar.html',
  '/lembaga.html',
  '/formulir.html',
  '/offline.html',
  '/styles.css',
  '/design.css',
  '/design.js',
  '/captcha.css',
  '/captcha.js',
  '/login-modern.css?v=2026-11-27.6',
  '/theme-unified.css?v=2026-11-28.6',
  '/acara-ibadah.css?v=2026-11-30.4',
  '/aksen-pii.css?v=2026-12-02.2',
  '/appshell.css',
  '/appshell.js',
  '/perpustakaan.css',
  '/perpustakaan.js',
  '/cerita.css',
  '/app.js?v=2026-11-27.10',
  '/ibadah.js',
  '/ibadah.css',
  '/site.js',
  '/markdown.js',
  '/office.js',
  '/tanya.js',
  '/situasi.css',
  '/situasi.js',
  '/situasi-globe.js',
  '/assets/geo/world110.geo.json',
  '/assets/geo/idn.geo.json',
  '/assets/geo/idn-prov.geo.json',
  '/vendor/d3/d3.min.js',
  '/vendor/leaflet/leaflet.css',
  '/vendor/leaflet/leaflet.js',
  '/vendor/leaflet/leaflet.markercluster.js',
  '/vendor/leaflet/MarkerCluster.css',
  '/vendor/leaflet/MarkerCluster.Default.css',
  '/vendor/leaflet/leaflet.heat.js',
  '/vendor/hls/hls.min.js',
  '/acara.js',
  '/feed.js',
  '/profil.js',
  '/cerita.js',
  '/akun.js',
  '/notifikasi.js',
  '/editor.css',
  '/editor.js',
  '/form-builder.js',
  '/manifest.json',
  '/assets/quran-surah.json',
  '/assets/ibadah-kota.json',
  '/assets/logo-pii.webp',
  '/assets/fonts/plus-jakarta-sans-latin.woff2',
  '/assets/fonts/plus-jakarta-sans-latin-ext.woff2',
  '/assets/ketua-umum-2026.jpg',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/icon-maskable-512.png',
  '/assets/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // One missing asset must not abort the whole install.
      .then((cache) => Promise.allSettled(APP_SHELL.map(async (url) => {
        /* Berkas statis boleh dijawab cache HTTP sampai sehari penuh, jadi
           pratinjau pun harus menembusnya; kalau tidak, salinan lama di
           perangkat ikut dibekukan ke dalam cache versi baru. */
        const jawaban = await fetch(new Request(url, { cache: 'reload' }));
        if (jawaban.ok) await cache.put(url, jawaban);
      })))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

/* Notifikasi sistem: klik mengarahkan ke kabar yang dimaksud. Handler ini
   dipakai notifikasi lokal dari notifikasi.js dan siap untuk Web Push nanti. */
self.addEventListener('notificationclick', (event) => {
  const notif = event.notification;
  notif.close();
  const target = String((notif.data && notif.data.url) || '/app/notifikasi');
  event.waitUntil((async () => {
    const daftar = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const sama = daftar.find((client) => {
      try { return new URL(client.url).origin === self.location.origin; } catch (error) { return false; }
    });
    if (sama) {
      await sama.focus();
      if ('navigate' in sama) {
        try { await sama.navigate(target); } catch (error) { /* biarkan tab apa adanya */ }
      }
      return;
    }
    await self.clients.openWindow(target);
  })());
});

/* Payload Web Push (bila backend nanti mengirimnya). Tanpa payload, tampilkan
   ajakan membuka kotak kabar supaya notifikasi tetap bermakna. */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = { body: event.data ? event.data.text() : '' };
  }
  const judul = String(data.title || 'PB PII');
  event.waitUntil(self.registration.showNotification(judul, {
    body: String(data.body || 'Ada kabar baru di PB PII.'),
    icon: '/assets/icon-192.png',
    badge: '/assets/icon-192.png',
    data: { url: String(data.url || '/app/notifikasi') }
  }));
});

/** Network-first, falling back to the cached copy. */
async function freshThenCache(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    throw error;
  }
}

/**
 * Stale-while-revalidate for scripts and styles: the saved copy paints at once
 * instead of blocking the page on a phone connection, and the fresh copy is
 * written for the next visit. Safe because every deploy that touches these
 * files bumps CACHE_NAME, so `activate` clears the cache first and nobody is
 * left reading a stale bundle behind new markup.
 */
async function cacheThenRefresh(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(request, { ignoreSearch: true });
  /* Saat versi cache naik salinan tersimpan belum ada, dan permintaan pengganti
     itu tidak boleh menjawab dari sendiri: berkas statis dibatasi
     "stale-while-revalidate=86400", jadi cache HTTP memberikan salinan lama dan
     salinan usang itu ikut tersimpan di cache baru. Pengunjung kemudian terpaku
     pada gaya lama selama sehari penuh walaupun markup-nya sudah baru. Karena
     itu pancingan pertama menembus ke jaringan; sesudah ada salinan, penyegaran
     berjalan senyap seperti biasa. */
  const permintaan = saved ? request : new Request(request, { cache: 'reload' });
  const refresh = fetch(permintaan)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  if (saved) return saved;
  const online = await refresh;
  if (online) return online;
  throw new Error('offline');
}

self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url);
  if (event.request.method !== 'GET' || requestUrl.origin !== self.location.origin) return;
  if (requestUrl.pathname.startsWith('/api/')) return;
  // Serving the worker from cache would pin this file to its own old version.
  if (requestUrl.pathname === '/sw.js') return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      freshThenCache(event.request).catch(async () => {
        const cachedPage = await caches.match(event.request, { ignoreSearch: true });
        return cachedPage || caches.match('/offline.html');
      })
    );
    return;
  }

  // Scripts and styles change with every deploy, but a phone should not wait on
  // them; the background refresh plus the CACHE_NAME bump keeps them current.
  if (/\.(?:js|css)$/.test(requestUrl.pathname)) {
    event.respondWith(cacheThenRefresh(event.request).catch(() => new Response('', { status: 504 })));
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      });
    })
  );
});
