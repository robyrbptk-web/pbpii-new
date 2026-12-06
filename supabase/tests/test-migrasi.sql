\set ON_ERROR_STOP on
-- data uji
insert into public.kader (id, email, name, role, aktif) values
  ('kd-test-pb', 'pb-test@example.com', 'Kader PB Uji', 'BIDANG_KADERISASI', true),
  ('kd-test-pw', 'pw-test@example.com', 'Kader PW Uji', 'BIDANG_KADERISASI', true),
  ('kd-test-pd', 'pd-test@example.com', 'Kader PD Uji', 'BIDANG_KADERISASI', true),
  ('kd-test-pk', 'pk-test@example.com', 'Kader PK Uji', 'BIDANG_KADERISASI', true);

insert into public.kader_profil (kader_id, provinsi_kode, provinsi_nama, kabupaten_kode, kabupaten_nama, kelurahan_kode, kelurahan_nama)
values
  ('kd-test-pb', '32', 'Jawa Barat', '3273', 'Kota Bandung', '3273010', 'Sukajadi'),
  ('kd-test-pw', '32', 'Jawa Barat', '3273', 'Kota Bandung', '', ''),
  ('kd-test-pd', '32', 'Jawa Barat', '3273', 'Kota Bandung', '', ''),
  ('kd-test-pk', '32', 'Jawa Barat', '3273', 'Kota Bandung', '', '');

insert into public.kaderisasi_organisasi (id, kode_wilayah, nama, tingkat, induk_id) values
  ('org-pd-jabar-bandung', '3273', 'PD PII Kota Bandung', 'PD', 'org-pw-jabar'),
  ('org-pk-jabar-bandung-untan', '3273010', 'PK PII Sukajadi', 'PK', 'org-pd-jabar-bandung');

insert into public.kaderisasi_pengguna (id, kader_id, organisasi_id, role, dapat_undang, aktif) values
  ('usr-test-pb', 'kd-test-pb', 'org-pb-pii', 'KADERISASI_PB', true, true),
  ('usr-test-pw', 'kd-test-pw', 'org-pw-jabar', 'KADERISASI_PW', true, true),
  ('usr-test-pd', 'kd-test-pd', 'org-pd-jabar-bandung', 'KADERISASI_PD', true, true),
  ('usr-test-pk', 'kd-test-pk', 'org-pk-jabar-bandung-untan', 'KADERISASI_PK', false, true);

-- 1. jumlah organisasi terjangkau
select 'terjangkau_pb' as uji, count(*)::text as hasil, '41' as harap
from public.pii_kaderisasi_organisasi_terjangkau('kd-test-pb')
union all
select 'terjangkau_pw', count(*)::text, '3'
from public.pii_kaderisasi_organisasi_terjangkau('kd-test-pw')
union all
select 'terjangkau_pd', count(*)::text, '2'
from public.pii_kaderisasi_organisasi_terjangkau('kd-test-pd')
union all
select 'terjangkau_pk', count(*)::text, '1'
from public.pii_kaderisasi_organisasi_terjangkau('kd-test-pk');

-- 2. cek akses hierarki
select 'pb_ke_pk' as uji, public.pii_kaderisasi_cek_akses_organisasi('kd-test-pb', 'org-pk-jabar-bandung-untan')::text as hasil, 'true' as harap
union all
select 'pw_ke_pk', public.pii_kaderisasi_cek_akses_organisasi('kd-test-pw', 'org-pk-jabar-bandung-untan')::text, 'true'
union all
select 'pw_ke_lain', public.pii_kaderisasi_cek_akses_organisasi('kd-test-pw', 'org-pw-jateng')::text, 'false'
union all
select 'pd_ke_pk', public.pii_kaderisasi_cek_akses_organisasi('kd-test-pd', 'org-pk-jabar-bandung-untan')::text, 'true'
union all
select 'pk_ke_pd', public.pii_kaderisasi_cek_akses_organisasi('kd-test-pk', 'org-pd-jabar-bandung')::text, 'false';

-- 3. riwayat + lembaga + peta + ringkasan
insert into public.kader_riwayat (id, kader_id, jenis, jenjang, tahun, status) values
  ('rt-test-1', 'kd-test-pb', 'training', 'LBT', 2024, 'lulus'),
  ('rt-test-2', 'kd-test-pb', 'talim', 'Ta''lim Awwal', 2025, 'lulus'),
  ('rt-test-3', 'kd-test-pw', 'kursus', 'KP2M/KP3M', 2025, 'lulus');

insert into public.kader_lembaga (id, kader_id, tingkat, nama, jabatan, tahun_mulai, aktif) values
  ('lm-test-1', 'kd-test-pb', 'PB', 'PB PII', 'Anggota', 2024, true);

select 'peta_total' as uji, (public.pii_kader_peta(null, null, null, null, null, null)->>'total') as hasil, '4' as harap
union all
select 'ringkasan_total', (public.pii_kader_ringkasan(null, null)->>'total'), '4'
union all
select 'ringkasan_lbt', (public.pii_kader_ringkasan(null, null)->'training'->>'LBT'), '1'
union all
select 'peta_provinsi', jsonb_array_length(public.pii_kader_peta(null, null, null, null, null, null)->'provinsi')::text, '1';

-- 4. bcrypt
select 'bcrypt' as uji,
  public.pii_bcrypt_verify('RahasiaUji123', replace(public.pii_bcrypt_hash('RahasiaUji123'), 'bcrypt$', ''))::text as hasil,
  'true' as harap;

-- 5. undangan + lokasi
insert into public.kaderisasi_undangan
  (id, email, nama, organisasi_id, role, token, token_hash, pengundang_id, organisasi_pengundang_id, kedaluwarsa_pada)
values
  ('inv-test', 'baru@example.com', 'Pengelola Baru', 'org-pw-jabar', 'KADERISASI_PW',
   'tok', encode(digest('tok', 'sha256'), 'hex'), 'kd-test-pb', 'org-pb-pii', now() + interval '7 days');

insert into public.kader_lokasi (id, kader_id, latitude, longitude, akurasi, sumber, alamat_lengkap, provinsi_kode, provinsi_nama, kabupaten_kode, kabupaten_nama)
values ('loc-test', 'kd-test-pb', -6.9, 107.6, 'kabupaten', 'manual', 'Bandung', '32', 'Jawa Barat', '3273', 'Kota Bandung');

select 'undangan' as uji, count(*)::text as hasil, '1' as harap from public.kaderisasi_undangan where status = 'menunggu'
union all
select 'lokasi', count(*)::text, '1' from public.kader_lokasi;
