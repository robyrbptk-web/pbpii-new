/**
 * Modul Import & Ekspor Data.
 *
 * Ekspor: data diambil dari server dalam bentuk tabel siap unduh (CSV/XLSX).
 * Impor: berkas dibaca di peramban, dipetakan kolomnya, dipratinjau, lalu
 * divalidasi ULANG di server sebelum disimpan. Tidak ada penimpaan diam-diam:
 * duplikat dilaporkan dan mode "perbarui" harus dipilih eksplisit.
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, angka, tanggal, tanggalWaktu, opsi, toast, konfirmasi } = KD;
  const Berkas = KD.Berkas;

  const KOLOM = [
    ['nama', 'Nama lengkap *', ['nama', 'namalengkap', 'name', 'fullname']],
    ['email', 'Email', ['email', 'surel']],
    ['telepon', 'No. HP / WhatsApp', ['telepon', 'hp', 'whatsapp', 'wa', 'nohp', 'nomorhp', 'phone']],
    ['jenis_kelamin', 'Jenis kelamin (L/P)', ['jeniskelamin', 'jk', 'gender']],
    ['tempat_lahir', 'Tempat lahir', ['tempatlahir']],
    ['tanggal_lahir', 'Tanggal lahir', ['tanggallahir', 'tgllahir']],
    ['alamat', 'Alamat', ['alamat']],
    ['provinsi_nama', 'Provinsi', ['provinsi', 'propinsi']],
    ['kabupaten_nama', 'Kabupaten/Kota', ['kabupaten', 'kabupatenkota', 'kota']],
    ['kecamatan_nama', 'Kecamatan', ['kecamatan']],
    ['perguruan_tinggi', 'Perguruan tinggi/sekolah', ['perguruantinggi', 'pt', 'sekolah', 'kampus']],
    ['fakultas', 'Fakultas', ['fakultas']],
    ['program_studi', 'Program studi', ['programstudi', 'prodi', 'jurusan']],
    ['tahun_masuk_pii', 'Tahun masuk PII', ['tahunmasukpii', 'tahunmasuk', 'angkatanpii']],
    ['training', 'Riwayat Training', ['training', 'riwayattraining', 'lbtlitlat']],
    ['talim', "Riwayat Ta'lim", ['talim', 'riwayattalim', 'talimawwal']],
    ['kursus', 'Riwayat Kursus', ['kursus', 'riwayatkursus', 'kp2m', 'pid']],
    ['kelembagaan', 'Kelembagaan', ['kelembagaan', 'riwayatlembaga', 'kepengurusan']],
    ['catatan', 'Catatan', ['catatan', 'keterangan']]
  ];

  const ui = {
    langkah: 1,
    namaBerkas: '',
    header: [],
    baris: [],
    pemetaan: {},
    modus: 'tambah',
    pratinjau: null,
    muatan: [],
    hasil: null,
    cakupan: 'semua', provinsi: '', kabupaten: '', jenis: '', jenjang: '',
    tahun: '', lembaga: '', format: 'xlsx'
  };

  function normalJudul(teks) {
    return String(teks || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function tebakPemetaan(header) {
    const peta = {};
    header.forEach((judul, i) => {
      const n = normalJudul(judul);
      const cocok = KOLOM.find(([, , alias]) => alias.some((a) => n === a || n.includes(a)));
      if (cocok && peta[cocok[0]] === undefined) peta[cocok[0]] = i;
    });
    return peta;
  }

  function ambil(baris, kolom) {
    const i = ui.pemetaan[kolom];
    if (i === undefined || i < 0) return '';
    const nilai = baris[i];
    return String(nilai == null ? '' : nilai).trim();
  }

  function parseTahun(teks) {
    const cocok = String(teks || '').match(/\b(19|20|21|22)\d{2}\b/);
    return cocok ? Number(cocok[0]) : null;
  }

  function parseRiwayat(teks, jenis) {
    const hasil = [];
    String(teks || '').split(/[;|]/).forEach((bagian) => {
      const t = bagian.trim();
      if (!t) return;
      const tahun = parseTahun(t);
      let jenjang = t.replace(/\(?\b(19|20|21|22)\d{2}\b\)?/g, '').replace(/[-–—]\s*$/, '').trim();
      jenjang = jenjang.replace(/^[-–—:]\s*/, '').replace(/[()]/g, '').trim();
      if (!jenjang) return;
      const daftar = KD.JENJANG[jenis] || [];
      const persis = daftar.find((d) => normalJudul(d) === normalJudul(jenjang));
      const mirip = persis || daftar.find((d) => normalJudul(jenjang).includes(normalJudul(d)) || normalJudul(d).includes(normalJudul(jenjang)));
      hasil.push({
        jenis,
        jenjang: mirip || jenjang,
        tahun: tahun || undefined,
        status: 'lulus'
      });
    });
    return hasil;
  }

  function parseLembaga(teks) {
    const hasil = [];
    String(teks || '').split(/[;|]/).forEach((bagian) => {
      let t = bagian.trim();
      if (!t) return;
      const m = /^(PK|PD|PW|PB)\s+(.+?)(?:\s*\(([^)]*)\))?(?:\s+(\d{4})(?:\s*[-–]\s*(\d{4}|sekarang))?)?$/i.exec(t);
      if (!m) {
        hasil.push({ tingkat: 'PD', nama: t });
        return;
      }
      hasil.push({
        tingkat: m[1].toUpperCase(),
        nama: m[2].trim(),
        jabatan: (m[3] || '').trim(),
        tahun_mulai: m[4] ? Number(m[4]) : undefined,
        tahun_selesai: m[5] && /^\d{4}$/.test(m[5]) ? Number(m[5]) : undefined,
        aktif: !m[5] || /sekarang/i.test(m[5])
      });
    });
    return hasil;
  }

  function ubahKeMuatan() {
    const baris = [];
    ui.baris.forEach((row) => {
      if (!row || row.every((sel) => String(sel == null ? '' : sel).trim() === '')) return;
      const nama = ambil(row, 'nama');
      if (!nama && !ambil(row, 'email') && !ambil(row, 'telepon')) return;
      const muatan = {
        nama,
        email: ambil(row, 'email'),
        telepon: ambil(row, 'telepon'),
        jenis_kelamin: ambil(row, 'jenis_kelamin').toUpperCase().charAt(0),
        tempat_lahir: ambil(row, 'tempat_lahir'),
        tanggal_lahir: ambil(row, 'tanggal_lahir'),
        alamat: ambil(row, 'alamat'),
        provinsi_nama: ambil(row, 'provinsi_nama'),
        kabupaten_nama: ambil(row, 'kabupaten_nama'),
        kecamatan_nama: ambil(row, 'kecamatan_nama'),
        perguruan_tinggi: ambil(row, 'perguruan_tinggi'),
        fakultas: ambil(row, 'fakultas'),
        program_studi: ambil(row, 'program_studi'),
        tahun_masuk_pii: parseTahun(ambil(row, 'tahun_masuk_pii')) || '',
        catatan: ambil(row, 'catatan'),
        riwayat: [],
        lembaga: []
      };
      ['training', 'talim', 'kursus'].forEach((jenis) => {
        muatan.riwayat.push(...parseRiwayat(ambil(row, jenis), jenis));
      });
      muatan.lembaga.push(...parseLembaga(ambil(row, 'kelembagaan')));
      baris.push(muatan);
    });
    return baris;
  }

  /* ---------------------------------------------------------------- ekspor */

  function modulImpor() {
    let wadah = null;

    function gambarLangkah() {
      const isi = wadah.querySelector('#kdImporIsi');
      if (!isi) return;
      if (ui.langkah === 1) gambarUnggah(isi);
      else if (ui.langkah === 2) gambarPemetaan(isi);
      else if (ui.langkah === 3) gambarPratinjau(isi);
      else gambarHasil(isi);
      wadah.querySelectorAll('[data-langkah]').forEach((b) => {
        b.classList.toggle('aktif', Number(b.dataset.langkah) === ui.langkah);
      });
    }

    function gambarUnggah(isi) {
      isi.innerHTML = `
        <div class="kd-jatuhkan" id="kdJatuhkan" role="button" tabindex="0">
          <b>Letakkan berkas XLSX atau CSV di sini</b>
          <span>atau klik untuk memilih berkas. Maksimal 200 baris per proses.</span>
          <input type="file" id="kdBerkasImpor" accept=".xlsx,.xls,.csv,text/csv" hidden>
        </div>
        <p class="kd-info-kecil" style="margin:10px 0 0">Baris pertama harus berisi judul kolom. Gunakan tombol <b>Unduh templat</b> untuk melihat kolom yang dikenali. Data tidak pernah dikirim sebelum Anda menekan Simpan.</p>`;
      const kotak = isi.querySelector('#kdJatuhkan');
      const input = isi.querySelector('#kdBerkasImpor');
      kotak.onclick = () => input.click();
      kotak.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
      kotak.ondragover = (e) => { e.preventDefault(); kotak.classList.add('sorot'); };
      kotak.ondragleave = () => kotak.classList.remove('sorot');
      kotak.ondrop = (e) => {
        e.preventDefault();
        kotak.classList.remove('sorot');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) pilihBerkas(e.dataTransfer.files[0]);
      };
      input.onchange = () => { if (input.files && input.files[0]) pilihBerkas(input.files[0]); };
    }

    async function pilihBerkas(file) {
      if (file.size > 8 * 1024 * 1024) { toast('Berkas terlalu besar (maksimal 8 MB).', true); return; }
      try {
        const tabel = await Berkas.bacaTabel(file);
        if (!tabel.length || !tabel[0].length) throw new Error('Berkas tidak berisi baris yang dapat dibaca.');
        const header = tabel[0].map((h) => String(h == null ? '' : h).trim());
        if (!header.some(Boolean)) throw new Error('Baris judul kolom kosong.');
        ui.namaBerkas = file.name || 'impor';
        ui.header = header;
        ui.baris = tabel.slice(1).filter((row) => row.some((sel) => String(sel == null ? '' : sel).trim() !== ''));
        if (!ui.baris.length) throw new Error('Tidak ada baris data setelah judul kolom.');
        if (ui.baris.length > 200) throw new Error('Maksimal 200 baris per proses impor. Pecah berkas menjadi beberapa bagian.');
        ui.pemetaan = tebakPemetaan(header);
        ui.langkah = 2;
        gambarLangkah();
      } catch (error) {
        toast(error.message || 'Berkas tidak dapat dibaca.', true);
      }
    }

    function gambarPemetaan(isi) {
      const kolomOpsional = KOLOM.map(([kunci, label]) => `<div class="kd-field">
        <label>${esc(label)}</label>
        <select data-peta="${kunci}"><option value="-1">— Tidak dipakai —</option>
          ${ui.header.map((h, i) => `<option value="${i}"${Number(ui.pemetaan[kunci]) === i ? ' selected' : ''}>${esc(h || 'Kolom ' + (i + 1))}</option>`).join('')}
        </select>
      </div>`).join('');

      isi.innerHTML = `
        <div class="kd-bar-judul" style="margin-bottom:10px">
          <div><b style="color:#0b2743">${esc(ui.namaBerkas)}</b><p>${angka(ui.baris.length)} baris data · ${angka(ui.header.length)} kolom</p></div>
          <div class="kd-spacer"></div>
          <button class="kd-btn kecil garis" type="button" id="kdPilihUlang">Pilih berkas lain</button>
        </div>
        <p class="kd-info-kecil" style="margin:0 0 12px">Cocokkan kolom berkas dengan kolom dashboard. Kolom bertanda * wajib. Riwayat dapat ditulis <code>LBT (2020); LIT (2022)</code>, kelembagaan <code>PD PII Kota (Ketua) 2021-2024</code>.</p>
        <div class="kd-pemetaan">${kolomOpsional}</div>
        <div class="kd-field" style="max-width:340px">
          <label>Mode impor</label>
          <select id="kdModeImpor">
            <option value="tambah">Tambah saja — lewati duplikat</option>
            <option value="perbarui">Perbarui data yang cocok (email/HP)</option>
          </select>
          <div class="kd-hint">Mode perbarui menimpa nama, email, dan biodata kader yang cocok. Tidak ada penimpaan tanpa peringatan.</div>
        </div>
        <div class="kd-aksi" style="margin-top:4px">
          <button class="kd-btn merah" type="button" id="kdLanjutPratinjau">Pratinjau Validasi</button>
        </div>
        <p id="kdPemetaanPesan" class="kd-info-kecil" role="alert" style="color:#91251d;min-height:16px"></p>`;

      isi.querySelectorAll('[data-peta]').forEach((sel) => {
        sel.onchange = () => {
          const nilai = Number(sel.value);
          if (nilai < 0) delete ui.pemetaan[sel.dataset.peta];
          else ui.pemetaan[sel.dataset.peta] = nilai;
        };
      });
      const mode = isi.querySelector('#kdModeImpor');
      mode.value = ui.modus;
      mode.onchange = () => { ui.modus = mode.value; };
      isi.querySelector('#kdPilihUlang').onclick = () => { ui.langkah = 1; gambarLangkah(); };
    }

    async function kePratinjau() {
      const pesan = wadah.querySelector('#kdPemetaanPesan');
      if (pesan) pesan.textContent = '';
      if (ui.pemetaan.nama === undefined) {
        if (pesan) pesan.textContent = 'Kolom nama wajib dipetakan.';
        return;
      }
      const muatan = ubahKeMuatan();
      if (!muatan.length) {
        if (pesan) pesan.textContent = 'Tidak ada baris yang memiliki nama, email, atau nomor HP.';
        return;
      }
      ui.muatan = muatan;
      ui.pratinjau = null;
      ui.langkah = 3;
      gambarLangkah();
      const isi = wadah.querySelector('#kdImporIsi');
      const kotak = isi.querySelector('#kdPratinjauHasil');
      kotak.innerHTML = `<div class="kd-kosong"><b>Memvalidasi</b>Memeriksa ${angka(muatan.length)} baris di server…</div>`;
      try {
        ui.pratinjau = await api('impor', { simpan: false, modus: ui.modus, baris: muatan });
        gambarPratinjauTabel(kotak);
      } catch (error) {
        kotak.innerHTML = KD.pesanKotak('Pratinjau gagal', error.message);
      }
    }

    function gambarPratinjau(isi) {
      isi.innerHTML = `
        <div class="kd-bar-judul" style="margin-bottom:10px">
          <div><b style="color:#0b2743">Pratinjau impor</b><p>${esc(ui.namaBerkas)} · mode ${ui.modus === 'perbarui' ? 'perbarui' : 'tambah'}</p></div>
          <div class="kd-spacer"></div>
          <button class="kd-btn kecil garis" type="button" id="kdKembaliPemetaan">Ubah pemetaan</button>
        </div>
        <div id="kdPratinjauHasil"><div class="kd-kosong"><b>Memproses</b>Menunggu validasi…</div></div>
        <div class="kd-modal-kaki" style="padding:13px 0 0;background:none;justify-content:flex-start">
          <button class="kd-btn merah" type="button" id="kdSimpanImpor" disabled>Simpan Data</button>
          <button class="kd-btn garis" type="button" id="kdBatalImpor">Batal</button>
        </div>`;
      isi.querySelector('#kdKembaliPemetaan').onclick = () => { ui.langkah = 2; gambarLangkah(); };
      isi.querySelector('#kdBatalImpor').onclick = () => { reset(); };
      isi.querySelector('#kdSimpanImpor').onclick = simpanImpor;
      if (ui.pratinjau) gambarPratinjauTabel(isi.querySelector('#kdPratinjauHasil'));
    }

    function gambarPratinjauTabel(kotak) {
      const p = ui.pratinjau;
      if (!p) return;
      const tombol = wadah.querySelector('#kdSimpanImpor');
      if (tombol) tombol.disabled = !p.siap;
      kotak.innerHTML = `
        <div class="kd-laporan-ringkas">
          <span class="kd-badge gelap">Total ${angka(p.total)}</span>
          <span class="kd-badge hijau">Siap ${angka(p.siap)}</span>
          <span class="kd-badge merah">Gagal ${angka(p.gagal)}</span>
        </div>
        <div class="kd-tabel-wrap"><table class="kd-tabel">
          <thead><tr><th>Baris</th><th>Status</th><th>Nama</th><th>Email</th><th>HP</th><th>Catatan validasi</th></tr></thead>
          <tbody>${p.baris.map((b) => `<tr>
            <td>${b.baris}</td>
            <td><span class="kd-badge ${b.status === 'gagal' ? 'merah' : b.status === 'perbarui' ? 'kuning' : 'hijau'}">${b.status === 'baru' ? 'Baru' : b.status === 'perbarui' ? 'Perbarui' : 'Gagal'}</span></td>
            <td><b>${esc(b.nama)}</b></td>
            <td>${esc(b.email || '—')}</td>
            <td>${esc(b.telepon || '—')}</td>
            <td>${b.pesan ? esc(b.pesan) : '<span class="kd-sel">Siap</span>'}</td>
          </tr>`).join('')}</tbody>
        </table></div>`;
    }

    async function simpanImpor() {
      if (!ui.muatan.length) return;
      const ya = await konfirmasi({
        judul: 'Simpan hasil impor?',
        teks: `${ui.muatan.length} baris akan disimpan dengan mode ${ui.modus}. Baris gagal tidak akan ditulis.`,
        label: 'Simpan Data'
      });
      if (!ya) return;
      const tombol = wadah.querySelector('#kdSimpanImpor');
      if (tombol) { tombol.disabled = true; tombol.textContent = 'Menyimpan…'; }
      try {
        ui.hasil = await api('impor', {
          simpan: true, modus: ui.modus, baris: ui.muatan, namaBerkas: ui.namaBerkas
        });
        ui.langkah = 4;
        gambarLangkah();
        muatRiwayat();
      } catch (error) {
        toast(error.message || 'Impor gagal disimpan.', true);
        if (tombol) { tombol.disabled = false; tombol.textContent = 'Simpan Data'; }
      }
    }

    function gambarHasil(isi) {
      const h = ui.hasil || { total: 0, sukses: 0, gagal: 0, baris: [] };
      isi.innerHTML = `
        <div class="kd-laporan-ringkas">
          <span class="kd-badge gelap">Total ${angka(h.total)}</span>
          <span class="kd-badge hijau">Berhasil ${angka(h.sukses)}</span>
          <span class="kd-badge merah">Gagal ${angka(h.gagal)}</span>
        </div>
        <div class="kd-tabel-wrap"><table class="kd-tabel">
          <thead><tr><th>Baris</th><th>Status</th><th>Nama</th><th>Email</th><th>Catatan</th></tr></thead>
          <tbody>${(h.baris || []).map((b) => `<tr>
            <td>${b.baris}</td>
            <td><span class="kd-badge ${b.status === 'gagal' ? 'merah' : 'hijau'}">${b.status === 'gagal' ? 'Gagal' : b.status === 'perbarui' ? 'Diperbarui' : 'Ditambahkan'}</span></td>
            <td><b>${esc(b.nama)}</b></td>
            <td>${esc(b.email || '—')}</td>
            <td>${esc(b.pesan || '—')}</td>
          </tr>`).join('')}</tbody>
        </table></div>
        <div class="kd-aksi" style="margin-top:13px">
          <button class="kd-btn merah" type="button" id="kdImporLagi">Impor Berkas Lain</button>
          <button class="kd-btn garis" type="button" id="kdUnduhHasil">Unduh Laporan CSV</button>
        </div>`;
      isi.querySelector('#kdImporLagi').onclick = () => reset();
      isi.querySelector('#kdUnduhHasil').onclick = () => {
        const baris = [['Baris', 'Status', 'Nama', 'Email', 'Catatan']].concat(
          (h.baris || []).map((b) => [b.baris, b.status, b.nama, b.email, b.pesan])
        );
        Berkas.unduh(Berkas.csvDariBaris(baris), 'laporan-impor-kaderisasi.csv');
      };
    }

    function reset() {
      ui.langkah = 1; ui.namaBerkas = ''; ui.header = []; ui.baris = []; ui.pemetaan = {};
      ui.pratinjau = null; ui.muatan = []; ui.hasil = null;
      gambarLangkah();
    }

    /* -------------------------------------------------------------- ekspor */

    async function ekspor() {
      const tombol = wadah.querySelector('#kdTombolEkspor');
      if (tombol) { tombol.disabled = true; tombol.textContent = 'Menyiapkan…'; }
      try {
        const badan = { cakupan: ui.cakupan };
        if (ui.provinsi) badan.provinsi = ui.provinsi;
        if (ui.kabupaten) badan.kabupaten = ui.kabupaten;
        if (ui.jenis) badan.jenis = ui.jenis;
        if (ui.jenjang) badan.jenjang = ui.jenjang;
        if (ui.tahun) badan.tahun = ui.tahun;
        if (ui.lembaga) badan.lembaga = ui.lembaga;
        const hasil = await api('ekspor', badan);
        if (!hasil.baris.length) { toast('Tidak ada data pada filter ekspor ini.', true); return; }
        const header = Object.keys(hasil.baris[0]);
        const tabel = [header].concat(hasil.baris.map((r) => header.map((h) => r[h])));
        const nama = 'kaderisasi-' + new Date().toISOString().slice(0, 10);
        if (ui.format === 'csv') {
          Berkas.unduh(Berkas.csvDariBaris(tabel), nama + '.csv');
        } else {
          Berkas.unduh(Berkas.xlsxDariBaris(tabel, 'Kaderisasi'), nama + '.xlsx');
        }
        toast(`${angka(hasil.total)} baris diekspor.`);
      } catch (error) {
        toast(error.message || 'Ekspor gagal.', true);
      } finally {
        if (tombol) { tombol.disabled = false; tombol.textContent = 'Unduh Data'; }
      }
    }

    async function unduhTemplat() {
      const header = KOLOM.map(([, label]) => label.replace(' *', ''));
      Berkas.unduh(Berkas.xlsxDariBaris([header], 'Templat Kaderisasi'), 'templat-impor-kaderisasi.xlsx');
    }

    async function muatRiwayat() {
      const kotak = wadah.querySelector('#kdRiwayatImpor');
      if (!kotak) return;
      try {
        const hasil = await api('imporRiwayat');
        if (!hasil.baris.length) {
          kotak.innerHTML = KD.kosongKotak('Belum ada riwayat impor', 'Proses impor yang disimpan akan tercatat di sini.');
          return;
        }
        kotak.innerHTML = `<div class="kd-tabel-wrap"><table class="kd-tabel">
          <thead><tr><th>Waktu</th><th>Berkas</th><th>Mode</th><th>Total</th><th>Berhasil</th><th>Gagal</th></tr></thead>
          <tbody>${hasil.baris.map((r) => `<tr>
            <td>${tanggalWaktu(r.dibuat_pada)}</td>
            <td><b>${esc(r.nama_berkas || 'Tanpa nama')}</b></td>
            <td><span class="kd-badge abu">${esc(r.modus)}</span></td>
            <td>${angka(r.total)}</td>
            <td><span class="kd-badge hijau">${angka(r.sukses)}</span></td>
            <td><span class="kd-badge ${r.gagal ? 'merah' : 'abu'}">${angka(r.gagal)}</span></td>
          </tr>`).join('')}</tbody>
        </table></div>`;
      } catch (error) {
        kotak.innerHTML = KD.pesanKotak('Riwayat impor tidak dapat dimuat', error.message);
      }
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Import Data Kader</h2><p>XLSX atau CSV dengan pemetaan kolom, pratinjau, deteksi duplikat, dan laporan hasil.</p></div>
          </div>
          <div class="kd-tabs" style="border-bottom:0;margin-bottom:12px">
            <button type="button" data-langkah="1" class="aktif">1. Pilih Berkas</button>
            <button type="button" data-langkah="2">2. Petakan Kolom</button>
            <button type="button" data-langkah="3">3. Pratinjau</button>
            <button type="button" data-langkah="4">4. Laporan</button>
          </div>
          <div id="kdImporIsi"></div>
        </div>

        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Ekspor Data</h2><p>Unduh data kader lengkap dengan riwayat dan kelembagaan sesuai filter.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn garis" type="button" id="kdUnduhTemplat">Unduh Templat</button></div>
          </div>
          <div class="kd-toolbar">
            <div class="kd-field"><label>Provinsi</label><select id="kdEksporProvinsi"><option value="">Semua provinsi</option></select></div>
            <div class="kd-field"><label>Kabupaten/Kota</label><select id="kdEksporKabupaten"><option value="">Semua kabupaten/kota</option></select></div>
            <div class="kd-field"><label>Jenis riwayat</label><select id="kdEksporJenis">${opsi([{ nilai: 'training', label: 'Training' }, { nilai: 'talim', label: "Ta'lim" }, { nilai: 'kursus', label: 'Kursus' }], ui.jenis, 'Semua jenis')}</select></div>
            <div class="kd-field"><label>Jenjang</label><select id="kdEksporJenjang"><option value="">Semua jenjang</option></select></div>
            <div class="kd-field"><label>Tahun</label><input id="kdEksporTahun" inputmode="numeric" maxlength="4" placeholder="Semua tahun" value="${esc(ui.tahun)}"></div>
            <div class="kd-field"><label>Kelembagaan</label><select id="kdEksporLembaga">${opsi(['PK', 'PD', 'PW', 'PB'], ui.lembaga, 'Semua tingkat')}</select></div>
            <div class="kd-field"><label>Format</label><select id="kdEksporFormat"><option value="xlsx">XLSX</option><option value="csv">CSV</option></select></div>
          </div>
          <button class="kd-btn merah" type="button" id="kdTombolEkspor">Unduh Data</button>
        </div>

        <div class="kd-kartu">
          <div class="kd-bar-judul"><div><h2>Riwayat Impor</h2><p>30 proses impor terakhir.</p></div>
            <div class="kd-spacer"></div><div class="kd-aksi"><button class="kd-btn garis" type="button" id="kdMuatRiwayatImpor">Muat ulang</button></div>
          </div>
          <div id="kdRiwayatImpor"></div>
        </div>`;

      container.querySelectorAll('[data-langkah]').forEach((b) => {
        b.onclick = () => {
          const n = Number(b.dataset.langkah);
          if (n === 2 && !ui.baris.length) { toast('Pilih berkas terlebih dahulu.', true); return; }
          if (n === 3 && !ui.muatan.length) { toast('Petakan kolom lalu buka pratinjau.', true); return; }
          if (n === 4 && !ui.hasil) return;
          ui.langkah = n; gambarLangkah();
          if (n === 3 && !ui.pratinjau) kePratinjau();
        };
      });

      // Pratinjau dipicu tombol di dalam langkah 2.
      const isi = container.querySelector('#kdImporIsi');
      isi.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'kdLanjutPratinjau') kePratinjau();
      });

      const prov = container.querySelector('#kdEksporProvinsi');
      const kab = container.querySelector('#kdEksporKabupaten');
      const jenis = container.querySelector('#kdEksporJenis');
      const jenjang = container.querySelector('#kdEksporJenjang');
      const tahun = container.querySelector('#kdEksporTahun');
      const lembaga = container.querySelector('#kdEksporLembaga');
      const format = container.querySelector('#kdEksporFormat');
      format.value = ui.format;

      const isiJenjang = () => {
        const daftar = ui.jenis ? KD.JENJANG[ui.jenis] || [] : [];
        jenjang.innerHTML = opsi(daftar, ui.jenjang, 'Semua jenjang');
        jenjang.disabled = !daftar.length;
      };
      isiJenjang();

      try {
        const daftar = await KD.daerah.provinsi();
        prov.innerHTML = opsi(daftar.map((p) => ({ nilai: p.kode, label: p.nama })), ui.provinsi, 'Semua provinsi');
      } catch (e) { /* tetap bisa ekspor tanpa filter provinsi */ }

      const muatKab = async () => {
        if (!ui.provinsi) { kab.innerHTML = '<option value="">Semua kabupaten/kota</option>'; return; }
        try {
          const daftar = await KD.daerah.kabupaten(ui.provinsi);
          kab.innerHTML = opsi(daftar.map((k) => ({ nilai: k.kode, label: k.nama })), ui.kabupaten, 'Semua kabupaten/kota');
        } catch (e) { kab.innerHTML = '<option value="">Semua kabupaten/kota</option>'; }
      };
      await muatKab();

      prov.onchange = () => { ui.provinsi = prov.value; ui.kabupaten = ''; muatKab(); };
      kab.onchange = () => { ui.kabupaten = kab.value; };
      jenis.onchange = () => { ui.jenis = jenis.value; ui.jenjang = ''; isiJenjang(); };
      jenjang.onchange = () => { ui.jenjang = jenjang.value; };
      tahun.onchange = () => { ui.tahun = tahun.value.trim(); };
      lembaga.onchange = () => { ui.lembaga = lembaga.value; };
      format.onchange = () => { ui.format = format.value; };
      container.querySelector('#kdTombolEkspor').onclick = ekspor;
      container.querySelector('#kdUnduhTemplat').onclick = unduhTemplat;
      container.querySelector('#kdMuatRiwayatImpor').onclick = muatRiwayat;

      ui.langkah = 1;
      gambarLangkah();
      muatRiwayat();
    }

    return { render };
  }

  KD.modul.impor = modulImpor();
})();
