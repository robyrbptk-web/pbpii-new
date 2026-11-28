-- Naikkan kata sandi dari SHA-256 berulang (250 putaran) ke bcrypt cost 10.
--
-- Tidak ada kolom baru: hash bcrypt disimpan di kolom passwordHash yang sudah
-- ada dengan awalan "bcrypt$", dan passwordSalt diisi penanda "bcrypt".
-- Hash lama tetap bisa diverifikasi, lalu ditulis ulang saat pemiliknya masuk.
-- Rollback aman: hapus awalan "bcrypt$" tidak diperlukan; kode lama tetap
-- menerima hash lama, dan RPC ini bisa dicabut tanpa mengubah skema tabel.

create or replace function public.pii_bcrypt_hash(p_password text)
returns text
language sql
security definer
set search_path = public, extensions, pg_catalog
as $$
  select crypt(left(coalesce(p_password, ''), 512), gen_salt('bf', 10));
$$;

create or replace function public.pii_bcrypt_verify(p_password text, p_hash text)
returns boolean
language sql
security definer
set search_path = public, extensions, pg_catalog
as $$
  select coalesce(p_hash, '') ~ '^\$2[aby]\$'
     and crypt(left(coalesce(p_password, ''), 512), p_hash) = p_hash;
$$;

revoke all on function public.pii_bcrypt_hash(text) from public, anon, authenticated;
revoke all on function public.pii_bcrypt_verify(text, text) from public, anon, authenticated;
grant execute on function public.pii_bcrypt_hash(text) to service_role;
grant execute on function public.pii_bcrypt_verify(text, text) to service_role;
