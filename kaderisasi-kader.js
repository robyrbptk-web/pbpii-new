/**
 * Modul Database Kader + detail kader (biodata, riwayat TTK, kelembagaan,
 * program). Seluruh penulisan dikirim ke /api/kaderisasi dan divalidasi ulang
 * di server; modul ini hanya menyusun formulir dan menampilkan hasil.
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, angka, tanggal, opsi, toast, bukaModal, tutupModal, konfirmasi } = KD;

  const JENJANG = {
    training: ['LBT', 'LIT', 'LAT'],
    talim: ["Ta'lim Awwal", "Ta'lim Wusthom", "Ta'lim Ali"],
    kursus: [
      'KP2M/KP3M', 'Pendidikan Instruktur Dasar', 'Latihan Brigade Tingkat Dasar',
      'Isteecomah 1', 'Isteecomah 2', 'Isteecomah 3'
    ]
  };
  const STATUS_TTK = ['lulus', 'selesai', 'mengikuti', 'terdaftar', 'tidak_lulus'];
  const STATUS_LABEL = {
    lulus: 'Lulus', selesai: 'Selesai', mengikuti: 'Mengikuti',
    terdaftar: 'Terdaftar', tidak_lulus: 'Tidak Lulus'
  };
  const JENIS_LABEL = { training: 'Training', talim: "Ta'lim", kursus: 'Kursus' };
  const AKURASI_LABEL = {
    alamat: 'Alamat lengkap', kelurahan: 'Kelurahan', kecamatan: 'Kecamatan',
    kabupaten: 'Kabupaten/Kota', manual: 'Manual'
  };

  const ui = KD.uiKader = {
    q: '', provinsi: '', kabupaten: '', arsip: false, halaman: 1, perHalaman: 25,
    total: 0
  };

  let provinsiCache = null;
  const kabupatenCache = new Map();

  async function provinsi() {
    if (!provinsiCache) {
      const data = await KD.wilayah('provinces');
      provinsiCache = data.map((p) => ({ kode: String(p.code), nama: p.name }))
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    }
    return provinsiCache;
  }

  async function kabupaten(kode) {
    if (!kode) return [];
    if (!kabupatenCache.has(kode)) {
      const data = await KD.wilayah('regencies', kode);
      kabupatenCache.set(kode, data.map((k) => ({ kode: String(k.code), nama: k.name }))
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')));
    }
    return kabupatenCache.get(kode);
  }

  async function kecamatan(kode) {
    if (!kode) return [];
    const data = await KD.wilayah('districts', kode);
    return data.map((k) => ({ kode: String(k.code), nama: k.name }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }

  KD.daerah = { provinsi, kabupaten, kecamatan };

  /* ------------------------------------------------------------- formulir */

  async function isiWilayah(pilihan, profil) {
    const pilihProv = pilihan.querySelector('[name=provinsi_kode]');
    if (!pilihProv) return;
    const daftarProv = await provinsi();
    pilihProv.innerHTML = opsi(daftarProv.map((p) => ({ nilai: p.kode, label: p.nama })), profil.provinsi_kode, '— Pilih provinsi —');
    pilihProv.dataset.nama = profil.provinsi_nama || '';
    const pilihKab = pilihan.querySelector('[name=kabupaten_kode]');
    const pilihKec = pilihan.querySelector('[name=kecamatan_kode]');

    const muatKab = async (kodeProv, kodeKab, kodeKec) => {
      if (!pilihKab) return;
      if (!kodeProv) {
        pilihKab.innerHTML = '<option value="">— Pilih kabupaten/kota —</option>';
        if (pilihKec) pilihKec.innerHTML = '<option value="">— Pilih kecamatan —</option>';
        return;
      }
      const daftar = await kabupaten(kodeProv);
      pilihKab.innerHTML = opsi(daftar.map((k) => ({ nilai: k.kode, label: k.nama })), kodeKab, '— Pilih kabupaten/kota —');
      if (pilihKec) await muatKec(kodeKab || pilihKab.value, kodeKec);
    };
    const muatKec = async (kodeKab, kodeKec) => {
      if (!pilihKec) return;
      if (!kodeKab) { pilihKec.innerHTML = '<option value="">— Pilih kecamatan —</option>'; return; }
      try {
        const daftar = await kecamatan(kodeKab);
        pilihKec.innerHTML = opsi(daftar.map((k) => ({ nilai: k.kode, label: k.nama })), kodeKec, '— Pilih kecamatan —');
      } catch (e) {
        pilihKec.innerHTML = '<option value="">— Pilih kecamatan —</option>';
      }
    };

    pilihProv.onchange = () => muatKab(pilihProv.value);
    if (pilihKab) pilihKab.onchange = () => muatKec(pilihKab.value);
    if (profil.provinsi_kode) await muatKab(profil.provinsi_kode, profil.kabupaten_kode, profil.kecamatan_kode);
  }

  async function formKader(data, setelah) {
    const kader = data || {};
    const profil = kader.profil || {};
    const fotoUrl = profil.foto || '';
    bukaModal({
      judul: kader.id ? 'Ubah Data Kader' : 'Tambah Kader',
      sub: 'Biodata disimpan satu kali; program dan riwayat menempel pada kader yang sama.',
      isi: `<form id="kdFormKader" novalidate>
        <div class="kd-grid2">
          <div class="kd-field penuh">
            <label>Foto profil *</label>
            <div class="kd-foto-wrap">
              <div class="kd-foto-isi">
                <div class="kd-foto-ph" id="kdFotoPlaceholder">Pilih foto profil</div>
                <img class="kd-foto-img" id="kdFotoImg" alt="Foto profil">
              </div>
              <button class="kd-foto-btn" type="button" id="kdFotoPilih">📷</button>
              <input class="kd-foto-input" type="file" name="foto_file" accept="image/*" id="kdFotoFile">
              <p class="kd-foto-hint">Format JPG/PNG, maksimal 2 MB. Dikosongkan jika tidak ingin memasang foto.</p>
            </div>
            <input type="hidden" name="foto" value="${esc(fotoUrl)}">
          </div>
          <div class="kd-field"><label>Nama lengkap *</label><input name="nama" maxlength="120" required value="${esc(kader.nama || '')}" placeholder="Nama sesuai identitas"></div>
          <div class="kd-field"><label>Email</label><input name="email" type="email" maxlength="254" value="${esc(kader.email || '')}" placeholder="nama@contoh.com"></div>
          <div class="kd-field"><label>Jenis kelamin</label><select name="jenis_kelamin">${opsi([{ nilai: 'L', label: 'Laki-laki' }, { nilai: 'P', label: 'Perempuan' }], profil.jenis_kelamin, '— Pilih —')}</select></div>
          <div class="kd-field"><label>No. HP / WhatsApp</label><input name="telepon" inputmode="tel" maxlength="30" value="${esc(profil.telepon || '')}" placeholder="08xxxxxxxxxx"></div>
          <div class="kd-field"><label>Tempat lahir</label><input name="tempat_lahir" maxlength="100" value="${esc(profil.tempat_lahir || '')}"></div>
          <div class="kd-field"><label>Tanggal lahir</label><input name="tanggal_lahir" type="date" value="${esc(profil.tanggal_lahir || '')}"></div>
          <div class="kd-field penuh"><label>Alamat</label><textarea name="alamat" maxlength="400" rows="2">${esc(profil.alamat || '')}</textarea></div>
          <div class="kd-field"><label>Provinsi</label><select name="provinsi_kode"><option value="">Memuat…</option></select></div>
          <div class="kd-field"><label>Kabupaten / Kota</label><select name="kabupaten_kode"><option value="">— Pilih kabupaten/kota —</option></select></div>
          <div class="kd-field"><label>Kecamatan</label><select name="kecamatan_kode"><option value="">— Pilih kecamatan —</option></select></div>
          <div class="kd-field"><label>Tahun masuk PII</label><input name="tahun_masuk_pii" inputmode="numeric" maxlength="4" value="${profil.tahun_masuk_pii || ''}" placeholder="2020"></div>
          <div class="kd-field"><label>Perguruan tinggi / sekolah</label><input name="perguruan_tinggi" maxlength="160" value="${esc(profil.perguruan_tinggi || '')}"></div>
          <div class="kd-field"><label>Fakultas</label><input name="fakultas" maxlength="120" value="${esc(profil.fakultas || '')}"></div>
          <div class="kd-field"><label>Program studi</label><input name="program_studi" maxlength="120" value="${esc(profil.program_studi || '')}"></div>
          <div class="kd-field penuh"><label>Catatan</label><textarea name="catatan" maxlength="400" rows="2">${esc(profil.catatan || kader.catatan || '')}</textarea></div>
        </div>
        ${kader.id ? '' : `<div class="kd-ttk" id="kdTtk">
          <div class="kd-ttk-kepala">
            <div>
              <b>Riwayat TTK</b>
              <p class="kd-info-kecil" style="margin:2px 0 0">Training, Ta'lim, dan Kursus yang sudah diikuti (tanggal dan lokasi pelaksanaan). Boleh dikosongkan.</p>
            </div>
            <button class="kd-btn garis" type="button" id="kdTambahTtk">+ Tambah baris</button>
          </div>
          <div id="kdTtkBaris"></div>
        </div>`}
        <label class="kd-info-kecil" style="display:flex;gap:8px;align-items:flex-start;margin-top:4px">
          <input type="checkbox" name="izinkanDuplikat" style="margin-top:2px">
          <span>Izinkan nomor HP yang sama dengan kader lain (hanya bila memang dua orang berbeda).</span>
        </label>
        <p id="kdFormKaderPesan" class="kd-info-kecil" role="alert" style="color:#91251d;margin:10px 0 0;min-height:16px"></p>
      </form>`,
      kaki: `<button class="kd-btn garis" type="button" data-tutup>Batal</button>
             <button class="kd-btn merah" type="submit" form="kdFormKader" id="kdSimpanKader">${kader.id ? 'Simpan Perubahan' : 'Tambah Kader'}</button>`
    });

    const form = KD.el('kdModalIsi').querySelector('#kdFormKader');
    KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;

    // Pratinjau foto
    const fotoFile = form.querySelector('#kdFotoFile');
    const fotoImg = form.querySelector('#kdFotoImg');
    const fotoPh = form.querySelector('#kdFotoPlaceholder');
    const fotoInputHidden = form.querySelector('input[name="foto"]');
    const fotoBtn = form.querySelector('#kdFotoPilih');
    if (fotoBtn) fotoBtn.onclick = () => fotoFile.click();
    if (fotoFile) {
      fotoFile.onchange = () => {
        const file = fotoFile.files[0];
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) {
          fotoInputHidden.value = '';
          fotoImg.classList.remove('pronto');
          fotoPh.textContent = 'Berkas terlalu besar (maks 2 MB).';
          fotoFile.value = '';
          return;
        }
        const reader = new FileReader();
        reader.onload = (ev) => {
          fotoInputHidden.value = ev.target.result;
          fotoImg.src = ev.target.result;
          fotoImg.classList.add('pronto');
          fotoPh.textContent = '';
        };
        reader.readAsDataURL(file);
      };
    }

    isiWilayah(form, profil).catch(() => {});

    // Riwayat TTK: baris dinamis (jenis → jenjang → tanggal → lokasi).
    const ttkBaris = form.querySelector('#kdTtkBaris');
    const ttkTambah = form.querySelector('#kdTambahTtk');
    const ttkHtml = () => `<div class="kd-ttk-baris" data-ttk>
      <div class="kd-field"><label>Jenis TTK *</label><select data-ttk-jenis>${opsi(
        [{ nilai: 'training', label: 'Training' }, { nilai: 'talim', label: "Ta'lim" }, { nilai: 'kursus', label: 'Kursus' }],
        '', '— Pilih jenis —')}</select></div>
      <div class="kd-field"><label>Jenjang *</label><select data-ttk-jenjang><option value="">— Pilih jenjang —</option></select></div>
      <div class="kd-field"><label>Tanggal pelaksanaan *</label><input data-ttk-tanggal type="date"></div>
      <div class="kd-field"><label>Lokasi pelaksanaan *</label><input data-ttk-lokasi maxlength="160" placeholder="Kota / tempat kegiatan"></div>
      <div class="kd-field"><label>Penyelenggara</label><input data-ttk-penyelenggara maxlength="160" placeholder="PB / PW / PD PII"></div>
      <button class="kd-ttk-hapus" type="button" data-ttk-hapus title="Hapus baris" aria-label="Hapus baris TTK">×</button>
    </div>`;
    if (ttkBaris && ttkTambah) {
      const isiJenjang = (baris, terpilih) => {
        const jenis = baris.querySelector('[data-ttk-jenis]').value;
        const pilih = baris.querySelector('[data-ttk-jenjang]');
        pilih.innerHTML = opsi(JENJANG[jenis] || [], terpilih || '', '— Pilih jenjang —');
      };
      ttkTambah.onclick = () => {
        ttkBaris.insertAdjacentHTML('beforeend', ttkHtml());
        const baris = ttkBaris.lastElementChild;
        baris.querySelector('[data-ttk-jenis]').onchange = () => isiJenjang(baris);
      };
      ttkTambah.onclick();
      ttkBaris.onclick = (ev) => {
        const hapus = ev.target.closest('[data-ttk-hapus]');
        if (!hapus) return;
        const baris = hapus.closest('[data-ttk]');
        if (baris) baris.remove();
      };
    }

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const pesan = form.querySelector('#kdFormKaderPesan');
      pesan.textContent = '';
      const d = new FormData(form);
      const badan = { id: kader.id || undefined };
      ['nama', 'email', 'jenis_kelamin', 'telepon', 'tempat_lahir', 'tanggal_lahir', 'alamat',
        'perguruan_tinggi', 'fakultas', 'program_studi', 'tahun_masuk_pii', 'foto', 'catatan']
        .forEach((k) => { badan[k] = String(d.get(k) || '').trim(); });
      badan.izinkanDuplikat = d.get('izinkanDuplikat') === 'on';

      // Kumpulkan Riwayat TTK (hanya pada kader baru).
      const riwayat = [];
      if (!kader.id && ttkBaris) {
        let tidakLengkap = false;
        ttkBaris.querySelectorAll('[data-ttk]').forEach((baris) => {
          const jenis = baris.querySelector('[data-ttk-jenis]').value;
          const jenjang = baris.querySelector('[data-ttk-jenjang]').value;
          const tanggal = baris.querySelector('[data-ttk-tanggal]').value;
          const lokasi = baris.querySelector('[data-ttk-lokasi]').value.trim();
          const penyelenggara = baris.querySelector('[data-ttk-penyelenggara]').value.trim();
          if (!jenis && !jenjang && !tanggal && !lokasi && !penyelenggara) return;
          if (!jenis || !jenjang || !tanggal || !lokasi) { tidakLengkap = true; return; }
          riwayat.push({
            jenis, jenjang, tanggal, tahun: tanggal.slice(0, 4), lokasi, penyelenggara,
            status: 'lulus'
          });
        });
        if (tidakLengkap) {
          pesan.textContent = 'Lengkapi jenis, jenjang, tanggal, dan lokasi setiap baris Riwayat TTK.';
          return;
        }
        if (riwayat.length) badan.riwayat = riwayat;
      }

      const pilihProv = form.querySelector('[name=provinsi_kode]');
      const pilihKab = form.querySelector('[name=kabupaten_kode]');
      const pilihKec = form.querySelector('[name=kecamatan_kode]');
      badan.provinsi_kode = pilihProv.value;
      badan.provinsi_nama = pilihProv.selectedOptions[0] ? pilihProv.selectedOptions[0].textContent : '';
      badan.kabupaten_kode = pilihKab.value;
      badan.kabupaten_nama = pilihKab.selectedOptions[0] ? pilihKab.selectedOptions[0].textContent : '';
      badan.kecamatan_kode = pilihKec.value;
      badan.kecamatan_nama = pilihKec.selectedOptions[0] ? pilihKec.selectedOptions[0].textContent : '';

      const simpan = KD.el('kdSimpanKader');
      simpan.disabled = true;
      try {
        const hasil = await api('kaderSimpan', badan);
        const jumlahTtk = hasil && hasil.riwayat ? hasil.riwayat : 0;
        toast(kader.id
          ? 'Data kader diperbarui.'
          : ('Kader baru ditambahkan.' + (jumlahTtk ? ` ${jumlahTtk} riwayat TTK tersimpan.` : '')));
        tutupModal();
        if (typeof setelah === 'function') setelah(hasil);
      } catch (error) {
        pesan.textContent = error.message || 'Gagal menyimpan kader.';
      } finally {
        simpan.disabled = false;
      }
    };
  }

  function formRiwayat(kaderId, jenis, entri, setelah) {
    const r = entri || {};
    bukaModal({
      judul: (entri ? 'Ubah' : 'Tambah') + ' Riwayat ' + (JENIS_LABEL[jenis] || ''),
      sub: 'Riwayat TTK menempel pada kader, bukan membuat akun baru.',
      sempit: true,
      isi: `<form id="kdFormRiwayat" novalidate>
        <div class="kd-field"><label>Jenjang *</label><select name="jenjang" required>${opsi(JENJANG[jenis], r.jenjang, '— Pilih jenjang —')}</select></div>
        <div class="kd-grid2">
          <div class="kd-field"><label>Tahun</label><input name="tahun" inputmode="numeric" maxlength="4" value="${r.tahun || ''}" placeholder="2024"></div>
          <div class="kd-field"><label>Tanggal</label><input name="tanggal" type="date" value="${esc(r.tanggal || '')}"></div>
        </div>
        <div class="kd-field"><label>Penyelenggara</label><input name="penyelenggara" maxlength="160" value="${esc(r.penyelenggara || '')}" placeholder="PB PII / PW / PD"></div>
        <div class="kd-field"><label>Lokasi</label><input name="lokasi" maxlength="160" value="${esc(r.lokasi || '')}"></div>
        <div class="kd-field"><label>Status</label><select name="status">${opsi(STATUS_TTK.map((s) => ({ nilai: s, label: STATUS_LABEL[s] || s })), r.status || 'lulus')}</select></div>
        <div class="kd-field"><label>Keterangan</label><textarea name="keterangan" maxlength="500" rows="2">${esc(r.keterangan || '')}</textarea></div>
        <p id="kdFormRiwayatPesan" class="kd-info-kecil" role="alert" style="color:#91251d;min-height:16px"></p>
      </form>`,
      kaki: `<button class="kd-btn garis" type="button" data-tutup>Batal</button>
             <button class="kd-btn merah" type="submit" form="kdFormRiwayat">Simpan</button>`
    });
    const form = KD.el('kdModalIsi').querySelector('#kdFormRiwayat');
    KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const pesan = form.querySelector('#kdFormRiwayatPesan');
      pesan.textContent = '';
      const d = new FormData(form);
      const badan = { kader_id: kaderId, jenis, id: entri ? entri.id : undefined };
      ['jenjang', 'tahun', 'tanggal', 'penyelenggara', 'lokasi', 'status', 'keterangan']
        .forEach((k) => { badan[k] = String(d.get(k) || '').trim(); });
      try {
        await api('riwayatSimpan', badan);
        toast('Riwayat disimpan.');
        tutupModal();
        if (typeof setelah === 'function') setelah();
      } catch (error) {
        pesan.textContent = error.message || 'Gagal menyimpan riwayat.';
      }
    };
  }

  function formLembaga(kaderId, entri, setelah) {
    const l = entri || {};
    bukaModal({
      judul: (entri ? 'Ubah' : 'Tambah') + ' Kelembagaan',
      sub: 'Riwayat kepengurusan tingkat PK, PD, PW, atau PB.',
      sempit: true,
      isi: `<form id="kdFormLembaga" novalidate>
        <div class="kd-grid2">
          <div class="kd-field"><label>Tingkat *</label><select name="tingkat">${opsi(['PK', 'PD', 'PW', 'PB'], l.tingkat, '— Pilih —')}</select></div>
          <div class="kd-field"><label>Jabatan</label><input name="jabatan" maxlength="120" value="${esc(l.jabatan || '')}" placeholder="Ketua / Sekretaris"></div>
        </div>
        <div class="kd-field"><label>Nama kelembagaan *</label><input name="nama" maxlength="160" required value="${esc(l.nama || '')}" placeholder="PD PII Kota Yogyakarta"></div>
        <div class="kd-field"><label>Periode</label><input name="periode" maxlength="80" value="${esc(l.periode || '')}" placeholder="2023–2025"></div>
        <div class="kd-grid2">
          <div class="kd-field"><label>Tahun mulai</label><input name="tahun_mulai" inputmode="numeric" maxlength="4" value="${l.tahun_mulai || ''}"></div>
          <div class="kd-field"><label>Tahun selesai</label><input name="tahun_selesai" inputmode="numeric" maxlength="4" value="${l.tahun_selesai || ''}"></div>
        </div>
        <div class="kd-field"><label>Keterangan</label><textarea name="keterangan" maxlength="400" rows="2">${esc(l.keterangan || '')}</textarea></div>
        <label class="kd-info-kecil" style="display:flex;gap:8px;align-items:center">
          <input type="checkbox" name="aktif" ${l.aktif !== false ? 'checked' : ''}>
          <span>Masih menjabat (aktif)</span>
        </label>
        <p id="kdFormLembagaPesan" class="kd-info-kecil" role="alert" style="color:#91251d;min-height:16px"></p>
      </form>`,
      kaki: `<button class="kd-btn garis" type="button" data-tutup>Batal</button>
             <button class="kd-btn merah" type="submit" form="kdFormLembaga">Simpan</button>`
    });
    const form = KD.el('kdModalIsi').querySelector('#kdFormLembaga');
    KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const pesan = form.querySelector('#kdFormLembagaPesan');
      pesan.textContent = '';
      const d = new FormData(form);
      const badan = { kader_id: kaderId, id: entri ? entri.id : undefined };
      ['tingkat', 'jabatan', 'nama', 'periode', 'tahun_mulai', 'tahun_selesai', 'keterangan']
        .forEach((k) => { badan[k] = String(d.get(k) || '').trim(); });
      badan.aktif = d.get('aktif') === 'on';
      try {
        await api('lembagaSimpan', badan);
        toast('Kelembagaan disimpan.');
        tutupModal();
        if (typeof setelah === 'function') setelah();
      } catch (error) {
        pesan.textContent = error.message || 'Gagal menyimpan kelembagaan.';
      }
    };
  }

  /* ---------------------------------------------------------------- detail */

  async function bukaDetail(id, tabAwal) {
    bukaModal({
      judul: 'Detail Kader', sub: 'Memuat data…', isi: KD.memuatKotak('Mengambil biodata kader…')
    });
    let detail;
    try {
      detail = await api('kaderDetail', { id });
    } catch (error) {
      KD.el('kdModalIsi').innerHTML = KD.pesanKotak('Tidak dapat dimuat', error.message);
      return;
    }
    const p = detail.profil || {};
    KD.el('kdModalSub').textContent = detail.email || 'Tanpa email';
    const tab = tabAwal || 'biodata';
    const tabs = [
      ['biodata', 'Biodata'],
      ['training', 'Training'],
      ['talim', "Ta'lim"],
      ['kursus', 'Kursus'],
      ['lembaga', 'Kelembagaan'],
      ['program', 'Program']
    ];
    KD.el('kdModalIsi').innerHTML = `
      <div class="kd-detail-kepala">
        <div class="kd-detail-avatar">${p.foto ? `<img src="${esc(p.foto)}" alt="" onerror="this.remove()">` : esc(KD.inisial(detail.nama))}</div>
        <div style="min-width:0">
          <h3>${esc(detail.nama || 'Tanpa nama')}</h3>
          <p>${esc(p.provinsi_nama || 'Wilayah belum diisi')}${p.kabupaten_nama ? ' · ' + esc(p.kabupaten_nama) : ''}</p>
        </div>
        <div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap">
          <span class="kd-badge ${detail.aktif ? 'hijau' : 'abu'}">${detail.aktif ? 'Aktif' : 'Diarsipkan'}</span>
          <span class="kd-badge abu">${esc(detail.role)}</span>
        </div>
      </div>
      <div class="kd-tabs" id="kdDetailTabs">
        ${tabs.map(([idTab, label]) => `<button type="button" data-tab="${idTab}" class="${tab === idTab ? 'aktif' : ''}">${label}${idTab === 'training' || idTab === 'talim' || idTab === 'kursus' ? ` <span class="kd-sel">${detail.riwayat.filter((r) => r.jenis === idTab).length}</span>` : idTab === 'lembaga' ? ` <span class="kd-sel">${detail.lembaga.length}</span>` : ''}</button>`).join('')}
      </div>
      <div id="kdDetailIsi"></div>`;
    KD.el('kdModalKaki').innerHTML = `
      <button class="kd-btn garis" type="button" data-tutup>Tutup</button>
      <button class="kd-btn garis" type="button" data-lokasi>Atur Lokasi</button>
      <button class="kd-btn" type="button" data-ubah>Ubah Biodata</button>`;
    KD.el('kdModalKaki').style.display = '';
    KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;
    KD.el('kdModalKaki').querySelector('[data-lokasi]').onclick = () => {
      if (KD.lokasi && typeof KD.lokasi.buka === 'function') {
        KD.lokasi.buka(detail, { setelah: () => bukaDetail(detail.id) });
      } else {
        toast('Modul peta belum siap. Muat ulang halaman.', true);
      }
    };
    KD.el('kdModalKaki').querySelector('[data-ubah]').onclick = () => formKader(detail, () => bukaDetail(detail.id));

    const isi = KD.el('kdDetailIsi');
    const gambarTab = (nama) => {
      KD.$$('#kdDetailTabs button').forEach((b) => b.classList.toggle('aktif', b.dataset.tab === nama));
      if (nama === 'biodata') {
        isi.innerHTML = `<dl class="kd-dl">
          ${barisDl('Email', detail.email)}
          ${barisDl('Jenis kelamin', p.jenis_kelamin === 'L' ? 'Laki-laki' : p.jenis_kelamin === 'P' ? 'Perempuan' : '')}
          ${barisDl('Tempat, tanggal lahir', [p.tempat_lahir, p.tanggal_lahir ? tanggal(p.tanggal_lahir) : ''].filter(Boolean).join(', '))}
          ${barisDl('No. HP / WhatsApp', p.telepon)}
          ${barisDl('Alamat', p.alamat)}
          ${barisDl('Provinsi', p.provinsi_nama)}
          ${barisDl('Kabupaten / Kota', p.kabupaten_nama)}
          ${barisDl('Kecamatan', p.kecamatan_nama)}
          ${barisDl('Perguruan tinggi / sekolah', p.perguruan_tinggi)}
          ${barisDl('Fakultas', p.fakultas)}
          ${barisDl('Program studi', p.program_studi)}
          ${barisDl('Tahun masuk PII', p.tahun_masuk_pii)}
          ${barisDl('Catatan', p.catatan)}
        </dl>
        <div class="kd-lokasi-info" id="kdDetailLokasi" style="margin-top:12px">Lokasi peta: memuat…</div>
        <hr class="kd-pemisah">
        <div class="kd-aksi">
          <button class="kd-btn ${detail.aktif ? 'bahaya' : 'garis'} kecil" type="button" id="kdArsipKader">${detail.aktif ? 'Arsipkan Kader' : 'Pulihkan Kader'}</button>
        </div>`;
        api('lokasiDetail', { kader_id: detail.id }).then((hasil) => {
          const kotak = isi.querySelector('#kdDetailLokasi');
          if (!kotak) return;
          const lok = hasil && hasil.lokasi;
          if (lok) {
            kotak.innerHTML = `<span>📍 <b>${Number(lok.latitude).toFixed(5)}, ${Number(lok.longitude).toFixed(5)}</b> · ${esc(AKURASI_LABEL[lok.akurasi] || lok.akurasi || '')} · ${lok.diverifikasi ? 'terverifikasi' : 'belum diverifikasi'}</span>`;
          } else {
            kotak.innerHTML = '<span>📍 Lokasi peta belum diatur.</span>';
          }
          const tombol = document.createElement('button');
          tombol.type = 'button';
          tombol.className = 'kd-btn kecil garis';
          tombol.textContent = lok ? 'Ubah Lokasi' : 'Atur Lokasi';
          tombol.onclick = () => {
            if (KD.lokasi && typeof KD.lokasi.buka === 'function') {
              KD.lokasi.buka(detail, { setelah: () => bukaDetail(detail.id) });
            }
          };
          kotak.appendChild(tombol);
        }).catch(() => {
          const kotak = isi.querySelector('#kdDetailLokasi');
          if (kotak) kotak.textContent = 'Lokasi peta tidak dapat dimuat.';
        });
        const arsip = isi.querySelector('#kdArsipKader');
        arsip.onclick = async () => {
          const ya = await konfirmasi({
            judul: detail.aktif ? 'Arsipkan kader?' : 'Pulihkan kader?',
            teks: detail.aktif
              ? 'Kader tidak dihapus permanen. Data tetap tersimpan dan dapat dipulihkan.'
              : 'Kader akan aktif kembali di daftar.',
            label: detail.aktif ? 'Arsipkan' : 'Pulihkan', bahaya: detail.aktif
          });
          if (!ya) return;
          try {
            await api('kaderArsip', { id: detail.id, arsip: detail.aktif });
            toast(detail.aktif ? 'Kader diarsipkan.' : 'Kader dipulihkan.');
            bukaDetail(detail.id);
            if (KD.modul.kader && KD.modul.kader.muatUlang) KD.modul.kader.muatUlang();
          } catch (error) { toast(error.message, true); }
        };
      } else if (nama === 'lembaga') {
        isi.innerHTML = kepalaRiwayat('Kelembagaan', 'lembaga') + daftarLembaga(detail);
        pasangAksiRiwayat(isi, detail, nama);
      } else if (nama === 'program') {
        isi.innerHTML = detail.program.length
          ? `<div class="kd-tabel-wrap"><table class="kd-tabel"><thead><tr><th>Peserta</th><th>Status</th><th>Terdaftar</th></tr></thead><tbody>${detail.program.map((x) => `<tr><td><b>${esc(x.name || detail.nama)}</b><div class="kd-sel">${esc(x.email || '')}</div></td><td><span class="kd-badge abu">${esc(x.status || 'terdaftar')}</span></td><td>${tanggal(x.created_at, true)}</td></tr>`).join('')}</tbody></table></div>`
          : KD.kosongKotak('Belum ada program', 'Kader ini belum terhubung ke pendaftaran program kaderisasi.');
      } else {
        isi.innerHTML = kepalaRiwayat(JENIS_LABEL[nama] || nama, nama) + daftarRiwayat(detail, nama);
        pasangAksiRiwayat(isi, detail, nama);
      }
    };

    const kepalaRiwayat = (judul, jenis) =>
      `<div class="kd-bar-judul"><div><h2 style="font-size:14px">${esc(judul)}</h2><p>Riwayat tersimpan pada kader ini.</p></div>
        <div class="kd-spacer"></div><div class="kd-aksi"><button class="kd-btn kecil merah" type="button" data-tambah>+ Tambah</button></div></div>`;

    const daftarRiwayat = (d, jenis) => {
      const rows = d.riwayat.filter((r) => r.jenis === jenis);
      if (!rows.length) return KD.kosongKotak('Belum ada riwayat', 'Tambahkan riwayat ' + (JENIS_LABEL[jenis] || jenis) + ' pertama.');
      return `<div class="kd-riwayat-grup">${rows.map((r) => `
        <div class="kd-riwayat-item">
          <div class="waktu">${r.tahun || (r.tanggal ? String(r.tanggal).slice(0, 4) : '—')}</div>
          <div class="isi"><b>${esc(r.jenjang)}</b>
            <span>${esc([r.penyelenggara, r.lokasi].filter(Boolean).join(' · ') || 'Tanpa keterangan lokasi')}</span>
            <span>${r.tanggal ? tanggal(r.tanggal, true) + ' · ' : ''}<span class="kd-badge ${r.status === 'tidak_lulus' ? 'merah' : r.status === 'lulus' ? 'hijau' : 'abu'}">${esc(STATUS_LABEL[r.status] || r.status)}</span></span>
          </div>
          <div class="aksi"><button class="kd-btn kecil garis" type="button" data-ubah-riwayat="${esc(r.id)}">Ubah</button><button class="kd-btn kecil bahaya" type="button" data-hapus-riwayat="${esc(r.id)}">Hapus</button></div>
        </div>`).join('')}</div>`;
    };

    const daftarLembaga = (d) => {
      if (!d.lembaga.length) return KD.kosongKotak('Belum ada kelembagaan', 'Tambahkan riwayat kepengurusan pertama.');
      return `<div class="kd-riwayat-grup">${d.lembaga.map((l) => `
        <div class="kd-riwayat-item">
          <div class="waktu">${esc(l.tingkat)}</div>
          <div class="isi"><b>${esc(l.nama)}</b>
            <span>${esc([l.jabatan, l.periode || (l.tahun_mulai ? l.tahun_mulai + '–' + (l.tahun_selesai || 'sekarang') : '')].filter(Boolean).join(' · '))}</span>
            <span>${l.aktif ? '<span class="kd-badge hijau">Aktif</span>' : '<span class="kd-badge abu">Selesai</span>'}</span>
          </div>
          <div class="aksi"><button class="kd-btn kecil garis" type="button" data-ubah-lembaga="${esc(l.id)}">Ubah</button><button class="kd-btn kecil bahaya" type="button" data-hapus-lembaga="${esc(l.id)}">Hapus</button></div>
        </div>`).join('')}</div>`;
    };

    const pasangAksiRiwayat = (wadah, d, jenis) => {
      const tambah = wadah.querySelector('[data-tambah]');
      if (tambah) tambah.onclick = () => formRiwayat(d.id, jenis, null, () => bukaDetail(d.id, jenis));
      wadah.querySelectorAll('[data-ubah-riwayat]').forEach((b) => {
        b.onclick = () => {
          const r = d.riwayat.find((x) => x.id === b.dataset.ubahRiwayat);
          formRiwayat(d.id, jenis, r, () => bukaDetail(d.id, jenis));
        };
      });
      wadah.querySelectorAll('[data-hapus-riwayat]').forEach((b) => {
        b.onclick = async () => {
          const r = d.riwayat.find((x) => x.id === b.dataset.hapusRiwayat);
          const ya = await konfirmasi({ judul: 'Hapus riwayat?', teks: `${r.jenjang} akan dihapus dari kader ini.`, label: 'Hapus', bahaya: true });
          if (!ya) return;
          try { await api('riwayatHapus', { id: r.id }); toast('Riwayat dihapus.'); bukaDetail(d.id, jenis); }
          catch (error) { toast(error.message, true); }
        };
      });
      wadah.querySelectorAll('[data-ubah-lembaga]').forEach((b) => {
        b.onclick = () => {
          const l = d.lembaga.find((x) => x.id === b.dataset.ubahLembaga);
          formLembaga(d.id, l, () => bukaDetail(d.id, jenis));
        };
      });
      wadah.querySelectorAll('[data-hapus-lembaga]').forEach((b) => {
        b.onclick = async () => {
          const l = d.lembaga.find((x) => x.id === b.dataset.hapusLembaga);
          const ya = await konfirmasi({ judul: 'Hapus kelembagaan?', teks: `${l.tingkat} ${l.nama} akan dihapus.`, label: 'Hapus', bahaya: true });
          if (!ya) return;
          try { await api('lembagaHapus', { id: l.id }); toast('Kelembagaan dihapus.'); bukaDetail(d.id, jenis); }
          catch (error) { toast(error.message, true); }
        };
      });
    };

    KD.$$('#kdDetailTabs button').forEach((b) => { b.onclick = () => gambarTab(b.dataset.tab); });
    gambarTab(tab);
  }

  function barisDl(label, nilai) {
    return `<div><dt>${esc(label)}</dt><dd>${nilai ? esc(nilai) : '—'}</dd></div>`;
  }

  /* ------------------------------------------------------------------ daftar */

  function modulKader() {
    let wadah = null;

    async function muat() {
      if (!wadah) return;
      const tabel = wadah.querySelector('#kdKaderTabel');
      if (!tabel) return;
      tabel.innerHTML = `<div class="kd-kosong"><b>Memuat</b>Mengambil data kader…</div>`;
      try {
        const hasil = await api('kaderList', {
          q: ui.q, provinsi: ui.provinsi, kabupaten: ui.kabupaten,
          arsip: ui.arsip, halaman: ui.halaman, perHalaman: ui.perHalaman
        });
        ui.total = hasil.total;
        if (!hasil.baris.length) {
          tabel.innerHTML = KD.kosongKotak('Tidak ada kader', ui.q ? 'Tidak ada hasil untuk pencarian ini.' : 'Belum ada data kader pada filter ini.');
        } else {
          tabel.innerHTML = `<div class="kd-tabel-wrap"><table class="kd-tabel">
            <thead><tr><th>Nama</th><th>Kontak</th><th>Wilayah</th><th>Masuk PII</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>${hasil.baris.map((k) => `<tr>
              <td><b>${esc(k.nama || 'Tanpa nama')}</b><div class="kd-sel">${esc(k.role)}</div></td>
              <td>${esc(k.email || '—')}<div class="kd-sel">${esc(k.telepon || '')}</div></td>
              <td>${esc(k.provinsi_nama || '—')}<div class="kd-sel">${esc(k.kabupaten_nama || '')}</div></td>
              <td>${k.tahun_masuk_pii || '—'}</td>
              <td><span class="kd-badge ${k.aktif ? 'hijau' : 'abu'}">${k.aktif ? 'Aktif' : 'Arsip'}</span></td>
              <td><div class="kd-baris-aksi">
                <button class="kd-btn kecil garis" type="button" data-detail="${esc(k.id)}">Detail</button>
                <button class="kd-btn kecil garis" type="button" data-ubah="${esc(k.id)}">Ubah</button>
              </div></td>
            </tr>`).join('')}</tbody></table></div>`;
          tabel.querySelectorAll('[data-detail]').forEach((b) => {
            b.onclick = () => bukaDetail(b.dataset.detail);
          });
          tabel.querySelectorAll('[data-ubah]').forEach((b) => {
            b.onclick = async () => {
              try {
                const d = await api('kaderDetail', { id: b.dataset.ubah });
                formKader(d, () => { bukaDetail(d.id); muat(); });
              } catch (error) { toast(error.message, true); }
            };
          });
        }
        const totalHalaman = Math.max(1, Math.ceil(hasil.total / ui.perHalaman));
        wadah.querySelector('#kdKaderPaginasi').innerHTML = `
          <span>Menampilkan <b>${hasil.baris.length}</b> dari <b>${angka(hasil.total)}</b> kader</span>
          <button class="kd-btn kecil garis" type="button" data-hal="-1" ${ui.halaman <= 1 ? 'disabled' : ''}>Sebelumnya</button>
          <span>Halaman <b>${ui.halaman}</b> / ${totalHalaman}</span>
          <button class="kd-btn kecil garis" type="button" data-hal="1" ${ui.halaman >= totalHalaman ? 'disabled' : ''}>Berikutnya</button>`;
        wadah.querySelectorAll('[data-hal]').forEach((b) => {
          b.onclick = () => { ui.halaman = Math.max(1, ui.halaman + Number(b.dataset.hal)); muat(); };
        });
      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        tabel.innerHTML = KD.pesanKotak('Gagal memuat kader', error.message);
      }
    }

    async function render(container) {
      wadah = container;
      ui.halaman = 1;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Database Kader</h2><p>Identitas tunggal setiap kader. Program dan riwayat menempel pada data ini.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi">
              <button class="kd-btn merah" type="button" id="kdTambahKader">+ Tambah Kader</button>
            </div>
          </div>
          <div class="kd-toolbar">
            <div class="kd-field kd-cari"><label>Cari nama atau email</label><input id="kdCariKader" type="search" placeholder="Ketik nama…" value="${esc(ui.q)}"></div>
            <div class="kd-field"><label>Provinsi</label><select id="kdFilterProvinsi"><option value="">Semua provinsi</option></select></div>
            <div class="kd-field"><label>Kabupaten/Kota</label><select id="kdFilterKabupaten"><option value="">Semua kabupaten/kota</option></select></div>
            <div class="kd-field"><label>Tampilkan</label><select id="kdFilterArsip"><option value="0">Kader aktif</option><option value="1">Termasuk arsip</option></select></div>
          </div>
          <div id="kdKaderTabel"></div>
          <div class="kd-paginasi" id="kdKaderPaginasi"></div>
        </div>`;

      container.querySelector('#kdTambahKader').onclick = () => formKader(null, () => muat());
      const cari = container.querySelector('#kdCariKader');
      cari.oninput = KD.debounce(() => { ui.q = cari.value.trim(); ui.halaman = 1; muat(); }, 340);
      const prov = container.querySelector('#kdFilterProvinsi');
      const kab = container.querySelector('#kdFilterKabupaten');
      const arsip = container.querySelector('#kdFilterArsip');
      arsip.value = ui.arsip ? '1' : '0';

      try {
        const daftar = await provinsi();
        prov.innerHTML = opsi(daftar.map((p) => ({ nilai: p.kode, label: p.nama })), ui.provinsi, 'Semua provinsi');
      } catch (e) { prov.innerHTML = '<option value="">Semua provinsi</option>'; }

      const muatKab = async () => {
        if (!ui.provinsi) { kab.innerHTML = '<option value="">Semua kabupaten/kota</option>'; return; }
        try {
          const daftar = await kabupaten(ui.provinsi);
          kab.innerHTML = opsi(daftar.map((k) => ({ nilai: k.kode, label: k.nama })), ui.kabupaten, 'Semua kabupaten/kota');
        } catch (e) { kab.innerHTML = '<option value="">Semua kabupaten/kota</option>'; }
      };
      await muatKab();

      prov.onchange = () => { ui.provinsi = prov.value; ui.kabupaten = ''; ui.halaman = 1; muatKab().then(muat); };
      kab.onchange = () => { ui.kabupaten = kab.value; ui.halaman = 1; muat(); };
      arsip.onchange = () => { ui.arsip = arsip.value === '1'; ui.halaman = 1; muat(); };
      muat();
    }

    return { render, muatUlang: muat };
  }

  KD.modul.kader = modulKader();
  KD.formKader = formKader;
  KD.formRiwayat = formRiwayat;
  KD.formLembaga = formLembaga;
  KD.bukaDetail = bukaDetail;
  KD.JENJANG = JENJANG;
  KD.STATUS_TTK = STATUS_TTK;
  KD.STATUS_LABEL = STATUS_LABEL;
  KD.JENIS_LABEL = JENIS_LABEL;
})();
