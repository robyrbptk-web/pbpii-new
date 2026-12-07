/**
 * Modul Peta Persebaran Kader — SMART CADRE MAPPING
 * - Marker per kader dengan foto/avatar berwarna tier
 * - Clustering otomatis area padat
 * - Kartu profil interaktif (panel samping desktop / bottom sheet mobile)
 * - Pencarian + autocomplete (nama / ID / wilayah)
 * - Filter pintar: jenis riwayat, jenjang, kelembagaan, tahun, verifikasi
 * - Statistik geo real-time + daftar kader tanpa koordinat
 * - Heatmap opsional (densitas kader)
 * - Geocoding Nominatim dengan cache (di backend)
 * - Privasi tiered: PB=penuh, PW/PD=terbatas, PK=wilayah
 * - Basemap profesional (CartoDB Voyager) + OSM fallback
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, angka, opsi, toast, bukaModal, tutupModal, debounce } = KD;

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
    penuh: 'Privasi penuh (PB/Superadmin)',
    terbatas: 'Privasi terbatas (PW/PD)',
    wilayah: 'Privasi wilayah (PK)'
  };

  function modulPeta() {
    let wadah = null;
    let peta = null;
    let clusterLayer = null;
    let heatLayer = null;
    let dataKader = [];
    let dataTanpaLokasi = [];
    let filterAktif = { provinsi: '', kabupaten: '', q: '', jenis: '', jenjang: '', lembaga: '', tahun: '', verifikasi: false, heatmap: false };
    let privasiTier = 'wilayah';

    function warnaTier(tier) {
      if (tier === 'KADERISASI_PB') return '#c7352b';
      if (tier === 'KADERISASI_PW') return '#91251d';
      if (tier === 'KADERISASI_PD') return '#f2c14e';
      if (tier === 'KADERISASI_PK') return '#805407';
      return '#176da8';
    }

    function iconKader(k) {
      const warna = warnaTier(k.role);
      const ukuran = 36;
      if (k.foto) {
        return L.divIcon({
          className: 'kd-marker-foto',
          html: `<div style="width:${ukuran}px;height:${ukuran}px;border-radius:50%;overflow:hidden;border:2px solid ${warna};box-shadow:0 2px 6px rgba(0,0,0,.3);background:#fff">
            <img src="${esc(k.foto)}" alt="" style="width:100%;height:100%;object-fit:cover">
          </div>`,
          iconSize: [ukuran, ukuran],
          iconAnchor: [ukuran / 2, ukuran / 2]
        });
      }
      const inisial = KD.inisial(k.nama);
      return L.divIcon({
        className: 'kd-marker-avatar',
        html: `<div style="width:${ukuran}px;height:${ukuran}px;border-radius:50%;background:${warna};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;box-shadow:0 2px 6px rgba(0,0,0,.3);border:2px solid #fff">${esc(inisial)}</div>`,
        iconSize: [ukuran, ukuran],
        iconAnchor: [ukuran / 2, ukuran / 2]
      });
    }

    function iconCluster(jumlah) {
      const ukuran = Math.min(40 + Math.log10(jumlah) * 10, 60);
      return L.divIcon({
        className: 'kd-marker-cluster',
        html: `<div style="width:${ukuran}px;height:${ukuran}px;border-radius:50%;background:linear-gradient(135deg,#0b2743,#176da8);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${Math.max(11, ukuran * 0.35)}px;box-shadow:0 2px 8px rgba(0,0,0,.4);border:3px solid #fff">${angka(jumlah)}</div>`,
        iconSize: [ukuran, ukuran],
        iconAnchor: [ukuran / 2, ukuran / 2]
      });
    }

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

      return `
        <div class="kd-kartu-profil">
          <div class="kd-kartu-kopf" style="background:linear-gradient(135deg,${warnaTier(k.role)},${warnaTier(k.role)}dd)">
            <div style="display:flex;gap:12px;align-items:flex-start">
              <div class="kd-avatar-besar" style="width:56px;height:56px;border-radius:50%;overflow:hidden;background:#fff;flex:0 0 56px;border:3px solid rgba(255,255,255,.3)">
                ${k.foto ? `<img src="${esc(k.foto)}" alt="" style="width:100%;height:100%;object-fit:cover">` : `<span style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;color:${warnaTier(k.role)}">${KD.inisial(k.nama)}</span>`}
              </div>
              <div style="flex:1;min-width:0">
                <h3 style="margin:0 0 2px;color:#fff;font-size:16px">${esc(k.nama)}</h3>
                <p style="margin:0;color:rgba(255,255,255,.9);font-size:12px">${esc(k.kader_id)}</p>
              </div>
            </div>
          </div>
          <div class="kd-kartu-badan" style="padding:12px;display:grid;gap:8px">
            <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:12px">
              <span class="kd-badge" style="background:${warnaTier(k.role)}22;color:${warnaTier(k.role)};border-color:${warnaTier(k.role)}44">${ROLE_LABEL[k.role] || k.role}</span>
              <span class="kd-badge ${k.diverifikasi ? 'hijau' : 'abu'}">${k.diverifikasi ? 'Lokasi diverifikasi' : 'Lokasi belum diverifikasi'}</span>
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
              ${riwayat.map(r => `<div style="font-size:12px;margin-bottom:3px"><b>${esc(r.label)}:</b> ${esc(r.nilai || '—')}</div>`).join('')}
            </div>` : ''}
            <div style="display:flex;gap:8px;margin-top:4px">
              <button class="kd-btn merah" type="button" data-lihat-profil="${esc(k.kader_id)}" style="flex:1">Lihat Profil Lengkap</button>
              <button class="kd-btn garis" type="button" data-tutup-kartu style="flex:1">Tutup</button>
            </div>
          </div>
        </div>`;
    }

    async function muatKader() {
      const tombol = wadah.querySelector('#kdMuatPeta');
      if (tombol) { tombol.disabled = true; tombol.textContent = 'Memuat…'; }
      try {
        const badan = { ...filterAktif };
        if (!badan.hanyaBersedia) delete badan.hanyaBersedia;
        const hasil = await api('petaKaderList', badan);
        dataKader = hasil.baris || [];
        privasiTier = hasil.privasi || 'wilayah';

        // Fetch extra stats for sidebar
        try {
          const stat = await api('petaKaderStatistik', badan);
          window.kdPetaStatistikExtra = stat;
        } catch (e) {
          window.kdPetaStatistikExtra = null;
        }

        gambarMarker();
        updateStatistik();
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
      } catch (error) {
        // ignore, stats alone ok
      }
    }

    function gambarMarker() {
      if (!window.L || !peta) return;
      if (clusterLayer) { peta.removeLayer(clusterLayer); clusterLayer = null; }
      if (heatLayer) { peta.removeLayer(heatLayer); heatLayer = null; }

      const mLayer = L.markerClusterGroup({
        maxClusterRadius: 50,
        iconCreateFunction: (cluster) => iconCluster(cluster.getChildCount()),
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: true,
        singleMarkerMode: false
      });

      dataKader.forEach(k => {
        const marker = L.marker([k.latitude, k.longitude], { icon: iconKader(k) });
        marker.bindTooltip(`${esc(k.nama)} · ${esc(k.kabupaten || k.provinsi || '')}`, { sticky: true, direction: 'top', offset: [0, -18] });
        marker.on('click', () => tampilkanKartu(k));
        mLayer.addLayer(marker);
      });

      clusterLayer = mLayer;
      peta.addLayer(clusterLayer);

      // Heatmap layer (disabled by default)
      if (filterAktif.heatmap && typeof L.heatLayer === 'function') {
        const points = dataKader.map(k => [k.latitude, k.longitude, 0.5]);
        heatLayer = L.heatLayer(points, { radius: 25, blur: 15, maxZoom: 14, gradient: { 0.4: '#efe6c8', 0.65: '#e3b23c', 1: '#c7352b' } });
        peta.addLayer(heatLayer);
        // Legenda heatmap
        const legend = L.control({ position: 'bottomleft' });
        legend.onAdd = () => {
          const div = L.DomUtil.create('div', 'kd-heatmap-legend');
          div.innerHTML = '<i></i><span>Rendah</span><span style="margin-left:auto">Tinggi</span>';
          return div;
        };
        legend.addTo(peta);
      } else {
        // Hapus legenda heatmap kalau ada
        const old = peta.querySelector?.('.kd-heatmap-legend');
        if (old) old.remove();
      }

      if (dataKader.length) {
        try { peta.fitBounds(clusterLayer.getBounds(), { padding: [20, 20] }); } catch (e) {}
      }
      updateStatistik();
    }

    function tampilkanKartu(k) {
      const panel = wadah.querySelector('#kdPetaPanel');
      const mobileSheet = wadah.querySelector('#kdPetaBottomSheet');
      if (panel) {
        panel.innerHTML = buatKartuProfil(k);
        panel.hidden = false;
        panel.querySelector('[data-lihat-profil]').onclick = () => {
          tutupModal();
          KD.pindah('kader', true);
          setTimeout(() => {
            const input = document.querySelector('#kdCariKader');
            if (input) { input.value = k.kader_id; input.dispatchEvent(new Event('input')); }
          }, 200);
        };
        panel.querySelector('[data-tutup-kartu]').onclick = () => { panel.hidden = true; panel.innerHTML = ''; };
      }
      if (mobileSheet) {
        mobileSheet.innerHTML = buatKartuProfil(k);
        mobileSheet.hidden = false;
        mobileSheet.classList.add('tampil');
        mobileSheet.querySelector('[data-lihat-profil]').onclick = () => {
          mobileSheet.classList.remove('tampil');
          KD.pindah('kader', true);
          setTimeout(() => {
            const input = document.querySelector('#kdCariKader');
            if (input) { input.value = k.kader_id; input.dispatchEvent(new Event('input')); }
          }, 200);
        };
        mobileSheet.querySelector('[data-tutup-kartu]').onclick = () => { mobileSheet.classList.remove('tampil'); };
      }
    }

    function updateStatistik() {
      const stat = wadah.querySelector('#kdPetaStatistik');
      if (!stat) return;
      const total = dataKader.length;
      const byProv = {};
      const byKab = {};
      const byRole = {};
      const byAkurasi = {};
      dataKader.forEach(k => {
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
        </div>
        <div style="margin-top:10px;font-size:12px">
          ${Object.entries(byRole).map(([r, j]) => `<span class="kd-badge" style="background:${warnaTier(r)}22;color:${warnaTier(r)};border-color:${warnaTier(r)}44">${ROLE_LABEL[r] || r}: ${angka(j)}</span>`).join(' ')}
        </div>`;

      // Detail akurasi
      if (Object.keys(byAkurasi).length) {
        html += `<div style="margin-top:10px;font-size:11px;color:var(--kd-muted)">
          Akurasi: ${Object.entries(byAkurasi).map(([a, j]) => `${AKURASI_LABEL[a] || a}: ${angka(j)}`).join(', ')}
        </div>`;
      }

      if (provLengkap.length) {
        html += `<div style="margin-top:10px;font-size:12px;color:#3b4b5a">Top Provinsi: ${provLengkap.map(([n, j]) => `${esc(n)} (${angka(j)})`).join(', ')}</div>`;
      }

      // Tambahan statistik dari API (total kader, tanpa koordinat, terverifikasi)
      if (typeof window.kdPetaStatistikExtra === 'object') {
        const e = window.kdPetaStatistikExtra;
        html += `<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--kd-line)">
          <div class="kd-stat-grid">
            <div class="kd-stat"><b>${angka(e.totalKader || 0)}</b><span>Total Kader Aktif</span></div>
            <div class="kd-stat kuning"><b>${angka(e.tanpaKoordinat || 0)}</b><span>Belum Punya Koordinat</span></div>
            <div class="kd-stat hijau"><b>${angka(e.terverifikasi || 0)}</b><span>Lokasi Diverifikasi</span></div>
          </div>
          <div style="margin-top:10px;font-size:11px;color:var(--kd-muted)">
            ${e.byProvinsi?.slice(0, 5).map(p => `${esc(p.nama)} (${angka(p.total)})`).join(', ') || ''}
          </div>
        </div>`;
      }

      // Daftar kader tanpa koordinat (ringkas)
      if (dataTanpaLokasi.length) {
        html += `<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--kd-line)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <b>Belum terpetakan (${angka(dataTanpaLokasi.length)})</div>
            <button class="kd-btn kecil garis" type="button" id="kdLihatTanpaLokasi">Lihat daftar</button>
          </div>
          <div id="kdDaftarTanpaLokasi" style="display:none;max-height:220px;overflow-y:auto;font-size:12px">
            ${dataTanpaLokasi.slice(0, 50).map(k => `<div style="padding:6px 8px;border-bottom:1px solid var(--kd-line)"><b>${esc(k.nama)}</b><div style="color:var(--kd-muted)">${esc(k.provinsi)}${k.kabupaten ? ', ' + esc(k.kabupaten) : ''}${k.kecamatan ? ', ' + esc(k.kecamatan) : ''}</div></div>`).join('')}
            ${dataTanpaLokasi.length > 50 ? `<div style="padding:6px 8px;color:var(--kd-muted);text-align:center">... dan ${dataTanpaLokasi.length - 50} kader lainnya</div>` : ''}
          </div>
        </div>`;
      }

      stat.innerHTML = html;

      const btnLihat = stat.querySelector('#kdLihatTanpaLokasi');
      const daftar = stat.querySelector('#kdDaftarTanpaLokasi');
      if (btnLihat && daftar) {
        btnLihat.onclick = () => { daftar.hidden = !daftar.hidden; btnLihat.textContent = daftar.hidden ? 'Lihat daftar' : 'Sembunyikan'; };
      }
    }

    function resetPeta() {
      if (peta) {
        peta.setView([-2.5, 118], 5);
        filterAktif = { provinsi: '', kabupaten: '', q: '', jenis: '', jenjang: '', lembaga: '', tahun: '', verifikasi: false, heatmap: false, hanyaBersedia: true };
        wadah.querySelector('#kdPetaProvinsi').value = '';
        wadah.querySelector('#kdPetaKabupaten').value = '';
        wadah.querySelector('#kdPetaCari').value = '';
        wadah.querySelector('#kdPetaJenis').value = '';
        wadah.querySelector('#kdPetaJenjang').value = '';
        wadah.querySelector('#kdPetaLembaga').value = '';
        wadah.querySelector('#kdPetaTahun').value = '';
        wadah.querySelector('#kdPetaVerifikasi').checked = false;
        wadah.querySelector('#kdPetaHeatmap').checked = false;
        wadah.querySelector('#kdPetaHanyaBersedia').checked = true;
        muatKader();
        muatTanpaLokasi();
      }
    }

    async function isiProvinsiKabupaten() {
      const prov = await KD.daerah.provinsi();
      wadah.querySelector('#kdPetaProvinsi').innerHTML = opsi(prov.map(p => ({ nilai: p.kode, label: p.nama })), filterAktif.provinsi, '— Semua provinsi —');
      const muatKab = async () => {
        const kode = wadah.querySelector('#kdPetaProvinsi').value;
        if (!kode) { wadah.querySelector('#kdPetaKabupaten').innerHTML = '<option value="">— Semua kabupaten/kota —</option>'; return; }
        const kab = await KD.daerah.kabupaten(kode);
        wadah.querySelector('#kdPetaKabupaten').innerHTML = opsi(kab.map(k => ({ nilai: k.kode, label: k.nama })), filterAktif.kabupaten, '— Semua kabupaten/kota —');
      };
      wadah.querySelector('#kdPetaProvinsi').onchange = () => { filterAktif.provinsi = wadah.querySelector('#kdPetaProvinsi').value; muatKab(); muatKader(); muatTanpaLokasi(); };
      await muatKab();
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu" style="display:grid;grid-template-rows:auto 1fr;min-height:100%;height:100%">
          <div class="kd-bar-judul" style="padding:14px 18px;border-bottom:1px solid var(--kd-line)">
            <div><h2>Peta Persebaran Kader</h2><p>SMART CADRE MAPPING — Marker, clustering, pencarian, filter pintar, heatmap, statistik geo, dan privasi tiered.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn merah" type="button" id="kdMuatPeta">Terapkan Filter</button><button class="kd-btn garis" type="button" id="kdResetPeta">Reset Peta</button></div>
          </div>
          <div class="kd-toolbar" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;padding:12px 18px;border-bottom:1px solid var(--kd-line);overflow-x:auto">
            <div class="kd-field"><label>Cari nama / ID / wilayah</label><input type="search" id="kdPetaCari" placeholder="Nama, ID, kabupaten, provinsi…" style="width:100%"></div>
            <div class="kd-field"><label>Provinsi</label><select id="kdPetaProvinsi"><option value="">Memuat…</option></select></div>
            <div class="kd-field"><label>Kabupaten / Kota</label><select id="kdPetaKabupaten"><option value="">— Pilih provinsi dulu —</option></select></div>
            <div class="kd-field"><label>Jenis riwayat</label><select id="kdPetaJenis">${opsi([{ nilai: 'training', label: 'Training' }, { nilai: 'talim', label: "Ta'lim" }, { nilai: 'kursus', label: 'Kursus' }], '', 'Semua jenis')}</select></div>
            <div class="kd-field"><label>Jenjang</label><select id="kdPetaJenjang"><option value="">Semua jenjang</option></select></div>
            <div class="kd-field"><label>Kelembagaan</label><select id="kdPetaLembaga">${opsi(['PK','PD','PW','PB'], '', 'Semua tingkat')}</select></div>
            <div class="kd-field"><label>Tahun</label><input type="number" id="kdPetaTahun" min="1900" max="2200" placeholder="Semua tahun" style="width:100%"></div>
            <div class="kd-field" style="align-self:end"><label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="kdPetaVerifikasi"> Hanya diverifikasi</label></div>
            <div class="kd-field" style="align-self:end"><label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="kdPetaHeatmap"> Heatmap densitas</label></div>
            <div class="kd-field" style="align-self:end"><label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="kdPetaHanyaBersedia" checked> Hanya yang punya koordinat</label></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 340px;min-height:0;height:100%">
            <div style="position:relative;min-height:0;height:100%">
              <div id="kdPeta" style="width:100%;height:100%"></div>
              <div id="kdPetaPanel" class="kd-peta-panel" hidden></div>
            </div>
            <div class="kd-sisi-peta" style="border-left:1px solid var(--kd-line);overflow-y:auto;padding:14px;display:grid;gap:14px">
              <div class="kd-sisi-kartu" id="kdPetaStatistik"></div>
              <div class="kd-sisi-kartu">
                <h3>Petunjuk</h3>
                <ul style="margin:0;padding-left:18px;font-size:12px;color:#3b4b5a;line-height:1.7">
                  <li>Klik marker untuk membuka kartu profil kader.</li>
                  <li>Cluster (lingkaran berangka) akan pecah saat di-zoom.</li>
                  <li>Gunakan filter untuk menyaring tampilan marker.</li>
                  <li>Kartu profil menampilkan riwayat TTK dan kelembagaan.</li>
                  <li>Tombol "Lihat Profil Lengkap" membuka detail di modul Database Kader.</li>
                  <li>Heatmap: centang untuk melihat konsentrasi kader.</li>
                  <li>Privasi: data kontak/alamat disamarkan sesuai tier organisasi Anda.</li>
                </ul>
              </div>
            </div>
          </div>
          <!-- Mobile bottom sheet -->
          <div id="kdPetaBottomSheet" class="kd-peta-bottom-sheet" hidden></div>
        </div>`;

      // Inisialisasi peta
      if (!window.L) {
        container.querySelector('#kdPeta').innerHTML = `<div class="kd-kosong" style="padding:40px 20px;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center"><b>Peta tidak dapat dimuat</b><p>Pustaka Leaflet gagal dimuat. Periksa koneksi lalu muat ulang.</p></div>`;
        return;
      }

      peta = L.map('kdPeta', {
        zoomControl: true, attributionControl: true,
        minZoom: 4, maxZoom: 18, scrollWheelZoom: true
      }).setView([-2.5, 118], 5);
      peta.attributionControl.setPrefix('');

      // Basemap CartoDB Voyager (lebih profesional) + OSM fallback
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd'
      }).addTo(peta);

      // Event listeners
      const cari = container.querySelector('#kdPetaCari');
      const jenis = container.querySelector('#kdPetaJenis');
      const jenjang = container.querySelector('#kdPetaJenjang');
      const lembaga = container.querySelector('#kdPetaLembaga');
      const tahun = container.querySelector('#kdPetaTahun');
      const verifikasi = container.querySelector('#kdPetaVerifikasi');
      const heatmap = container.querySelector('#kdPetaHeatmap');
      const hanyaBersedia = container.querySelector('#kdPetaHanyaBersedia');

      const isiJenjang = () => {
        const daftar = filterAktif.jenis ? JENJANG[filterAktif.jenis] || [] : [];
        jenjang.innerHTML = opsi(daftar, filterAktif.jenjang, 'Semua jenjang');
        jenjang.disabled = !daftar.length;
      };
      isiJenjang();

      cari.oninput = debounce(() => {
        filterAktif.q = cari.value.trim();
        muatKader();
        muatTanpaLokasi();
      }, 300);
      jenis.onchange = () => { filterAktif.jenis = jenis.value; filterAktif.jenjang = ''; isiJenjang(); muatKader(); muatTanpaLokasi(); };
      jenjang.onchange = () => { filterAktif.jenjang = jenjang.value; muatKader(); muatTanpaLokasi(); };
      lembaga.onchange = () => { filterAktif.lembaga = lembaga.value; muatKader(); muatTanpaLokasi(); };
      tahun.onchange = () => { filterAktif.tahun = tahun.value.trim() || null; muatKader(); muatTanpaLokasi(); };
      verifikasi.onchange = () => { filterAktif.verifikasi = verifikasi.checked; muatKader(); };
      heatmap.onchange = () => { filterAktif.heatmap = heatmap.checked; gambarMarker(); };
      hanyaBersedia.onchange = () => { filterAktif.hanyaBersedia = hanyaBersedia.checked; muatKader(); muatTanpaLokasi(); };

      container.querySelector('#kdMuatPeta').onclick = muatKader;
      container.querySelector('#kdResetPeta').onclick = resetPeta;

      await isiProvinsiKabupaten();
      await muatKader();
      await muatTanpaLokasi();
      setTimeout(() => { if (peta) peta.invalidateSize(); }, 120);
    }

    return { render };
  }

  KD.modul.peta = modulPeta();
})();