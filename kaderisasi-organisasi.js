/**
 * Modul Manajemen Organisasi (PB/PW/PD/PK) & Penugasan Pengelola.
 * Hanya dapat diakses KADERISASI_PB (nasional) atau Superadmin.
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, angka, opsi, toast, bukaModal, tutupModal, konfirmasi } = KD;

  const TIER_LABEL = { PB: 'PB PII', PW: 'PW PII', PD: 'PD PII', PK: 'PK PII' };
  const ROLE_LABEL = {
    KADERISASI_PB: 'Kaderisasi PB',
    KADERISASI_PW: 'Kaderisasi PW',
    KADERISASI_PD: 'Kaderisasi PD',
    KADERISASI_PK: 'Kaderisasi PK'
  };

  /**
   * Tautan undangan mengikuti asal halaman: di subdomain kaderisasi halaman
   * utama berada di akar, sedangkan di domain utama tetap di /kaderisasi.
   */
  function tautanUndangan(token) {
    const dasar = /^kaderisasi\./i.test(location.hostname)
      ? location.origin + '/'
      : location.origin + '/kaderisasi';
    return dasar + '?undangan=' + encodeURIComponent(token);
  }

  function modulOrganisasi() {
    let wadah = null;
    let orgSaya = [];

    async function muat() {
      const kotak = wadah.querySelector('#kdOrgIsi');
      kotak.innerHTML = `<div class="kd-kosong"><b>Memuat</b>Mengambil data organisasi…</div>`;
      try {
        const [hasilOrg, hasilPengguna] = await Promise.all([
          api('organisasiList'),
          api('penggunaKaderisasiList')
        ]);
        const orgs = hasilOrg.baris || [];
        const pengguna = hasilPengguna.baris || [];
        orgSaya = hasilPengguna.organisasi || [];

        // Filter organisasi yang bisa dilihat user
        const orgIdsSaya = orgSaya.map(o => o.id);
        const orgTampil = orgs.filter(o => orgIdsSaya.includes(o.id) || KD.state.akun.superadmin);

        kotak.innerHTML = `<div class="kd-tabel-wrap"><table class="kd-tabel">
          <thead><tr><th>Nama</th><th>Tingkat</th><th>Wilayah</th><th>Induk</th><th>Pengelola</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>${orgTampil.map(org => {
            const peng = pengguna.filter(p => p.organisasi_id === org.id && p.aktif);
            return `<tr>
              <td><b>${esc(org.nama)}</b></td>
              <td><span class="kd-badge ${['PB','PW'].includes(org.tingkat) ? 'biru' : org.tingkat==='PD' ? 'kuning' : 'hijau'}">${TIER_LABEL[org.tingkat] || org.tingkat}</span></td>
              <td>${esc(org.kode_wilayah || '—')}</td>
              <td>${esc(org.induk_id ? org.induk_id.replace('org-','').replace(/-/g,' ').toUpperCase() : '—')}</td>
              <td>${peng.map(p => `${esc(p.kader?.name || '—')} <span class="kd-sel">(${ROLE_LABEL[p.role] || p.role})</span>`).join('<br>') || '<span class="kd-sel">Belum ada pengelola</span>'}</td>
              <td><span class="kd-badge ${org.aktif ? 'hijau' : 'merah'}">${org.aktif ? 'Aktif' : 'Nonaktif'}</span></td>
              <td><div class="kd-baris-aksi">
                <button class="kd-btn kecil garis" type="button" data-detail="${esc(org.id)}">Detail</button>
                ${KD.state.akun.superadmin || KD.state.akun.orgRole === 'KADERISASI_PB' ? `
                  <button class="kd-btn kecil garis" type="button" data-ubah="${esc(org.id)}">Ubah</button>
                  <button class="kd-btn kecil ${org.aktif ? 'bahaya' : 'garis'}" type="button" data-toggle="${esc(org.id)}" data-nilai="${org.aktif ? '0' : '1'}">${org.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
                ` : ''}
              </div></td>
            </tr>`;
          }).join('') || '<tr><td colspan="7" class="kd-kosong">Tidak ada organisasi yang dapat dikelola.</td></tr>'}
        </table></div>`;

        kotak.querySelectorAll('[data-detail]').forEach(b => b.onclick = () => detailOrg(b.dataset.detail, orgs, pengguna));
        kotak.querySelectorAll('[data-ubah]').forEach(b => b.onclick = () => formOrg(b.dataset.ubah ? { id: b.dataset.ubah } : null, orgs));
        kotak.querySelectorAll('[data-toggle]').forEach(async b => {
          const aktif = b.dataset.nilai === '1';
          const ya = await konfirmasi({ judul: aktif ? 'Aktifkan organisasi?' : 'Nonaktifkan organisasi?', teks: aktif ? 'Organisasi dapat dikelola kembali.' : 'Organisasi tidak dapat diakses pengelola.', label: aktif ? 'Aktifkan' : 'Nonaktifkan', bahaya: !aktif });
          if (!ya) return;
          try {
            await api('organisasiSimpan', { id: b.dataset.toggle, aktif });
            toast(aktif ? 'Organisasi diaktifkan.' : 'Organisasi dinonaktifkan.');
            muat();
          } catch (e) { toast(e.message, true); }
        });

      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        kotak.innerHTML = KD.pesanKotak('Gagal memuat organisasi', error.message);
      }
    }

    function detailOrg(id, orgs, pengguna) {
      const org = orgs.find(o => o.id === id);
      if (!org) return;
      const peng = pengguna.filter(p => p.organisasi_id === id && p.aktif);
      bukaModal({
        judul: esc(org.nama),
        sub: `${TIER_LABEL[org.tingkat] || org.tingkat} · ${esc(org.kode_wilayah || '—')}`,
        isi: `<div style="display:grid;gap:12px">
          <div class="kd-field"><label>ID</label><input readonly value="${esc(org.id)}"></div>
          <div class="kd-field"><label>Nama</label><input readonly value="${esc(org.nama)}"></div>
          <div class="kd-field"><label>Tingkat</label><input readonly value="${esc(TIER_LABEL[org.tingkat] || org.tingkat)}"></div>
          <div class="kd-field"><label>Kode Wilayah</label><input readonly value="${esc(org.kode_wilayah || '—')}"></div>
          <div class="kd-field"><label>Induk</label><input readonly value="${esc(org.induk_id || '—')}"></div>
          <div class="kd-field"><label>Status</label><input readonly value="${org.aktif ? 'Aktif' : 'Nonaktif'}"></div>
          <div class="kd-field penuh"><label>Keterangan</label><textarea readonly rows="2">${esc(org.keterangan || '')}</textarea></div>
          <h4 style="margin:10px 0 6px">Pengelola Terpenugasi</h4>
          <div class="kd-tabel-wrap"><table class="kd-tabel"><thead><tr><th>Nama</th><th>Email</th><th>Role</th><th>Ditugaskan</th><th>Aksi</th></tr></thead>
          <tbody>${peng.map(p => `<tr>
            <td>${esc(p.kader?.name || '—')}</td>
            <td>${esc(p.kader?.email || '—')}</td>
            <td><span class="kd-badge biru">${ROLE_LABEL[p.role] || p.role}</span></td>
            <td>${KD.tanggal(p.dibuat_pada)}</td>
            <td><button class="kd-btn kecil bahaya" type="button" data-nonaktif-pengguna="${esc(p.id)}" data-nama="${esc(p.kader?.name || '')}" data-org="${esc(org.id)}">Nonaktifkan</button></td>
          </tr>`).join('') || '<tr><td colspan="5" class="kd-kosong">Belum ada pengelola.</td></tr>'}</tbody></table></div>
        </div>`,
        kaki: `<button class="kd-btn garis" type="button" data-tutup>Tutup</button>`
      });
      KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;
      KD.el('kdModalIsi').querySelectorAll('[data-nonaktif-pengguna]').forEach(async b => {
        b.onclick = async () => {
          const ya = await konfirmasi({ judul: 'Nonaktifkan pengelola?', teks: `Pengelola ${b.dataset.nama} akan dinonaktifkan dari ${b.dataset.org}.`, label: 'Nonaktifkan', bahaya: true });
          if (!ya) return;
          try {
            await api('penggunaKaderisasiNonaktifkan', { id: b.dataset.nonaktifPengguna });
            toast('Pengelola dinonaktifkan.');
            tutupModal();
            muat();
          } catch (e) { toast(e.message, true); }
        };
      });
    }

    function formOrg(data, orgs) {
      const org = data || {};
      const isEdit = Boolean(data?.id);
      const daftarInduk = orgs.filter(o => o.aktif && o.id !== org.id);
      bukaModal({
        judul: isEdit ? 'Ubah Organisasi' : 'Tambah Organisasi',
        sub: 'Struktur PB/PW/PD/PK mengikuti hierarki organisasi PII.',
        sempit: true,
        isi: `<form id="kdFormOrganisasi" novalidate>
          <div class="kd-field"><label>Nama organisasi *</label><input name="nama" maxlength="160" required value="${esc(org.nama || '')}" placeholder="Contoh: PW PII Kalimantan Barat"></div>
          <div class="kd-field"><label>Tingkat *</label><select name="tingkat" required${isEdit ? ' disabled' : ''}>${opsi(['PB','PW','PD','PK'].map(t => ({ nilai: t, label: TIER_LABEL[t] })), org.tingkat)}</select></div>
          <div class="kd-field"><label>Kode wilayah (provinsi/kabupaten)</label><input name="kode_wilayah" maxlength="10" value="${esc(org.kode_wilayah || '')}" placeholder="Contoh: 61 (provinsi) atau 6171 (kabupaten)"></div>
          <div class="kd-field"><label>Organisasi induk</label><select name="induk_id">${opsi(daftarInduk.map(o => ({ nilai: o.id, label: o.nama + ' (' + o.tingkat + ')' })), org.induk_id, '— Tidak ada (PB) —')}</select></div>
          <div class="kd-field"><label>Keterangan</label><textarea name="keterangan" maxlength="400" rows="2">${esc(org.keterangan || '')}</textarea></div>
          <p id="kdFormOrgPesan" class="kd-info-kecil" role="alert" style="color:#91251d;min-height:16px"></p>
        </form>`,
        kaki: `<button class="kd-btn garis" type="button" data-tutup>Batal</button>
               <button class="kd-btn merah" type="submit" form="kdFormOrganisasi">${isEdit ? 'Simpan Perubahan' : 'Tambah Organisasi'}</button>`
      });
      const form = KD.el('kdModalIsi').querySelector('#kdFormOrganisasi');
      KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;
      form.onsubmit = async (ev) => {
        ev.preventDefault();
        const pesan = form.querySelector('#kdFormOrgPesan');
        pesan.textContent = '';
        const d = new FormData(form);
        const badan = { nama: String(d.get('nama') || '').trim(), tingkat: d.get('tingkat'), kode_wilayah: String(d.get('kode_wilayah') || '').trim(), induk_id: d.get('induk_id') || null, keterangan: String(d.get('keterangan') || '').trim(), aktif: true };
        if (isEdit) badan.id = org.id;
        try {
          await api('organisasiSimpan', badan);
          toast(isEdit ? 'Organisasi diperbarui.' : 'Organisasi ditambahkan.');
          tutupModal();
          muat();
        } catch (error) { pesan.textContent = error.message || 'Gagal menyimpan organisasi.'; }
      };
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Manajemen Organisasi</h2><p>Struktur PB, PW, PD, PK dan penugasan pengelola Kaderisasi.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn merah" type="button" id="kdTambahOrganisasi">Tambah Organisasi</button><button class="kd-btn garis" type="button" id="kdMuatOrganisasi">Muat ulang</button></div>
          </div>
          <div id="kdOrgIsi"></div>
        </div>`;
      container.querySelector('#kdTambahOrganisasi').onclick = async () => {
        const { baris } = await api('organisasiList');
        formOrg(null, baris || []);
      };
      container.querySelector('#kdMuatOrganisasi').onclick = muat;
      await muat();
    }

    return { render };
  }

  function modulUndangan() {
    let wadah = null;

    async function muat() {
      const kotak = wadah.querySelector('#kdUndanganIsi');
      kotak.innerHTML = `<div class="kd-kosong"><b>Memuat</b>Mengambil daftar undangan…</div>`;
      try {
        const hasil = await api('undanganList');
        const baris = hasil.baris || [];
        if (!baris.length) {
          kotak.innerHTML = KD.kosongKotak('Belum ada undangan', 'Undangan pengelola baru akan muncul di sini.');
          return;
        }
        kotak.innerHTML = `<div class="kd-tabel-wrap"><table class="kd-tabel">
          <thead><tr><th>Email</th><th>Nama</th><th>Organisasi</th><th>Role</th><th>Pengundang</th><th>Status</th><th>Dibuat</th><th>Aksi</th></tr></thead>
          <tbody>${baris.map(u => `<tr>
            <td>${esc(u.email)}</td>
            <td>${esc(u.nama || '—')}</td>
            <td>${esc(u.organisasi_id)}</td>
            <td><span class="kd-badge biru">${ROLE_LABEL[u.role] || u.role}</span></td>
            <td>${esc(u.pengundang_id)}</td>
            <td><span class="kd-badge ${u.status === 'menunggu' ? 'kuning' : u.status === 'diterima' ? 'hijau' : u.status === 'ditolak' ? 'merah' : 'abu'}">${u.status}</span></td>
            <td>${KD.tanggalWaktu(u.dibuat_pada)}</td>
            <td><div class="kd-baris-aksi">
              ${u.status === 'menunggu' ? `<button class="kd-btn kecil bahaya" type="button" data-cabut="${esc(u.id)}">Cabut</button>` : ''}
              <button class="kd-btn kecil garis" type="button" data-detail="${esc(u.id)}">Detail</button>
            </div></td>
          </tr>`).join('')}</tbody>
        </table></div>`;

        kotak.querySelectorAll('[data-cabut]').forEach(async b => {
          const ya = await konfirmasi({ judul: 'Cabut undangan?', teks: 'Undangan ini tidak dapat lagi digunakan.', label: 'Cabut', bahaya: true });
          if (!ya) return;
          try {
            await api('undanganCabut', { id: b.dataset.cabut });
            toast('Undangan dicabut.');
            muat();
          } catch (e) { toast(e.message, true); }
        });
        kotak.querySelectorAll('[data-detail]').forEach(b => detailUndangan(b.dataset.detail, baris));

      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        kotak.innerHTML = KD.pesanKotak('Gagal memuat undangan', error.message);
      }
    }

    function detailUndangan(id, daftar) {
      const u = daftar.find(x => x.id === id);
      if (!u) return;
      bukaModal({
        judul: 'Detail Undangan',
        sub: `${esc(u.email)} → ${ROLE_LABEL[u.role] || u.role} @ ${esc(u.organisasi_id)}`,
        sempit: true,
        isi: `<div style="display:grid;gap:10px">
          <div class="kd-field"><label>Email</label><input readonly value="${esc(u.email)}"></div>
          <div class="kd-field"><label>Nama</label><input readonly value="${esc(u.nama || '—')}"></div>
          <div class="kd-field"><label>Organisasi</label><input readonly value="${esc(u.organisasi_id)}"></div>
          <div class="kd-field"><label>Role</label><input readonly value="${esc(ROLE_LABEL[u.role] || u.role)}"></div>
          <div class="kd-field"><label>Status</label><input readonly value="${esc(u.status)}"></div>
          <div class="kd-field"><label>Pengundang</label><input readonly value="${esc(u.pengundang_id)}"></div>
          <div class="kd-field"><label>Dibuat</label><input readonly value="${KD.tanggalWaktu(u.dibuat_pada)}"></div>
          <div class="kd-field"><label>Kedaluwarsa</label><input readonly value="${KD.tanggalWaktu(u.kedaluwarsa_pada)}"></div>
          <div class="kd-field"><label>Tautan undangan (berlaku 7 hari)</label><input readonly value="${esc(u.status === 'menunggu' && u.token ? tautanUndangan(u.token) : '—')}"></div>
        </div>`,
        kaki: `<button class="kd-btn garis" type="button" data-tutup>Tutup</button>`
      });
      KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;
    }

    async function formUndangan() {
      const hasilOrg = await api('organisasiList');
      const orgAktif = (hasilOrg.baris || []).filter(o => o.aktif);

      // Role yang bisa diundang mengikuti penugasan organisasi aktor.
      const roleBisa = KD.ROLE_CAN_INVITE[KD.state.akun.orgRole || KD.state.akun.role] || [];
      const tingkatBisa = roleBisa.map(r => r.replace('KADERISASI_', ''));
      // Organisasi target harus selevel dengan role yang diundang dan berada
      // dalam jangkauan aktor (organisasiList sudah dibatasi di server).
      const orgTarget = orgAktif.filter(o => tingkatBisa.includes(o.tingkat));

      if (!roleBisa.length) {
        toast('Anda tidak berwenang mengundang pengelola baru.', true);
        return;
      }
      if (!orgTarget.length) {
        toast('Belum ada organisasi selevel yang dapat diundang.', true);
        return;
      }

      bukaModal({
        judul: 'Undang Pengelola Baru',
        sub: 'Pengelola akan menerima email dengan tautan untuk menerima penugasan.',
        sempit: true,
        isi: `<form id="kdFormUndangan" novalidate>
          <div class="kd-field"><label>Email *</label><input name="email" type="email" maxlength="254" required placeholder="pengelola@contoh.com"></div>
          <div class="kd-field"><label>Nama lengkap</label><input name="nama" maxlength="120" placeholder="Nama pengelola"></div>
          <div class="kd-field"><label>Organisasi target *</label><select name="organisasi_id" required>${opsi(orgTarget.map(o => ({ nilai: o.id, label: o.nama + ' (' + o.tingkat + ')' })))}</select></div>
          <div class="kd-field"><label>Role Kaderisasi *</label><select name="role" required>${opsi(roleBisa.map(r => ({ nilai: r, label: ROLE_LABEL[r] })))}</select></div>
          <p class="kd-info-kecil">Undangan berlaku 7 hari. Token hanya berlaku sekali pakai.</p>
          <p id="kdFormUndanganPesan" class="kd-info-kecil" role="alert" style="color:#91251d;min-height:16px"></p>
        </form>`,
        kaki: `<button class="kd-btn garis" type="button" data-tutup>Batal</button>
               <button class="kd-btn merah" type="submit" form="kdFormUndangan">Kirim Undangan</button>`
      });
      const form = KD.el('kdModalIsi').querySelector('#kdFormUndangan');
      KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;
      form.onsubmit = async (ev) => {
        ev.preventDefault();
        const pesan = form.querySelector('#kdFormUndanganPesan');
        pesan.textContent = '';
        const d = new FormData(form);
        const badan = { email: String(d.get('email') || '').trim().toLowerCase(), nama: String(d.get('nama') || '').trim(), organisasi_id: d.get('organisasi_id'), role: d.get('role') };
        try {
          await api('undanganBuat', badan);
          toast('Undangan dikirim. Token tersedia di detail untuk testing.');
          tutupModal();
          muat();
        } catch (error) { pesan.textContent = error.message || 'Gagal mengirim undangan.'; }
      };
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Manajemen Undangan</h2><p>Undang pengelola Kaderisasi PW/PD/PK sesuai hierarki organisasi.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn merah" type="button" id="kdTambahUndangan">Undang Pengelola</button><button class="kd-btn garis" type="button" id="kdMuatUndangan">Muat ulang</button></div>
          </div>
          <div id="kdUndanganIsi"></div>
        </div>`;
      container.querySelector('#kdTambahUndangan').onclick = formUndangan;
      container.querySelector('#kdMuatUndangan').onclick = muat;
      await muat();
    }

    return { render };
  }

  // Expose untuk digunakan modul lain
  KD.ROLE_LABEL = ROLE_LABEL;
  KD.ROLE_CAN_INVITE = {
    KADERISASI_PB: ['KADERISASI_PW', 'KADERISASI_PD', 'KADERISASI_PK'],
    KADERISASI_PW: ['KADERISASI_PD', 'KADERISASI_PK'],
    KADERISASI_PD: ['KADERISASI_PK'],
    KADERISASI_PK: []
  };
  KD.TIER_LABEL = TIER_LABEL;

  KD.modul.organisasi = modulOrganisasi();
  KD.modul.undangan = modulUndangan();
})();