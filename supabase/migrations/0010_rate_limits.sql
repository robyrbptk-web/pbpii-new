-- Pembatas laju yang awet lintas instance serverless.
--
-- api/pii.js dulu memakai Map dalam proses; setiap cold start/Vercel region
-- membuat jendela baru, sehingga pembatas bisa dilewati dengan menyebar
-- permintaan. Tabel ini dipakai lewat RPC atomik di bawah supaya semua
-- permintaan menghitung jendela yang sama.
--
-- Diperlukan oleh api/pii.js (H2). Tidak mengubah skema tabel aplikasi.

create table if not exists public.rate_limits (
  key        text primary key,
  recent     bigint[] not null default '{}'::bigint[],
  updated_at timestamptz not null default now()
);

alter table public.rate_limits enable row level security;

-- Frontend tidak pernah bicara langsung ke Supabase. Kunci publishable harus
-- tetap tidak bisa membaca/menulis catatan pembatas permintaan siapa pun.
revoke all on public.rate_limits from anon, authenticated;
grant select, insert, update, delete on public.rate_limits to service_role;

create or replace function public.pii_rate_limit(
  p_key text,
  p_limit integer,
  p_window_ms integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now   bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_cut   bigint := v_now - greatest(p_window_ms, 1000);
  v_recent bigint[];
  v_retry integer;
begin
  -- Kunci baris + kunci advisory membuat pembaruan counter aman walau RPC
  -- dipanggil banyak worker bersamaan.
  perform pg_advisory_xact_lock(hashtext(p_key));

  select recent into v_recent
    from public.rate_limits
   where key = p_key
   for update;

  if not found then
    v_recent := array[]::bigint[];
  end if;

  -- Sliding window: buang stempel yang sudah keluar dari jendela.
  v_recent := coalesce(array(
    select t from unnest(v_recent) as t where t > v_cut order by t
  ), array[]::bigint[]);

  if coalesce(array_length(v_recent, 1), 0) >= greatest(p_limit, 1) then
    v_retry := greatest(1, ceil((v_recent[1] + greatest(p_window_ms, 1000) - v_now) / 1000.0))::integer;
    insert into public.rate_limits (key, recent, updated_at)
    values (p_key, v_recent, now())
    on conflict (key) do update set recent = excluded.recent, updated_at = now();
    return jsonb_build_object('ok', false, 'retry_after', v_retry);
  end if;

  v_recent := array_append(v_recent, v_now);
  insert into public.rate_limits (key, recent, updated_at)
  values (p_key, v_recent, now())
  on conflict (key) do update set recent = excluded.recent, updated_at = now();

  -- Pembersihan murah: hapus key lama sesekali supaya tabel tidak tumbuh
  -- tanpa batas. Tidak menghapus baris yang masih aktif.
  if random() < 0.01 then
    delete from public.rate_limits where updated_at < now() - interval '2 days';
  end if;

  return jsonb_build_object('ok', true, 'retry_after', 0);
end $$;

revoke all on function public.pii_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.pii_rate_limit(text, integer, integer) to service_role;
