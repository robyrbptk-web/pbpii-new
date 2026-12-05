/**
 * Modul Program Kaderisasi & Pendaftar Program.
 *
 * Program memakai tabel `activities` berkategori KADERISASI yang sudah ada,
 * pendaftar memakai `participants` + `forms`. Tidak ada tabel acara/peserta
 * baru: dashboard hanya membaca dan memverifikasi alur yang sudah berjalan.
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, angka, tanggal, opsi, toast, konfirmasi } = KD;

  const STATUS = ['terdaftar', 'diverifikasi', 'diterima', 'mengikuti', 'lulus', 'tidak_lulus', 'tidak_hadir'];
  const STATUS_LABEL = {
    terdaftar: 'Terdaftar', diverifikasi: 'Diverifikasi', diterima: 'Diterima',
    mengikuti: 'Mengikuti', lulus: 'Lulus', tidak_lulus: 'Tidak Lulus', tidak_hadir: 'Tidak Hadir'
  };
  const STATUS_WARNA = {
    terdaftar: 'abu', diverifikasi: 'kuning', diterima: '', mengikuti: '',
    lulus: 'hijau', tidak_lulus: 'merah', tidak_hadir: 'merah'
  };

  const uiProgram = { program: '' };
  const uiPendaftar = { program: '', status: '', q: '', programCache: [] };

  /* --------------------------------------------------------------- program */

  function modulProgram() {
    let wadah = null;

    async function muat() {
      const kotak = wadah.querySelector('#kdProgramIsi');
      if (!kotak) return;
      kotak.innerHTML = `<div class="kd-kosong"><b>Memuat</b>Mengambil program kaderisasi…</div>`;
      try {
        const daftar = await api('programList');
        if (!daftar.length) {
          kotak.innerHTML = KD.kosongKotak('Belum ada program kaderisasi', 'Kegiatan dengan kategori KADERISASI di modul Acara akan muncul otomatis di sini.');
        } else {
          kotak.innerHTML = `<div class="kd-tabel-wrap"><table class="kd-tabel">
            <thead><tr><th>Program</th><th>Tanggal</th><th>Jenjang</th><th>Kuota</th><th>Form</th><th>Aksi</th></tr></thead>
            <tbody>${daftar.map((a) => `<tr>
              <td><b>${esc(a.judul || 'Tanpa judul')}</b><div class="kd-sel">${esc(a.status || '')}</div></td>
              <td>${a.tanggal ? tanggal(a.tanggal, true) : 'Belum dijadwalkan'}</td>
              <td>${esc(a.jenjang || '—')}</td>
              <td>${a.kuota || '—'}</td>
              <td>${a.form.length ? a.form.map((f) => `<span class="kd-badge abu">${esc(f.judul || f.id)}</span>`).join(' ') : '<span class="kd-sel">Belum ada form</span>'}</td>
              <td><div class="kd-baris-aksi">
                <button class="kd-btn kecil merah" type="button" data-pendaftar="${esc(a.id)}">Lihat Pendaftar</button>
              </div></td>
            </tr>`).join('')}</tbody></table></div>`;
          kotak.querySelectorAll('[data-pendaftar]').forEach((b) => {
            b.onclick = () => {
              uiPendaftar.program = b.dataset.pendaftar;
              KD.pindah('pendaftar');
            };
          });
        }
      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        kotak.innerHTML = KD.pesanKotak('Gagal memuat program', error.message);
      }
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Program Kaderisasi</h2><p>Kegiatan berkategori <b>KADERISASI</b> tersambung otomatis dengan pendaftar dan database kader.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn garis" type="button" id="kdMuatProgram">Muat ulang</button></div>
          </div>
          <div class="kd-info-kecil" style="background:#f6f9fc;border:1px solid #e1e9f1;border-radius:10px;padding:10px 12px;margin-bottom:14px">
            Program dibuat dan dijadwalkan lewat modul Acara yang sudah ada. Dashboard ini tidak menduplikasi data acara; ia membaca kategori Kaderisasi dan mengelola pendaftarnya.
          </div>
          <div id="kdProgramIsi"></div>
        </div>`;
      container.querySelector('#kdMuatProgram').onclick = muat;
      await muat();
    }

    return { render };
  }

  /* -------------------------------------------------------------- pendaftar */

  function modulPendaftar() {
    let wadah = null;

    async function muat() {
      const kotak = wadah.querySelector('#kdPendaftarIsi');
      if (!kotak) return;
      kotak.innerHTML = `<div class="kd-kosong"><b>Memuat</b>Mengambil data pendaftar…</div>`;
      try {
        const hasil = await api('pendaftarList', {
          program: uiPendaftar.program, status: uiPendaftar.status, q: uiPendaftar.q
        });
        uiPendaftar.programCache = hasil.program || [];
        const pilihProgram = wadah.querySelector('#kdPendaftarProgram');
        if (pilihProgram) {
          const sekarang = uiPendaftar.program;
          pilihProgram.innerHTML = opsi(hasil.program.map((p) => ({
            nilai: p.id, label: (p.judul || 'Tanpa judul') + (p.tanggal ? ' · ' + tanggal(p.tanggal, true) : '')
          })), sekarang, 'Semua program kaderisasi');
          uiPendaftar.program = pilihProgram.value;
        }

        if (!hasil.baris.length) {
          kotak.innerHTML = KD.kosongKotak('Belum ada pendaftar', 'Pendaftar dari form program kaderisasi akan muncul di sini.');
        } else {
          kotak.innerHTML = `<div class="kd-tabel-wrap"><table class="kd-tabel">
            <thead><tr><th>Peserta</th><th>Program</th><th>Wilayah</th><th>Status</th><th>Kader</th><th>Aksi</th></tr></thead>
            <tbody>${hasil.baris.map((p) => `<tr>
              <td><b>${esc(p.nama || 'Tanpa nama')}</b><div class="kd-sel">${esc(p.email || '')}${p.telepon ? ' · ' + esc(p.telepon) : ''}</div></td>
              <td>${esc(p.program_induk || p.program || '—')}<div class="kd-sel">${p.tanggal ? tanggal(p.tanggal, true) : ''}${p.jenjang ? ' · ' + esc(p.jenjang) : ''}</div></td>
              <td>${esc(p.wilayah || '—')}</td>
              <td><select class="kd-status-peserta" data-id="${esc(p.id)}" aria-label="Status peserta">
                ${opsi(STATUS.map((s) => ({ nilai: s, label: STATUS_LABEL[s] })), p.status)}
              </select></td>
              <td>${p.kader_id ? `<span class="kd-badge hijau">Tertaut</span><div class="kd-sel">${esc(p.kader_id)}</div>` : '<span class="kd-badge abu">Belum</span>'}</td>
              <td><div class="kd-baris-aksi">
                ${p.kader_id ? `<button class="kd-btn kecil garis" type="button" data-kader="${esc(p.kader_id)}">Detail Kader</button>` : `
                  <button class="kd-btn kecil garis" type="button" data-taut="${esc(p.id)}">Tautkan</button>
                  <button class="kd-btn kecil merah" type="button" data-baru="${esc(p.id)}">Jadikan Kader</button>`}
              </div></td>
            </tr>`).join('')}</tbody></table></div>
            <div class="kd-info-kecil" style="margin-top:10px">Menampilkan <b>${angka(hasil.total)}</b> pendaftar. Status mengikuti alur: Terdaftar → Diverifikasi → Diterima → Mengikuti → Lulus / Tidak Lulus / Tidak Hadir.</div>`;

          kotak.querySelectorAll('.kd-status-peserta').forEach((sel) => {
            sel.onchange = async () => {
              const status = sel.value;
              sel.disabled = true;
              try {
                await api('pendaftarStatus', { id: sel.dataset.id, status });
                toast('Status peserta diperbarui menjadi ' + (STATUS_LABEL[status] || status) + '.');
              } catch (error) {
                toast(error.message, true);
                muat();
              } finally { sel.disabled = false; }
            };
          });
          kotak.querySelectorAll('[data-kader]').forEach((b) => {
            b.onclick = () => KD.bukaDetail(b.dataset.kader);
          });
          kotak.querySelectorAll('[data-taut]').forEach((b) => {
            b.onclick = () => {
              const id = b.dataset.taut;
              KD.pilihKader('Tautkan peserta ke kader', async (kaderId) => {
                try {
                  await api('pendaftarTautkan', { id, kader_id: kaderId });
                  toast('Peserta ditautkan ke kader.');
                  muat();
                } catch (error) { toast(error.message, true); }
              });
            };
          });
          kotak.querySelectorAll('[data-baru]').forEach((b) => {
            b.onclick = async () => {
              const p = hasil.baris.find((x) => x.id === b.dataset.baru);
              const ya = await konfirmasi({
                judul: 'Jadikan kader?',
                teks: `${p.nama || 'Peserta'} akan dibuatkan profil kader. Sistem memeriksa duplikasi email/HP lebih dulu dan menautkan ke kader lama bila sudah ada.`,
                label: 'Buat / Tautkan'
              });
              if (!ya) return;
              try {
                const hasilTaut = await api('pendaftarKaderBaru', { id: p.id });
                toast(hasilTaut.baru ? 'Kader baru dibuat dari pendaftar.' : 'Peserta ditautkan ke kader yang sudah ada.');
                muat();
              } catch (error) { toast(error.message, true); }
            };
          });
        }
      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        kotak.innerHTML = KD.pesanKotak('Gagal memuat pendaftar', error.message);
      }
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Pendaftar Program</h2><p>Verifikasi peserta, tautkan ke kader yang ada, atau buat profil kader baru tanpa duplikasi.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn garis" type="button" id="kdMuatPendaftar">Muat ulang</button></div>
          </div>
          <div class="kd-toolbar">
            <div class="kd-field kd-cari"><label>Cari nama, email, atau HP</label><input id="kdCariPendaftar" type="search" placeholder="Ketik nama peserta…" value="${esc(uiPendaftar.q)}"></div>
            <div class="kd-field" style="flex:1 1 220px"><label>Program</label><select id="kdPendaftarProgram"><option value="">Semua program kaderisasi</option></select></div>
            <div class="kd-field"><label>Status</label><select id="kdPendaftarStatus">${opsi(STATUS.map((s) => ({ nilai: s, label: STATUS_LABEL[s] })), uiPendaftar.status, 'Semua status')}</select></div>
          </div>
          <div id="kdPendaftarIsi"></div>
        </div>`;
      const cari = container.querySelector('#kdCariPendaftar');
      const program = container.querySelector('#kdPendaftarProgram');
      const status = container.querySelector('#kdPendaftarStatus');
      cari.oninput = KD.debounce(() => { uiPendaftar.q = cari.value.trim(); muat(); }, 340);
      program.onchange = () => { uiPendaftar.program = program.value; muat(); };
      status.onchange = () => { uiPendaftar.status = status.value; muat(); };
      container.querySelector('#kdMuatPendaftar').onclick = muat;
      status.value = uiPendaftar.status;
      await muat();
    }

    return { render };
  }

  KD.modul.program = modulProgram();
  KD.modul.pendaftar = modulPendaftar();
  KD.STATUS_PENDAFTAR = STATUS;
  KD.STATUS_PENDAFTAR_LABEL = STATUS_LABEL;
  KD.STATUS_PENDAFTAR_WARNA = STATUS_WARNA;
})();
