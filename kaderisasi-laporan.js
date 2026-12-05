/**
 * Modul Laporan dan Statistik + Pengaturan Akun.
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, angka, tanggal, opsi, toast, bukaModal, tutupModal } = KD;

  /* --------------------------------------------------------------- laporan */

  function barisTabel(label, nilai, tebal) {
    return `<tr><td>${tebal ? `<b>${esc(label)}</b>` : esc(label)}</td><td>${tebal ? `<b>${angka(nilai)}</b>` : angka(nilai)}</td></tr>`;
  }

  function modulLaporan() {
    let wadah = null;
    const ui = { tahun: '', provinsi: '' };

    async function muat() {
      const kotak = wadah.querySelector('#kdLaporanIsi');
      kotak.innerHTML = `<div class="kd-kosong"><b>Menghitung</b>Menyusun laporan kaderisasi…</div>`;
      try {
        const badan = {};
        if (ui.tahun) badan.tahun = ui.tahun;
        if (ui.provinsi) badan.provinsi = ui.provinsi;
        const [d, peta, program] = await Promise.all([
          api('ringkasan', badan),
          api('peta', { tahun: ui.tahun || undefined, provinsi: ui.provinsi || undefined }),
          api('programList')
        ]);
        const tr = d.training || {};
        const tl = d.talim || {};
        const ks = d.kursus || {};
        const lm = d.lembaga || {};
        const provinsi = (peta.provinsi || []).slice().sort((a, b) => b.total - a.total);

        kotak.innerHTML = `
          <div class="kd-stat-grid">
            ${stat('Total Kader', d.total, 'Aktif')}
            ${stat('Sudah Punya TTK', (d.total || 0) - (d.tanpa_ttk || 0), 'Punya minimal satu riwayat', 'hijau')}
            ${stat('Belum Punya TTK', d.tanpa_ttk, 'Perlu dilengkapi', 'merah')}
            ${stat('Peserta Lulus', d.peserta_lulus, 'Program kaderisasi', 'kuning')}
          </div>

          <div class="kd-panel-grid">
            <div class="kd-kartu">
              <h2>Rekap Training</h2>
              <p class="kd-intro">Jumlah kader unik per jenjang.</p>
              <div class="kd-tabel-wrap"><table class="kd-tabel"><thead><tr><th>Jenjang</th><th>Kader</th></tr></thead><tbody>
                ${barisTabel('Mengikuti training', tr.mengikuti, true)}
                ${barisTabel('LBT', tr.LBT)}
                ${barisTabel('LIT', tr.LIT)}
                ${barisTabel('LAT', tr.LAT)}
              </tbody></table></div>
            </div>
            <div class="kd-kartu">
              <h2>Rekap Ta'lim</h2>
              <p class="kd-intro">Jumlah kader unik per jenjang.</p>
              <div class="kd-tabel-wrap"><table class="kd-tabel"><thead><tr><th>Jenjang</th><th>Kader</th></tr></thead><tbody>
                ${barisTabel("Mengikuti Ta'lim", tl.mengikuti, true)}
                ${barisTabel("Ta'lim Awwal", tl.Awwal)}
                ${barisTabel("Ta'lim Wusthom", tl.Wusthom)}
                ${barisTabel("Ta'lim Ali", tl.Ali)}
              </tbody></table></div>
            </div>
            <div class="kd-kartu">
              <h2>Rekap Kursus</h2>
              <p class="kd-intro">Jumlah kader unik per jenjang.</p>
              <div class="kd-tabel-wrap"><table class="kd-tabel"><thead><tr><th>Jenjang</th><th>Kader</th></tr></thead><tbody>
                ${barisTabel('Mengikuti kursus', ks.mengikuti, true)}
                ${barisTabel('KP2M/KP3M', ks.KP2M)}
                ${barisTabel('Pendidikan Instruktur Dasar', ks.PID)}
                ${barisTabel('Brigade Tingkat Dasar', ks.Brigade)}
                ${barisTabel('Isteecomah', ks.Isteecomah)}
              </tbody></table></div>
            </div>
            <div class="kd-kartu">
              <h2>Rekap Kelembagaan</h2>
              <p class="kd-intro">Jumlah kader unik per tingkat.</p>
              <div class="kd-tabel-wrap"><table class="kd-tabel"><thead><tr><th>Tingkat</th><th>Kader</th></tr></thead><tbody>
                ${barisTabel('PK', lm.PK)}
                ${barisTabel('PD', lm.PD)}
                ${barisTabel('PW', lm.PW)}
                ${barisTabel('PB', lm.PB)}
                ${barisTabel('Jabatan aktif', lm.aktif, true)}
              </tbody></table></div>
            </div>
          </div>

          <div class="kd-kartu">
            <h2>Sebaran Provinsi</h2>
            <p class="kd-intro">${angka(provinsi.length)} provinsi dengan data kader.</p>
            <div class="kd-tabel-wrap"><table class="kd-tabel">
              <thead><tr><th>Provinsi</th><th>Total</th><th>Training</th><th>Ta'lim</th><th>Kursus</th><th>Kelembagaan</th></tr></thead>
              <tbody>${provinsi.map((p) => `<tr>
                <td><b>${esc(p.nama)}</b></td><td>${angka(p.total)}</td>
                <td>${angka(p.training)}</td><td>${angka(p.talim)}</td><td>${angka(p.kursus)}</td><td>${angka(p.lembaga)}</td>
              </tr>`).join('') || '<tr><td colspan="6"><div class="kd-kosong">Belum ada data wilayah.</div></td></tr>'}</tbody>
            </table></div>
          </div>

          <div class="kd-kartu">
            <h2>Program Kaderisasi</h2>
            <p class="kd-intro">${angka(program.length)} program tercatat; ${angka(d.program_berjalan)} berjalan.</p>
            <div class="kd-tabel-wrap"><table class="kd-tabel">
              <thead><tr><th>Program</th><th>Tanggal</th><th>Jenjang</th><th>Status</th></tr></thead>
              <tbody>${program.map((a) => `<tr>
                <td><b>${esc(a.judul)}</b></td>
                <td>${a.tanggal ? tanggal(a.tanggal, true) : '—'}</td>
                <td>${esc(a.jenjang || '—')}</td>
                <td><span class="kd-badge abu">${esc(a.status || '—')}</span></td>
              </tr>`).join('') || '<tr><td colspan="4"><div class="kd-kosong">Belum ada program.</div></td></tr>'}</tbody>
            </table></div>
          </div>

          <p class="kd-info-kecil">Laporan dihitung dari database kader aktif. Angka adalah agregat; tidak memuat data pribadi.</p>`;
      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        kotak.innerHTML = KD.pesanKotak('Laporan tidak dapat dimuat', error.message);
      }
    }

    function stat(label, nilai, ket, warna) {
      return `<div class="kd-stat ${warna || ''}"><span>${esc(label)}</span><strong>${angka(nilai)}</strong><small>${esc(ket || '')}</small></div>`;
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Laporan dan Statistik</h2><p>Rekap agregat TTK, kelembagaan, sebaran wilayah, dan program.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi">
              <button class="kd-btn garis" type="button" id="kdCetakLaporan">Cetak</button>
              <button class="kd-btn merah" type="button" id="kdMuatLaporan">Terapkan</button>
            </div>
          </div>
          <div class="kd-toolbar">
            <div class="kd-field"><label>Tahun riwayat</label><input id="kdLaporanTahun" inputmode="numeric" maxlength="4" placeholder="Semua tahun" value="${esc(ui.tahun)}"></div>
            <div class="kd-field"><label>Provinsi</label><select id="kdLaporanProvinsi"><option value="">Semua provinsi</option></select></div>
          </div>
          <div id="kdLaporanIsi"></div>
        </div>`;

      const prov = container.querySelector('#kdLaporanProvinsi');
      const tahun = container.querySelector('#kdLaporanTahun');
      try {
        const daftar = await KD.daerah.provinsi();
        prov.innerHTML = opsi(daftar.map((p) => ({ nilai: p.kode, label: p.nama })), ui.provinsi, 'Semua provinsi');
      } catch (e) { /* filter opsional */ }
      prov.onchange = () => { ui.provinsi = prov.value; };
      tahun.onchange = () => { ui.tahun = tahun.value.trim(); };
      container.querySelector('#kdMuatLaporan').onclick = muat;
      container.querySelector('#kdCetakLaporan').onclick = () => window.print();
      await muat();
    }

    return { render };
  }

  /* ------------------------------------------------------------------ akun */

  function modulAkun() {
    async function render(container) {
      const akun = KD.state.akun || {};
      container.innerHTML = `
        <div class="kd-panel-grid">
          <div class="kd-kartu">
            <h2>Informasi Akun</h2>
            <p class="kd-intro">Akun ini hanya memiliki akses ke modul kaderisasi.</p>
            <dl class="kd-dl">
              <div><dt>Nama</dt><dd>${esc(akun.nama || '—')}</dd></div>
              <div><dt>Email</dt><dd>${esc(akun.email || '—')}</dd></div>
              <div><dt>Peran</dt><dd><span class="kd-badge gelap">${esc(akun.superadmin ? 'SUPERADMIN' : 'BIDANG_KADERISASI')}</span></dd></div>
              <div><dt>Sesi</dt><dd>Berakhir otomatis setelah 8 jam atau 30 menit tanpa aktivitas.</dd></div>
            </dl>
            <hr class="kd-pemisah">
            <p class="kd-info-kecil">Jangan bagikan kata sandi. Setiap aktivitas sensitif dicatat pada jejak audit.</p>
          </div>

          <div class="kd-kartu">
            <h2>Ganti Kata Sandi</h2>
            <p class="kd-intro">Minimal 10 karakter, memuat huruf dan angka.</p>
            <form id="kdFormSandi" novalidate>
              <div class="kd-field"><label>Kata sandi saat ini</label><input name="lama" type="password" autocomplete="current-password" required></div>
              <div class="kd-field"><label>Kata sandi baru</label><input name="baru" type="password" autocomplete="new-password" minlength="10" required></div>
              <div class="kd-field"><label>Ulangi kata sandi baru</label><input name="ulang" type="password" autocomplete="new-password" minlength="10" required></div>
              <p id="kdPesanSandi" class="kd-info-kecil" role="alert" style="color:#91251d;min-height:16px"></p>
              <button class="kd-btn merah" type="submit">Simpan Kata Sandi</button>
            </form>
          </div>
        </div>`;

      const form = container.querySelector('#kdFormSandi');
      form.onsubmit = async (ev) => {
        ev.preventDefault();
        const pesan = container.querySelector('#kdPesanSandi');
        pesan.textContent = '';
        const d = new FormData(form);
        const lama = String(d.get('lama') || '');
        const baru = String(d.get('baru') || '');
        const ulang = String(d.get('ulang') || '');
        if (baru !== ulang) { pesan.textContent = 'Ulangi kata sandi baru dengan tepat.'; return; }
        const tombol = form.querySelector('button[type=submit]');
        tombol.disabled = true;
        try {
          await api('gantiSandi', { sandiLama: lama, sandiBaru: baru });
          form.reset();
          toast('Kata sandi berhasil diganti.');
        } catch (error) {
          pesan.textContent = error.message || 'Gagal mengganti kata sandi.';
        } finally { tombol.disabled = false; }
      };
    }

    return { render };
  }

  KD.modul.laporan = modulLaporan();
  KD.modul.akun = modulAkun();
})();
