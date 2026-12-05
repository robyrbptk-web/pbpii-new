/**
 * Modul khusus Superadmin: manajemen peran akun dan jejak audit.
 * Server menolak aksi ini untuk peran BIDANG_KADERISASI; modul di sini hanya
 * lapisan tampilan.
 */
(function () {
  const KD = window.KD;
  const api = KD.api;
  const { esc, tanggalWaktu, opsi, toast, bukaModal, tutupModal, konfirmasi } = KD;

  const ROLE_LABEL = {
    kader: 'Kader',
    BIDANG_KADERISASI: 'Bidang Kaderisasi',
    SUPERADMIN: 'Superadmin'
  };

  function modulPengguna() {
    let wadah = null;

    async function muat() {
      const kotak = wadah.querySelector('#kdPenggunaIsi');
      kotak.innerHTML = `<div class="kd-kosong"><b>Memuat</b>Mengambil akun khusus…</div>`;
      try {
        const hasil = await api('penggunaList');
        if (!hasil.baris.length) {
          kotak.innerHTML = KD.kosongKotak('Belum ada akun khusus', 'Buat akun BIDANG_KADERISASI lewat skrip provisioning server.');
          return;
        }
        kotak.innerHTML = `<div class="kd-tabel-wrap"><table class="kd-tabel">
          <thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th>Login terakhir</th><th>Aksi</th></tr></thead>
          <tbody>${hasil.baris.map((u) => `<tr>
            <td><b>${esc(u.name || 'Tanpa nama')}</b>${u.must_change_password ? '<div class="kd-sel">Wajib ganti sandi</div>' : ''}</td>
            <td>${esc(u.email || '—')}</td>
            <td><select class="kd-peran-akun" data-id="${esc(u.id)}" aria-label="Peran akun">
              ${opsi(['BIDANG_KADERISASI', 'SUPERADMIN', 'kader'].map((r) => ({ nilai: r, label: ROLE_LABEL[r] })), u.role)}
            </select></td>
            <td><span class="kd-badge ${u.aktif ? 'hijau' : 'merah'}">${u.aktif ? 'Aktif' : 'Nonaktif'}</span></td>
            <td>${u.last_login_at ? tanggalWaktu(u.last_login_at) : '—'}</td>
            <td><div class="kd-baris-aksi">
              <button class="kd-btn kecil ${u.aktif ? 'bahaya' : 'garis'}" type="button" data-aktif="${esc(u.id)}" data-nilai="${u.aktif ? '0' : '1'}">${u.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
              <button class="kd-btn kecil garis" type="button" data-reset="${esc(u.id)}" data-nama="${esc(u.name || u.email || '')}">Reset Sandi</button>
            </div></td>
          </tr>`).join('')}</tbody>
        </table></div>
        <p class="kd-info-kecil" style="margin-top:10px">Mengubah peran atau menonaktifkan akun langsung memutus sesi kaderisasi akun tersebut.</p>`;

        kotak.querySelectorAll('.kd-peran-akun').forEach((sel) => {
          sel.onchange = async () => {
            const role = sel.value;
            const ya = await konfirmasi({
              judul: 'Ubah peran akun?',
              teks: `Peran akan diubah menjadi ${ROLE_LABEL[role] || role}. Tindakan ini tercatat di audit.`,
              label: 'Ubah Peran'
            });
            if (!ya) { muat(); return; }
            sel.disabled = true;
            try {
              await api('penggunaSetRole', { id: sel.dataset.id, role });
              toast('Peran akun diperbarui.');
            } catch (error) { toast(error.message, true); }
            finally { sel.disabled = false; muat(); }
          };
        });
        kotak.querySelectorAll('[data-aktif]').forEach((b) => {
          b.onclick = async () => {
            const aktif = b.dataset.nilai === '1';
            const ya = await konfirmasi({
              judul: aktif ? 'Aktifkan akun?' : 'Nonaktifkan akun?',
              teks: aktif ? 'Akun dapat masuk kembali.' : 'Akun tidak dapat masuk dan seluruh sesinya diputus.',
              label: aktif ? 'Aktifkan' : 'Nonaktifkan', bahaya: !aktif
            });
            if (!ya) return;
            try {
              await api('penggunaSetRole', { id: b.dataset.aktif, role: null, aktif });
              toast(aktif ? 'Akun diaktifkan.' : 'Akun dinonaktifkan.');
            } catch (error) { toast(error.message, true); }
            muat();
          };
        });
        kotak.querySelectorAll('[data-reset]').forEach((b) => {
          b.onclick = () => formReset(b.dataset.reset, b.dataset.nama);
        });
      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        kotak.innerHTML = KD.pesanKotak('Gagal memuat akun', error.message);
      }
    }

    function formReset(id, nama) {
      bukaModal({
        judul: 'Reset Kata Sandi',
        sub: 'Akun: ' + nama,
        sempit: true,
        isi: `<form id="kdFormReset" novalidate>
          <div class="kd-field"><label>Kata sandi baru sementara</label><input name="sandi" type="password" autocomplete="new-password" minlength="10" required></div>
          <div class="kd-field"><label>Ulangi kata sandi</label><input name="ulang" type="password" autocomplete="new-password" minlength="10" required></div>
          <p class="kd-info-kecil">Akun wajib mengganti sandi ini saat login berikutnya. Sandi tidak pernah ditampilkan kembali.</p>
          <p id="kdResetPesan" class="kd-info-kecil" role="alert" style="color:#91251d;min-height:16px"></p>
        </form>`,
        kaki: `<button class="kd-btn garis" type="button" data-tutup>Batal</button>
               <button class="kd-btn merah" type="submit" form="kdFormReset">Reset Sandi</button>`
      });
      const form = KD.el('kdModalIsi').querySelector('#kdFormReset');
      KD.el('kdModalKaki').querySelector('[data-tutup]').onclick = tutupModal;
      form.onsubmit = async (ev) => {
        ev.preventDefault();
        const pesan = form.querySelector('#kdResetPesan');
        pesan.textContent = '';
        const d = new FormData(form);
        const sandi = String(d.get('sandi') || '');
        if (sandi !== String(d.get('ulang') || '')) { pesan.textContent = 'Ulangi kata sandi dengan tepat.'; return; }
        try {
          await api('penggunaResetSandi', { id, sandiBaru: sandi });
          form.reset();
          tutupModal();
          toast('Kata sandi direset. Akun wajib mengganti saat login.');
          muat();
        } catch (error) { pesan.textContent = error.message || 'Gagal mereset sandi.'; }
      };
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Manajemen Pengguna</h2><p>Akun dengan peran BIDANG_KADERISASI dan Superadmin. Peran kader biasa tidak dapat masuk dashboard.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn garis" type="button" id="kdMuatPengguna">Muat ulang</button></div>
          </div>
          <div id="kdPenggunaIsi"></div>
        </div>`;
      container.querySelector('#kdMuatPengguna').onclick = muat;
      await muat();
    }

    return { render };
  }

  function modulAudit() {
    let wadah = null;

    async function muat() {
      const kotak = wadah.querySelector('#kdAuditIsi');
      kotak.innerHTML = `<div class="kd-kosong"><b>Memuat</b>Mengambil jejak audit…</div>`;
      try {
        const hasil = await api('auditList');
        if (!hasil.baris.length) {
          kotak.innerHTML = KD.kosongKotak('Belum ada jejak', 'Aktivitas kaderisasi akan tercatat di sini.');
          return;
        }
        kotak.innerHTML = `<div class="kd-tabel-wrap"><table class="kd-tabel">
          <thead><tr><th>Waktu</th><th>Aksi</th><th>Aktor</th><th>Target</th><th>Hasil</th><th>Detail</th></tr></thead>
          <tbody>${hasil.baris.map((a) => `<tr>
            <td style="white-space:nowrap">${tanggalWaktu(a.created_at)}</td>
            <td><b>${esc(a.action)}</b></td>
            <td>${esc(a.actor || '—')}<div class="kd-sel">${esc(a.role || '')}</div></td>
            <td style="word-break:break-all">${esc(a.target || '—')}</td>
            <td><span class="kd-badge ${a.result === 'ok' ? 'hijau' : 'merah'}">${esc(a.result || '—')}</span></td>
            <td>${esc(a.detail || '—')}</td>
          </tr>`).join('')}</tbody>
        </table></div>
        <p class="kd-info-kecil" style="margin-top:10px">Menampilkan 200 aktivitas terakhir. Jejak audit tidak dapat diubah dari dashboard.</p>`;
      } catch (error) {
        if (error.kode === 'sesi_berakhir') return KD.paksaMasuk();
        kotak.innerHTML = KD.pesanKotak('Jejak audit tidak dapat dimuat', error.message);
      }
    }

    async function render(container) {
      wadah = container;
      container.innerHTML = `
        <div class="kd-kartu">
          <div class="kd-bar-judul">
            <div><h2>Jejak Audit</h2><p>Catatan aktivitas sensitif Dashboard Kaderisasi: masuk, ubah data, impor/ekspor, peran, dan reset sandi.</p></div>
            <div class="kd-spacer"></div>
            <div class="kd-aksi"><button class="kd-btn garis" type="button" id="kdMuatAudit">Muat ulang</button></div>
          </div>
          <div id="kdAuditIsi"></div>
        </div>`;
      container.querySelector('#kdMuatAudit').onclick = muat;
      await muat();
    }

    return { render };
  }

  KD.modul.pengguna = modulPengguna();
  KD.modul.audit = modulAudit();
})();
