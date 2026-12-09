-- =====================================================================
-- 0016 — Validasi koordinat & indeks tambahan untuk kader_lokasi
-- ---------------------------------------------------------------------
-- Migrasi ini NON-DESTRUKTIF:
--   * tidak mengganti nama tabel/kolom,
--   * tidak menghapus data,
--   * hanya menambah CHECK constraint bila belum ada dan indeks pendukung.
-- Batas -90..90 / -180..180 adalah batas global yang sah; validasi wilayah
-- Indonesia (-11..6 / 95..141) tetap dilakukan di API saat menyimpan.
-- =====================================================================

begin;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.kader_lokasi'::regclass
      and conname = 'kader_lokasi_latitude_rentang'
  ) then
    alter table public.kader_lokasi
      add constraint kader_lokasi_latitude_rentang
      check (latitude >= -90 and latitude <= 90);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.kader_lokasi'::regclass
      and conname = 'kader_lokasi_longitude_rentang'
  ) then
    alter table public.kader_lokasi
      add constraint kader_lokasi_longitude_rentang
      check (longitude >= -180 and longitude <= 180);
  end if;
end $$;

-- Mempercepat filter "Hanya diverifikasi" dan hitungan statistik.
create index if not exists kader_lokasi_terverifikasi_idx
  on public.kader_lokasi (diverifikasi)
  where diverifikasi;

-- Mempercepat pencarian/urutan lokasi terbaru per kader.
create index if not exists kader_lokasi_diubah_idx
  on public.kader_lokasi (diubah_pada desc);

commit;
