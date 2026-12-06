-- Dashboard Kaderisasi PB PII — Migrasi 0015
-- Organisasi bertingkat (PB/PW/PD/PK), penugasan pengelola, undangan,
-- lokasi kader, cache geocoding, dan log akses.
--
-- Migrasi ini HANYA menambah. Tidak ada kolom/tabel lama yang dihapus atau
-- diganti namanya. Seluruh tabel baru dikunci RLS dan hanya service_role
-- (dipakai api/kaderisasi.js di server) yang dapat membacanya.
--
-- Rollback aman (hanya objek milik migrasi ini):
--   drop function if exists public.pii_kaderisasi_cek_akses_organisasi(text,text,text);
--   drop function if exists public.pii_kaderisasi_organisasi_terjangkau(text);
--   drop table if exists public.kaderisasi_akses_log;
--   drop table if exists public.kaderisasi_geocache;
--   drop table if exists public.kader_lokasi_riwayat;
--   drop table if exists public.kader_lokasi;
--   drop table if exists public.kaderisasi_undangan;
--   drop table if exists public.kaderisasi_pengguna;
--   drop table if exists public.kaderisasi_organisasi;

-- =====================================================================
-- 1. ORGANISASI (PB, PW, PD, PK)
-- =====================================================================

create table if not exists public.kaderisasi_organisasi (
  id            text primary key,
  kode_wilayah  text not null default '',
  nama          text not null,
  tingkat       text not null check (tingkat in ('PB', 'PW', 'PD', 'PK')),
  induk_id      text references public.kaderisasi_organisasi(id) on delete set null,
  keterangan    text not null default '',
  aktif         boolean not null default true,
  dibuat_pada   timestamptz not null default now(),
  diubah_pada   timestamptz
);

create index if not exists kaderisasi_organisasi_induk_idx
  on public.kaderisasi_organisasi (induk_id);
create index if not exists kaderisasi_organisasi_tingkat_idx
  on public.kaderisasi_organisasi (tingkat, aktif);
create index if not exists kaderisasi_organisasi_nama_idx
  on public.kaderisasi_organisasi (nama);

-- =====================================================================
-- 2. PENUGASAN PENGELOLA (kader -> organisasi)
-- =====================================================================

create table if not exists public.kaderisasi_pengguna (
  id                text primary key,
  kader_id          text not null references public.kader(id) on delete cascade,
  organisasi_id     text not null references public.kaderisasi_organisasi(id) on delete cascade,
  role              text not null default 'KADERISASI_PK'
                    check (role in ('KADERISASI_PB', 'KADERISASI_PW', 'KADERISASI_PD', 'KADERISASI_PK')),
  cakupan_wilayah   text not null default '',
  dapat_undang      boolean not null default false,
  ditugaskan_oleh   text references public.kader(id) on delete set null,
  aktif             boolean not null default true,
  dicabut_pada      timestamptz,
  dicabut_oleh      text,
  dibuat_pada       timestamptz not null default now(),
  diubah_pada       timestamptz,
  constraint kaderisasi_pengguna_unik unique (kader_id, organisasi_id)
);

create index if not exists kaderisasi_pengguna_kader_idx
  on public.kaderisasi_pengguna (kader_id);
create index if not exists kaderisasi_pengguna_org_idx
  on public.kaderisasi_pengguna (organisasi_id);
create index if not exists kaderisasi_pengguna_role_idx
  on public.kaderisasi_pengguna (role, aktif);

-- =====================================================================
-- 3. UNDANGAN BERTINGKAT (PB -> PW -> PD -> PK)
-- =====================================================================

create table if not exists public.kaderisasi_undangan (
  id                        text primary key,
  email                     text not null,
  nama                      text not null default '',
  organisasi_id             text not null references public.kaderisasi_organisasi(id) on delete cascade,
  role                      text not null
                            check (role in ('KADERISASI_PB', 'KADERISASI_PW', 'KADERISASI_PD', 'KADERISASI_PK')),
  token                     text not null,
  token_hash                text not null unique,
  pengundang_id             text references public.kader(id) on delete set null,
  organisasi_pengundang_id  text references public.kaderisasi_organisasi(id) on delete set null,
  status                    text not null default 'menunggu'
                            check (status in ('menunggu', 'diterima', 'ditolak', 'dicabut', 'kedaluwarsa')),
  kedaluwarsa_pada          timestamptz not null,
  diterima_pada             timestamptz,
  diterima_oleh             text,
  dicabut_pada              timestamptz,
  dicabut_oleh              text,
  dibuat_pada               timestamptz not null default now()
);

create index if not exists kaderisasi_undangan_org_idx
  on public.kaderisasi_undangan (organisasi_id, status);
create index if not exists kaderisasi_undangan_pengundang_idx
  on public.kaderisasi_undangan (pengundang_id);
create index if not exists kaderisasi_undangan_email_idx
  on public.kaderisasi_undangan (lower(email));
create index if not exists kaderisasi_undangan_status_idx
  on public.kaderisasi_undangan (status);
create index if not exists kaderisasi_undangan_expired_idx
  on public.kaderisasi_undangan (kedaluwarsa_pada);

-- =====================================================================
-- 4. LOKASI KADER (satu baris per kader)
-- =====================================================================

create table if not exists public.kader_lokasi (
  id               text primary key,
  kader_id         text not null unique references public.kader(id) on delete cascade,
  latitude         double precision not null,
  longitude        double precision not null,
  akurasi          text not null default 'manual'
                   check (akurasi in ('alamat', 'kelurahan', 'kecamatan', 'kabupaten', 'manual')),
  sumber           text not null default 'manual'
                   check (sumber in ('geocoding', 'manual', 'import')),
  alamat_lengkap   text not null default '',
  provinsi_kode    text not null default '',
  provinsi_nama    text not null default '',
  kabupaten_kode   text not null default '',
  kabupaten_nama   text not null default '',
  kecamatan_kode   text not null default '',
  kecamatan_nama   text not null default '',
  kelurahan_kode   text not null default '',
  kelurahan_nama   text not null default '',
  diverifikasi     boolean not null default false,
  dibuat_pada      timestamptz not null default now(),
  diubah_pada      timestamptz not null default now(),
  diubah_oleh      text not null default ''
);

create index if not exists kader_lokasi_wilayah_idx
  on public.kader_lokasi (provinsi_kode, kabupaten_kode);
create index if not exists kader_lokasi_koordinat_idx
  on public.kader_lokasi (latitude, longitude);

-- =====================================================================
-- 5. RIWAYAT PERUBAHAN LOKASI
-- =====================================================================

create table if not exists public.kader_lokasi_riwayat (
  id               text primary key,
  kader_id         text not null references public.kader(id) on delete cascade,
  latitude_lama    double precision,
  longitude_lama   double precision,
  latitude_baru    double precision,
  longitude_baru   double precision,
  alasan           text not null default '',
  diubah_oleh      text not null default '',
  dibuat_pada      timestamptz not null default now()
);

create index if not exists kader_lokasi_riwayat_kader_idx
  on public.kader_lokasi_riwayat (kader_id, dibuat_pada desc);

-- =====================================================================
-- 6. CACHE GEOCODING
-- =====================================================================

create table if not exists public.kaderisasi_geocache (
  id               text primary key,
  query_hash       text not null unique,
  query_teks       text not null,
  latitude         numeric(10, 7) not null,
  longitude        numeric(10, 7) not null,
  provider         text not null default 'nominatim',
  response_json    jsonb not null default '{}'::jsonb,
  dibuat_pada      timestamptz not null default now(),
  digunakan_pada   timestamptz not null default now()
);

create index if not exists kaderisasi_geocache_hash_idx
  on public.kaderisasi_geocache (query_hash);

-- =====================================================================
-- 7. LOG AKSES DATA LOKASI
-- =====================================================================

create table if not exists public.kaderisasi_akses_log (
  id               text primary key,
  kader_id         text not null default '',   -- boleh 'multi' untuk akses daftar
  akses_oleh       text not null default '',
  akses_role       text not null default '',
  jenis_akses      text not null default '',
  dibuat_pada      timestamptz not null default now()
);

create index if not exists kaderisasi_akses_kader_idx
  on public.kaderisasi_akses_log (kader_id);
create index if not exists kaderisasi_akses_oleh_idx
  on public.kaderisasi_akses_log (akses_oleh, dibuat_pada desc);

-- =====================================================================
-- 8. RLS & GRANT (hanya service_role yang melewati RLS)
-- =====================================================================

do $$
declare t text;
begin
  foreach t in array array[
    'kaderisasi_organisasi', 'kaderisasi_pengguna', 'kaderisasi_undangan',
    'kader_lokasi', 'kader_lokasi_riwayat', 'kaderisasi_geocache', 'kaderisasi_akses_log'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- =====================================================================
-- 9. FUNGSI BANTUAN HIERARKI
-- =====================================================================

-- Cek apakah aktor boleh mengakses organisasi target.
-- PB boleh semua; PW boleh dirinya + PD/PK di bawahnya; PD boleh dirinya +
-- PK di bawahnya; PK hanya dirinya sendiri.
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
    select id, tingkat, induk_id
    from public.kaderisasi_organisasi
    where id = p_target_org_id
  ),
  hierarki as (
    select true as boleh
    from actor_orgs a, target_org t
    where a.tingkat = 'PB'
    union all
    select true
    from actor_orgs a, target_org t
    where a.tingkat = 'PW'
      and (
        t.induk_id = a.id
        or exists (
          select 1 from public.kaderisasi_organisasi o2
          where o2.id = t.induk_id and o2.induk_id = a.id
        )
      )
    union all
    select true
    from actor_orgs a, target_org t
    where a.tingkat = 'PD' and t.induk_id = a.id
    union all
    select true
    from actor_orgs a, target_org t
    where a.tingkat = 'PK' and a.id = t.id
  )
  select coalesce((select true from hierarki limit 1), false);
$$;

-- Daftar organisasi yang terjangkau aktor (dirinya + seluruh turunan),
-- ditelusuri rekursif supaya PW ikut melihat PK di bawah PD-nya.
create or replace function public.pii_kaderisasi_organisasi_terjangkau(
  p_actor_id text
) returns setof public.kaderisasi_organisasi
language sql
security definer
set search_path = public
as $$
  with recursive pohon as (
    select o.id, o.induk_id
    from public.kaderisasi_pengguna u
    join public.kaderisasi_organisasi o on o.id = u.organisasi_id
    where u.kader_id = p_actor_id and u.aktif = true
    union
    select c.id, c.induk_id
    from public.kaderisasi_organisasi c
    join pohon p on c.induk_id = p.id
  )
  select o.*
  from public.kaderisasi_organisasi o
  join pohon p on p.id = o.id
  where o.aktif = true;
$$;

revoke all on function public.pii_kaderisasi_cek_akses_organisasi(text, text, text)
  from public, anon, authenticated;
grant execute on function public.pii_kaderisasi_cek_akses_organisasi(text, text, text)
  to service_role;

revoke all on function public.pii_kaderisasi_organisasi_terjangkau(text)
  from public, anon, authenticated;
grant execute on function public.pii_kaderisasi_organisasi_terjangkau(text)
  to service_role;

-- =====================================================================
-- 10. DATA AWAL: PB PII + PW per provinsi (idempoten)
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
  kode_wilayah = excluded.kode_wilayah,
  nama = excluded.nama,
  tingkat = excluded.tingkat,
  induk_id = excluded.induk_id,
  aktif = excluded.aktif,
  diubah_pada = now();
