-- Lampiran jawaban formulir peserta. Berkasnya privat dan hanya dibaca kembali
-- oleh backend lewat aksi formFile; deskriptornya hidup di participants.answers.

insert into storage.buckets (id, name, public)
values ('formulir', 'formulir', false)
on conflict (id) do nothing;

alter table berkas drop constraint if exists berkas_emberas_check;
alter table berkas add constraint berkas_emberas_check
  check (emberas in ('media', 'surat', 'formulir', 'pustaka'));

-- Pastikan bucket baru tidak bisa dibaca publik. Kebijakan umum di 0002 sudah
-- menutup anon/authenticated di seluruh storage.objects.
drop policy if exists "formulir hanya relay" on storage.objects;
create policy "formulir hanya relay" on storage.objects for all
  to service_role using (bucket_id = 'formulir') with check (bucket_id = 'formulir');
