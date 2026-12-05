/**
 * Modul Dashboard: ringkasan agregat dari RPC pii_kader_ringkasan.
 * Tidak mengunduh data pribadi; hanya angka agregat yang dibutuhkan pengurus.
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, angka } = KD;

  function stat(label, nilai, ket, warna) {
    return `<div class="kd-stat ${warna || ''}"><span>${esc(label)}</span><strong>${angka(nilai)}</strong><small>${esc(ket || '')}</small></div>`;
  }

  function barisBar(label, nilai, maks, warna) {
    const lebar = maks > 0 ? Math.max(2, Math.round((Number(nilai) || 0) / maks * 100)) : 0;
    return `<div class="kd-bar-baris ${warna || ''}"><span class="nama">${esc(label)}</span><span class="kd-bar-laci"><i style="width:${lebar}%"></i></span><span class="nilai">${angka(nilai)}</span></div>`;
  }

  function kolomChart(tren) {
    if (!tren || !tren.length) return KD.kosongKotak('Belum ada tren', 'Riwayat dengan tahun akan muncul di sini.');
    const maks = Math.max(...tren.map((t) => Number(t.total) || 0), 1);
    return `<div class="kd-kolom-chart">${tren.slice(-14).map((t) => `
      <div class="kd-kolom" title="${esc(t.tahun)}: ${angka(t.total)}">
        <b>${angka(t.total)}</b>
        <i style="height:${Math.max(3, Math.round((Number(t.total) || 0) / maks * 130))}px"></i>
        <span>${esc(t.tahun)}</span>
      </div>`).join('')}</div>`;
  }

  async function render(container) {
    container.innerHTML = KD.memuatKotak('Menghitung ringkasan kaderisasi…');
    let d;
    try {
      d = await api('ringkasan', {});
    } catch (error) {
      if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
      container.innerHTML = KD.pesanKotak('Ringkasan tidak dapat dimuat', error.message);
      return;
    }

    const tr = d.training || {};
    const tl = d.talim || {};
    const ks = d.kursus || {};
    const lm = d.lembaga || {};
    const maksR = Math.max(tr.mengikuti || 0, tl.mengikuti || 0, ks.mengikuti || 0, 1);
    const maksL = Math.max(lm.PK || 0, lm.PD || 0, lm.PW || 0, lm.PB || 0, 1);

    container.innerHTML = `
      <div class="kd-stat-grid">
        ${stat('Total Kader', d.total, 'Kader aktif di database', 'merah')}
        ${stat('Program Kaderisasi', d.program_total, (d.program_berjalan || 0) + ' program berjalan', '')}
        ${stat('Peserta Lulus', d.peserta_lulus, (d.peserta_tertaut || 0) + ' peserta tertaut kader', 'hijau')}
        ${stat('Peserta Proses', d.peserta_proses, 'Terdaftar s.d. mengikuti', 'kuning')}
        ${stat('Belum Punya TTK', d.tanpa_ttk, 'Perlu dilengkapi riwayatnya', 'merah')}
      </div>

      <div class="kd-panel-grid">
        <div class="kd-kartu">
          <h2>Partisipasi TTK</h2>
          <p class="kd-intro">Jumlah kader unik yang memiliki riwayat per jenis.</p>
          <div class="kd-bars">
            ${barisBar('Training', tr.mengikuti, maksR)}
            ${barisBar("Ta'lim", tl.mengikuti, maksR, 'kuning')}
            ${barisBar('Kursus', ks.mengikuti, maksR, 'merah')}
          </div>
          <hr class="kd-pemisah">
          <h2 style="font-size:13px">Rincian Training</h2>
          <div class="kd-bars" style="margin-top:8px">
            ${barisBar('LBT', tr.LBT, Math.max(tr.LBT || 0, tr.LIT || 0, tr.LAT || 0, 1))}
            ${barisBar('LIT', tr.LIT, Math.max(tr.LBT || 0, tr.LIT || 0, tr.LAT || 0, 1))}
            ${barisBar('LAT', tr.LAT, Math.max(tr.LBT || 0, tr.LIT || 0, tr.LAT || 0, 1))}
          </div>
          <hr class="kd-pemisah">
          <h2 style="font-size:13px">Rincian Kursus</h2>
          <div class="kd-bars" style="margin-top:8px">
            ${barisBar('KP2M/KP3M', ks.KP2M, Math.max(ks.KP2M || 0, ks.PID || 0, ks.Brigade || 0, ks.Isteecomah || 0, 1))}
            ${barisBar('PID', ks.PID, Math.max(ks.KP2M || 0, ks.PID || 0, ks.Brigade || 0, ks.Isteecomah || 0, 1))}
            ${barisBar('Brigade', ks.Brigade, Math.max(ks.KP2M || 0, ks.PID || 0, ks.Brigade || 0, ks.Isteecomah || 0, 1), 'merah')}
            ${barisBar('Isteecomah', ks.Isteecomah, Math.max(ks.KP2M || 0, ks.PID || 0, ks.Brigade || 0, ks.Isteecomah || 0, 1), 'kuning')}
          </div>
        </div>

        <div class="kd-kartu">
          <h2>Kelembagaan</h2>
          <p class="kd-intro">Kader yang pernah/sedang menjabat pada tiap tingkat.</p>
          <div class="kd-bars">
            ${barisBar('PK', lm.PK, maksL)}
            ${barisBar('PD', lm.PD, maksL)}
            ${barisBar('PW', lm.PW, maksL)}
            ${barisBar('PB', lm.PB, maksL, 'merah')}
          </div>
          <p class="kd-info-kecil" style="margin-top:10px"><b>${angka(lm.aktif)}</b> kader dengan jabatan aktif saat ini.</p>
          <hr class="kd-pemisah">
          <h2 style="font-size:13px">Rincian Ta'lim</h2>
          <div class="kd-bars" style="margin-top:8px">
            ${barisBar('Awwal', tl.Awwal, Math.max(tl.Awwal || 0, tl.Wusthom || 0, tl.Ali || 0, 1))}
            ${barisBar('Wusthom', tl.Wusthom, Math.max(tl.Awwal || 0, tl.Wusthom || 0, tl.Ali || 0, 1))}
            ${barisBar('Ali', tl.Ali, Math.max(tl.Awwal || 0, tl.Wusthom || 0, tl.Ali || 0, 1))}
          </div>
        </div>
      </div>

      <div class="kd-kartu">
        <h2>Tren Riwayat per Tahun</h2>
        <p class="kd-intro">Jumlah riwayat TTK yang tercatat setiap tahun.</p>
        ${kolomChart(d.tren)}
      </div>

      <div class="kd-kartu">
        <h2>Akses Cepat</h2>
        <p class="kd-intro">Lanjutkan pekerjaan kaderisasi dari modul berikut.</p>
        <div class="kd-aksi">
          <button class="kd-btn merah" type="button" data-jalan="kader">Database Kader</button>
          <button class="kd-btn biru" type="button" data-jalan="program">Program Kaderisasi</button>
          <button class="kd-btn kuning" type="button" data-jalan="pendaftar">Pendaftar Program</button>
          <button class="kd-btn garis" type="button" data-jalan="peta">Peta Persebaran</button>
          <button class="kd-btn garis" type="button" data-jalan="impor">Import &amp; Ekspor</button>
        </div>
      </div>`;

    container.querySelectorAll('[data-jalan]').forEach((b) => {
      b.onclick = () => KD.pindah(b.dataset.jalan);
    });
  }

  KD.modul.ringkasan = { render };
})();
