-- Lentera Padam: jalankan sekali di Supabase, menu SQL Editor. Aman dijalankan ulang.
-- Semua isi tabel hanya bisa dibuka server (secret key). HP pemain tidak bisa membacanya sama sekali.

create table if not exists public.lentera_rooms (
  code       text primary key check (code ~ '^[A-Z]{4}$'),
  data       json not null,
  version    integer not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.lentera_seen (
  code    text not null references public.lentera_rooms (code) on delete cascade,
  who     text not null,
  seen_at timestamptz not null default now(),
  primary key (code, who)
);

alter table public.lentera_rooms enable row level security;
alter table public.lentera_seen  enable row level security;
revoke all on public.lentera_rooms, public.lentera_seen from anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.lentera_rooms, public.lentera_seen to service_role;

-- Membuat ruang, sekalian membuang ruang yang 12 jam tidak dipakai.
create or replace function public.lentera_create(p_code text, p_data json)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.lentera_rooms where updated_at < now() - interval '12 hours';
  if (select count(*) from public.lentera_rooms) >= 500 then return 'full'; end if;
  insert into public.lentera_rooms (code, data) values (p_code, p_data) on conflict (code) do nothing;
  return case when found then 'ok' else 'taken' end;
end $$;

-- Mencatat siapa yang sedang membuka ruang, lalu mengembalikan daftar yang terlihat semenit terakhir.
create or replace function public.lentera_touch(p_code text, p_who text)
returns json language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.lentera_seen (code, who)
    select r.code, p_who from public.lentera_rooms r where r.code = p_code
    on conflict (code, who) do update set seen_at = now();
  return (select coalesce(json_agg(s.who), '[]'::json) from public.lentera_seen s
          where s.code = p_code and s.seen_at > now() - interval '60 seconds');
end $$;

revoke execute on function public.lentera_create(text, json), public.lentera_touch(text, text) from public, anon, authenticated;
grant  execute on function public.lentera_create(text, json), public.lentera_touch(text, text) to service_role;

notify pgrst, 'reload schema';
