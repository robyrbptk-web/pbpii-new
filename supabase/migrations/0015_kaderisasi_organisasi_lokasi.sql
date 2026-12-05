-- Dashboard Kaderisasi PB PII — Migrasi 0015
-- Organisasi bertingkat (PB/PW/PD/PK), undangan, lokasi kader, dan audit.
-- Hanya menambah; tidak menghapus atau mengganti nama kolom/tabel existing.

-- =====================================================================
-- 1. ORGANISASI (PB, PW, PD, PK)
-- =====================================================================

create table if not exists public.kaderisasi_organisasi (
  id                text primary key,              -- e.g. 'org-pb-pii', 'org-pw-34', 'org-pd-3471', 'org-pk-untan'
  kode_wilayah      text not null default '',      -- kode provinsi/kabupaten sesuai wilayah
  nama              text not null,                 -- nama organisasi
  tingkat           text not null check (tingkat in ('PB', 'PW', 'PD', 'PK')),
  induk_id          text references public.kaderisasi_organisasi(id) on delete set null,
  keterangan        text not null default '',
  aktif             boolean not null default true,
  dibuat_pada       timestamptz not null default now(),
  diubah_pada       timestamptz not null default now()
);

create index if not exists kaderisasi_organisasi_tingkat_idx
  on public.kaderisasi_organisasi (tingkat, aktif);
create index if not exists kaderisasi_organisasi_induk_idx
  on public.kaderisasi_organisasi (induk_id) where induk_id is not null;
create index if not exists kaderisasi_organisasi_kode_idx
  on public.kaderisasi_organisasi (kode_wilayah);

-- =====================================================================
-- 2. HUBUNGAN AKUN KADERISASI KE ORGANISASI
-- Satu akun bisa punya banyak penugasan (mis. PB + PW tertentu),
-- tapi setiap penugasan punya cakupan & kewenangan jelas.
-- =====================================================================

create table if not exists public.kaderisasi_pengguna (
  id                text primary key,
  kader_id          text not null references public.kader(id) on delete cascade,
  organisasi_id     text not null references public.kaderisasi_organisasi(id) on delete cascade,
  role              text not null check (role in ('KADERISASI_PB', 'KADERISASI_PW', 'KADERISASI_PD', 'KADERISASI_PK')),
  cakupan_wilayah   text not null default '',      -- untuk validasi cepat: kode provinsi/kabupaten
  dapat_undang      boolean not null default true, -- apakah boleh mengundang anak
  aktif             boolean not null default true,
  ditugaskan_pada   timestamptz not null default now(),
  ditugaskan_oleh   text not null default '',      -- kader_id pengundang
  dicabut_pada      timestamptz,
  dicabut_oleh      text not null default '',
  catatan           text not null default ''
);

create index if not exists kaderisasi_pengguna_kader_idx
  on public.kaderisasi_pengguna (kader_id, aktif);
create index if not exists kaderisasi_pengguna_org_idx
  on public.kaderisasi_pengguna (organisasi_id, aktif);
create index if not exists kaderisasi_pengguna_role_idx
  on public.kaderisasi_pengguna (role, aktif);

-- =====================================================================
-- 3. UNDANGAN PENGELOLA
-- =====================================================================

create table if not exists public.kaderisasi_undangan (
  id                text primary key,
  email             citext not null,
  nama              text not null default '',
  organisasi_id     text not null references public.kaderisasi_organisasi(id) on delete cascade,
  role              text not null check (role in ('KADERISASI_PW', 'KADERISASI_PD', 'KADERISASI_PK')),
  token             text not null unique,
  token_hash        text not null,                 -- hash token untuk verifikasi aman
  status            text not null default 'menunggu'
                     check (status in ('menunggu', 'diterima', 'ditolak', 'kedaluwarsa', 'dicabut')),
  pengundang_id     text not null references public.kader(id) on delete cascade,
  organisasi_pengundang_id text not null references public.kaderisasi_organisasi(id) on delete cascade,
  dibuat_pada       timestamptz not null default now(),
  kedaluwarsa_pada  timestamptz not null,
  diterima_pada     timestamptz,
  diterima_oleh     text references public.kader(id) on delete set null,
  dicabut_pada      timestamptz,
  dicabut_oleh      text references public.kader(id) on delete set null,
  catatan           text not null default ''
);

create index if not exists kaderisasi_undangan_status_idx
  on public.kaderisasi_undangan (status, kedaluwarsa_pada);
create index if not exists kaderisasi_undangan_email_idx
  on public.kaderisasi_undangan (email);
create index if not exists kaderisasi_undangan_org_idx
  on public.kaderisasi_undangan (organisasi_id, status);

-- =====================================================================
-- 4. LOKASI KADER (KOORDINAT GEOGRAFIS)
-- =====================================================================

create table if not exists public.kader_lokasi (
  id                text primary key,
  kader_id          text not null unique references public.kader(id) on delete cascade,
  latitude          numeric(10, 7) not null,
  longitude         numeric(10, 7) not null,
  akurasi           text not null default 'alamat' -- 'alamat' | 'kelurahan' | 'kecamatan' | 'kabupaten' | 'manual'
                     check (akurasi in ('alamat', 'kelurahan', 'kecamatan', 'kabupaten', 'manual')),
  sumber            text not null default 'geocoding' -- 'geocoding' | 'manual' | 'import'
                     check (sumber in ('geocoding', 'manual', 'import')),
  alamat_lengkap    text not null default '',
  kelurahan_kode    text not null default '',
  kelurahan_nama    text not null default '',
  kecamatan_kode    text not null default '',
  kecamatan_nama    text not null default '',
  kabupaten_kode    text not null default '',
  kabupaten_nama    text not null default '',
  provinsi_kode     text not null default '',
  provinsi_nama     text not null default '',
  diverifikasi      boolean not null default false,
  diverifikasi_pada timestamptz,
  diverifikasi_oleh text references public.kader(id) on delete set null,
  catatan           text not null default '',
  dibuat_pada       timestamptz not null default now(),
  diubah_pada       timestamptz not null default now(),
  diubah_oleh       text not null default ''
);

create index if not exists kader_lokasi_kabupaten_idx
  on public.kader_lokasi (kabupaten_kode, provinsi_kode);
create index if not exists kader_lokasi_provinsi_idx
  on public.kader_lokasi (provinsi_kode);

-- =====================================================================
-- 5. RIWAYAT PERUBAHAN LOKASI
-- =====================================================================

create table if not exists public.kader_lokasi_riwayat (
  id                text primary key,
  kader_id          text not null references public.kader(id) on delete cascade,
  latitude_lama     numeric(10, 7),
  longitude_lama    numeric(10, 7),
  latitude_baru     numeric(10, 7) not null,
  longitude_baru    numeric(10, 7) not null,
  alasan            text not null default '',
  diubah_oleh       text not null references public.kader(id) on delete cascade,
  dibuat_pada       timestamptz not null default now()
);

create index if not exists kader_lokasi_riwayat_kader_idx
  on public.kader_lokasi_riwayat (kader_id, dibuat_pada desc);

-- =====================================================================
-- 6. AUDIT LOG KHUSUS ORGANISASI & AKSES DATA SENSITIF
-- (melengkapi audit_log existing dengan detail organisasi)
-- =====================================================================

create table if not exists public.kaderisasi_audit_log (
  id                text primary key,
  action            text not null,
  actor_id          text not null references public.kader(id) on delete cascade,
  actor_role        text not null,
  actor_organisasi  text references public.kaderisasi_organisasi(id) on delete set null,
  target_type       text not null,  -- 'kader', 'organisasi', 'undangan', 'lokasi', 'pengguna'
  target_id         text not null,
  result            text not null check (result in ('ok', 'gagal')),
  detail            jsonb not null default '{}'::jsonb,
  ip_address        inet,
  user_agent        text,
  created_at        timestamptz not null default now()
);

create index if not exists kaderisasi_audit_log_actor_idx
  on public.kaderisasi_audit_log (actor_id, created_at desc);
create index if not exists kaderisasi_audit_log_target_idx
  on public.kaderisasi_audit_log (target_type, target_id, created_at desc);
create index if not exists kaderisasi_audit_log_action_idx
  on public.kaderisasi_audit_log (action, created_at desc);

-- =====================================================================
-- 7. LOG AKSES KOORDINAT & BIODATA SENSITIF
-- =====================================================================

create table if not exists public.kaderisasi_akses_log (
  id                text primary key,
  kader_id          text not null references public.kader(id) on delete cascade,
  akses_oleh        text not null references public.kader(id) on delete cascade,
  akses_organisasi  text references public.kaderisasi_organisasi(id) on delete set null,
  akses_role        text not null,
  jenis_akses       text not null check (jenis_akses in ('lokasi', 'biodata', 'profil_lengkap')),
  created_at        timestamptz not null default now()
);

create index if not exists kaderisasi_akses_log_kader_idx
  on public.kaderisasi_akses_log (kader_id, created_at desc);
create index if not exists kaderisasi_akses_log_akses_idx
  on public.kaderisasi_akses_log (akses_oleh, created_at desc);

-- =====================================================================
-- 8. RLS & GRANT (pola sama: hanya service_role yang menembus)
-- =====================================================================

do $$
declare t text;
begin
  foreach t in array array[
    'kaderisasi_organisasi',
    'kaderisasi_pengguna',
    'kaderisasi_undangan',
    'kader_lokasi',
    'kader_lokasi_riwayat',
    'kaderisasi_audit_log',
    'kaderisasi_akses_log'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- =====================================================================
-- 9. FUNGSI BANTUAN
-- =====================================================================

-- Cek apakah user bisa mengakses organisasi target (naik/turun hierarki)
create or replace function public.pii_kaderisasi_cek_akses_organisasi(
  p_actor_id text,
  p_target_org_id text,
  p_aksi text default 'baca'
) returns boolean
language sql
security definer
set search_path = public
as $$
  with actor_orgs as (
    select o.id, o.tingkat, o.induk_id
    from public.kaderisasi_pengguna u
    join public.kaderisasi_organisasi o on o.id = u.organisasi_id
    where u.kader_id = p_actor_id and u.aktif = true
  ),
  target_org as (
    select id, tingkat, induk_id from public.kaderisasi_organisasi where id = p_target_org_id
  ),
  hierarki as (
    -- PB bisa akses semua
    select true as boleh
    from actor_orgs a, target_org t
    where a.tingkat = 'PB'
    union all
    -- PW bisa akses PD dan PK di bawahnya
    select true
    from actor_orgs a, target_org t
    where a.tingkat = 'PW'
      and (t.induk_id = a.id or exists (
        select 1 from public.kaderisasi_organisasi o2
        where o2.id = t.induk_id and o2.induk_id = a.id
      ))
    union all
    -- PD bisa akses PK di bawahnya
    select true
    from actor_orgs a, target_org t
    where a.tingkat = 'PD'
      and t.induk_id = a.id
    union all
    -- PK hanya organisasinya sendiri
    select true
    from actor_orgs a, target_org t
    where a.tingkat = 'PK' and a.id = t.id
  )
  select coalesce((select true from hierarki limit 1), false);
$$;

-- Ambil organisasi yang bisa diakses user (untuk filter query)
create or replace function public.pii_kaderisasi_organisasi_terjangkau(
  p_actor_id text
) returns setof public.kaderisasi_organisasi
language sql
security definer
set search_path = public
as $$
  with actor_orgs as (
    select o.* from public.kaderisasi_pengguna u
    join public.kaderisasi_organisasi o on o.id = u.organisasi_id
    where u.kader_id = p_actor_id and u.aktif = true
  ),
  pb as (
    select o.* from actor_orgs a
    join public.kaderisasi_organisasi o on true
    where a.tingkat = 'PB' and o.aktif = true
  ),
  pw_tree as (
    select o.* from actor_orgs a
    join public.kaderisasi_organisasi o on o.induk_id = a.id or o.id = a.id
    where a.tingkat = 'PW' and o.aktif = true
  ),
  pd_tree as (
    select o.* from actor_orgs a
    join public.kaderisasi_organisasi o on o.induk_id = a.id or o.id = a.id
    where a.tingkat = 'PD' and o.aktif = true
  ),
  pk_self as (
    select o.* from actor_orgs a
    join public.kaderisasi_organisasi o on o.id = a.id
    where a.tingkat = 'PK' and o.aktif = true
  )
  select * from pb
  union
  select * from pw_tree
  union
  select * from pd_tree
  union
  select * from pk_self;
$$;

-- Ambil kader yang terlihat oleh user berdasarkan organisasi
create or replace function public.pii_kaderisasi_kader_terlihat(
  p_actor_id text,
  p_provinsi text default null,
  p_kabupaten text default null
) returns setof public.kader
language sql
security definer
set search_path = public
as $$
  with org_terjangkau as (
    select id from public.pii_kaderisasi_organisasi_terjangkau(p_actor_id)
  ),
  kader_dasar as (
    select k.*
    from public.kader k
    join public.kader_profil kp on kp.kader_id = k.id
    where coalesce(k.aktif, true)
      and (p_provinsi is null or p_provinsi = '' or kp.provinsi_kode = p_provinsi)
      and (p_kabupaten is null or p_kabupaten = '' or kp.kabupaten_kode = p_kabupaten)
  )
  select k.* from kader_dasar k
  where exists (
    select 1 from public.kaderisasi_pengguna pu
    join org_terjangkau ot on ot.id = pu.organisasi_id
    where pu.kader_id = k.id and pu.aktif = true
  )
  -- PB/PW level: bisa lihat kader tanpa organisasi kaderisasi di wilayahnya
  or (select tingkat from org_terjangkau limit 1) in ('PB', 'PW');
$$;

-- Geocoding cache sederhana (memakai tabel existing kalau ada, atau buat baru)
-- Kita pakai tabel terpisah agar tidak bergantung pada schema lain
create table if not exists public.kaderisasi_geocache (
  id                text primary key,
  query_hash        text not null unique,
  query_teks        text not null,
  latitude          numeric(10, 7) not null,
  longitude         numeric(10, 7) not null,
  provider          text not null default 'nominatim',
  response_json     jsonb not null default '{}'::jsonb,
  dibuat_pada       timestamptz not null default now(),
  digunakan_pada    timestamptz not null default now()
);

create index if not exists kaderisasi_geocache_hash_idx
  on public.kaderisasi_geocache (query_hash);

alter table public.kaderisasi_geocache enable row level security;
revoke all on public.kaderisasi_geocache from anon, authenticated;
grant select, insert, update on public.kaderisasi_geocache to service_role;

-- =====================================================================
-- 10. DATA AWAL: ORGANISASI PB PII (idempoten)
-- =====================================================================

insert into public.kaderisasi_organisasi (id, kode_wilayah, nama, tingkat, induk_id, aktif)
values
  ('org-pb-pii', 'PB', 'PB PII', 'PB', null, true),
  ('org-pw-aceh', '11', 'PW PII Aceh', 'PW', 'org-pb-pii', true),
  ('org-pw-sumut', '12', 'PW PII Sumatera Utara', 'PW', 'org-pb-pii', true),
  ('org-pw-sumbar', '13', 'PW PII Sumatera Barat', 'PW', 'org-pb-pii', true),
  ('org-pw-riau', '14', 'PW PII Riau', 'PW', 'org-pb-pii', true),
  ('org-pw-jambi', '15', 'PW PII Jambi', 'PW', 'org-pb-pii', true),
  ('org-pw-sumsel', '16', 'PW PII Sumatera Selatan', 'PW', 'org-pb-pii', true),
  ('org-pw-bengkulu', '17', 'PW PII Bengkulu', 'PW', 'org-pb-pii', true),
  ('org-pw-lampung', '18', 'PW PII Lampung', 'PW', 'org-pb-pii', true),
  ('org-pw-babel', '19', 'PW PII Kepulauan Bangka Belitung', 'PW', 'org-pb-pii', true),
  ('org-pw-kepri', '21', 'PW PII Kepulauan Riau', 'PW', 'org-pb-pii', true),
  ('org-pw-dki', '31', 'PW PII DKI Jakarta', 'PW', 'org-pb-pii', true),
  ('org-pw-jabar', '32', 'PW PII Jawa Barat', 'PW', 'org-pb-pii', true),
  ('org-pw-jateng', '33', 'PW PII Jawa Tengah', 'PW', 'org-pb-pii', true),
  ('org-pw-diy', '34', 'PW PII DI Yogyakarta', 'PW', 'org-pb-pii', true),
  ('org-pw-jatim', '35', 'PW PII Jawa Timur', 'PW', 'org-pb-pii', true),
  ('org-pw-banten', '36', 'PW PII Banten', 'PW', 'org-pb-pii', true),
  ('org-pw-bali', '51', 'PW PII Bali', 'PW', 'org-pb-pii', true),
  ('org-pw-ntb', '52', 'PW PII Nusa Tenggara Barat', 'PW', 'org-pb-pii', true),
  ('org-pw-ntt', '53', 'PW PII Nusa Tenggara Timur', 'PW', 'org-pb-pii', true),
  ('org-pw-kalbar', '61', 'PW PII Kalimantan Barat', 'PW', 'org-pb-pii', true),
  ('org-pw-kalteng', '62', 'PW PII Kalimantan Tengah', 'PW', 'org-pb-pii', true),
  ('org-pw-kalsel', '63', 'PW PII Kalimantan Selatan', 'PW', 'org-pb-pii', true),
  ('org-pw-kaltim', '64', 'PW PII Kalimantan Timur', 'PW', 'org-pb-pii', true),
  ('org-pw-kalut', '65', 'PW PII Kalimantan Utara', 'PW', 'org-pb-pii', true),
  ('org-pw-sulut', '71', 'PW PII Sulawesi Utara', 'PW', 'org-pb-pii', true),
  ('org-pw-sulteng', '72', 'PW PII Sulawesi Tengah', 'PW', 'org-pb-pii', true),
  ('org-pw-sulsel', '73', 'PW PII Sulawesi Selatan', 'PW', 'org-pb-pii', true),
  ('org-pw-sultra', '74', 'PW PII Sulawesi Tenggara', 'PW', 'org-pb-pii', true),
  ('org-pw-gorontalo', '75', 'PW PII Gorontalo', 'PW', 'org-pb-pii', true),
  ('org-pw-sulbar', '76', 'PW PII Sulawesi Barat', 'PW', 'org-pb-pii', true),
  ('org-pw-maluku', '81', 'PW PII Maluku', 'PW', 'org-pb-pii', true),
  ('org-pw-malut', '82', 'PW PII Maluku Utara', 'PW', 'org-pb-pii', true),
  ('org-pw-papua', '91', 'PW PII Papua', 'PW', 'org-pb-pii', true),
  ('org-pw-papuabarat', '92', 'PW PII Papua Barat', 'PW', 'org-pb-pii', true),
  ('org-pw-papuaselatan', '93', 'PW PII Papua Selatan', 'PW', 'org-pb-pii', true),
  ('org-pw-papuatengah', '94', 'PW PII Papua Tengah', 'PW', 'org-pb-pii', true),
  ('org-pw-papuapeg', '95', 'PW PII Papua Pegunungan', 'PW', 'org-pb-pii', true),
  ('org-pw-papuabaratdaya', '96', 'PW PII Papua Barat Daya', 'PW', 'org-pb-pii', true)
on conflict (id) do update set
  nama = excluded.nama,
  tingkat = excluded.tingkat,
  induk_id = excluded.induk_id,
  aktif = excluded.aktif,
  diubah_pada = now();