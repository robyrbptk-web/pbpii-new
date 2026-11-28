-- Jejak aksi sensitif (login, logout, persetujuan lembaga, perubahan akun,
-- penerbitan surat). Baris sengaja append-only: tidak ada UPDATE atau DELETE
-- yang diberikan kepada service_role, jadi backend pun tidak bisa menimpa jejak.
--
-- Tidak menyimpan kata sandi, hash, salt, token sesi, atau token Turnstile.
-- Alamat IP dicatat karena dibutuhkan untuk menyelidiki percobaan masuk; ini
-- adalah data sensitif dan harus masuk ke kebijakan retensi produksi.

create table if not exists audit_log (
  id         text primary key,
  created_at timestamptz not null default now(),
  action     text not null,
  actor      text not null default '',
  role       text not null default '',
  target     text not null default '',
  result     text not null default '',
  ip         text not null default '',
  detail     text not null default ''
);

create index if not exists audit_log_created_at_idx on public.audit_log (created_at desc);

alter table public.audit_log enable row level security;

revoke all on public.audit_log from anon, authenticated;
revoke all on public.audit_log from service_role;
grant select, insert on public.audit_log to service_role;
