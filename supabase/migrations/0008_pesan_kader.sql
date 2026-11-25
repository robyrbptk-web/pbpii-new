-- Pesan langsung antar kader. Satu baris = satu pesan; kunci `obrolan` diurutkan
-- dari dua kunci actor sehingga kedua sisi membaca utas yang sama. Tabel ini
-- sengaja terpisah dari chat_log (riwayat Tanya PII) supaya kuota AI tidak tercampur.
create table if not exists chat_kader (
  id         text primary key,
  obrolan    text not null,
  dari       text not null,
  kepada     text not null,
  isi        text not null,
  created_at timestamptz not null default now(),
  dibaca     timestamptz,
  status     text not null default 'terkirim',
  seq        bigint,
  unique (obrolan, id)
);
create sequence if not exists chat_kader_seq_seq owned by chat_kader.seq;
alter table chat_kader alter column seq set default nextval('chat_kader_seq_seq'::regclass);
create index if not exists chat_kader_obrolan_idx on chat_kader(obrolan, created_at desc);
create index if not exists chat_kader_seq_idx on chat_kader (seq);

alter table chat_kader enable row level security;
revoke all on chat_kader from anon, authenticated;
grant all on chat_kader to service_role, postgres;
