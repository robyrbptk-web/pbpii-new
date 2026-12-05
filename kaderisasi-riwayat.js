/**
 * Modul daftar Riwayat Training / Ta'lim / Kursus dan Kelembagaan.
 * Semua baris berasal dari kader yang sudah ada (relasi kader_id), sehingga
 * menambah riwayat tidak pernah membuat profil kader duplikat.
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, angka, tanggal, opsi, toast, bukaModal, tutupModal, konfirmasi } = KD;

  /* --------------------------------------------------------- pemilih kader */

  function pilihKader(judul, setelah) {
    let q = '';
    bukaModal({
      judul: judul || 'Pilih Kader',
      sub: 'Cari kader yang sudah ada. Buat kader baru lewat Database Kader.',
      sempit: true,
      isi: `<div class="kd-field"><label>Cari nama atau email</label><input id="kdPilihCari" type="search" placeholder="Ketik nama kader…"></div>
            <div id="kdPilihHasil"><div class="kd-kosong"><b>Memuat</b>Mengambil data kader…</div></div>`,
      kaki: `<button class="kd-btn garis" type="button" data-tutup>Batal</button>`
    });
    const isi = KD.el('kdModalIsi');
    const hasil = isi.querySelector('#kdPilihHasil');
    const cari = isi.querySelector('#kdPilihCari');
    KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;

    const muat = async () => {
      hasil.innerHTML = `<div class="kd-kosong"><b>Memuat</b>Mengambil data kader…</div>`;
      try {
        const data = await api('kaderList', { q, halaman: 1, perHalaman: 20 });
        if (!data.baris.length) {
          hasil.innerHTML = KD.kosongKotak('Kader tidak ditemukan', 'Tambahkan kader lebih dulu di Database Kader.');
          return;
        }
        hasil.innerHTML = `<div class="kd-daerah-list">${data.baris.map((k) => `
          <button type="button" data-pilih="${esc(k.id)}">
            <span style="min-width:0"><b style="color:#0b2743;font-weight:700;margin:0">${esc(k.nama || 'Tanpa nama')}</b>
            <span class="kd-sel" style="display:block">${esc(k.email || '—')}${k.provinsi_nama ? ' · ' + esc(k.provinsi_nama) : ''}</span></span>
            <span class="kd-badge abu">Pilih</span>
          </button>`).join('')}</div>`;
        hasil.querySelectorAll('[data-pilih]').forEach((b) => {
          b.onclick = () => { tutupModal(); setelah(b.dataset.pilih); };
        });
      } catch (error) {
        hasil.innerHTML = KD.pesanKotak('Gagal memuat', error.message);
      }
    };
    cari.oninput = KD.debounce(() => { q = cari.value.trim(); muat(); }, 320);
    muat();
  }

  /* ------------------------------------------------------- daftar riwayat */

  function modulRiwayat(jenis) {
    const label = KD.JENIS_LABEL[jenis] || jenis;
    const jenjang = KD.JENJANG[jenis] || [];
    const ui = { q: '', jenjang: '', tahun: '', halaman: 1, perHalaman: 25 };
    let wadah = null;

    async function muat() {
      if (!wadah) return;
      const tabel = wadah.querySelector('#kdTabelRiwayat');
      if (!tabel) return;
      tabel.innerHTML = `<div class="kd-kosong"><b>Memuat</b>Mengambil riwayat ${esc(label)}…</div>`;
      try {
        const hasil = await api('riwayatList', {
          jenis, q: ui.q, jenjang: ui.jenjang, tahun: ui.tahun,
          halaman: ui.halaman, perHalaman: ui.perHalaman
        });
        if (!hasil.baris.length) {
          tabel.innerHTML = KD.kosongKotak('Belum ada riwayat', 'Tambahkan riwayat ' + label + ' pertama untuk kader.');
        } else {
          tabel.innerHTML = `<div class="kd-tabel-wrap"><table class="kd-tabel">
            <thead><tr><th>Kader</th><th>Jenjang</th><th>Tahun</th><th>Penyelenggara</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>${hasil.baris.map((r) => `<tr>
              <td><b>${esc(r.nama || 'Tanpa nama')}</b><div class="kd-sel">${esc(r.email || '')}</div></td>
              <td>${esc(r.jenjang)}</td>
              <td>${r.tahun || '—'}${r.tanggal ? `<div class="kd-sel">${tanggal(r.tanggal, true)}</div>` : ''}</td>
              <td>${esc(r.penyelenggara || '—')}<div class="kd-sel">${esc(r.lokasi || '')}</div></td>
              <td><span class="kd-badge ${r.status === 'tidak_lulus' ? 'merah' : r.status === 'lulus' ? 'hijau' : 'abu'}">${esc(KD.STATUS_LABEL[r.status] || r.status)}</span></td>
              <td><div class="kd-baris-aksi">
                <button class="kd-btn kecil garis" type="button" data-kader="${esc(r.kader_id)}">Kader</button>
                <button class="kd-btn kecil garis" type="button" data-ubah="${esc(r.id)}">Ubah</button>
                <button class="kd-btn kecil bahaya" type="button" data-hapus="${esc(r.id)}">Hapus</button>
              </div></td>
            </tr>`).join('')}</tbody></table></div>`;
          tabel.querySelectorAll('[data-kader]').forEach((b) => {
            b.onclick = () => KD.bukaDetail(b.dataset.kader, jenis);
          });
          tabel.querySelectorAll('[data-ubah]').forEach((b) => {
            b.onclick = () => {
              const r = hasil.baris.find((x) => x.id === b.dataset.ubah);
              KD.formRiwayat(r.kader_id, jenis, r, muat);
            };
          });
          tabel.querySelectorAll('[data-hapus]').forEach((b) => {
            b.onclick = async () => {
              const r = hasil.baris.find((x) => x.id === b.dataset.hapus);
              const ya = await konfirmasi({
                judul: 'Hapus riwayat?',
                teks: `${r.jenjang} milik ${r.nama} akan dihapus permanen dari riwayat.`,
                label: 'Hapus', bahaya: true
              });
              if (!ya) return;
              try { await api('riwayatHapus', { id: r.id }); toast('Riwayat dihapus.'); muat(); }
              catch (error) { toast(error.message, true); }
            };
          });
        }
        const totalHalaman = Math.max(1, Math.ceil(hasil.total / ui.perHalaman));
        wadah.querySelector('#kdPaginasiRiwayat').innerHTML = `
          <span><b>${angka(hasil.total)}</b> riwayat</span>
          <button class="kd-btn kecil garis" type="button" data-hal="-1" ${ui.halaman <= 1 ? 'disabled' : ''}>Sebelumnya</button>
          <span>Halaman <b>${ui.halaman}</b> / ${totalHalaman}</span>
          <button class="kd-btn kecil garis" type="button" data-hal="1" ${ui.halaman >= totalHalaman ? 'disabled' : ''}>Berikutnya</button>`;
        wadah.querySelectorAll('[data-hal]').forEach((b) => {
          b.onclick = () => { ui.halaman = Math.max(1, ui.halaman + Number(b.dataset.hal)); muat(); };
        });
      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        tabel.innerHTML = KD.pesanKotak('Gagal memuat riwayat', error.message);
      }
    }

    async function render(container) {
      wadah = container;
      ui.halaman = 1;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Riwayat ${esc(label)}</h2><p>Daftar riwayat ${esc(label)} seluruh kader. Satu kader dapat memiliki banyak riwayat.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn merah" type="button" id="kdTambahRiwayat">+ Tambah Riwayat</button></div>
          </div>
          <div class="kd-toolbar">
            <div class="kd-field kd-cari"><label>Cari nama kader</label><input id="kdCariRiwayat" type="search" placeholder="Ketik nama…"></div>
            <div class="kd-field"><label>Jenjang</label><select id="kdFilterJenjang">${opsi(jenjang, '', 'Semua jenjang')}</select></div>
            <div class="kd-field"><label>Tahun</label><input id="kdFilterTahun" inputmode="numeric" maxlength="4" placeholder="Semua tahun"></div>
          </div>
          <div id="kdTabelRiwayat"></div>
          <div class="kd-paginasi" id="kdPaginasiRiwayat"></div>
        </div>`;
      container.querySelector('#kdTambahRiwayat').onclick = () => pilihKader('Pilih kader untuk riwayat ' + label, (id) => {
        KD.formRiwayat(id, jenis, null, muat);
      });
      const cari = container.querySelector('#kdCariRiwayat');
      const filtJenjang = container.querySelector('#kdFilterJenjang');
      const filtTahun = container.querySelector('#kdFilterTahun');
      cari.oninput = KD.debounce(() => { ui.q = cari.value.trim(); ui.halaman = 1; muat(); }, 340);
      filtJenjang.onchange = () => { ui.jenjang = filtJenjang.value; ui.halaman = 1; muat(); };
      filtTahun.onchange = KD.debounce(() => { ui.tahun = filtTahun.value.trim(); ui.halaman = 1; muat(); }, 400);
      muat();
    }

    return { render };
  }

  /* ------------------------------------------------------------ kelembagaan */

  function modulLembaga() {
    const ui = { q: '', tingkat: '', tahun: '', aktif: '', halaman: 1, perHalaman: 25 };
    let wadah = null;

    async function muat() {
      if (!wadah) return;
      const tabel = wadah.querySelector('#kdTabelLembaga');
      if (!tabel) return;
      tabel.innerHTML = `<div class="kd-kosong"><b>Memuat</b>Mengambil data kelembagaan…</div>`;
      try {
        const badan = {
          q: ui.q, tingkat: ui.tingkat, tahun: ui.tahun,
          halaman: ui.halaman, perHalaman: ui.perHalaman
        };
        if (ui.aktif === '1') badan.aktif = true;
        if (ui.aktif === '0') badan.aktif = false;
        const hasil = await api('lembagaList', badan);
        if (!hasil.baris.length) {
          tabel.innerHTML = KD.kosongKotak('Belum ada kelembagaan', 'Tambahkan riwayat kepengurusan kader.');
        } else {
          tabel.innerHTML = `<div class="kd-tabel-wrap"><table class="kd-tabel">
            <thead><tr><th>Kader</th><th>Tingkat</th><th>Kelembagaan</th><th>Periode</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>${hasil.baris.map((l) => `<tr>
              <td><b>${esc(l.nama || 'Tanpa nama')}</b><div class="kd-sel">${esc(l.email || '')}</div></td>
              <td><span class="kd-badge gelap">${esc(l.tingkat)}</span></td>
              <td><b>${esc(l.nama_lembaga)}</b><div class="kd-sel">${esc(l.jabatan || '')}</div></td>
              <td>${esc(l.periode || (l.tahun_mulai ? l.tahun_mulai + '–' + (l.tahun_selesai || 'sekarang') : '—'))}</td>
              <td><span class="kd-badge ${l.aktif ? 'hijau' : 'abu'}">${l.aktif ? 'Aktif' : 'Selesai'}</span></td>
              <td><div class="kd-baris-aksi">
                <button class="kd-btn kecil garis" type="button" data-kader="${esc(l.kader_id)}">Kader</button>
                <button class="kd-btn kecil garis" type="button" data-ubah="${esc(l.id)}">Ubah</button>
                <button class="kd-btn kecil bahaya" type="button" data-hapus="${esc(l.id)}">Hapus</button>
              </div></td>
            </tr>`).join('')}</tbody></table></div>`;
          tabel.querySelectorAll('[data-kader]').forEach((b) => {
            b.onclick = () => KD.bukaDetail(b.dataset.kader, 'lembaga');
          });
          tabel.querySelectorAll('[data-ubah]').forEach((b) => {
            b.onclick = () => {
              const l = hasil.baris.find((x) => x.id === b.dataset.ubah);
              KD.formLembaga(l.kader_id, l, muat);
            };
          });
          tabel.querySelectorAll('[data-hapus]').forEach((b) => {
            b.onclick = async () => {
              const l = hasil.baris.find((x) => x.id === b.dataset.hapus);
              const ya = await konfirmasi({
                judul: 'Hapus kelembagaan?',
                teks: `${l.tingkat} ${l.nama_lembaga} milik ${l.nama} akan dihapus.`,
                label: 'Hapus', bahaya: true
              });
              if (!ya) return;
              try { await api('lembagaHapus', { id: l.id }); toast('Kelembagaan dihapus.'); muat(); }
              catch (error) { toast(error.message, true); }
            };
          });
        }
        const totalHalaman = Math.max(1, Math.ceil(hasil.total / ui.perHalaman));
        wadah.querySelector('#kdPaginasiLembaga').innerHTML = `
          <span><b>${angka(hasil.total)}</b> riwayat kelembagaan</span>
          <button class="kd-btn kecil garis" type="button" data-hal="-1" ${ui.halaman <= 1 ? 'disabled' : ''}>Sebelumnya</button>
          <span>Halaman <b>${ui.halaman}</b> / ${totalHalaman}</span>
          <button class="kd-btn kecil garis" type="button" data-hal="1" ${ui.halaman >= totalHalaman ? 'disabled' : ''}>Berikutnya</button>`;
        wadah.querySelectorAll('[data-hal]').forEach((b) => {
          b.onclick = () => { ui.halaman = Math.max(1, ui.halaman + Number(b.dataset.hal)); muat(); };
        });
      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        tabel.innerHTML = KD.pesanKotak('Gagal memuat kelembagaan', error.message);
      }
    }

    async function render(container) {
      wadah = container;
      ui.halaman = 1;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Kelembagaan</h2><p>Riwayat kepengurusan kader di tingkat PK, PD, PW, dan PB.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn merah" type="button" id="kdTambahLembaga">+ Tambah Kelembagaan</button></div>
          </div>
          <div class="kd-toolbar">
            <div class="kd-field kd-cari"><label>Cari nama kader</label><input id="kdCariLembaga" type="search" placeholder="Ketik nama…"></div>
            <div class="kd-field"><label>Tingkat</label><select id="kdFilterTingkat">${opsi(['PK', 'PD', 'PW', 'PB'], '', 'Semua tingkat')}</select></div>
            <div class="kd-field"><label>Status</label><select id="kdFilterAktif"><option value="">Semua status</option><option value="1">Masih menjabat</option><option value="0">Sudah selesai</option></select></div>
            <div class="kd-field"><label>Mulai tahun</label><input id="kdFilterTahunLembaga" inputmode="numeric" maxlength="4" placeholder="Semua tahun"></div>
          </div>
          <div id="kdTabelLembaga"></div>
          <div class="kd-paginasi" id="kdPaginasiLembaga"></div>
        </div>`;
      container.querySelector('#kdTambahLembaga').onclick = () => pilihKader('Pilih kader untuk kelembagaan', (id) => {
        KD.formLembaga(id, null, muat);
      });
      const cari = container.querySelector('#kdCariLembaga');
      const tingkat = container.querySelector('#kdFilterTingkat');
      const aktif = container.querySelector('#kdFilterAktif');
      const tahun = container.querySelector('#kdFilterTahunLembaga');
      cari.oninput = KD.debounce(() => { ui.q = cari.value.trim(); ui.halaman = 1; muat(); }, 340);
      tingkat.onchange = () => { ui.tingkat = tingkat.value; ui.halaman = 1; muat(); };
      aktif.onchange = () => { ui.aktif = aktif.value; ui.halaman = 1; muat(); };
      tahun.onchange = KD.debounce(() => { ui.tahun = tahun.value.trim(); ui.halaman = 1; muat(); }, 400);
      muat();
    }

    return { render };
  }

  KD.modul.training = modulRiwayat('training');
  KD.modul.talim = modulRiwayat('talim');
  KD.modul.kursus = modulRiwayat('kursus');
  KD.modul.lembaga = modulLembaga();
  KD.pilihKader = pilihKader;
})();
