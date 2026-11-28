-- Idle timeout untuk sesi (M2 / H9).
--
-- Sesi tetap memiliki masa berlaku absolut 30 hari, tetapi berhenti berlaku
-- setelah 30 menit tanpa aktivitas. Kolom baru memakai DEFAULT now() supaya
-- sesi yang sudah ada tidak serta-merta gugur saat migrasi dipasang.
--
-- Rollback aman:
--   alter table sessions drop column if exists last_activity_at;
-- Kode backend membaca createdAt bila kolom ini belum ada, jadi aplikasi
-- tetap berjalan sebelum/sesudah rollback.
--

alter table sessions add column if not exists last_activity_at timestamptz not null default now();

create index if not exists sessions_last_activity_idx on sessions (last_activity_at);
