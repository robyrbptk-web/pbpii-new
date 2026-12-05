-- Dashboard Kaderisasi PB PII.
--
-- Migrasi ini HANYA menambah. Tidak ada kolom, tabel, atau baris lama yang
-- dihapus atau diganti namanya, sehingga seluruh fitur website yang sudah
-- berjalan tetap memakai skema yang sama.
--
-- Keputusan penting:
--   * Profil kader tidak menduplikasi tabel `kader` (tabel akun yang sudah
--     dipakai login). `kader` tetap menjadi identitas tunggal; biodata
--     tambahan tinggal di `kader_profil` dengan relasi 1:1.
--   * Riwayat TTK disimpan pada satu tabel ternormalisasi `kader_riwayat`
--     dengan kolom `jenis` (training/talim/kursus) dan CHECK yang mengunci
--     pasangan jenis+jenjang. Ini menjamin satu kader bisa punya banyak
--     riwayat tanpa membuat tiga tabel yang isinya sama.
--   * Program dan pendaftar memakai `activities`, `forms`, dan `participants`
--     yang sudah ada. Tidak ada tabel event/peserta baru.
--   * Jejak audit memakai `audit_log` (append-only) dari migrasi 0011.
--   * Wilayah memakai kode/nama dari /api/wilayah; tidak ada tabel wilayah
--     baru.
--
-- Rollback aman (menghapus hanya objek yang dibuat migrasi ini):
--   drop function if exists public.pii_kader_peta(text,text,text,integer,text,boolean);
--   drop function if exists public.pii_kader_ringkasan(text,integer);
--   drop table if exists public.kader_impor;
--   drop table if exists public.kader_lembaga;
--   drop table if exists public.kader_riwayat;
--   drop table if exists public.kader_profil;
--   alter table public.kader drop column if exists role;
--   alter table public.kader drop column if exists must_change_password;
--   alter table public.kader drop column if exists password_changed_at;
--   alter table public.kader drop column if exists aktif;
--   alter table public.kader drop column if exists diarsip_pada;
--   alter table public.participants drop column if exists asal_wilayah;
--   alter table public.participants drop column if exists status_diubah_pada;
--   alter table public.participants drop column if exists status_diubah_oleh;
--   alter table public.participants drop column if exists diverifikasi_pada;
--   alter table public.participants drop column if exists diverifikasi_oleh;

-- --------------------------------------------------------------- akun kader

alter table public.kader add column if not exists role text not null default 'kader';
alter table public.kader add column if not exists must_change_password boolean not null default false;
alter table public.kader add column if not exists password_changed_at timestamptz;
alter table public.kader add column if not exists aktif boolean not null default true;
alter table public.kader add column if not exists diarsip_pada timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'kader_role_check'
  ) then
    alter table public.kader
      add constraint kader_role_check
      check (role in ('kader', 'BIDANG_KADERISASI', 'SUPERADMIN'));
  end if;
end $$;

create index if not exists kader_role_idx on public.kader (role, aktif);
create index if not exists kader_name_trgm_idx on public.kader using gin (name gin_trgm_ops);

-- ------------------------------------------------------------- biodata kader

create table if not exists public.kader_profil (
  kader_id          text primary key references public.kader(id) on delete cascade,
  jenis_kelamin     text not null default '' check (jenis_kelamin in ('', 'L', 'P')),
  tempat_lahir      text not null default '',
  tanggal_lahir     date,
  telepon           text not null default '',
  telepon_normal    text generated always as (
    case
      when regexp_replace(telepon, '[^0-9]', '', 'g') like '62%'
        then '0' || substr(regexp_replace(telepon, '[^0-9]', '', 'g'), 3)
      else regexp_replace(telepon, '[^0-9]', '', 'g')
    end
  ) stored,
  alamat            text not null default '',
  provinsi_kode     text not null default '',
  provinsi_nama     text not null default '',
  kabupaten_kode    text not null default '',
  kabupaten_nama    text not null default '',
  kecamatan_kode    text not null default '',
  kecamatan_nama    text not null default '',
  perguruan_tinggi  text not null default '',
  fakultas          text not null default '',
  program_studi     text not null default '',
  tahun_masuk_pii   integer check (tahun_masuk_pii is null or tahun_masuk_pii between 1900 and 2200),
  foto              text not null default '',
  catatan           text not null default '',
  dibuat_pada       timestamptz not null default now(),
  diubah_pada       timestamptz not null default now(),
  diubah_oleh       text not null default ''
);

create index if not exists kader_profil_wilayah_idx
  on public.kader_profil (provinsi_nama, kabupaten_nama);
create index if not exists kader_profil_provinsi_idx
  on public.kader_profil (provinsi_kode);
create index if not exists kader_profil_kabupaten_idx
  on public.kader_profil (kabupaten_kode);
create index if not exists kader_profil_telepon_idx
  on public.kader_profil (telepon_normal) where telepon_normal <> '';

-- --------------------------------------------------------------- riwayat TTK

create table if not exists public.kader_riwayat (
  id             text primary key,
  kader_id       text not null references public.kader(id) on delete cascade,
  jenis          text not null check (jenis in ('training', 'talim', 'kursus')),
  jenjang        text not null,
  tanggal        date,
  tahun          integer check (tahun is null or tahun between 1900 and 2200),
  penyelenggara  text not null default '',
  lokasi         text not null default '',
  status         text not null default 'selesai'
                 check (status in ('selesai', 'lulus', 'tidak_lulus', 'mengikuti', 'terdaftar')),
  keterangan     text not null default '',
  kegiatan_id    text references public.activities(id) on delete set null,
  dibuat_pada    timestamptz not null default now(),
  diubah_pada    timestamptz not null default now(),
  diubah_oleh    text not null default '',
  constraint kader_riwayat_jenjang_check check (
    (jenis = 'training' and jenjang in ('LBT', 'LIT', 'LAT'))
    or (jenis = 'talim' and jenjang in ('Ta''lim Awwal', 'Ta''lim Wusthom', 'Ta''lim Ali'))
    or (jenis = 'kursus' and jenjang in (
      'KP2M/KP3M', 'Pendidikan Instruktur Dasar', 'Latihan Brigade Tingkat Dasar',
      'Isteecomah 1', 'Isteecomah 2', 'Isteecomah 3'
    ))
  )
);

create index if not exists kader_riwayat_kader_idx
  on public.kader_riwayat (kader_id, jenis, tanggal desc nulls last);
create index if not exists kader_riwayat_jenjang_idx
  on public.kader_riwayat (jenis, jenjang, tahun);
create index if not exists kader_riwayat_tahun_idx
  on public.kader_riwayat (tahun);
create unique index if not exists kader_riwayat_unik_idx
  on public.kader_riwayat (kader_id, jenis, jenjang, tanggal, penyelenggara);

-- ----------------------------------------------------------- kelembagaan

create table if not exists public.kader_lembaga (
  id            text primary key,
  kader_id      text not null references public.kader(id) on delete cascade,
  tingkat       text not null check (tingkat in ('PK', 'PD', 'PW', 'PB')),
  nama          text not null,
  jabatan       text not null default '',
  periode       text not null default '',
  tahun_mulai   integer check (tahun_mulai is null or tahun_mulai between 1900 and 2200),
  tahun_selesai integer check (tahun_selesai is null or tahun_selesai between 1900 and 2200),
  aktif         boolean not null default true,
  org_id        text references public.orgs(id) on delete set null,
  keterangan    text not null default '',
  dibuat_pada   timestamptz not null default now(),
  diubah_pada   timestamptz not null default now(),
  diubah_oleh   text not null default ''
);

create index if not exists kader_lembaga_kader_idx
  on public.kader_lembaga (kader_id, tahun_mulai desc nulls last);
create index if not exists kader_lembaga_tingkat_idx
  on public.kader_lembaga (tingkat, aktif);

-- ------------------------------------------------------------- impor & audit

create table if not exists public.kader_impor (
  id           text primary key,
  dibuat_pada  timestamptz not null default now(),
  aktor        text not null default '',
  nama_berkas  text not null default '',
  modus        text not null default 'tambah' check (modus in ('tambah', 'perbarui')),
  total        integer not null default 0,
  sukses       integer not null default 0,
  gagal        integer not null default 0,
  ringkasan    jsonb not null default '[]'::jsonb
);

create index if not exists kader_impor_waktu_idx
  on public.kader_impor (dibuat_pada desc);

-- ------------------------------------------------- pendaftar program kaderisasi

-- Kolom pendukung verifikasi. Status peserta tetap memakai kolom `status`
-- yang sudah ada supaya data lama tidak tersentuh.
alter table public.participants add column if not exists asal_wilayah text not null default '';
alter table public.participants add column if not exists status_diubah_pada timestamptz;
alter table public.participants add column if not exists status_diubah_oleh text not null default '';
alter table public.participants add column if not exists diverifikasi_pada timestamptz;
alter table public.participants add column if not exists diverifikasi_oleh text not null default '';

create index if not exists participants_kader_idx
  on public.participants (kader_id) where kader_id is not null;

-- --------------------------------------------------------------- RLS & grant

-- Pola yang sama dengan migrasi 0002: RLS aktif tanpa policy, anon dan
-- authenticated tidak bisa menyentuh sama sekali, service_role (hanya dipakai
-- di server) yang menembus RLS.
do $$
declare t text;
begin
  foreach t in array array['kader_profil', 'kader_riwayat', 'kader_lembaga', 'kader_impor']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- ------------------------------------------------------------------- agregat

-- Satu panggilan untuk seluruh angka peta. Filter jenjang/tahun/kelembagaan
-- dikerjakan di SQL supaya peta tidak perlu mengunduh seluruh baris kader.
create or replace function public.pii_kader_peta(
  p_provinsi text default null,
  p_jenis text default null,
  p_jenjang text default null,
  p_tahun integer default null,
  p_lembaga text default null,
  p_lembaga_aktif boolean default null
) returns jsonb
language sql
security definer
set search_path = public
as $$
  with dasar as (
    select k.id, kp.provinsi_kode, kp.provinsi_nama, kp.kabupaten_kode, kp.kabupaten_nama
      from public.kader k
      join public.kader_profil kp on kp.kader_id = k.id
     where coalesce(k.aktif, true)
       and kp.provinsi_kode <> ''
       and (p_provinsi is null or p_provinsi = '' or kp.provinsi_kode = p_provinsi)
       and (p_jenis is null or p_jenis = '' or exists (
             select 1 from public.kader_riwayat r
              where r.kader_id = k.id
                and r.jenis = p_jenis
                and (p_jenjang is null or p_jenjang = '' or r.jenjang = p_jenjang)
                and (p_tahun is null or r.tahun = p_tahun)))
       and (p_lembaga is null or p_lembaga = '' or exists (
             select 1 from public.kader_lembaga l
              where l.kader_id = k.id
                and l.tingkat = p_lembaga
                and (p_lembaga_aktif is null or l.aktif = p_lembaga_aktif)))
  )
  select jsonb_build_object(
    'total', (select count(distinct id) from dasar),
    'provinsi', coalesce((
      select jsonb_agg(x order by (x->>'nama'))
        from (
          select jsonb_build_object(
            'kode', d.provinsi_kode,
            'nama', d.provinsi_nama,
            'total', count(distinct d.id),
            'training', count(distinct d.id) filter (
              where exists (select 1 from public.kader_riwayat r
                             where r.kader_id = d.id and r.jenis = 'training')),
            'talim', count(distinct d.id) filter (
              where exists (select 1 from public.kader_riwayat r
                             where r.kader_id = d.id and r.jenis = 'talim')),
            'kursus', count(distinct d.id) filter (
              where exists (select 1 from public.kader_riwayat r
                             where r.kader_id = d.id and r.jenis = 'kursus')),
            'lembaga', count(distinct d.id) filter (
              where exists (select 1 from public.kader_lembaga l
                             where l.kader_id = d.id))
          ) as x
          from dasar d
         group by d.provinsi_kode, d.provinsi_nama
        ) s
    ), '[]'::jsonb),
    'kabupaten', coalesce((
      select jsonb_agg(y order by (y->>'nama'))
        from (
          select jsonb_build_object(
            'kode', d.kabupaten_kode,
            'nama', d.kabupaten_nama,
            'total', count(distinct d.id)
          ) as y
          from dasar d
         where d.kabupaten_kode <> ''
         group by d.kabupaten_kode, d.kabupaten_nama
        ) s
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.pii_kader_peta(text,text,text,integer,text,boolean)
  from public, anon, authenticated;
grant execute on function public.pii_kader_peta(text,text,text,integer,text,boolean)
  to service_role;

-- Angka ringkasan dashboard. Tahun dan provinsi bersifat opsional.
create or replace function public.pii_kader_ringkasan(
  p_provinsi text default null,
  p_tahun integer default null
) returns jsonb
language sql
security definer
set search_path = public
as $$
  with dasar as (
    select k.id
      from public.kader k
      left join public.kader_profil kp on kp.kader_id = k.id
     where coalesce(k.aktif, true)
       and (p_provinsi is null or p_provinsi = '' or kp.provinsi_kode = p_provinsi)
  ),
  riw as (
    select r.* from public.kader_riwayat r
      join dasar d on d.id = r.kader_id
     where p_tahun is null or r.tahun = p_tahun
  ),
  lem as (
    select l.* from public.kader_lembaga l
      join dasar d on d.id = l.kader_id
  ),
  prog as (
    select a.id, a.tanggal
      from public.activities a
     where lower(coalesce(a.category, '')) = 'kaderisasi'
  ),
  pes as (
    select pt.id, pt.status, pt.kader_id
      from public.participants pt
      join public.forms f on f.id = pt.form_id
      join prog a on a.id = f.activity_id
  )
  select jsonb_build_object(
    'total', (select count(*) from dasar),
    'tanpa_ttk', (select count(*) from dasar d
                   where not exists (select 1 from public.kader_riwayat r where r.kader_id = d.id)),
    'training', jsonb_build_object(
      'mengikuti', (select count(distinct kader_id) from riw where jenis = 'training'),
      'LBT', (select count(distinct kader_id) from riw where jenis = 'training' and jenjang = 'LBT'),
      'LIT', (select count(distinct kader_id) from riw where jenis = 'training' and jenjang = 'LIT'),
      'LAT', (select count(distinct kader_id) from riw where jenis = 'training' and jenjang = 'LAT')
    ),
    'talim', jsonb_build_object(
      'mengikuti', (select count(distinct kader_id) from riw where jenis = 'talim'),
      'Awwal', (select count(distinct kader_id) from riw where jenis = 'talim' and jenjang = 'Ta''lim Awwal'),
      'Wusthom', (select count(distinct kader_id) from riw where jenis = 'talim' and jenjang = 'Ta''lim Wusthom'),
      'Ali', (select count(distinct kader_id) from riw where jenis = 'talim' and jenjang = 'Ta''lim Ali')
    ),
    'kursus', jsonb_build_object(
      'mengikuti', (select count(distinct kader_id) from riw where jenis = 'kursus'),
      'KP2M', (select count(distinct kader_id) from riw where jenis = 'kursus' and jenjang = 'KP2M/KP3M'),
      'PID', (select count(distinct kader_id) from riw where jenis = 'kursus' and jenjang = 'Pendidikan Instruktur Dasar'),
      'Brigade', (select count(distinct kader_id) from riw where jenis = 'kursus' and jenjang = 'Latihan Brigade Tingkat Dasar'),
      'Isteecomah', (select count(distinct kader_id) from riw where jenis = 'kursus' and jenjang like 'Isteecomah%')
    ),
    'lembaga', jsonb_build_object(
      'PK', (select count(distinct kader_id) from lem where tingkat = 'PK'),
      'PD', (select count(distinct kader_id) from lem where tingkat = 'PD'),
      'PW', (select count(distinct kader_id) from lem where tingkat = 'PW'),
      'PB', (select count(distinct kader_id) from lem where tingkat = 'PB'),
      'aktif', (select count(distinct kader_id) from lem where aktif)
    ),
    'program_berjalan', (select count(*) from prog where tanggal is null or tanggal >= current_date),
    'program_total', (select count(*) from prog),
    'peserta_proses', (select count(*) from pes
                        where status in ('terdaftar', 'diverifikasi', 'diterima', 'mengikuti')),
    'peserta_lulus', (select count(*) from pes where status = 'lulus'),
    'peserta_tertaut', (select count(*) from pes where kader_id is not null),
    'tren', coalesce((
      select jsonb_agg(jsonb_build_object('tahun', t.tahun, 'total', t.total) order by t.tahun)
        from (
          select tahun, count(*) as total
            from riw
           where tahun is not null
           group by tahun
        ) t
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.pii_kader_ringkasan(text,integer)
  from public, anon, authenticated;
grant execute on function public.pii_kader_ringkasan(text,integer)
  to service_role;
