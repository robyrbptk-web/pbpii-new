/**
 * Modul Peta Persebaran Kader (versi marker + clustering + kartu profil).
 * - Menampilkan marker per kader (dengan foto/avatar)
 * - Clustering untuk area padat
 * - Kartu profil saat marker diklik
 * - Pencarian nama/ID/wilayah/TTK/kelembagaan
 * - Statistik real-time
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

  function modulPeta() {
    let wadah = null;
    let peta = null;
    let markers = L.layerGroup();
    let clusterLayer = null;
    let dataKader = [];
    let filterAktif = { provinsi: '', kabupaten: '', q: '', jenis: '', jenjang: '', lembaga: '', tahun: '', hanyaBersedia: true };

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
      // Avatar inisial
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
              <span class="kd-badge hijau">${k.diverifikasi ? 'Lokasi diverifikasi' : 'Lokasi belum diverifikasi'}</span>
              <span class="kd-badge abu">Akurasi: ${esc(k.akurasi || '—')}</span>
            </div>
            <div style="font-size:13px;color:#3b4b5a;line-height:1.6">
              <div><b>Domisili:</b> ${esc(k.kelurahan || '')}${k.kecamatan ? ', ' + esc(k.kecamatan) : ''}${k.kabupaten ? ', ' + esc(k.kabupaten) : ''}${k.provinsi ? ', ' + esc(k.provinsi) : ''}</div>
              <div><b>Alamat:</b> ${esc(k.alamat || '—')}</div>
              <div><b>No. HP:</b> ${esc(k.telepon || '—')}</div>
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
        gambarMarker();
        updateStatistik();
      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        toast(error.message, true);
      } finally {
        if (tombol) { tombol.disabled = false; tombol.textContent = 'Terapkan Filter'; }
      }
    }

    function gambarMarker() {
      if (!window.L || !peta) return;
      markers.clearLayers();
      if (clusterLayer) { peta.removeLayer(clusterLayer); clusterLayer = null; }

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

      if (dataKader.length) {
        try { peta.fitBounds(clusterLayer.getBounds(), { padding: [20, 20] }); } catch (e) {}
      }
      updateStatistik();
    }

    function tampilkanKartu(k) {
      const panel = wadah.querySelector('#kdPetaPanel');
      if (!panel) return;
      panel.innerHTML = buatKartuProfil(k);
      panel.hidden = false;
      panel.querySelector('[data-lihat-profil]').onclick = () => {
        tutupModal();
        // Navigasi ke modul kader dengan filter ID
        KD.pindah('kader', true);
        setTimeout(() => {
          const input = document.querySelector('#kdCariKader');
          if (input) { input.value = k.kader_id; input.dispatchEvent(new Event('input')); }
        }, 200);
      };
      panel.querySelector('[data-tutup-kartu]').onclick = () => { panel.hidden = true; panel.innerHTML = ''; };
    }

    function updateStatistik() {
      const stat = wadah.querySelector('#kdPetaStatistik');
      if (!stat) return;
      const total = dataKader.length;
      const byProv = {};
      const byKab = {};
      const byRole = {};
      dataKader.forEach(k => {
        byProv[k.provinsi] = (byProv[k.provinsi] || 0) + 1;
        byKab[k.kabupaten] = (byKab[k.kabupaten] || 0) + 1;
        byRole[k.role] = (byRole[k.role] || 0) + 1;
      });
      const provLengkap = Object.entries(byProv).sort((a, b) => b[1] - a[1]).slice(0, 5);
      stat.innerHTML = `
        <div class="kd-stat-grid">
          <div class="kd-stat"><b>${angka(total)}</b><span>Kader Terpetakan</span></div>
          <div class="kd-stat"><b>${angka(Object.keys(byProv).length)}</b><span>Provinsi</span></div>
          <div class="kd-stat"><b>${angka(Object.keys(byKab).length)}</b><span>Kab/Kota</span></div>
        </div>
        <div style="margin-top:10px;font-size:12px">
          ${Object.entries(byRole).map(([r, j]) => `<span class="kd-badge" style="background:${warnaTier(r)}22;color:${warnaTier(r)};border-color:${warnaTier(r)}44">${ROLE_LABEL[r] || r}: ${angka(j)}</span>`).join(' ')}
        </div>
        ${provLengkap.length ? `<div style="margin-top:10px;font-size:12px;color:#3b4b5a">Top Provinsi: ${provLengkap.map(([n, j]) => `${esc(n)} (${angka(j)})`).join(', ')}</div>` : ''}
      `;
    }

    function resetPeta() {
      if (peta) {
        peta.setView([-2.5, 118], 5);
        filterAktif = { provinsi: '', kabupaten: '', q: '', jenis: '', jenjang: '', lembaga: '', tahun: '', hanyaBersedia: true };
        wadah.querySelector('#kdPetaProvinsi').value = '';
        wadah.querySelector('#kdPetaKabupaten').value = '';
        wadah.querySelector('#kdPetaCari').value = '';
        wadah.querySelector('#kdPetaJenis').value = '';
        wadah.querySelector('#kdPetaJenjang').value = '';
        wadah.querySelector('#kdPetaLembaga').value = '';
        wadah.querySelector('#kdPetaTahun').value = '';
        wadah.querySelector('#kdPetaHanyaBersedia').checked = true;
        muatKader();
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
      wadah.querySelector('#kdPetaProvinsi').onchange = () => { filterAktif.provinsi = wadah.querySelector('#kdPetaProvinsi').value; muatKab(); muatKader(); };
      await muatKab();
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu" style="display:grid;grid-template-rows:auto 1fr;min-height:100%;height:100%">
          <div class="kd-bar-judul" style="padding:14px 18px;border-bottom:1px solid var(--kd-line)">
            <div><h2>Peta Persebaran Kader</h2><p>Marker lokasi kader, clustering, pencarian, dan kartu profil interaktif.</p></div>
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
                </ul>
              </div>
            </div>
          </div>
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
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(peta);

      // Event listeners
      const cari = container.querySelector('#kdPetaCari');
      const jenis = container.querySelector('#kdPetaJenis');
      const jenjang = container.querySelector('#kdPetaJenjang');
      const lembaga = container.querySelector('#kdPetaLembaga');
      const tahun = container.querySelector('#kdPetaTahun');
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
      }, 300);
      jenis.onchange = () => { filterAktif.jenis = jenis.value; filterAktif.jenjang = ''; isiJenjang(); muatKader(); };
      jenjang.onchange = () => { filterAktif.jenjang = jenjang.value; muatKader(); };
      lembaga.onchange = () => { filterAktif.lembaga = lembaga.value; muatKader(); };
      tahun.onchange = () => { filterAktif.tahun = tahun.value.trim() || null; muatKader(); };
      hanyaBersedia.onchange = () => { filterAktif.hanyaBersedia = hanyaBersedia.checked; muatKader(); };

      container.querySelector('#kdMuatPeta').onclick = muatKader;
      container.querySelector('#kdResetPeta').onclick = resetPeta;

      await isiProvinsiKabupaten();
      await muatKader();
      setTimeout(() => { if (peta) peta.invalidateSize(); }, 120);
    }

    return { render };
  }

  KD.modul.peta = modulPeta();
})();