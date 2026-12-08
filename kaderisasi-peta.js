/**
 * Modul Peta Persebaran Kader — SMART CADRE MAPPING
 * - Marker per kader dengan foto/avatar berwarna tier organisasi
 * - Clustering otomatis area padat
 * - Kartu profil interaktif (panel samping desktop / bottom sheet mobile)
 * - Pencarian + filter pintar: jenis riwayat, jenjang, kelembagaan, tahun, verifikasi
 * - Statistik geo real-time + daftar kader tanpa koordinat
 * - Heatmap opsional (densitas kader)
 * - Basemap keyless: CartoDB Voyager, OpenStreetMap, citra Esri + fallback otomatis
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

  function idKader(kader) {
    return kader && (kader.kader_id || kader.id || kader.kaderId) || '';
  }

  function namaKader(kader) {
    return kader && (kader.nama || kader.name) || 'Kader';
  }

  /* ------------------------------------------------------------- marker ikon */

  function iconKader(k) {
    const warna = warnaTier(k.role);
    const ukuran = 38;
    if (k.foto) {
      return L.divIcon({
        className: 'kd-marker-foto',
        html: `<div style="width:${ukuran}px;height:${ukuran}px;border-radius:50%;overflow:hidden;border:3px solid ${warna};box-shadow:0 3px 10px rgba(3,18,36,.35);background:#fff">
          <img src="${esc(k.foto)}" alt="" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">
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

    return `
      <div class="kd-kartu-profil">
        <div class="kd-kartu-kopf" style="background:linear-gradient(135deg,${warna},${warna}dd)">
          <div style="display:flex;gap:12px;align-items:flex-start">
            <div class="kd-avatar-besar" style="width:56px;height:56px;border-radius:50%;overflow:hidden;background:#fff;flex:0 0 56px;border:3px solid rgba(255,255,255,.3)">
              ${k.foto ? `<img src="${esc(k.foto)}" alt="" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : `<span style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;color:${warna}">${KD.inisial(k.nama)}</span>`}
            </div>
            <div style="flex:1;min-width:0">
              <h3 style="margin:0 0 2px;color:#fff;font-size:16px">${esc(k.nama)}</h3>
              <p style="margin:0;color:rgba(255,255,255,.9);font-size:12px">${esc(k.kader_id)}</p>
            </div>
          </div>
        </div>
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
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(petaLokasi);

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
        setStatus('Mencari alamat di OpenStreetMap…');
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
          setStatus(err && err.message ? err.message : 'Izin lokasi ditolak.', 'galat');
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

    function adaFilter() {
      return Boolean(filterAktif.q || filterAktif.provinsi || filterAktif.kabupaten || filterAktif.jenis || filterAktif.jenjang || filterAktif.lembaga || filterAktif.tahun || filterAktif.verifikasi);
    }

    function updateBadge() {
      const badge = wadah && wadah.querySelector('#kdPetaBadge');
      if (!badge) return;
      badge.innerHTML = `<i></i> ${angka(dataKader.length)} kader · ${esc(PRIVASI_LABEL[privasiTier] || '')}`;
    }

    function updateKosong() {
      const kosong = wadah && wadah.querySelector('#kdPetaKosong');
      if (!kosong) return;
      const tampil = dataKader.length === 0;
      kosong.hidden = !tampil;
      if (!tampil) return;
      const judul = kosong.querySelector('#kdKosongJudul');
      const teks = kosong.querySelector('#kdKosongTeks');
      const atur = kosong.querySelector('#kdKosongAtur');
      const reset = kosong.querySelector('#kdKosongReset');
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
      const tombol = wadah.querySelector('#kdMuatPeta');
      if (tombol) { tombol.disabled = true; tombol.textContent = 'Memuat…'; }
      try {
        const badan = { ...filterAktif };
        // Ambil marker dan statistik secara paralel agar peta tampil lebih cepat.
        const [hasilList, hasilStat] = await Promise.allSettled([
          api('petaKaderList', badan),
          api('petaKaderStatistik', badan)
        ]);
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
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        toast(error.message, true);
      } finally {
        if (tombol) { tombol.disabled = false; tombol.textContent = 'Terapkan Filter'; }
      }
    }

    async function muatTanpaLokasi() {
      try {
        const hasil = await api('petaKaderTanpaLokasi', { q: filterAktif.q });
        dataTanpaLokasi = hasil.baris || [];
        updateStatistik();
        updateKosong();
      } catch (error) {
        // Statistik tanpa koordinat bersifat pelengkap.
      }
    }

    function basemap() {
      // Semua penyedia di bawah ini benar-benar tanpa kunci API. CartoDB
      // ditinggalkan karena ubinnya ber-watermark "API KEY REQUIRED" walau
      // merespons HTTP 200.
      const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      });
      const jalan = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri — Source: Esri, HERE, Garmin, OpenStreetMap contributors'
      });
      const citra = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics'
      });
      osm.addTo(peta);
      L.control.layers(
        { 'Jalan (OpenStreetMap)': osm, 'Jalan (Esri)': jalan, 'Citra Satelit': citra },
        null,
        { position: 'bottomright', collapsed: true }
      ).addTo(peta);

      // Bila OSM diblokir jaringan tertentu, beralih otomatis ke Esri World
      // Street Map (juga tanpa kunci API) agar peta tetap tampil.
      let galat = 0;
      let dialihkan = false;
      osm.on('tileerror', () => {
        galat += 1;
        if (!dialihkan && galat >= 4) {
          dialihkan = true;
          try {
            peta.removeLayer(osm);
            jalan.addTo(peta);
            toast('Basemap OpenStreetMap tidak dapat dimuat. Beralih ke Esri World Street Map.', true);
          } catch (e) { /* diabaikan */ }
        }
      });
    }

    function gambarMarker() {
      if (!window.L || !peta) return;
      if (clusterLayer) { peta.removeLayer(clusterLayer); clusterLayer = null; }
      if (heatLayer) { peta.removeLayer(heatLayer); heatLayer = null; }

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
        marker.on('click', () => tampilkanKartu(k));
        mLayer.addLayer(marker);
      });

      clusterLayer = mLayer;
      peta.addLayer(clusterLayer);

      if (filterAktif.heatmap && typeof L.heatLayer === 'function' && dataKader.length) {
        const points = dataKader.map((k) => [k.latitude, k.longitude, 0.6]);
        heatLayer = L.heatLayer(points, { radius: 26, blur: 16, maxZoom: 14, gradient: { 0.35: '#efe6c8', 0.6: '#e3b23c', 1: '#c7352b' } });
        peta.addLayer(heatLayer);
        if (!wadah.querySelector('.kd-heatmap-legend')) {
          const legend = L.control({ position: 'bottomleft' });
          legend.onAdd = () => {
            const div = L.DomUtil.create('div', 'kd-heatmap-legend');
            div.innerHTML = '<span>Rendah</span><i></i><span>Tinggi</span>';
            return div;
          };
          legend.addTo(peta);
        }
      } else {
        const lama = wadah.querySelector('.kd-heatmap-legend');
        if (lama) lama.remove();
      }

      if (dataKader.length) {
        try { peta.fitBounds(clusterLayer.getBounds(), { padding: [28, 28], maxZoom: 11 }); } catch (e) { /* diabaikan */ }
      } else {
        peta.setView([-2.5, 118], 5);
      }
      updateStatistik();
      updateKosong();
    }

    function tampilkanKartu(k) {
      const panel = wadah.querySelector('#kdPetaPanel');
      const mobileSheet = wadah.querySelector('#kdPetaBottomSheet');
      // Di ponsel gunakan bottom sheet; di tablet/desktop gunakan panel samping
      // agar peta tetap terlihat dan tidak tertutup lapisan penuh.
      const pakaiSheet = window.matchMedia('(max-width: 760px)').matches;
      const kotak = pakaiSheet ? mobileSheet : panel;
      if (pakaiSheet && panel) { panel.hidden = true; panel.innerHTML = ''; }
      if (!pakaiSheet && mobileSheet) {
        mobileSheet.classList.remove('tampil');
        mobileSheet.hidden = true;
        mobileSheet.innerHTML = '';
      }
      if (!kotak) return;
      kotak.innerHTML = buatKartuProfil(k);
      kotak.hidden = false;
      if (kotak === mobileSheet) kotak.classList.add('tampil');
      const profil = kotak.querySelector('[data-lihat-profil]');
      if (profil) profil.onclick = () => {
        tutupModal();
        KD.pindah('kader', true);
        setTimeout(() => {
          const input = document.querySelector('#kdCariKader');
          if (input) { input.value = k.kader_id; input.dispatchEvent(new Event('input')); }
        }, 200);
      };
      const atur = kotak.querySelector('[data-atur-lokasi]');
      if (atur) atur.onclick = () => bukaLokasi(k, { setelah: () => { if (kotak === mobileSheet) { mobileSheet.classList.remove('tampil'); } muatKader(); muatTanpaLokasi(); } });
      const tutup = kotak.querySelector('[data-tutup-kartu]');
      if (tutup) tutup.onclick = () => {
        if (kotak === mobileSheet) { mobileSheet.classList.remove('tampil'); }
        else { kotak.hidden = true; kotak.innerHTML = ''; }
      };
    }

    function updateStatistik() {
      const stat = wadah.querySelector('#kdPetaStatistik');
      if (!stat) return;
      const total = dataKader.length;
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
      const provLengkap = Object.entries(byProv).sort((a, b) => b[1] - a[1]).slice(0, 5);

      let html = `
        <div class="kd-stat-grid">
          <div class="kd-stat"><b>${angka(total)}</b><span>Kader Terpetakan</span></div>
          <div class="kd-stat"><b>${angka(Object.keys(byProv).length)}</b><span>Provinsi</span></div>
          <div class="kd-stat"><b>${angka(Object.keys(byKab).length)}</b><span>Kab/Kota</span></div>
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

      if (statistikExtra && typeof statistikExtra === 'object') {
        html += `<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--kd-line)">
          <div class="kd-stat-grid">
            <div class="kd-stat"><b>${angka(statistikExtra.totalKader || 0)}</b><span>Total Kader Aktif</span></div>
            <div class="kd-stat kuning"><b>${angka(statistikExtra.tanpaKoordinat || 0)}</b><span>Belum Punya Koordinat</span></div>
            <div class="kd-stat hijau"><b>${angka(statistikExtra.terverifikasi || 0)}</b><span>Lokasi Diverifikasi</span></div>
          </div>
        </div>`;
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
      cek('#kdPetaVerifikasi', false); cek('#kdPetaHeatmap', false); cek('#kdPetaHanyaBersedia', true);
      isiJenjang();
      peta.setView([-2.5, 118], 5);
      muatKader();
      muatTanpaLokasi();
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

    function eksporCsv() {
      if (!dataKader.length) { toast('Tidak ada data untuk diekspor.', true); return; }
      const kepala = ['Nama', 'ID Kader', 'Peran', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Latitude', 'Longitude', 'Akurasi', 'Diverifikasi'];
      const baris = dataKader.map((k) => [
        k.nama, k.kader_id, labelTier(k.role), k.provinsi, k.kabupaten, k.kecamatan,
        k.latitude, k.longitude, AKURASI_LABEL[k.akurasi] || k.akurasi, k.diverifikasi ? 'Ya' : 'Tidak'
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
        toast(err && err.message ? err.message : 'Izin lokasi ditolak.', true);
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
      container.innerHTML = `
        <div class="kd-kartu kd-peta-kartu">
          <div class="kd-peta-kepala">
            <div><h2>Peta Persebaran Kader</h2><p>SMART CADRE MAPPING — marker, clustering, filter pintar, heatmap, statistik geo, dan editor lokasi kader.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi">
              <button class="kd-btn garis" type="button" id="kdToggleFilter">Filter</button>
              <button class="kd-btn garis" type="button" id="kdTambahLokasi">+ Lokasi Kader</button>
              <button class="kd-btn garis" type="button" id="kdEksporPeta">Ekspor CSV</button>
              <button class="kd-btn merah" type="button" id="kdMuatPeta">Terapkan Filter</button>
            </div>
          </div>
          <div class="kd-peta-filterbar" id="kdPetaFilterBar">
            <div class="kd-peta-filtergrid">
              <div class="kd-field" style="grid-column:span 2"><label>Cari nama / ID / wilayah</label><input type="search" id="kdPetaCari" placeholder="Nama, ID, kabupaten, provinsi…"></div>
              <div class="kd-field"><label>Provinsi</label><select id="kdPetaProvinsi"><option value="">Memuat…</option></select></div>
              <div class="kd-field"><label>Kabupaten / Kota</label><select id="kdPetaKabupaten"><option value="">— Pilih provinsi dulu —</option></select></div>
              <div class="kd-field"><label>Jenis riwayat</label><select id="kdPetaJenis">${opsi([{ nilai: 'training', label: 'Training' }, { nilai: 'talim', label: "Ta'lim" }, { nilai: 'kursus', label: 'Kursus' }], '', 'Semua jenis')}</select></div>
              <div class="kd-field"><label>Jenjang</label><select id="kdPetaJenjang"><option value="">Semua jenjang</option></select></div>
              <div class="kd-field"><label>Kelembagaan</label><select id="kdPetaLembaga">${opsi(['PK', 'PD', 'PW', 'PB'], '', 'Semua tingkat')}</select></div>
              <div class="kd-field"><label>Tahun</label><input type="number" id="kdPetaTahun" min="1900" max="2200" placeholder="Semua tahun"></div>
              <label class="kd-cek"><input type="checkbox" id="kdPetaVerifikasi"> Hanya diverifikasi</label>
              <label class="kd-cek"><input type="checkbox" id="kdPetaHeatmap"> Heatmap densitas</label>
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
              <div class="kd-peta-kosong" id="kdPetaKosong" hidden>
                <div class="ikon">${IKON_PETA}</div>
                <b id="kdKosongJudul">Peta belum memiliki titik</b>
                <p id="kdKosongTeks">Tambahkan koordinat kader agar marker, cluster, dan heatmap muncul.</p>
                <div class="kd-aksi">
                  <button class="kd-btn merah" type="button" id="kdKosongAtur">Atur Lokasi Kader</button>
                  <button class="kd-btn garis" type="button" id="kdKosongReset" hidden>Reset Filter</button>
                </div>
              </div>
              <div id="kdPetaPanel" class="kd-peta-panel" hidden></div>
            </div>
            <aside class="kd-peta-sisi">
              <div class="kd-sisi-kartu" id="kdPetaStatistik"></div>
              <div class="kd-sisi-kartu">
                <h3>Cara membaca peta</h3>
                <ul style="margin:0;padding-left:18px;font-size:11.5px;color:#3b4b5a;line-height:1.7">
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
          <div id="kdPetaBottomSheet" class="kd-peta-bottom-sheet" hidden></div>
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
      basemap();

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

      isiJenjang();

      cari.oninput = debounce(() => {
        filterAktif.q = cari.value.trim();
        muatKader();
        muatTanpaLokasi();
      }, 320);
      jenis.onchange = () => { filterAktif.jenis = jenis.value; filterAktif.jenjang = ''; isiJenjang(); muatKader(); muatTanpaLokasi(); };
      jenjang.onchange = () => { filterAktif.jenjang = jenjang.value; muatKader(); muatTanpaLokasi(); };
      lembaga.onchange = () => { filterAktif.lembaga = lembaga.value; muatKader(); muatTanpaLokasi(); };
      tahun.onchange = () => { filterAktif.tahun = tahun.value.trim() || null; muatKader(); muatTanpaLokasi(); };
      verifikasi.onchange = () => { filterAktif.verifikasi = verifikasi.checked; muatKader(); };
      heatmap.onchange = () => { filterAktif.heatmap = heatmap.checked; gambarMarker(); };

      container.querySelector('#kdMuatPeta').onclick = () => {
        muatKader();
        muatTanpaLokasi();
        if (window.innerWidth <= 760) { filterBar.classList.add('tertutup'); toggleFilter.textContent = 'Filter'; }
      };
      container.querySelector('#kdTambahLokasi').onclick = () => bukaDaftarTanpaLokasi(() => { muatKader(); muatTanpaLokasi(); });
      container.querySelector('#kdEksporPeta').onclick = eksporCsv;
      container.querySelector('#kdPetaLokasiSaya').onclick = lokasiSaya;
      container.querySelector('#kdPetaPenuh').onclick = layarPenuh;
      container.querySelector('#kdKosongAtur').onclick = () => bukaDaftarTanpaLokasi(() => { muatKader(); muatTanpaLokasi(); });
      container.querySelector('#kdKosongReset').onclick = resetPeta;

      document.addEventListener('fullscreenchange', () => { if (peta) setTimeout(() => peta.invalidateSize(), 180); });
      window.addEventListener('resize', debounce(() => { if (peta) peta.invalidateSize(); }, 220));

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
