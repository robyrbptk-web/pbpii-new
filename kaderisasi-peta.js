/**
 * Modul Peta Persebaran Kader.
 *
 * Sumber titik: agregat administrasi dari RPC pii_kader_peta (provinsi dan
 * kabupaten/kota). Tidak ada titik koordinat pribadi, alamat rumah, atau lokasi
 * acak. Batas provinsi memakai assets/geo/idn-prov.geo.json yang sudah ada.
 *
 * Lima provinsi baru belum memiliki poligon pada berkas geo tersebut. Provinsi
 * itu tetap ditampilkan angka dan namanya di panel samping, tanpa menggambar
 * bentuk palsu.
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, angka, opsi, toast } = KD;

  const GEO_URL = '/assets/geo/idn-prov.geo.json';

  const ALIAS = {
    jakartaraya: 'dkijakarta',
    jakarta: 'dkijakarta',
    dkijakarta: 'dkijakarta',
    yogyakarta: 'diyogyakarta',
    diyogyakarta: 'diyogyakarta',
    bangkabelitung: 'kepulauanbangkabelitung',
    kepulauanbangkabelitung: 'kepulauanbangkabelitung',
    kepulauanriau: 'kepulauanriau',
    nusatenggarabarat: 'nusatenggarabarat',
    nusatenggaratimur: 'nusatenggaratimur'
  };

  function normal(nama) {
    const dasar = String(nama || '')
      .toLowerCase()
      .replace(/provinsi|propinsi/g, '')
      .replace(/[^a-z]/g, '');
    return ALIAS[dasar] || dasar;
  }

  const JENJANG = {
    training: ['LBT', 'LIT', 'LAT'],
    talim: ["Ta'lim Awwal", "Ta'lim Wusthom", "Ta'lim Ali"],
    kursus: [
      'KP2M/KP3M', 'Pendidikan Instruktur Dasar', 'Latihan Brigade Tingkat Dasar',
      'Isteecomah 1', 'Isteecomah 2', 'Isteecomah 3'
    ]
  };

  const ui = { tahun: '', jenis: '', jenjang: '', lembaga: '', aktif: '', q: '' };

  function modulPeta() {
    let wadah = null;
    let peta = null;
    let lapisan = null;
    let data = { total: 0, provinsi: [], kabupaten: [] };
    let fiturPeta = [];
    let namaGeo = new Set();
    let provinsiAktif = '';

    function warna(total, maks) {
      if (!total) return '#e7edf4';
      const rasio = maks > 0 ? total / maks : 0;
      if (rasio > 0.66) return '#a92b23';
      if (rasio > 0.4) return '#c7352b';
      if (rasio > 0.2) return '#df7a4f';
      if (rasio > 0.08) return '#eab664';
      return '#f1d79a';
    }

    function semuaProvinsi() {
      const hasil = new Map();
      (data.provinsi || []).forEach((p) => {
        hasil.set(normal(p.nama) || p.kode, {
          kode: p.kode, nama: p.nama, total: Number(p.total) || 0,
          training: Number(p.training) || 0, talim: Number(p.talim) || 0,
          kursus: Number(p.kursus) || 0, lembaga: Number(p.lembaga) || 0
        });
      });
      fiturPeta.forEach((f) => {
        const kunci = normal(f.properties.name);
        if (!hasil.has(kunci)) {
          hasil.set(kunci, { kode: '', nama: f.properties.name, total: 0, training: 0, talim: 0, kursus: 0, lembaga: 0 });
        }
      });
      return [...hasil.values()].sort((a, b) => b.total - a.total || a.nama.localeCompare(b.nama, 'id'));
    }

    function gambarPeta() {
      if (!window.L) {
        KD.el('kdPeta').innerHTML = `<div class="kd-kosong" style="padding:40px 20px"><b>Peta tidak dapat dimuat</b>Pustaka peta gagal dimuat. Periksa koneksi lalu muat ulang.</div>`;
        return;
      }
      const maks = Math.max(...(data.provinsi || []).map((p) => Number(p.total) || 0), 1);
      const petaData = new Map();
      (data.provinsi || []).forEach((p) => petaData.set(normal(p.nama), p));

      if (!peta) {
        peta = L.map('kdPeta', {
          zoomControl: true, attributionControl: true,
          minZoom: 3, maxZoom: 9, scrollWheelZoom: true
        }).setView([-2.5, 118], 5);
        peta.attributionControl.setPrefix('');
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 18,
          attribution: '&copy; OpenStreetMap'
        }).addTo(peta);
      }
      if (lapisan) { lapisan.remove(); lapisan = null; }

      lapisan = L.geoJSON({ type: 'FeatureCollection', features: fiturPeta }, {
        style: (f) => {
          const d = petaData.get(normal(f.properties.name));
          const total = d ? Number(d.total) || 0 : 0;
          return {
            fillColor: warna(total, maks),
            weight: 1,
            color: '#ffffff',
            dashArray: '',
            fillOpacity: total ? 0.88 : 0.55
          };
        },
        onEachFeature: (f, layer) => {
          const d = petaData.get(normal(f.properties.name));
          const nama = d ? d.nama : f.properties.name;
          const total = d ? Number(d.total) || 0 : 0;
          layer.bindTooltip(`${esc(nama)} · ${angka(total)} kader`, { sticky: true });
          layer.on('mouseover', () => layer.setStyle({ weight: 2.4, color: '#0b2743' }));
          layer.on('mouseout', () => layer.setStyle({ weight: 1, color: '#ffffff' }));
          layer.on('click', () => {
            if (d) pilihProvinsi(d.kode, true);
            else {
              KD.el('kdPetaDetail').innerHTML = `<h3>${esc(nama)}</h3><p>Belum ada kader dengan wilayah terisi di provinsi ini.</p>`;
            }
          });
        }
      }).addTo(peta);

      if (fiturPeta.length) {
        try { peta.fitBounds(lapisan.getBounds(), { padding: [10, 10] }); } catch (e) { /* diabaikan */ }
      }
    }

    function gambarDaftar() {
      const daftar = semuaProvinsi();
      const maks = Math.max(...daftar.map((p) => p.total), 1);
      const cocok = ui.q ? daftar.filter((p) => p.nama.toLowerCase().includes(ui.q.toLowerCase())) : daftar;
      const denganGeo = cocok.filter((p) => namaGeo.has(normal(p.nama)) || (p.kode && namaGeo.has(p.kode)));
      const tanpaGeo = cocok.filter((p) => !namaGeo.has(normal(p.nama)) && !(p.kode && namaGeo.has(p.kode)));

      const baris = (p, adaPeta) => `<button type="button" data-prov="${esc(p.kode || p.nama)}" data-nama="${esc(p.nama)}" ${adaPeta ? '' : 'data-tanpa-peta="1"'}>
        <span class="dot" style="background:${warna(p.total, maks)}"></span>
        <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.nama)}${adaPeta ? '' : ' <span class="kd-sel">(tanpa poligon)</span>'}</span>
        <b>${angka(p.total)}</b>
      </button>`;

      KD.el('kdDaftarProvinsi').innerHTML = denganGeo.map((p) => baris(p, true)).join('') ||
        '<div class="kd-sel" style="padding:10px">Tidak ada provinsi yang cocok.</div>';
      const kotakTanpa = KD.el('kdTanpaPeta');
      if (tanpaGeo.length) {
        kotakTanpa.hidden = false;
        kotakTanpa.innerHTML = `<h3>Tanpa batas peta</h3>
          <p>Provinsi berikut punya data tetapi belum ada poligon pada berkas batas administrasi. Angka tetap dihitung.</p>
          <div class="kd-daerah-list">${tanpaGeo.map((p) => baris(p, false)).join('')}</div>`;
      } else {
        kotakTanpa.hidden = true;
      }
      KD.el('kdPetaJumlah').textContent = angka(data.total);

      KD.$$('#kdDaftarProvinsi [data-prov], #kdTanpaPeta [data-prov]').forEach((b) => {
        b.onclick = () => {
          if (b.dataset.tanpaPeta) {
            pilihProvinsi(b.dataset.prov, false, b.dataset.nama);
          } else {
            pilihProvinsi(b.dataset.prov, true, b.dataset.nama);
          }
        };
      });
    }

    function pilihProvinsi(kode, zoom, nama) {
      provinsiAktif = kode;
      const prov = (data.provinsi || []).find((p) => String(p.kode) === String(kode)) ||
        { nama: nama || kode, total: 0 };
      const kab = (data.kabupaten || []).filter((k) => String(k.kode).slice(0, 2) === String(kode).slice(0, 2));
      const maksKab = Math.max(...kab.map((k) => Number(k.total) || 0), 1);

      KD.el('kdPetaDetail').innerHTML = `
        <h3>${esc(prov.nama || nama || kode)}</h3>
        <p>${angka(prov.total)} kader terdata di provinsi ini.</p>
        <div class="kd-ikan" style="margin-bottom:10px">
          <span>Training ${angka(prov.training || 0)}</span>
          <span>Ta'lim ${angka(prov.talim || 0)}</span>
          <span>Kursus ${angka(prov.kursus || 0)}</span>
          <span>Kelembagaan ${angka(prov.lembaga || 0)}</span>
        </div>
        <h3 style="font-size:12px;margin-top:12px">Kabupaten/Kota</h3>
        ${kab.length ? `<div class="kd-daerah-list">${kab.sort((a, b) => b.total - a.total).map((k) => `
          <div style="display:flex;gap:8px;align-items:center;padding:5px 2px;font-size:12px">
            <span class="dot" style="width:8px;height:8px;border-radius:50%;background:${warna(k.total, maksKab)}"></span>
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(k.nama)}</span>
            <b style="margin-left:auto;color:#0b2743">${angka(k.total)}</b>
          </div>`).join('')}</div>` : '<p class="kd-sel">Belum ada data kabupaten/kota untuk provinsi ini.</p>'}`;

      if (zoom && peta && lapisan) {
        let batas = null;
        lapisan.eachLayer((layer) => {
          if (layer.feature && normal(layer.feature.properties.name) === normal(prov.nama)) batas = layer;
        });
        if (batas) peta.fitBounds(batas.getBounds(), { padding: [20, 20] });
      }
    }

    async function muat() {
      const tombol = wadah.querySelector('#kdMuatPeta');
      if (tombol) { tombol.disabled = true; tombol.textContent = 'Memuat…'; }
      try {
        const badan = {};
        if (ui.tahun) badan.tahun = ui.tahun;
        if (ui.jenis) badan.jenis = ui.jenis;
        if (ui.jenjang) badan.jenjang = ui.jenjang;
        if (ui.lembaga) badan.lembaga = ui.lembaga;
        if (ui.aktif === '1') badan.lembagaAktif = true;
        if (ui.aktif === '0') badan.lembagaAktif = false;
        data = await api('peta', badan);
        gambarPeta();
        gambarDaftar();
        KD.el('kdPetaDetail').innerHTML = `<h3>Ringkasan Peta</h3>
          <p>${angka(data.total)} kader pada filter ini, tersebar di ${angka((data.provinsi || []).length)} provinsi.</p>
          <p class="kd-sel">Pilih provinsi pada peta atau daftar untuk melihat kabupaten/kota.</p>`;
        if (provinsiAktif) {
          const ada = (data.provinsi || []).find((p) => String(p.kode) === String(provinsiAktif));
          if (ada) pilihProvinsi(ada.kode, false);
        }
      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        toast(error.message, true);
      } finally {
        if (tombol) { tombol.disabled = false; tombol.textContent = 'Terapkan'; }
      }
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Peta Persebaran Kader</h2><p>Agregat per provinsi dan kabupaten/kota. Tidak ada lokasi pribadi atau titik acak.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn merah" type="button" id="kdMuatPeta">Terapkan</button></div>
          </div>
          <div class="kd-toolbar">
            <div class="kd-field"><label>Tahun riwayat</label><input id="kdPetaTahun" inputmode="numeric" maxlength="4" placeholder="Semua tahun" value="${esc(ui.tahun)}"></div>
            <div class="kd-field"><label>Jenis riwayat</label><select id="kdPetaJenis">${opsi([{ nilai: 'training', label: 'Training' }, { nilai: 'talim', label: "Ta'lim" }, { nilai: 'kursus', label: 'Kursus' }], ui.jenis, 'Semua jenis')}</select></div>
            <div class="kd-field"><label>Jenjang</label><select id="kdPetaJenjang"><option value="">Semua jenjang</option></select></div>
            <div class="kd-field"><label>Kelembagaan</label><select id="kdPetaLembaga">${opsi(['PK', 'PD', 'PW', 'PB'], ui.lembaga, 'Semua tingkat')}</select></div>
            <div class="kd-field"><label>Status jabatan</label><select id="kdPetaAktif"><option value="">Semua</option><option value="1">Masih menjabat</option><option value="0">Sudah selesai</option></select></div>
          </div>
          <div class="kd-peta-layout">
            <div class="kd-peta-kotak">
              <div id="kdPeta"></div>
              <div class="kd-peta-legenda"><i></i><span>Rendah</span><span style="color:#a92b23;font-weight:800">Tinggi</span></div>
            </div>
            <div class="kd-sisi-peta">
              <div class="kd-sisi-kartu">
                <h3>Total pada filter</h3>
                <p><b id="kdPetaJumlah" style="font-size:26px;color:#0b2743">0</b> kader</p>
                <div class="kd-field" style="margin:0"><label>Cari provinsi</label><input id="kdCariProvinsi" type="search" placeholder="Nama provinsi…" value="${esc(ui.q)}"></div>
              </div>
              <div class="kd-sisi-kartu">
                <h3>Daftar Provinsi</h3>
                <p>Klik untuk menyorot wilayah dan melihat kabupaten/kota.</p>
                <div class="kd-daerah-list" id="kdDaftarProvinsi"></div>
              </div>
              <div class="kd-sisi-kartu" id="kdTanpaPeta" hidden></div>
              <div class="kd-sisi-kartu" id="kdPetaDetail"></div>
            </div>
          </div>
        </div>`;

      const jenis = container.querySelector('#kdPetaJenis');
      const jenjang = container.querySelector('#kdPetaJenjang');
      const tahun = container.querySelector('#kdPetaTahun');
      const lembaga = container.querySelector('#kdPetaLembaga');
      const aktif = container.querySelector('#kdPetaAktif');
      const cari = container.querySelector('#kdCariProvinsi');
      aktif.value = ui.aktif;

      const isiJenjang = () => {
        const daftar = ui.jenis ? JENJANG[ui.jenis] || [] : [];
        jenjang.innerHTML = opsi(daftar, ui.jenjang, 'Semua jenjang');
        jenjang.disabled = !daftar.length;
      };
      isiJenjang();

      jenis.onchange = () => { ui.jenis = jenis.value; ui.jenjang = ''; isiJenjang(); };
      jenjang.onchange = () => { ui.jenjang = jenjang.value; };
      tahun.onchange = () => { ui.tahun = tahun.value.trim(); };
      lembaga.onchange = () => { ui.lembaga = lembaga.value; };
      aktif.onchange = () => { ui.aktif = aktif.value; };
      cari.oninput = KD.debounce(() => { ui.q = cari.value.trim(); gambarDaftar(); }, 220);
      container.querySelector('#kdMuatPeta').onclick = muat;

      try {
        const geo = await fetch(GEO_URL, { credentials: 'same-origin' }).then((r) => {
          if (!r.ok) throw new Error('Berkas batas wilayah tidak tersedia.');
          return r.json();
        });
        fiturPeta = (geo.features || []).filter((f) => f.geometry);
        namaGeo = new Set(fiturPeta.map((f) => normal(f.properties.name)));
      } catch (error) {
        fiturPeta = [];
        toast('Batas provinsi gagal dimuat; daftar angka tetap tersedia.', true);
      }
      await muat();
      setTimeout(() => { if (peta) peta.invalidateSize(); }, 120);
    }

    return { render };
  }

  KD.modul.peta = modulPeta();
  KD.normalProvinsi = normal;
})();
