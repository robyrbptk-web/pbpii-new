/**
 * Modul Peta Persebaran Kader — SMART CADRE MAPPING
 * - Marker per kader dengan foto/avatar berwarna tier organisasi
 * - Clustering otomatis area padat
 * - Kartu profil interaktif (panel samping desktop / bottom sheet mobile)
 * - Pencarian + filter pintar: jenis riwayat, jenjang, kelembagaan, tahun, verifikasi
 * - Statistik geo real-time + daftar kader tanpa koordinat
 * - Heatmap opsional (densitas kader)
 * - Basemap keyless: Esri World Street/Topo/Imagery + fallback otomatis
 * - Editor lokasi kader: geocoding Nominatim, klik peta, geser pin, GPS browser
 * - Privasi tiered: PB=penuh, PW/PD=terbatas, PK=wilayah
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, angka, opsi, toast, bukaModal, tutupModal, debounce, konfirmasi } = KD;

  const TIER_LABEL = { PB: 'PB PII', PW: 'PW PII', PD: 'PD PII', PK: 'PK PII' };
  const JENJANG = {
    training: ['LBT', 'LIT', 'LAT'],
    talim: ["Ta'lim Awwal", "Ta'lim Wusthom", "Ta'lim Ali"],
    kursus: ['KP2M/KP3M', 'Pendidikan Instruktur Dasar', 'Latihan Brigade Tingkat Dasar', 'Isteecomah 1', 'Isteecomah 2', 'Isteecomah 3']
  };
  const ROLE_LABEL = {
    KADERISASI_PB: 'Kaderisasi PB',
    KADERISASI_PW: 'Kaderisasi PW',
    KADERISASI_PD: 'Kaderisasi PD',
    KADERISASI_PK: 'Kaderisasi PK'
  };
  const AKURASI_LABEL = { alamat: 'Alamat lengkap', kelurahan: 'Kelurahan', kecamatan: 'Kecamatan', kabupaten: 'Kabupaten/Kota', manual: 'Manual' };
  const PRIVASI_LABEL = {
    penuh: 'Privasi penuh',
    terbatas: 'Privasi terbatas',
    wilayah: 'Privasi wilayah'
  };
  const AKURASI_PILIHAN = [
    ['alamat', 'Alamat lengkap'],
    ['kelurahan', 'Kelurahan'],
    ['kecamatan', 'Kecamatan'],
    ['kabupaten', 'Kabupaten/Kota'],
    ['manual', 'Manual']
  ];

  const IKON_PETA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18 3 21V6l6-3 6 3 6-3v15l-6 3-6-3z"/><path d="M9 3v15M15 6v15"/></svg>';

  /* --------------------------------------------------------- basemap config */
  // Penyedia ubin raster tanpa kunci API. Endpoint OpenStreetMap publik sengaja
  // TIDAK dipakai untuk aplikasi ini karena kebijakan pemakaiannya melarang
  // aplikasi pihak ketiga membebani tile.openstreetmap.org (sering berakhir
  // HTTP 403 "Access blocked"). CARTO raster juga tidak dipakai karena ubinnya
  // sekarang ber-watermark "API KEY REQUIRED" meski merespons 200.
  // Esri World Basemaps boleh dipakai dengan atribusi dan tidak butuh kunci.
  // Untuk mengganti penyedia, cukup ubah daftar ini.
  const BASEMAP_LIST = [
    {
      id: 'jalan',
      label: 'Jalan (Esri)',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri — Source: Esri, HERE, Garmin, &copy; OpenStreetMap contributors'
    },
    {
      id: 'topo',
      label: 'Topografi (Esri)',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri — Source: Esri, HERE, Garmin, &copy; OpenStreetMap contributors'
    },
    {
      id: 'citra',
      label: 'Citra Satelit (Esri)',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, &copy; OpenStreetMap contributors'
    }
  ];
  const BASEMAP_UTAMA = 'jalan';

  function labelBasemap(id) {
    const p = BASEMAP_LIST.find((x) => x.id === id);
    return p ? p.label : '';
  }

  function buatLapisanBasemap(id) {
    const p = BASEMAP_LIST.find((x) => x.id === id) || BASEMAP_LIST[0];
    return L.tileLayer(p.url, {
      maxZoom: p.maxZoom,
      attribution: p.attribution,
      keepBuffer: 3,
      updateWhenIdle: false
    });
  }

  // Basemap sederhana untuk peta editor lokasi, lengkap dengan fallback.
  function pasangBasemapDasar(target) {
    let indeks = 0;
    let galat = 0;
    const buat = () => {
      const lapisan = buatLapisanBasemap(BASEMAP_LIST[indeks].id).addTo(target);
      lapisan.on('tileerror', () => {
        galat += 1;
        if (galat >= 4 && indeks < BASEMAP_LIST.length - 1) {
          target.removeLayer(lapisan);
          indeks += 1;
          galat = 0;
          buat();
        }
      });
      return lapisan;
    };
    return buat();
  }

  function warnaTier(role) {
    if (role === 'KADERISASI_PB') return '#c7352b';
    if (role === 'KADERISASI_PW') return '#91251d';
    if (role === 'KADERISASI_PD') return '#f2c14e';
    if (role === 'KADERISASI_PK') return '#805407';
    return '#176da8';
  }

  function labelTier(role) {
    return TIER_LABEL[role] || (role === 'kader' ? 'Kader' : (ROLE_LABEL[role] || role || 'Kader'));
  }

  function pesanGeolokasi(error) {
    if (!error) return 'Lokasi perangkat tidak dapat diambil.';
    if (error.code === 1) return 'Izin lokasi ditolak. Aktifkan akses lokasi pada pengaturan browser lalu coba lagi.';
    if (error.code === 2) return 'Lokasi perangkat tidak tersedia. Periksa GPS atau koneksi jaringan.';
    if (error.code === 3) return 'Pengambilan lokasi melebihi batas waktu. Coba lagi di area sinyal lebih baik.';
    return error.message || 'Gagal mengambil lokasi perangkat.';
  }

  function idKader(kader) {
    return kader && (kader.kader_id || kader.id || kader.kaderId) || '';
  }

  function namaKader(kader) {
    return kader && (kader.nama || kader.name) || 'Kader';
  }

  /* ---------------------------------------------------- cache busting foto */
  // Foto profil dapat berubah dari modul lain. Tambahkan parameter versi agar
  // browser tidak menampilkan foto lama dari cache setelah pembaruan.
  let fotoStamp = Date.now();
  function segarkanFoto() { fotoStamp = Date.now(); }
  function withCacheBust(url) {
    if (!url || typeof url !== 'string') return url;
    if (!/^https?:\/\//i.test(url)) return url;
    const pemisah = url.includes('?') ? '&' : '?';
    return `${url}${pemisah}v=${fotoStamp}`;
  }

  /* ------------------------------------------------------- nomor WhatsApp */
  function normalizeWA(nomor) {
    let angka = String(nomor == null ? '' : nomor).replace(/[^\d+]/g, '');
    if (!angka) return '';
    if (angka.startsWith('+')) angka = angka.slice(1);
    if (angka.startsWith('0')) angka = '62' + angka.slice(1);
    else if (angka.startsWith('8')) angka = '62' + angka;
    else if (!angka.startsWith('62')) angka = '62' + angka;
    if (!/^62\d{8,14}$/.test(angka)) return '';
    return angka;
  }

  function formatTanggal(nilai) {
    if (!nilai) return '';
    const teks = String(nilai).slice(0, 10);
    const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(teks);
    if (!cocok) return String(nilai);
    const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${Number(cocok[3])} ${bulan[Number(cocok[2]) - 1]} ${cocok[1]}`;
  }

  /* ------------------------------------------------------------- marker ikon */

  function iconKader(k) {
    const warna = warnaTier(k.role);
    const ukuran = 38;
    if (k.foto) {
      return L.divIcon({
        className: 'kd-marker-foto',
        html: `<div style="width:${ukuran}px;height:${ukuran}px;border-radius:50%;overflow:hidden;border:3px solid ${warna};box-shadow:0 3px 10px rgba(3,18,36,.35);background:#fff">
          <img src="${esc(withCacheBust(k.foto))}" alt="" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">
        </div>`,
        iconSize: [ukuran, ukuran],
        iconAnchor: [ukuran / 2, ukuran / 2]
      });
    }
    const inisial = KD.inisial(k.nama);
    return L.divIcon({
      className: 'kd-marker-avatar',
      html: `<div style="width:${ukuran}px;height:${ukuran}px;border-radius:50%;background:${warna};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;box-shadow:0 3px 10px rgba(3,18,36,.35);border:3px solid #fff">${esc(inisial)}</div>`,
      iconSize: [ukuran, ukuran],
      iconAnchor: [ukuran / 2, ukuran / 2]
    });
  }

  function iconCluster(jumlah) {
    const ukuran = Math.min(42 + Math.log10(jumlah) * 11, 64);
    return L.divIcon({
      className: 'kd-marker-cluster',
      html: `<div style="width:${ukuran}px;height:${ukuran}px;border-radius:50%;background:linear-gradient(135deg,#0b2743,#176da8);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${Math.max(11, ukuran * 0.34)}px;box-shadow:0 4px 12px rgba(3,18,36,.42);border:3px solid #fff">${angka(jumlah)}</div>`,
      iconSize: [ukuran, ukuran],
      iconAnchor: [ukuran / 2, ukuran / 2]
    });
  }

  function ikonPinLokasi() {
    return L.divIcon({
      className: 'kd-lokasi-marker',
      html: '<div class="pin"></div>',
      iconSize: [30, 30],
      iconAnchor: [15, 30]
    });
  }

  /* --------------------------------------------------------- kartu profil */

  function buatKartuProfil(k) {
    const riwayat = [];
    if (k.training) riwayat.push({ label: 'Training', nilai: k.training });
    if (k.talim) riwayat.push({ label: "Ta'lim", nilai: k.talim });
    if (k.kursus) riwayat.push({ label: 'Kursus', nilai: k.kursus });
    if (k.lembaga) riwayat.push({ label: 'Kelembagaan', nilai: k.lembaga });

    const privasiTeks = PRIVASI_LABEL[k.privasi?.tingkat] || '';
    const akurasiTeks = AKURASI_LABEL[k.akurasi] || k.akurasi || '—';
    const alamatTampil = k.alamat ? (k.privasi?.alamat ? k.alamat : 'Alamat disamarkan') : '—';
    const teleponTampil = k.telepon ? (k.privasi?.kontak ? k.telepon : 'Disamarkan') : '—';
    const emailTampil = k.email ? (k.privasi?.kontak ? k.email : 'Disamarkan') : '—';
    const warna = warnaTier(k.role);
    const wa = (k.privasi && k.privasi.kontak) ? normalizeWA(k.telepon) : '';
    const fotoSrc = k.foto ? withCacheBust(k.foto) : '';
    const avatar = k.foto
      ? `<img src="${esc(fotoSrc)}" alt="Foto ${esc(k.nama)}" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">`
      : `<span style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;color:${warna}">${KD.inisial(k.nama)}</span>`;
    const waPanel = wa
      ? `<span>No. WA: <b>+${esc(wa)}</b></span>
         <a class="kd-btn hijau" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer">Chat WhatsApp</a>`
      : `<span class="kd-wa-nihil">No. WA belum tersedia</span>
         <button class="kd-btn garis" type="button" disabled aria-disabled="true">Chat WhatsApp</button>`;

    return `
      <div class="kd-kartu-profil">
        <div class="kd-kartu-kopf" style="background:linear-gradient(135deg,${warna},${warna}dd)">
          <div style="display:flex;gap:12px;align-items:flex-start">
            <div class="kd-avatar-besar" data-wa-toggle role="button" tabindex="0" title="Lihat nomor WhatsApp" aria-label="Lihat nomor WhatsApp ${esc(k.nama)}" style="width:56px;height:56px;border-radius:50%;overflow:hidden;background:#fff;flex:0 0 56px;border:3px solid rgba(255,255,255,.3)">
              ${avatar}
            </div>
            <div style="flex:1;min-width:0">
              <h3 style="margin:0 0 2px;color:#fff;font-size:16px">${esc(k.nama)}</h3>
              <p style="margin:0;color:rgba(255,255,255,.9);font-size:12px">${esc(k.kader_id)}</p>
            </div>
          </div>
        </div>
        <div class="kd-kartu-wa" data-wa-panel hidden>${waPanel}</div>
        <div class="kd-kartu-badan" style="padding:12px;display:grid;gap:8px">
          <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:12px">
            <span class="kd-badge" style="background:${warna}22;color:${warna};border-color:${warna}44">${esc(labelTier(k.role))}</span>
            <span class="kd-badge ${k.diverifikasi ? 'hijau' : 'abu'}">${k.diverifikasi ? 'Lokasi diverifikasi' : 'Belum diverifikasi'}</span>
            <span class="kd-badge abu">Akurasi: ${esc(akurasiTeks)}</span>
          </div>
          <div style="font-size:13px;color:#3b4b5a;line-height:1.6">
            <div><b>Domisili:</b> ${esc(k.kelurahan || '')}${k.kecamatan ? ', ' + esc(k.kecamatan) : ''}${k.kabupaten ? ', ' + esc(k.kabupaten) : ''}${k.provinsi ? ', ' + esc(k.provinsi) : ''}</div>
            <div><b>Alamat:</b> ${esc(alamatTampil)}</div>
            <div><b>No. HP:</b> ${esc(teleponTampil)}</div>
            <div><b>Email:</b> ${esc(emailTampil)}</div>
            <div style="color:var(--kd-muted);font-size:11px"><i>${privasiTeks}</i></div>
          </div>
          ${riwayat.length ? `<div style="border-top:1px solid #e3eaf1;padding-top:8px">
            <div style="font-weight:700;color:#0b2743;margin-bottom:6px">Riwayat TTK & Kelembagaan</div>
            ${riwayat.map((r) => `<div style="font-size:12px;margin-bottom:3px"><b>${esc(r.label)}:</b> ${esc(r.nilai || '—')}</div>`).join('')}
          </div>` : ''}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:2px">
            <button class="kd-btn merah" type="button" data-lihat-profil="${esc(k.kader_id)}">Profil Lengkap</button>
            <button class="kd-btn garis" type="button" data-atur-lokasi="${esc(k.kader_id)}">Atur Lokasi</button>
            <button class="kd-btn garis" type="button" data-tutup-kartu style="grid-column:1/-1">Tutup</button>
          </div>
        </div>
      </div>`;
  }

  /* ------------------------------------------------------------- modal lokasi */

  function bukaLokasi(kader, opsiLokasi) {
    const pilihan = opsiLokasi || {};
    const id = idKader(kader);
    const nama = namaKader(kader);
    if (!id) { toast('ID kader tidak valid.', true); return; }

    Promise.all([
      api('lokasiDetail', { kader_id: id }).catch(() => ({ lokasi: null })),
      api('kaderDetail', { id }).catch(() => null)
    ]).then(([hasilLokasi, detail]) => {
      const lok = hasilLokasi && hasilLokasi.lokasi ? hasilLokasi.lokasi : null;
      const profil = (detail && detail.profil) || {};
      const alamatAwal = (lok && lok.alamat_lengkap) ||
        [profil.alamat, profil.kelurahan_nama, profil.kecamatan_nama, profil.kabupaten_nama, profil.provinsi_nama]
          .filter(Boolean).join(', ');
      const latAwal = lok && Number.isFinite(Number(lok.latitude)) ? Number(lok.latitude) : -2.5;
      const lngAwal = lok && Number.isFinite(Number(lok.longitude)) ? Number(lok.longitude) : 118;
      const akurasiAwal = (lok && lok.akurasi) || 'manual';
      const sudahAda = Boolean(lok);

      bukaModal({
        judul: 'Atur Lokasi Kader',
        sub: nama + (sudahAda ? ' · lokasi tersimpan' : ' · belum punya koordinat'),
        isi: `
          <div class="kd-lokasi-grid">
            <div class="kd-lokasi-form">
              <div class="kd-lokasi-info">
                <span id="kdLokasiKoordInfo">${sudahAda ? `${Number(lok.latitude).toFixed(6)}, ${Number(lok.longitude).toFixed(6)}` : 'Belum ada koordinat'}</span>
                <span class="kd-badge abu" id="kdLokasiSumber">${sudahAda ? esc(AKURASI_LABEL[lok.akurasi] || lok.akurasi || '') : 'Baru'}</span>
              </div>
              <div class="kd-field">
                <label>Alamat / wilayah untuk pencarian</label>
                <div style="display:flex;gap:6px">
                  <input id="kdLokasiAlamat" maxlength="500" value="${esc(alamatAwal)}" placeholder="Contoh: Kec. Cilandak, Jakarta Selatan">
                  <button class="kd-btn kecil" type="button" id="kdLokasiCari" style="flex:0 0 auto">Cari</button>
                </div>
                <p class="kd-hint">Atau tempel koordinat “-6.288, 106.8” lalu klik Cari.</p>
              </div>
              <div class="kd-lokasi-koord">
                <div class="kd-field"><label>Latitude</label><input id="kdLokasiLat" type="number" step="0.000001" inputmode="decimal" value="${Number(latAwal).toFixed(6)}"></div>
                <div class="kd-field"><label>Longitude</label><input id="kdLokasiLng" type="number" step="0.000001" inputmode="decimal" value="${Number(lngAwal).toFixed(6)}"></div>
              </div>
              <div class="kd-field">
                <label>Tingkat akurasi titik</label>
                <div class="kd-lokasi-akurasi">
                  ${AKURASI_PILIHAN.map(([nilai, label]) => `<label><input type="radio" name="kdLokasiAkurasi" value="${nilai}"${nilai === akurasiAwal ? ' checked' : ''}> ${esc(label)}</label>`).join('')}
                </div>
              </div>
              <div class="kd-field">
                <label>Alamat lengkap / catatan lokasi</label>
                <input id="kdLokasiCatatan" maxlength="500" value="${esc((lok && lok.alamat_lengkap) || '')}" placeholder="Opsional, mis. Jl. Contoh No. 1, RT 02">
              </div>
              <p class="kd-lokasi-status" id="kdLokasiStatus"></p>
              <p class="kd-hint" style="margin:0">Klik peta atau geser pin untuk menyesuaikan. Koordinat harus berada di wilayah Indonesia.</p>
            </div>
            <div class="kd-lokasi-peta-wrap">
              <div id="kdLokasiPeta"></div>
              <div class="kd-lokasi-peta-hint">Klik peta untuk menaruh pin · geser pin untuk koreksi</div>
            </div>
          </div>`,
        kaki: `
          ${sudahAda ? '<button class="kd-btn bahaya" type="button" data-hapus-lokasi>Hapus</button>' : ''}
          <button class="kd-btn garis" type="button" data-gps>Lokasi Saya</button>
          <button class="kd-btn garis" type="button" data-batal>Batal</button>
          <button class="kd-btn merah" type="button" data-simpan>Simpan Lokasi</button>`
      });

      const isi = KD.el('kdModalIsi');
      const status = isi.querySelector('#kdLokasiStatus');
      const inpAlamat = isi.querySelector('#kdLokasiAlamat');
      const inpLat = isi.querySelector('#kdLokasiLat');
      const inpLng = isi.querySelector('#kdLokasiLng');
      const inpCatatan = isi.querySelector('#kdLokasiCatatan');
      const infoKoord = isi.querySelector('#kdLokasiKoordInfo');
      let petaLokasi = null;
      let pin = null;
      let sumber = (lok && lok.sumber) || 'manual';
      let terakhirGeocode = false;

      const setStatus = (teks, jenis) => {
        status.textContent = teks || '';
        status.className = 'kd-lokasi-status' + (jenis ? ' ' + jenis : '');
      };

      const akurasiTerpilih = () => {
        const r = isi.querySelector('input[name="kdLokasiAkurasi"]:checked');
        return r ? r.value : 'manual';
      };

      if (!window.L) {
        isi.querySelector('#kdLokasiPeta').innerHTML = '<div class="kd-kosong" style="padding:24px">Pustaka peta gagal dimuat. Muat ulang halaman lalu coba lagi.</div>';
        return;
      }

      petaLokasi = L.map('kdLokasiPeta', {
        zoomControl: true, attributionControl: true, minZoom: 4, maxZoom: 18
      }).setView([latAwal, lngAwal], sudahAda ? 14 : 5);
      petaLokasi.attributionControl.setPrefix('');
      pasangBasemapDasar(petaLokasi);

      const perbaruiInfo = () => {
        const lat = Number(inpLat.value);
        const lng = Number(inpLng.value);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          infoKoord.textContent = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        }
      };

      const pasangPin = (lat, lng, geserPeta) => {
        const la = Number(lat);
        const ln = Number(lng);
        if (!Number.isFinite(la) || !Number.isFinite(ln)) return;
        inpLat.value = la.toFixed(6);
        inpLng.value = ln.toFixed(6);
        if (!pin) {
          pin = L.marker([la, ln], { icon: ikonPinLokasi(), draggable: true, autoPan: true }).addTo(petaLokasi);
          pin.on('dragend', () => {
            const p = pin.getLatLng();
            inpLat.value = p.lat.toFixed(6);
            inpLng.value = p.lng.toFixed(6);
            perbaruiInfo();
          });
        } else {
          pin.setLatLng([la, ln]);
        }
        if (geserPeta !== false) petaLokasi.setView([la, ln], Math.max(petaLokasi.getZoom(), 13));
        perbaruiInfo();
      };

      if (sudahAda) pasangPin(latAwal, lngAwal, false);

      petaLokasi.on('click', (e) => {
        terakhirGeocode = false;
        sumber = 'manual';
        pasangPin(e.latlng.lat, e.latlng.lng, false);
        setStatus('Pin dipindahkan. Tekan Simpan Lokasi untuk menyimpan.', '');
      });

      petaLokasi.on('dragend moveend', () => {
        // Pastikan ukuran peta benar setelah modal/animasi.
      });

      [inpLat, inpLng].forEach((inp) => {
        inp.addEventListener('change', () => {
          const la = Number(inpLat.value);
          const ln = Number(inpLng.value);
          if (Number.isFinite(la) && Number.isFinite(ln)) pasangPin(la, ln, true);
        });
      });

      const cari = async () => {
        const teksAlamat = inpAlamat.value.trim();
        if (!teksAlamat) { setStatus('Isi alamat atau koordinat terlebih dahulu.', 'galat'); return; }
        const koord = teksAlamat.match(/^\s*(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)\s*$/);
        if (koord) {
          const la = Number(koord[1].replace(',', '.'));
          const ln = Number(koord[2].replace(',', '.'));
          if (la >= -11 && la <= 6 && ln >= 95 && ln <= 141) {
            terakhirGeocode = false;
            sumber = 'manual';
            pasangPin(la, ln, true);
            setStatus('Koordinat ditempel dan dipasang di peta.', 'ok');
          } else {
            setStatus('Koordinat di luar wilayah Indonesia.', 'galat');
          }
          return;
        }
        const tombol = isi.querySelector('#kdLokasiCari');
        tombol.disabled = true;
        tombol.textContent = 'Mencari…';
        setStatus('Mencari alamat…');
        try {
          const h = await api('lokasiGeocode', { alamat: teksAlamat });
          if (h && Number.isFinite(Number(h.latitude)) && Number.isFinite(Number(h.longitude))) {
            terakhirGeocode = true;
            sumber = 'geocoding';
            pasangPin(h.latitude, h.longitude, true);
            setStatus(h.dariCache ? 'Lokasi ditemukan (cache). Geser pin bila perlu.' : 'Lokasi ditemukan. Geser pin bila perlu.', 'ok');
          } else {
            setStatus('Alamat tidak ditemukan. Coba lebih spesifik atau klik peta manual.', 'galat');
          }
        } catch (error) {
          setStatus(error.message || 'Geocoding gagal. Periksa alamat atau coba lagi.', 'galat');
        } finally {
          tombol.disabled = false;
          tombol.textContent = 'Cari';
        }
      };
      isi.querySelector('#kdLokasiCari').onclick = cari;
      inpAlamat.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); cari(); }
      });

      const gps = KD.el('kdModalKaki').querySelector('[data-gps]');
      if (gps) gps.onclick = () => {
        if (!navigator.geolocation) { setStatus('Browser tidak mendukung geolokasi.', 'galat'); return; }
        gps.disabled = true;
        setStatus('Mengambil lokasi dari perangkat…');
        navigator.geolocation.getCurrentPosition((pos) => {
          terakhirGeocode = false;
          sumber = 'manual';
          pasangPin(pos.coords.latitude, pos.coords.longitude, true);
          setStatus(`Lokasi perangkat terpasang (±${Math.round(pos.coords.accuracy || 0)} m).`, 'ok');
          gps.disabled = false;
        }, (err) => {
          setStatus(pesanGeolokasi(err), 'galat');
          gps.disabled = false;
        }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
      };

      KD.el('kdModalKaki').querySelector('[data-batal]').onclick = tutupModal;

      KD.el('kdModalKaki').querySelector('[data-simpan]').onclick = async () => {
        const la = Number(inpLat.value);
        const ln = Number(inpLng.value);
        if (!Number.isFinite(la) || !Number.isFinite(ln)) { setStatus('Latitude dan longitude wajib diisi.', 'galat'); return; }
        if (la < -11 || la > 6 || ln < 95 || ln > 141) { setStatus('Koordinat di luar wilayah Indonesia.', 'galat'); return; }
        const tombol = KD.el('kdModalKaki').querySelector('[data-simpan]');
        tombol.disabled = true;
        tombol.textContent = 'Menyimpan…';
        try {
          await api('lokasiSimpan', {
            kader_id: id,
            latitude: la,
            longitude: ln,
            akurasi: akurasiTerpilih(),
            sumber: terakhirGeocode ? 'geocoding' : (sumber === 'import' ? 'import' : 'manual'),
            alamat_lengkap: inpCatatan.value.trim() || inpAlamat.value.trim()
          });
          toast('Lokasi kader disimpan.');
          tutupModal();
          if (typeof pilihan.setelah === 'function') pilihan.setelah();
        } catch (error) {
          setStatus(error.message || 'Gagal menyimpan lokasi.', 'galat');
          tombol.disabled = false;
          tombol.textContent = 'Simpan Lokasi';
        }
      };

      const hapus = KD.el('kdModalKaki').querySelector('[data-hapus-lokasi]');
      if (hapus) hapus.onclick = async () => {
        const ya = await konfirmasi({
          judul: 'Hapus lokasi kader?',
          teks: 'Titik koordinat akan dihapus. Riwayat perubahan lokasi tetap tersimpan untuk audit.',
          label: 'Hapus Lokasi', bahaya: true
        });
        if (!ya) { return; }
        try {
          await api('lokasiHapus', { kader_id: id });
          toast('Lokasi kader dihapus.');
          tutupModal();
          if (typeof pilihan.setelah === 'function') pilihan.setelah();
        } catch (error) { toast(error.message, true); }
      };

      setTimeout(() => { if (petaLokasi) petaLokasi.invalidateSize(); }, 140);
    }).catch((error) => {
      toast(error.message || 'Tidak dapat membuka editor lokasi.', true);
    });
  }

  /* ------------------------------------------------- daftar belum punya lokasi */

  async function bukaDaftarTanpaLokasi(setelah) {
    bukaModal({
      judul: 'Kader Belum Punya Koordinat',
      sub: 'Memuat data…',
      isi: KD.memuatKotak('Mengambil daftar kader…')
    });
    let data;
    try {
      data = await api('petaKaderTanpaLokasi', { q: '' });
    } catch (error) {
      KD.el('kdModalIsi').innerHTML = KD.pesanKotak('Tidak dapat dimuat', error.message);
      return;
    }
    const baris = (data && data.baris) || [];
    KD.el('kdModalSub').textContent = `${angka((data && data.total) || baris.length)} kader aktif belum memiliki koordinat`;
    KD.el('kdModalKaki').innerHTML = '<button class="kd-btn garis" type="button" data-tutup>Tutup</button>';
    KD.el('kdModalKaki').style.display = '';
    KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;

    if (!baris.length) {
      KD.el('kdModalIsi').innerHTML = KD.kosongKotak('Semua kader sudah terpetakan', 'Tidak ada kader aktif yang belum punya koordinat.');
      return;
    }

    KD.el('kdModalIsi').innerHTML = `
      <p style="margin:0 0 10px;font-size:12.5px;color:#3b4b5a;line-height:1.6">
        Pilih kader lalu tentukan titik lokasinya. Anda dapat mencari alamat otomatis, menempel koordinat,
        klik langsung di peta, atau memakai lokasi perangkat. Titik akan muncul di peta setelah disimpan.
      </p>
      <div class="kd-tanpa-lokasi-list">
        ${baris.map((k) => `
          <div class="baris">
            <div class="isi">
              <b>${esc(k.nama)}</b>
              <span>${esc([k.kecamatan, k.kabupaten, k.provinsi].filter(Boolean).join(', ') || 'Wilayah belum diisi')}</span>
            </div>
            <button class="kd-btn kecil merah" type="button" data-atur="${esc(k.kader_id)}">Atur</button>
          </div>`).join('')}
      </div>`;
    KD.el('kdModalIsi').querySelectorAll('[data-atur]').forEach((b) => {
      b.onclick = () => {
        const k = baris.find((x) => x.kader_id === b.dataset.atur);
        bukaLokasi(k, {
          setelah: () => {
            if (typeof setelah === 'function') setelah();
            bukaDaftarTanpaLokasi(setelah);
          }
        });
      };
    });
  }

  /* -------------------------------------------- impor koordinat massal CSV */

  function uraiCsvKoordinat(teks) {
    const baris = String(teks || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const sah = [];
    const salah = [];
    const terlihat = new Set();
    const pisah = (line) => {
      if (line.includes(';')) return line.split(';');
      if (line.includes('\t')) return line.split('\t');
      return line.split(',');
    };
    baris.forEach((line, urut) => {
      const sel = pisah(line).map((s) => s.trim().replace(/^"(.*)"$/, '$1').trim());
      if (!sel.length) return;
      const id = sel[0] || '';
      const lat = Number(String(sel[1] || '').replace(',', '.'));
      const lng = Number(String(sel[2] || '').replace(',', '.'));
      const akurasi = ['alamat', 'kelurahan', 'kecamatan', 'kabupaten', 'manual'].includes((sel[3] || '').toLowerCase())
        ? (sel[3] || '').toLowerCase() : 'manual';
      // Lewati baris judul (header) bila kolom kedua bukan angka.
      if (urut === 0 && (String(sel[1] || '').toLowerCase().includes('lat') || !Number.isFinite(lat))) return;
      if (!/^[A-Za-z0-9_-]{1,90}$/.test(id)) { salah.push(`Baris ${urut + 1}: ID kader tidak valid`); return; }
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) { salah.push(`Baris ${urut + 1}: koordinat bukan angka`); return; }
      if (lat < -11 || lat > 6 || lng < 95 || lng > 141) { salah.push(`Baris ${urut + 1}: koordinat di luar Indonesia`); return; }
      if (terlihat.has(id)) {
        const posisi = sah.findIndex((x) => x.id === id);
        if (posisi >= 0) sah[posisi] = { id, lat, lng, akurasi };
        return;
      }
      terlihat.add(id);
      sah.push({ id, lat, lng, akurasi });
    });
    return { sah: sah.slice(0, 300), salah };
  }

  function bukaImporKoordinat(setelah) {
    bukaModal({
      judul: 'Impor Koordinat Massal',
      sub: 'Tempel CSV atau unggah berkas — maksimal 300 baris per proses',
      isi: `
        <div class="kd-field">
          <label>Berkas CSV</label>
          <input type="file" id="kdImporBerkas" accept=".csv,text/csv,text/plain">
        </div>
        <div class="kd-field">
          <label>Data CSV</label>
          <textarea id="kdImporTeks" rows="8" spellcheck="false" placeholder="kader_id,latitude,longitude,akurasi&#10;ADM-0001,-6.288,106.800,alamat&#10;ADM-0002,-7.250,112.750,kabupaten"></textarea>
          <p class="kd-hint">Kolom: <b>ID kader, latitude, longitude</b>, opsional akurasi (alamat/kelurahan/kecamatan/kabupaten/manual). Baris judul otomatis dilewati.</p>
        </div>
        <p class="kd-lokasi-status" id="kdImporStatus"></p>
      `,
      kaki: `
        <button class="kd-btn garis" type="button" data-batal>Batal</button>
        <button class="kd-btn merah" type="button" data-mulai>Mulai Impor</button>
      `,
      sempit: false
    });

    const isi = KD.el('kdModalIsi');
    const kaki = KD.el('kdModalKaki');
    const status = isi.querySelector('#kdImporStatus');
    const ta = isi.querySelector('#kdImporTeks');
    const berkas = isi.querySelector('#kdImporBerkas');
    const tombol = kaki.querySelector('[data-mulai]');
    const setStatus = (teks, jenis) => {
      status.textContent = teks || '';
      status.className = 'kd-lokasi-status' + (jenis ? ' ' + jenis : '');
    };

    berkas.onchange = () => {
      const file = berkas.files && berkas.files[0];
      if (!file) return;
      if (file.size > 512 * 1024) { setStatus('Berkas terlalu besar (maks 512 KB).', 'galat'); return; }
      const reader = new FileReader();
      reader.onload = () => { ta.value = String(reader.result || '').slice(0, 200000); setStatus('Berkas dimuat. Periksa lalu mulai impor.'); };
      reader.onerror = () => setStatus('Gagal membaca berkas.', 'galat');
      reader.readAsText(file);
    };

    kaki.querySelector('[data-batal]').onclick = tutupModal;

    tombol.onclick = async () => {
      const { sah, salah } = uraiCsvKoordinat(ta.value);
      if (!sah.length) {
        setStatus(salah.length ? salah[0] : 'Tidak ada baris koordinat yang valid.', 'galat');
        return;
      }
      if (!window.confirm(`Impor ${sah.length} koordinat sekarang? Lokasi lama pada kader yang sama akan diperbarui.`)) return;
      tombol.disabled = true;
      tombol.textContent = 'Mengimpor…';
      let selesai = 0;
      const gagal = salah.slice();
      const antre = sah.slice();
      const kerja = async () => {
        while (antre.length) {
          const row = antre.shift();
          try {
            await api('lokasiSimpan', {
              kader_id: row.id,
              latitude: row.lat,
              longitude: row.lng,
              akurasi: row.akurasi,
              sumber: 'import',
              alamat_lengkap: ''
            });
          } catch (error) {
            gagal.push(`${row.id}: ${error.message || 'gagal disimpan'}`);
          }
          selesai += 1;
          setStatus(`Memproses ${selesai}/${sah.length} baris…`, '');
        }
      };
      await Promise.all([kerja(), kerja(), kerja()]);
      const berhasil = sah.length - gagal.length;
      setStatus(`Selesai: ${berhasil} koordinat tersimpan, ${gagal.length} gagal.`, gagal.length ? 'galat' : 'ok');
      tombol.disabled = false;
      tombol.textContent = 'Impor Lagi';
      if (berhasil > 0 && typeof setelah === 'function') setelah();
      if (gagal.length) {
        setStatus(`Selesai: ${berhasil} tersimpan, ${gagal.length} gagal. ${gagal.slice(0, 3).join(' · ')}`, 'galat');
      }
    };
  }

  /* ------------------------------------------------------------- modul peta */

  function modulPeta() {
    let wadah = null;
    let peta = null;
    let clusterLayer = null;
    let heatLayer = null;
    let lapisanSaya = null;
    let dataKader = [];
    let dataTanpaLokasi = [];
    let filterAktif = { provinsi: '', kabupaten: '', q: '', jenis: '', jenjang: '', lembaga: '', tahun: '', verifikasi: false, heatmap: false, hanyaBersedia: true };
    let privasiTier = 'wilayah';
    let statistikExtra = null;
    let basemapAktif = null;
    let basemapId = BASEMAP_UTAMA;
    let kontrolBasemap = null;
    let heatLegend = null;
    let versiMuatKader = 0;
    let versiMuatTanpa = 0;
    let mode = 'kader';
    let dataProgram = [];
    let calloutMarker = null;
    let calloutTampil = false;

    function adaFilter() {
      return Boolean(filterAktif.q || filterAktif.provinsi || filterAktif.kabupaten || filterAktif.jenis || filterAktif.jenjang || filterAktif.lembaga || filterAktif.tahun || filterAktif.verifikasi);
    }

    function updateBadge() {
      const badge = wadah && wadah.querySelector('#kdPetaBadge');
      if (!badge) return;
      if (mode === 'kaderisasi') {
        const tampil = programTerfilter().length;
        badge.innerHTML = `<i></i> ${angka(tampil)} dari ${angka(dataProgram.length)} program`;
        return;
      }
      badge.innerHTML = `<i></i> ${angka(dataKader.length)} kader · ${esc(PRIVASI_LABEL[privasiTier] || '')}`;
    }

    function updateKosong() {
      const kosong = wadah && wadah.querySelector('#kdPetaKosong');
      if (!kosong) return;
      const jumlah = mode === 'kaderisasi' ? programTerfilter().length : dataKader.length;
      const tampil = jumlah === 0;
      kosong.hidden = !tampil;
      if (!tampil) return;
      const judul = kosong.querySelector('#kdKosongJudul');
      const teks = kosong.querySelector('#kdKosongTeks');
      const atur = kosong.querySelector('#kdKosongAtur');
      const reset = kosong.querySelector('#kdKosongReset');
      if (mode === 'kaderisasi') {
        judul.textContent = dataProgram.length ? 'Tidak ada program yang cocok' : 'Belum ada program kaderisasi';
        teks.textContent = dataProgram.length
          ? 'Longgarkan pencarian atau pilih program lain untuk melihat lokasinya di peta.'
          : 'Program kaderisasi yang memiliki koordinat lokasi akan muncul sebagai marker di peta ini.';
        if (atur) atur.hidden = true;
        if (reset) reset.hidden = !adaFilter() && !wadah.querySelector('#kdPetaProgram')?.value;
        return;
      }
      const totalAktif = Number(statistikExtra && statistikExtra.totalKader) || 0;
      const tanpa = Number(statistikExtra && statistikExtra.tanpaKoordinat) || dataTanpaLokasi.length;
      if (adaFilter()) {
        judul.textContent = 'Tidak ada kader yang cocok';
        teks.textContent = 'Coba longgarkan filter atau reset untuk melihat seluruh kader yang sudah punya koordinat.';
        if (atur) atur.hidden = true;
        if (reset) reset.hidden = false;
      } else if (totalAktif > 0 && tanpa > 0) {
        judul.textContent = 'Belum ada titik di peta';
        teks.textContent = `${angka(tanpa)} dari ${angka(totalAktif)} kader aktif belum memiliki koordinat. Tambahkan lokasi agar marker, cluster, dan heatmap muncul.`;
        if (atur) atur.hidden = false;
        if (reset) reset.hidden = true;
      } else {
        judul.textContent = 'Peta siap digunakan';
        teks.textContent = 'Belum ada kader dengan koordinat. Tambahkan lokasi kader untuk mulai memetakan persebaran.';
        if (atur) atur.hidden = false;
        if (reset) reset.hidden = true;
      }
    }

    async function muatKader() {
      const versi = ++versiMuatKader;
      segarkanFoto();
      const tombol = wadah.querySelector('#kdMuatPeta');
      if (tombol) { tombol.disabled = true; tombol.textContent = 'Memuat…'; }
      try {
        const badan = { ...filterAktif };
        // Ambil marker dan statistik secara paralel agar peta tampil lebih cepat.
        const [hasilList, hasilStat] = await Promise.allSettled([
          api('petaKaderList', badan),
          api('petaKaderStatistik', badan)
        ]);
        if (versi !== versiMuatKader) return;
        if (hasilList.status === 'rejected') throw hasilList.reason;
        const hasil = hasilList.value;
        dataKader = hasil.baris || [];
        privasiTier = hasil.privasi || 'wilayah';
        statistikExtra = hasilStat.status === 'fulfilled' ? hasilStat.value : null;
        gambarMarker();
        updateStatistik();
        updateBadge();
        updateKosong();
      } catch (error) {
        if (versi !== versiMuatKader) return;
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        toast(error.message, true);
      } finally {
        if (versi === versiMuatKader && tombol) { tombol.disabled = false; tombol.textContent = 'Terapkan Filter'; }
      }
    }

    async function muatTanpaLokasi() {
      const versi = ++versiMuatTanpa;
      try {
        const hasil = await api('petaKaderTanpaLokasi', { ...filterAktif });
        if (versi !== versiMuatTanpa) return;
        dataTanpaLokasi = hasil.baris || [];
        statistikExtra = statistikExtra || null;
        updateStatistik();
        updateKosong();
      } catch (error) {
        // Statistik tanpa koordinat bersifat pelengkap.
      }
    }

    /** Muat daftar program kaderisasi (aktivitas berkategori kaderisasi). */
    async function muatProgram() {
      try {
        const hasil = await api('programList');
        dataProgram = Array.isArray(hasil) ? hasil : (hasil && hasil.baris) || [];
        // Sebagian data lama memakai nama kolom mentah.
        dataProgram = dataProgram.map((p) => ({
          ...p,
          judul: p.judul || p.title || '(Program tanpa judul)',
          lokasi: p.lokasi || p.location || '',
          latitude: p.latitude != null ? p.latitude : p.geolintar,
          longitude: p.longitude != null ? p.longitude : p.geolongitur,
          tanggal: p.tanggal || p.date || '',
          tanggalSelesai: p.tanggalSelesai || p.tanggal_selesai || p.endDate || '',
          peserta: Number(p.peserta != null ? p.peserta : p.participants) || 0,
          kuota: Number(p.kuota != null ? p.kuota : p.quota) || 0
        }));
        if (mode === 'kaderisasi') { isiProgram(); gambarMarker(); }
      } catch (error) {
        dataProgram = [];
        if (error && error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        toast(error.message || 'Program kaderisasi tidak dapat dimuat.', true);
      }
    }

    let petaStatusTimer = null;

    function statusPeta(teks, jenis) {
      const kotak = wadah && wadah.querySelector('#kdPetaStatus');
      if (!kotak) return;
      if (petaStatusTimer) { clearTimeout(petaStatusTimer); petaStatusTimer = null; }
      if (!teks) { kotak.hidden = true; kotak.innerHTML = ''; return; }
      kotak.hidden = false;
      kotak.className = 'kd-peta-status' + (jenis ? ' ' + jenis : '');
      kotak.innerHTML = jenis === 'galat'
        ? `<span>${esc(teks)}</span><button type="button" class="kd-btn kecil" id="kdPetaCobaLagi">Coba lagi</button>`
        : `<span>${esc(teks)}</span>`;
      const tombol = kotak.querySelector('#kdPetaCobaLagi');
      if (tombol) tombol.onclick = () => pasangBasemap();
      if (jenis !== 'galat') {
        petaStatusTimer = setTimeout(() => { if (kotak) { kotak.hidden = true; kotak.innerHTML = ''; } }, 4200);
      }
    }

    // Basemap utama + fallback berantai. Setiap penyedia memakai ubin raster
    // tanpa kunci API; hanya Esri yang dipakai (lihat BASEMAP_LIST).
    function pasangBasemap() {
      const lapisan = {};
      BASEMAP_LIST.forEach((p) => { lapisan[p.label] = buatLapisanBasemap(p.id); });
      const urutan = BASEMAP_LIST.map((p) => p.id);
      let indeks = Math.max(0, urutan.indexOf(BASEMAP_UTAMA));
      let aktif = lapisan[BASEMAP_LIST[indeks].label];
      let galat = 0;
      let sibuk = false;

      // Hapus basemap lama bila ada (untuk tombol "Coba lagi").
      if (typeof basemapAktif !== 'undefined' && basemapAktif) {
        try { peta.removeLayer(basemapAktif); } catch (e) { /* diabaikan */ }
      }
      aktif.addTo(peta);
      basemapAktif = aktif;

      const pilih = (id) => {
        const i = urutan.indexOf(id);
        if (i < 0) return;
        indeks = i;
        galat = 0;
        if (basemapAktif && basemapAktif !== lapisan[BASEMAP_LIST[i].label]) {
          try { peta.removeLayer(basemapAktif); } catch (e) { /* diabaikan */ }
        }
        aktif = lapisan[BASEMAP_LIST[i].label];
        basemapAktif = aktif;
        if (!peta.hasLayer(aktif)) aktif.addTo(peta);
        statusPeta(`Basemap: ${labelBasemap(id)}`, '');
      };

      const gantiKarenaGalat = () => {
        if (sibuk) return;
        sibuk = true;
        let berikut = indeks + 1;
        if (berikut >= urutan.length) {
          statusPeta('Basemap tidak dapat dimuat. Periksa koneksi internet Anda lalu coba lagi.', 'galat');
          sibuk = false;
          return;
        }
        const idBaru = urutan[berikut];
        pilih(idBaru);
        statusPeta(`Penyedia peta sebelumnya gagal. Beralih ke ${labelBasemap(idBaru)}.`, '');
        setTimeout(() => { sibuk = false; }, 800);
      };

      const pantau = (lyr) => {
        lyr.on('tileerror', () => {
          if (lyr !== basemapAktif) return;
          galat += 1;
          if (galat >= 5) gantiKarenaGalat();
        });
        lyr.on('load', () => { galat = 0; });
      };
      Object.values(lapisan).forEach(pantau);

      if (typeof kontrolBasemap !== 'undefined' && kontrolBasemap) {
        try { peta.removeControl(kontrolBasemap); } catch (e) { /* diabaikan */ }
      }
      kontrolBasemap = L.control.layers(lapisan, null, { position: 'bottomright', collapsed: true }).addTo(peta);
      peta.off('baselayerchange');
      peta.on('baselayerchange', (e) => {
        const p = BASEMAP_LIST.find((x) => x.label === e.name);
        if (p) pilih(p.id);
      });
      basemapId = urutan[indeks];
      statusPeta(`Basemap: ${labelBasemap(basemapId)}`, '');
    }

    function gambarMarker() {
      if (!window.L || !peta) return;
      tutupCallout();
      if (clusterLayer) { peta.removeLayer(clusterLayer); clusterLayer = null; }
      if (heatLayer) { peta.removeLayer(heatLayer); heatLayer = null; }
      if (mode === 'kaderisasi') { gambarMarkerProgram(); return; }

      const mLayer = L.markerClusterGroup({
        maxClusterRadius: 52,
        iconCreateFunction: (cluster) => iconCluster(cluster.getChildCount()),
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: true,
        singleMarkerMode: false,
        chunkedLoading: true
      });

      dataKader.forEach((k) => {
        const marker = L.marker([k.latitude, k.longitude], { icon: iconKader(k), title: k.nama });
        marker.bindTooltip(`${esc(k.nama)} · ${esc(k.kabupaten || k.provinsi || '')}`, { sticky: true, direction: 'top', offset: [0, -18] });
        marker.on('click', () => bukaCallout(k, marker, 'kader'));
        mLayer.addLayer(marker);
      });

      clusterLayer = mLayer;
      peta.addLayer(clusterLayer);

      if (filterAktif.heatmap && typeof L.heatLayer === 'function' && dataKader.length) {
        const points = dataKader.map((k) => [k.latitude, k.longitude, 0.6]);
        heatLayer = L.heatLayer(points, { radius: 26, blur: 16, maxZoom: 14, gradient: { 0.35: '#efe6c8', 0.6: '#e3b23c', 1: '#c7352b' } });
        peta.addLayer(heatLayer);
        if (!heatLegend) {
          heatLegend = L.control({ position: 'bottomleft' });
          heatLegend.onAdd = () => {
            const div = L.DomUtil.create('div', 'kd-heatmap-legend');
            div.innerHTML = '<span>Rendah</span><i></i><span>Tinggi</span>';
            return div;
          };
          heatLegend.addTo(peta);
        }
      } else if (heatLegend) {
        try { peta.removeControl(heatLegend); } catch (e) { /* diabaikan */ }
        heatLegend = null;
      }

      if (dataKader.length) {
        try { peta.fitBounds(clusterLayer.getBounds(), { padding: [28, 28], maxZoom: 11 }); } catch (e) { /* diabaikan */ }
      } else {
        peta.setView([-2.5, 118], 5);
      }
      updateStatistik();
      updateKosong();
    }

    /* ------------------------------------------------- program kaderisasi */
    function programTerfilter() {
      const q = String(filterAktif.q || '').toLowerCase().trim();
      const pid = wadah.querySelector('#kdPetaProgram')?.value || '';
      return dataProgram.filter((p) => {
        if (pid && p.id !== pid) return false;
        const lat = Number(p.latitude);
        const lng = Number(p.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
        if (q) {
          const hay = `${p.judul || ''} ${p.lokasi || ''} ${p.jenjang || ''} ${p.status || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    function buatIkonProgram(p) {
      const status = String(p.status || '').toLowerCase();
      const warna = status === 'published' ? '#176da8' : status === 'draft' ? '#8a5a00' : '#91251d';
      return L.divIcon({
        className: 'kd-marker-program',
        html: `<div style="width:34px;height:34px;border-radius:11px;background:${warna};color:#fff;display:grid;place-items:center;border:3px solid #fff;box-shadow:0 4px 12px rgba(3,18,36,.4)">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
        </div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17]
      });
    }

    function gambarMarkerProgram() {
      const filtered = programTerfilter();
      const grup = L.layerGroup();
      filtered.forEach((p) => {
        const marker = L.marker([Number(p.latitude), Number(p.longitude)], { icon: buatIkonProgram(p), title: p.judul });
        marker.bindTooltip(`${esc(p.judul)} · ${esc(p.lokasi || '')}`, { sticky: true, direction: 'top', offset: [0, -16] });
        marker.on('click', () => bukaCallout(p, marker, 'program'));
        grup.addLayer(marker);
      });
      clusterLayer = grup;
      peta.addLayer(grup);
      updateBadge();
      updateKosong();
      updateStatistik();
      if (filtered.length) {
        try { peta.fitBounds(grup.getBounds(), { padding: [36, 36], maxZoom: 12 }); } catch (e) { /* diabaikan */ }
      } else {
        peta.setView([-2.5, 118], 5);
      }
    }

    function buatKartuProgram(p) {
      const status = String(p.status || 'draft').toLowerCase();
      const labelStatus = status === 'published' ? 'Terbit' : status === 'draft' ? 'Draf' : status;
      const warnaStatus = status === 'published' ? '#14763f' : status === 'draft' ? '#8a5a00' : '#91251d';
      const jadwal = [formatTanggal(p.tanggal), formatTanggal(p.tanggalSelesai)].filter(Boolean).join(' – ') || 'Belum dijadwalkan';
      const formArr = Array.isArray(p.form) ? p.form : [];
      const formBuka = formArr.find((f) => {
        const s = String(f.status || '').toLowerCase();
        return s === 'open' || s === '';
      });
      const peserta = Number.isFinite(Number(p.peserta)) ? Number(p.peserta) : 0;
      const kuota = Number.isFinite(Number(p.kuota)) ? Number(p.kuota) : 0;
      const daftar = formBuka
        ? `<a class="kd-btn hijau" href="/formulir.html?id=${encodeURIComponent(formBuka.id)}" target="_blank" rel="noopener noreferrer">Daftar</a>`
        : `<button class="kd-btn garis" type="button" disabled aria-disabled="true">${formArr.length ? 'Pendaftaran ditutup' : 'Pendaftaran belum dibuka'}</button>`;
      return `
        <div class="kd-kartu-profil">
          <div class="kd-kartu-kopf" style="background:linear-gradient(135deg,#0b2743,#176da8)">
            <div style="display:flex;gap:10px;align-items:flex-start">
              <div class="kd-avatar-besar" style="width:48px;height:48px;border-radius:13px;background:rgba(255,255,255,.16);display:grid;place-items:center;color:#fff;flex:0 0 48px">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
              </div>
              <div style="flex:1;min-width:0">
                <h3 style="margin:0 0 2px;color:#fff;font-size:15px;line-height:1.3">${esc(p.judul)}</h3>
                <p style="margin:0;color:rgba(255,255,255,.9);font-size:11.5px">${esc(p.jenjang || 'Program Kaderisasi')}</p>
              </div>
            </div>
          </div>
          <div class="kd-kartu-badan" style="padding:11px 12px;display:grid;gap:7px">
            <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:11.5px">
              <span class="kd-badge" style="background:${warnaStatus}1a;color:${warnaStatus};border-color:${warnaStatus}33">${esc(labelStatus)}</span>
              <span class="kd-badge abu">${esc(p.organisasi || p.org_id || 'Program')}</span>
            </div>
            <div style="font-size:12.5px;color:#3b4b5a;line-height:1.6">
              <div><b>Lokasi:</b> ${esc(p.lokasi || 'Belum diisi')}</div>
              <div><b>Jadwal:</b> ${esc(jadwal)}</div>
              <div><b>Peserta:</b> ${angka(peserta)}${kuota ? ' / ' + angka(kuota) : ''}</div>
            </div>
            <div style="display:flex;gap:6px;margin-top:2px;flex-wrap:wrap">
              <button class="kd-btn merah" type="button" data-program-detail style="flex:1;min-width:0;font-size:11.5px;padding:7px 8px">Buka Program</button>
              ${daftar}
            </div>
          </div>
        </div>`;
    }

    /* ------------------------------------------------------- callout marker */
    function aktifkanKartu(kotak) {
      const toggle = kotak.querySelector('[data-wa-toggle]');
      const panelWa = kotak.querySelector('[data-wa-panel]');
      if (toggle && panelWa) {
        const buka = () => { panelWa.hidden = !panelWa.hidden; };
        toggle.onclick = buka;
        toggle.onkeydown = (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); buka(); }
        };
      }
      kotak.querySelectorAll('[data-lihat-profil]').forEach((b) => {
        b.onclick = () => {
          tutupCallout();
          KD.pindah('kader', true);
          setTimeout(() => {
            const input = document.querySelector('#kdCariKader');
            if (input) { input.value = b.dataset.lihatProfil; input.dispatchEvent(new Event('input')); }
          }, 200);
        };
      });
      kotak.querySelectorAll('[data-atur-lokasi]').forEach((b) => {
        b.onclick = () => {
          const k = dataKader.find((x) => x.kader_id === b.dataset.aturLokasi);
          if (k) bukaLokasi(k, { setelah: () => { muatKader(); muatTanpaLokasi(); } });
        };
      });
      kotak.querySelectorAll('[data-program-detail]').forEach((b) => {
        b.onclick = () => { tutupCallout(); KD.pindah('program', true); };
      });
      kotak.querySelectorAll('[data-tutup-kartu]').forEach((b) => {
        b.onclick = () => { tutupCallout(); };
      });
    }

    function tutupCallout() {
      const kotak = wadah && wadah.querySelector('#kdPetaCallout');
      if (kotak) {
        kotak.classList.remove('tampil');
        kotak.innerHTML = '';
        kotak.style.left = '';
        kotak.style.top = '';
      }
      calloutTampil = false;
      calloutMarker = null;
    }

    function posisiCallout() {
      if (!calloutTampil || !calloutMarker || !peta || !wadah) return;
      const wrap = wadah.querySelector('.kd-peta-mapwrap');
      const kotak = wadah.querySelector('#kdPetaCallout');
      if (!wrap || !kotak) return;
      const lebarPeta = wrap.clientWidth;
      const tinggiPeta = wrap.clientHeight;
      if (!lebarPeta || !tinggiPeta) return;
      const titik = peta.latLngToContainerPoint(calloutMarker.getLatLng());
      const lebar = kotak.offsetWidth || 296;
      const tinggi = kotak.offsetHeight || 240;
      const jarak = 22;
      const batas = 8;
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

      // Di layar lebar sisakan ruang agar kartu tidak menutupi kontrol zoom
      // (kiri atas: ~56px) maupun badge (kanan atas: lebih lebar). Di layar
      // sempit cukup tepi 8px.
      const lebarLayar = lebarPeta > 560;
      const padKiri = lebarLayar ? 90 : batas;
      const padKanan = lebarLayar ? 150 : batas;

      let kiri;
      let sisi;
      // Kartu di kanan marker (panah di kiri kartu): tepi kiri kartu harus
      // melewati area kontrol zoom, dan tepi kanan tidak keluar peta.
      if (titik.x + jarak >= padKiri && titik.x + jarak + lebar <= lebarPeta - batas) {
        kiri = titik.x + jarak;
        sisi = 'kiri';
      // Kartu di kiri marker (panah di kanan kartu): tepi kanan kartu harus
      // berhenti sebelum badge kanan atas, dan tepi kiri tidak keluar peta.
      } else if (titik.x - jarak <= lebarPeta - padKanan && titik.x - jarak - lebar >= batas) {
        kiri = titik.x - jarak - lebar;
        sisi = 'kanan';
      } else {
        kiri = clamp(titik.x - lebar / 2, padKiri, Math.max(padKiri, lebarPeta - lebar - padKanan));
        sisi = titik.y > tinggiPeta / 2 ? 'bawah' : 'atas';
      }

      // Jaga kartu tetap di dalam peta. Bila ada ruang, minimal 58px dari atas
      // agar pita kontrol peta tidak tertutup.
      const atasMaks = Math.max(batas, tinggiPeta - tinggi - 8);
      let atas = titik.y - tinggi / 2;
      if (atas < 58 && atasMaks >= 58) atas = 58;
      atas = clamp(atas, batas, atasMaks);

      kotak.style.left = `${Math.round(kiri)}px`;
      kotak.style.top = `${Math.round(atas)}px`;

      const tip = kotak.querySelector('.kd-callout-tip');
      if (!tip) return;
      tip.style.left = '';
      tip.style.right = '';
      tip.style.top = '';
      tip.style.bottom = '';
      if (sisi === 'kiri') {
        tip.style.left = '-7px';
        tip.style.top = `${Math.round(clamp(titik.y - atas - 7, 14, tinggi - 24))}px`;
      } else if (sisi === 'kanan') {
        tip.style.right = '-7px';
        tip.style.top = `${Math.round(clamp(titik.y - atas - 7, 14, tinggi - 24))}px`;
      } else if (sisi === 'atas') {
        // Kartu di bawah marker: panah di sisi atas kartu.
        tip.style.top = '-7px';
        tip.style.left = `${Math.round(clamp(titik.x - kiri - 7, 14, lebar - 24))}px`;
      } else {
        // Kartu di atas marker: panah di sisi bawah kartu.
        tip.style.bottom = '-7px';
        tip.style.left = `${Math.round(clamp(titik.x - kiri - 7, 14, lebar - 24))}px`;
      }
    }

    function bukaCallout(item, marker, jenis) {
      if (!peta || !wadah) return;
      const wrap = wadah.querySelector('.kd-peta-mapwrap');
      const kotak = wadah.querySelector('#kdPetaCallout');
      if (!wrap || !kotak) return;
      const isi = jenis === 'program' ? buatKartuProgram(item) : buatKartuProfil(item);
      kotak.innerHTML = `<div class="kd-callout-content">${isi}</div>
        <span class="kd-callout-tip"></span>
        <button class="kd-callout-tutup" type="button" aria-label="Tutup kartu">✕</button>`;
      kotak.classList.add('tampil');
      calloutMarker = marker;
      calloutTampil = true;
      L.DomEvent.disableClickPropagation(kotak);
      L.DomEvent.disableScrollPropagation(kotak);
      aktifkanKartu(kotak);
      kotak.querySelector('.kd-callout-tutup').onclick = tutupCallout;
      posisiCallout();
    }

    function updateStatistik() {
      const stat = wadah.querySelector('#kdPetaStatistik');
      if (!stat) return;
      if (mode === 'kaderisasi') {
        const total = dataProgram.length;
        const dengan = programTerfilter().length;
        const tanpa = Math.max(0, total - dengan);
        const terbit = dataProgram.filter((p) => String(p.status || '').toLowerCase() === 'published').length;
        const draf = dataProgram.filter((p) => String(p.status || '').toLowerCase() === 'draft').length;
        stat.innerHTML = `
          <div class="kd-stat-grid">
            <div class="kd-stat"><b>${angka(total)}</b><span>Total Program</span></div>
            <div class="kd-stat hijau"><b>${angka(dengan)}</b><span>Punya Koordinat</span></div>
            <div class="kd-stat kuning"><b>${angka(tanpa)}</b><span>Tanpa Koordinat</span></div>
          </div>
          <div class="kd-stat-grid" style="margin-top:8px">
            <div class="kd-stat"><b>${angka(terbit)}</b><span>Program Terbit</span></div>
            <div class="kd-stat"><b>${angka(draf)}</b><span>Program Draf</span></div>
            <div class="kd-stat"><b>${angka(dataProgram.filter((p) => p.form && p.form.length).length)}</b><span>Punya Formulir</span></div>
          </div>
          <div style="margin-top:10px;font-size:11.5px;color:#3b4b5a;line-height:1.6">
            Marker biru menunjukkan lokasi program kaderisasi yang sudah memiliki koordinat. Pilih program pada filter untuk menyorot satu lokasi.
          </div>`;
        return;
      }
      const byProv = {};
      const byKab = {};
      const byRole = {};
      const byAkurasi = {};
      dataKader.forEach((k) => {
        byProv[k.provinsi] = (byProv[k.provinsi] || 0) + 1;
        byKab[k.kabupaten] = (byKab[k.kabupaten] || 0) + 1;
        byRole[k.role] = (byRole[k.role] || 0) + 1;
        byAkurasi[k.akurasi] = (byAkurasi[k.akurasi] || 0) + 1;
      });
      const extra = (statistikExtra && typeof statistikExtra === 'object') ? statistikExtra : {};
      const angkaAman = (v, cadangan) => Number.isFinite(Number(v)) ? Number(v) : cadangan;
      const terpetakan = angkaAman(extra.total, dataKader.length);
      const totalAktif = angkaAman(extra.totalKader, terpetakan + dataTanpaLokasi.length);
      const tanpa = angkaAman(extra.tanpaKoordinat, dataTanpaLokasi.length);
      const terverifikasi = angkaAman(extra.terverifikasi, dataKader.filter((k) => k.diverifikasi).length);
      const provCount = Array.isArray(extra.byProvinsi) ? extra.byProvinsi.length : Object.keys(byProv).length;
      const kabCount = Array.isArray(extra.byKabupaten) ? extra.byKabupaten.length : Object.keys(byKab).length;
      const persen = angkaAman(extra.persenTerpetakan, totalAktif ? Math.round((terpetakan / totalAktif) * 1000) / 10 : 0);
      const provLengkap = Array.isArray(extra.byProvinsi) && extra.byProvinsi.length
        ? extra.byProvinsi.slice(0, 5).map((p) => [p.nama, p.total])
        : Object.entries(byProv).sort((a, b) => b[1] - a[1]).slice(0, 5);

      let html = `
        <div class="kd-stat-grid">
          <div class="kd-stat"><b>${angka(totalAktif)}</b><span>Total Kader Aktif</span></div>
          <div class="kd-stat hijau"><b>${angka(terpetakan)}</b><span>Kader Terpetakan</span></div>
          <div class="kd-stat kuning"><b>${angka(tanpa)}</b><span>Belum Punya Koordinat</span></div>
        </div>
        <div class="kd-stat-grid" style="margin-top:8px">
          <div class="kd-stat"><b>${angka(provCount)}</b><span>Provinsi Terpetakan</span></div>
          <div class="kd-stat"><b>${angka(kabCount)}</b><span>Kab/Kota Terpetakan</span></div>
          <div class="kd-stat"><b>${angka(terverifikasi)}</b><span>Lokasi Diverifikasi</span></div>
        </div>
        <div class="kd-peta-persen">
          <div class="bar"><i style="width:${Math.max(0, Math.min(100, persen))}%"></i></div>
          <span><b>${angka(persen)}%</b> kader aktif sudah memiliki koordinat</span>
        </div>`;

      if (Object.keys(byRole).length) {
        html += `<div style="margin-top:8px;display:flex;gap:5px;flex-wrap:wrap;font-size:12px">
          ${Object.entries(byRole).map(([r, j]) => `<span class="kd-badge" style="background:${warnaTier(r)}22;color:${warnaTier(r)};border-color:${warnaTier(r)}44">${esc(labelTier(r))}: ${angka(j)}</span>`).join(' ')}
        </div>`;
      }

      if (Object.keys(byAkurasi).length) {
        html += `<div style="margin-top:8px;font-size:11px;color:var(--kd-muted)">
          Akurasi: ${Object.entries(byAkurasi).map(([a, j]) => `${esc(AKURASI_LABEL[a] || a)}: ${angka(j)}`).join(', ')}
        </div>`;
      }

      if (provLengkap.length) {
        html += `<div style="margin-top:8px;font-size:11.5px;color:#3b4b5a;line-height:1.55">Top provinsi: ${provLengkap.map(([n, j]) => `${esc(n || 'Tidak diketahui')} (${angka(j)})`).join(', ')}</div>`;
      }

      html += `<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--kd-line)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
          <b style="font-size:13px;color:var(--kd-navy)">Belum terpetakan (${angka(dataTanpaLokasi.length)})</b>
          <button class="kd-btn kecil garis" type="button" id="kdLihatTanpaLokasi">${dataTanpaLokasi.length ? 'Lihat daftar' : 'Muat'}</button>
        </div>
        <div id="kdDaftarTanpaLokasi" hidden>
          ${dataTanpaLokasi.length ? `<div class="kd-tanpa-lokasi-list">${dataTanpaLokasi.slice(0, 60).map((k) => `
            <div class="baris">
              <div class="isi"><b>${esc(k.nama)}</b><span>${esc([k.kecamatan, k.kabupaten, k.provinsi].filter(Boolean).join(', ') || 'Wilayah belum diisi')}</span></div>
              <button class="kd-btn kecil garis" type="button" data-atur-lokasi="${esc(k.kader_id)}">Atur</button>
            </div>`).join('')}</div>
            ${dataTanpaLokasi.length > 60 ? `<div style="padding:6px;color:var(--kd-muted);text-align:center;font-size:11px">… dan ${angka(dataTanpaLokasi.length - 60)} lainnya</div>` : ''}`
            : `<p style="margin:6px 0 0;font-size:11.5px;color:var(--kd-muted)">Semua kader sudah punya koordinat.</p>`}
        </div>
      </div>`;

      html += `<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--kd-line)">
        <b style="font-size:13px;color:var(--kd-navy)">Legenda tier</b>
        <div class="kd-legend-tier">
          ${[['KADERISASI_PB', 'PB PII'], ['KADERISASI_PW', 'PW PII'], ['KADERISASI_PD', 'PD PII'], ['KADERISASI_PK', 'PK PII'], ['kader', 'Kader']].map(([r, l]) => `<div class="lt"><i style="background:${warnaTier(r)}"></i>${l}</div>`).join('')}
        </div>
      </div>`;

      stat.innerHTML = html;

      const btnLihat = stat.querySelector('#kdLihatTanpaLokasi');
      const daftar = stat.querySelector('#kdDaftarTanpaLokasi');
      if (btnLihat && daftar) {
        btnLihat.onclick = () => {
          if (!dataTanpaLokasi.length) { bukaDaftarTanpaLokasi(muatKader); return; }
          daftar.hidden = !daftar.hidden;
          btnLihat.textContent = daftar.hidden ? 'Lihat daftar' : 'Sembunyikan';
        };
      }
      stat.querySelectorAll('[id="kdDaftarTanpaLokasi"] [data-atur-lokasi]').forEach((b) => {
        b.onclick = () => {
          const k = dataTanpaLokasi.find((x) => x.kader_id === b.dataset.aturLokasi);
          if (k) bukaLokasi(k, { setelah: () => { muatKader(); muatTanpaLokasi(); } });
        };
      });
    }

    function resetPeta() {
      if (!peta) return;
      filterAktif = { provinsi: '', kabupaten: '', q: '', jenis: '', jenjang: '', lembaga: '', tahun: '', verifikasi: false, heatmap: false, hanyaBersedia: true };
      const set = (sel, val) => { const e = wadah.querySelector(sel); if (e) e.value = val; };
      const cek = (sel, val) => { const e = wadah.querySelector(sel); if (e) e.checked = val; };
      set('#kdPetaProvinsi', ''); set('#kdPetaKabupaten', ''); set('#kdPetaCari', '');
      set('#kdPetaJenis', ''); set('#kdPetaJenjang', ''); set('#kdPetaLembaga', ''); set('#kdPetaTahun', '');
      set('#kdPetaProgram', '');
      cek('#kdPetaVerifikasi', false); cek('#kdPetaHeatmap', false);
      isiJenjang();
      peta.setView([-2.5, 118], 5);
      if (mode === 'kaderisasi') muatProgram();
      else { muatKader(); muatTanpaLokasi(); }
    }

    async function isiProvinsiKabupaten() {
      const prov = await KD.daerah.provinsi();
      wadah.querySelector('#kdPetaProvinsi').innerHTML = opsi(prov.map((p) => ({ nilai: p.kode, label: p.nama })), filterAktif.provinsi, '— Semua provinsi —');
      const muatKab = async () => {
        const kode = wadah.querySelector('#kdPetaProvinsi').value;
        if (!kode) {
          wadah.querySelector('#kdPetaKabupaten').innerHTML = '<option value="">— Semua kabupaten/kota —</option>';
          return;
        }
        const kab = await KD.daerah.kabupaten(kode);
        wadah.querySelector('#kdPetaKabupaten').innerHTML = opsi(kab.map((k) => ({ nilai: k.kode, label: k.nama })), filterAktif.kabupaten, '— Semua kabupaten/kota —');
      };
      wadah.querySelector('#kdPetaProvinsi').onchange = () => {
        filterAktif.provinsi = wadah.querySelector('#kdPetaProvinsi').value;
        filterAktif.kabupaten = '';
        muatKab();
        muatKader();
        muatTanpaLokasi();
      };
      wadah.querySelector('#kdPetaKabupaten').onchange = () => {
        filterAktif.kabupaten = wadah.querySelector('#kdPetaKabupaten').value;
        muatKader();
        muatTanpaLokasi();
      };
      await muatKab();
    }

    function isiJenjang() {
      const jenjang = wadah.querySelector('#kdPetaJenjang');
      if (!jenjang) return;
      const daftar = filterAktif.jenis ? JENJANG[filterAktif.jenis] || [] : [];
      jenjang.innerHTML = opsi(daftar, filterAktif.jenjang, 'Semua jenjang');
      jenjang.disabled = !daftar.length;
    }

    function isiProgram() {
      const sel = wadah.querySelector('#kdPetaProgram');
      if (!sel) return;
      const nilai = sel.value;
      const daftar = dataProgram
        .slice()
        .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')))
        .map((p) => `<option value="${esc(p.id)}">${esc(p.judul)}${p.lokasi ? ' — ' + esc(p.lokasi) : ''}</option>`)
        .join('');
      sel.innerHTML = `<option value="">Semua program kaderisasi</option>${daftar}`;
      if (nilai && dataProgram.some((p) => p.id === nilai)) sel.value = nilai;
    }

    function aturTeksMode() {
      const judul = wadah.querySelector('#kdPetaJudul');
      const sub = wadah.querySelector('#kdPetaSub');
      const cara = wadah.querySelector('#kdPetaCara');
      if (mode === 'kaderisasi') {
        if (judul) judul.textContent = 'Peta Kaderisasi';
        if (sub) sub.textContent = 'Lokasi program kaderisasi — pilih program, lihat jadwal, peserta, dan pendaftaran.';
        if (cara) cara.innerHTML = `
          <li>Klik marker program untuk membuka kartu detail.</li>
          <li>Pilih program pada filter untuk menyorot lokasinya.</li>
          <li>Status program: terbit, draf, atau selesai.</li>
          <li>Tombol <b>Daftar</b> membuka formulir pendaftaran program.</li>
          <li>Hanya program dengan koordinat yang tampil di peta.</li>`;
      } else {
        if (judul) judul.textContent = 'Peta Persebaran Kader';
        if (sub) sub.textContent = 'SMART CADRE MAPPING — marker, clustering, filter pintar, heatmap, statistik geo, dan editor lokasi kader.';
        if (cara) cara.innerHTML = `
          <li>Klik marker untuk membuka kartu profil kader.</li>
          <li>Lingkaran berangka adalah cluster; klik untuk memperbesar.</li>
          <li>Gunakan filter untuk menyaring marker dan statistik.</li>
          <li>Centang heatmap untuk melihat konsentrasi kader.</li>
          <li>Tombol <b>Atur Lokasi</b> membuka editor titik kader.</li>
          <li>Kontak dan alamat disamarkan sesuai tier organisasi Anda.</li>`;
      }
    }

    async function gantiMode(baru) {
      if (baru !== 'kader' && baru !== 'kaderisasi') return;
      if (mode === baru) return;
      mode = baru;
      tutupCallout();
      // Reset filter & input
      filterAktif.q = '';
      const cari = wadah.querySelector('#kdPetaCari');
      if (cari) { cari.value = ''; cari.dispatchEvent(new Event('input')); }
      const filterBar = wadah.querySelector('#kdPetaFilterBar');
      if (filterBar) filterBar.classList.toggle('mode-program', mode === 'kaderisasi');
      wadah.querySelectorAll('#kdPetaModeSwitcher button').forEach((b) => {
        b.classList.toggle('aktif', b.dataset.mode === mode);
        b.setAttribute('aria-pressed', b.dataset.mode === mode ? 'true' : 'false');
      });
      aturTeksMode();
      if (mode === 'kaderisasi') {
        if (!dataProgram.length) await muatProgram();
        isiProgram();
        gambarMarker();
        updateBadge();
        updateKosong();
        updateStatistik();
      } else {
        gambarMarker();
        updateBadge();
        updateKosong();
        updateStatistik();
        if (!dataKader.length) { await muatKader(); muatTanpaLokasi(); }
      }
    }

    function eksporCsv() {
      if (!dataKader.length) { toast('Tidak ada data untuk diekspor pada filter saat ini.', true); return; }
      const kepala = [
        'ID Kader', 'Nama', 'Provinsi', 'Kabupaten/Kota', 'Jenjang',
        'Status Verifikasi', 'Latitude', 'Longitude', 'Status Koordinat'
      ];
      const statusKoordinat = (k) => {
        const label = AKURASI_LABEL[k.akurasi] || k.akurasi || '';
        return (k.akurasi === 'alamat' || k.akurasi === 'manual')
          ? 'Presisi/manual'
          : `Perkiraan wilayah${label ? ' (' + label + ')' : ''}`;
      };
      const baris = dataKader.map((k) => [
        k.kader_id,
        k.nama,
        k.provinsi,
        k.kabupaten,
        [k.training, k.talim, k.kursus].filter(Boolean).join('; '),
        k.diverifikasi ? 'Terverifikasi' : 'Belum terverifikasi',
        k.latitude,
        k.longitude,
        statusKoordinat(k)
      ]);
      const csv = [kepala, ...baris].map((r) => r.map((v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'peta-kader-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      toast(`${angka(dataKader.length)} baris diekspor sesuai filter aktif.`);
    }

    function lokasiSaya() {
      if (!navigator.geolocation) { toast('Browser tidak mendukung geolokasi.', true); return; }
      navigator.geolocation.getCurrentPosition((pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        if (lapisanSaya) { peta.removeLayer(lapisanSaya); lapisanSaya = null; }
        lapisanSaya = L.layerGroup([
          L.circle([lat, lng], { radius: Math.max(accuracy || 0, 40), color: '#176da8', weight: 1, fillColor: '#176da8', fillOpacity: 0.12 }).addTo(peta),
          L.marker([lat, lng], {
            icon: L.divIcon({
              className: 'kd-marker-avatar',
              html: '<div style="width:18px;height:18px;border-radius:50%;background:#176da8;border:4px solid #fff;box-shadow:0 0 0 6px rgba(23,109,168,.22)"></div>',
              iconSize: [18, 18], iconAnchor: [9, 9]
            })
          }).bindTooltip('Lokasi Anda', { permanent: false })
        ]);
        lapisanSaya.addTo(peta);
        peta.setView([lat, lng], 11);
        toast('Menampilkan lokasi perangkat Anda.');
      }, (err) => {
        toast(pesanGeolokasi(err), true);
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    }

    function layarPenuh() {
      const kotak = wadah.querySelector('.kd-peta-mapwrap');
      if (!kotak) return;
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else if (kotak.requestFullscreen) {
        kotak.requestFullscreen().then(() => setTimeout(() => peta.invalidateSize(), 220)).catch(() => {});
      }
    }

    async function render(container) {
      wadah = container;
      // Render ulang modul harus kembali ke mode kader dengan panel bersih;
      // state mode/callout tidak ikut terbawa dari kunjungan sebelumnya.
      mode = 'kader';
      calloutTampil = false;
      calloutMarker = null;
      filterAktif = { provinsi: '', kabupaten: '', q: '', jenis: '', jenjang: '', lembaga: '', tahun: '', verifikasi: false, heatmap: false, hanyaBersedia: true };
      container.innerHTML = `
        <div class="kd-kartu kd-peta-kartu">
          <div class="kd-peta-kepala">
            <div><h2 id="kdPetaJudul">Peta Persebaran Kader</h2><p id="kdPetaSub">SMART CADRE MAPPING — marker, clustering, filter pintar, heatmap, statistik geo, dan editor lokasi kader.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi">
              <div class="kd-peta-mode-switcher" id="kdPetaModeSwitcher" role="group" aria-label="Mode peta">
                <button type="button" data-mode="kader" class="aktif" aria-pressed="true">Peta Kader</button>
                <button type="button" data-mode="kaderisasi" aria-pressed="false">Peta Kaderisasi</button>
              </div>
              <button class="kd-btn garis" type="button" id="kdToggleFilter">Filter</button>
              <button class="kd-btn garis" type="button" id="kdImporPeta">Impor Koordinat</button>
              <button class="kd-btn garis" type="button" id="kdTambahLokasi">+ Lokasi Kader</button>
              <button class="kd-btn garis" type="button" id="kdEksporPeta">Ekspor CSV</button>
              <button class="kd-btn merah" type="button" id="kdMuatPeta">Terapkan Filter</button>
            </div>
          </div>
          <div class="kd-peta-filterbar" id="kdPetaFilterBar">
            <div class="kd-peta-filtergrid">
              <div class="kd-field" style="grid-column:span 2"><label>Cari nama / ID / wilayah / program</label><input type="search" id="kdPetaCari" placeholder="Nama, ID, kabupaten, provinsi, program…"></div>
              <div class="kd-field kd-hanya-program"><label>Program kaderisasi</label><select id="kdPetaProgram"><option value="">Semua program kaderisasi</option></select></div>
              <div class="kd-field kd-hanya-kader"><label>Provinsi</label><select id="kdPetaProvinsi"><option value="">Memuat…</option></select></div>
              <div class="kd-field kd-hanya-kader"><label>Kabupaten / Kota</label><select id="kdPetaKabupaten"><option value="">— Pilih provinsi dulu —</option></select></div>
              <div class="kd-field kd-hanya-kader"><label>Jenis riwayat</label><select id="kdPetaJenis">${opsi([{ nilai: 'training', label: 'Training' }, { nilai: 'talim', label: "Ta'lim" }, { nilai: 'kursus', label: 'Kursus' }], '', 'Semua jenis')}</select></div>
              <div class="kd-field kd-hanya-kader"><label>Jenjang</label><select id="kdPetaJenjang"><option value="">Semua jenjang</option></select></div>
              <div class="kd-field kd-hanya-kader"><label>Kelembagaan</label><select id="kdPetaLembaga">${opsi(['PK', 'PD', 'PW', 'PB'], '', 'Semua tingkat')}</select></div>
              <div class="kd-field kd-hanya-kader"><label>Tahun</label><input type="number" id="kdPetaTahun" min="1900" max="2200" placeholder="Semua tahun"></div>
              <label class="kd-cek kd-hanya-kader"><input type="checkbox" id="kdPetaVerifikasi"> Hanya diverifikasi</label>
              <label class="kd-cek kd-hanya-kader"><input type="checkbox" id="kdPetaHeatmap"> Heatmap densitas</label>
            </div>
            <div class="kd-peta-filteraksi">
              <button class="kd-btn garis kecil" type="button" id="kdResetPeta">Reset Filter</button>
              <span class="kd-peta-petunjuk">Filter berlaku otomatis. Statistik, marker, heatmap, dan ekspor mengikuti filter aktif.</span>
            </div>
          </div>
          <div class="kd-peta-body">
            <div class="kd-peta-mapwrap">
              <div id="kdPeta"></div>
              <div class="kd-peta-tools">
                <button class="kd-btn" type="button" id="kdPetaLokasiSaya">◎ Lokasi Saya</button>
                <button class="kd-btn" type="button" id="kdPetaPenuh">⛶ Layar Penuh</button>
              </div>
              <div class="kd-peta-badge" id="kdPetaBadge"><i></i> Memuat…</div>
              <div class="kd-peta-status" id="kdPetaStatus" hidden></div>
              <div class="kd-peta-kosong" id="kdPetaKosong" hidden>
                <div class="ikon">${IKON_PETA}</div>
                <b id="kdKosongJudul">Peta belum memiliki titik</b>
                <p id="kdKosongTeks">Tambahkan koordinat kader agar marker, cluster, dan heatmap muncul.</p>
                <div class="kd-aksi">
                  <button class="kd-btn merah" type="button" id="kdKosongAtur">Atur Lokasi Kader</button>
                  <button class="kd-btn garis" type="button" id="kdKosongReset" hidden>Reset Filter</button>
                </div>
              </div>
              <div id="kdPetaCallout" class="kd-callout" aria-live="polite"></div>
            </div>
            <aside class="kd-peta-sisi">
              <div class="kd-sisi-kartu" id="kdPetaStatistik"></div>
              <div class="kd-sisi-kartu">
                <h3>Cara membaca peta</h3>
                <ul id="kdPetaCara" style="margin:0;padding-left:18px;font-size:11.5px;color:#3b4b5a;line-height:1.7">
                  <li>Klik marker untuk membuka kartu profil kader.</li>
                  <li>Lingkaran berangka adalah cluster; klik untuk memperbesar.</li>
                  <li>Gunakan filter untuk menyaring marker dan statistik.</li>
                  <li>Centang heatmap untuk melihat konsentrasi kader.</li>
                  <li>Tombol <b>Atur Lokasi</b> membuka editor titik kader.</li>
                  <li>Kontak dan alamat disamarkan sesuai tier organisasi Anda.</li>
                </ul>
              </div>
            </aside>
          </div>
        </div>`;

      if (!window.L) {
        container.querySelector('#kdPeta').innerHTML = '<div class="kd-kosong" style="padding:40px 20px;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center"><b>Peta tidak dapat dimuat</b><p>Pustaka Leaflet gagal dimuat. Periksa koneksi lalu muat ulang.</p></div>';
        return;
      }

      peta = L.map('kdPeta', {
        zoomControl: true, attributionControl: true,
        minZoom: 4, maxZoom: 18, scrollWheelZoom: true, worldCopyJump: true
      }).setView([-2.5, 118], 5);
      peta.attributionControl.setPrefix('');
      pasangBasemap();

      // Filter bar bisa diciutkan di layar kecil.
      const filterBar = container.querySelector('#kdPetaFilterBar');
      const toggleFilter = container.querySelector('#kdToggleFilter');
      if (window.innerWidth <= 760) filterBar.classList.add('tertutup');
      toggleFilter.onclick = () => {
        filterBar.classList.toggle('tertutup');
        toggleFilter.textContent = filterBar.classList.contains('tertutup') ? 'Filter' : 'Tutup Filter';
      };

      const cari = container.querySelector('#kdPetaCari');
      const jenis = container.querySelector('#kdPetaJenis');
      const jenjang = container.querySelector('#kdPetaJenjang');
      const lembaga = container.querySelector('#kdPetaLembaga');
      const tahun = container.querySelector('#kdPetaTahun');
      const verifikasi = container.querySelector('#kdPetaVerifikasi');
      const heatmap = container.querySelector('#kdPetaHeatmap');
      const program = container.querySelector('#kdPetaProgram');

      isiJenjang();
      aturTeksMode();

      const terapkanFilter = () => {
        if (mode === 'kaderisasi') { gambarMarker(); updateBadge(); updateKosong(); updateStatistik(); }
        else { muatKader(); muatTanpaLokasi(); }
      };
      cari.oninput = debounce(() => {
        filterAktif.q = cari.value.trim();
        terapkanFilter();
      }, 320);
      jenis.onchange = () => { filterAktif.jenis = jenis.value; filterAktif.jenjang = ''; isiJenjang(); terapkanFilter(); };
      jenjang.onchange = () => { filterAktif.jenjang = jenjang.value; terapkanFilter(); };
      lembaga.onchange = () => { filterAktif.lembaga = lembaga.value; terapkanFilter(); };
      tahun.onchange = () => { filterAktif.tahun = tahun.value.trim() || null; terapkanFilter(); };
      verifikasi.onchange = () => { filterAktif.verifikasi = verifikasi.checked; terapkanFilter(); };
      heatmap.onchange = () => { filterAktif.heatmap = heatmap.checked; gambarMarker(); };

      container.querySelectorAll('#kdPetaModeSwitcher button').forEach((b) => {
        b.onclick = () => gantiMode(b.dataset.mode);
      });
      if (program) {
        program.onchange = () => {
          if (mode !== 'kaderisasi') return;
          gambarMarker();
          updateBadge();
          updateKosong();
          updateStatistik();
          const dipilih = dataProgram.find((p) => p.id === program.value);
          if (dipilih && Number.isFinite(Number(dipilih.latitude)) && Number.isFinite(Number(dipilih.longitude))) {
            peta.setView([Number(dipilih.latitude), Number(dipilih.longitude)], 13);
          }
        };
      }

      container.querySelector('#kdMuatPeta').onclick = () => {
        if (mode === 'kaderisasi') muatProgram();
        else { muatKader(); muatTanpaLokasi(); }
        if (window.innerWidth <= 760) { filterBar.classList.add('tertutup'); toggleFilter.textContent = 'Filter'; }
      };
      container.querySelector('#kdTambahLokasi').onclick = () => bukaDaftarTanpaLokasi(() => { muatKader(); muatTanpaLokasi(); });
      container.querySelector('#kdImporPeta').onclick = () => bukaImporKoordinat(() => { muatKader(); muatTanpaLokasi(); });
      container.querySelector('#kdResetPeta').onclick = resetPeta;
      container.querySelector('#kdEksporPeta').onclick = eksporCsv;
      container.querySelector('#kdPetaLokasiSaya').onclick = lokasiSaya;
      container.querySelector('#kdPetaPenuh').onclick = layarPenuh;
      container.querySelector('#kdKosongAtur').onclick = () => bukaDaftarTanpaLokasi(() => { muatKader(); muatTanpaLokasi(); });
      container.querySelector('#kdKosongReset').onclick = resetPeta;

      // Klik latar peta menutup kartu; geser/zoom menjaga kartu tetap menempel.
      peta.on('click', tutupCallout);
      peta.on('move zoom resize', posisiCallout);

      document.addEventListener('fullscreenchange', () => {
        if (!peta) return;
        setTimeout(() => { peta.invalidateSize(); posisiCallout(); }, 180);
      });
      window.addEventListener('resize', debounce(() => { if (peta) { peta.invalidateSize(); posisiCallout(); } }, 220));

      await Promise.all([isiProvinsiKabupaten(), muatKader(), muatTanpaLokasi()]);
      setTimeout(() => { if (peta) peta.invalidateSize(); }, 140);
    }

    return { render, bukaLokasi, bukaDaftarTanpaLokasi };
  }

  KD.modul.peta = modulPeta();
  KD.lokasi = {
    buka: bukaLokasi,
    daftarTanpaLokasi: bukaDaftarTanpaLokasi
  };
})();
