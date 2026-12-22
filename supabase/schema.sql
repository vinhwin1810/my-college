-- Union College campus: who plays which animal, and the five places.
-- Run the whole file once in the Supabase SQL editor. It is safe to run again.
-- People sign in with Clerk, so the user id is the "sub" of the Clerk session token (text such as user_2abc...), not auth.uid().

create schema if not exists private;

-- ---------- profiles: each person can only see and change their own row ----------
create table if not exists public.players (
  user_id    text primary key default (auth.jwt() ->> 'sub'),
  email      text check (char_length(email) <= 254),
  name       text not null check (char_length(name) between 1 and 20),
  animal     text not null check (animal in ('cat', 'dog', 'squirrel')),
  created_at timestamptz not null default now(),
  seen_at    timestamptz not null default now()
);

-- a database made before the puppy came along knows only two animals
alter table public.players drop constraint if exists players_animal_check;
alter table public.players add constraint players_animal_check check (animal in ('cat', 'dog', 'squirrel'));

-- ---------- places: slots 1 to 5 are all there is, so a sixth player cannot get in, however many try at once ----------
create table if not exists public.seats (
  slot    smallint primary key check (slot between 1 and 5),
  user_id text not null unique default (auth.jwt() ->> 'sub'),
  tab     uuid not null,
  seen_at timestamptz not null default now()
);

-- the clock is the server's: a player cannot claim to have been seen in the future and keep a place for ever
create or replace function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.seen_at := now(); return new; end $$;
revoke execute on function private.touch() from public, anon, authenticated;
drop trigger if exists touch on public.players;
create trigger touch before insert or update on public.players for each row execute function private.touch();
drop trigger if exists touch on public.seats;
create trigger touch before insert or update on public.seats for each row execute function private.touch();

alter table public.players enable row level security;
alter table public.seats enable row level security;

-- only what the page needs, column by column; nothing at all for people who are not signed in
revoke all on public.players, public.seats from public, anon, authenticated;
grant select, insert (email, name, animal), update (email, name, animal) on public.players to authenticated;
grant select, insert (slot, tab), update (tab), delete on public.seats to authenticated;

drop policy if exists "players: read own" on public.players;
create policy "players: read own" on public.players for select to authenticated using (user_id = (select auth.jwt() ->> 'sub'));
drop policy if exists "players: add own" on public.players;
create policy "players: add own" on public.players for insert to authenticated with check (user_id = (select auth.jwt() ->> 'sub'));
drop policy if exists "players: change own" on public.players;
create policy "players: change own" on public.players for update to authenticated using (user_id = (select auth.jwt() ->> 'sub')) with check (user_id = (select auth.jwt() ->> 'sub'));

-- every signed-in person may see which places are taken (slot, id and time only: names and emails are not in this table)
drop policy if exists "seats: read" on public.seats;
create policy "seats: read" on public.seats for select to authenticated using (true);
drop policy if exists "seats: take one" on public.seats;
create policy "seats: take one" on public.seats for insert to authenticated with check (user_id = (select auth.jwt() ->> 'sub'));
drop policy if exists "seats: keep own" on public.seats;
create policy "seats: keep own" on public.seats for update to authenticated using (user_id = (select auth.jwt() ->> 'sub')) with check (user_id = (select auth.jwt() ->> 'sub'));
drop policy if exists "seats: leave, or clear an abandoned one" on public.seats;
create policy "seats: leave, or clear an abandoned one" on public.seats for delete to authenticated using (user_id = (select auth.jwt() ->> 'sub') or seen_at < now() - interval '90 seconds');

-- take a place: returns the slot, or null when all five are taken. Runs with the caller's own rights, so the rules above apply
create or replace function public.join_campus(p_tab uuid) returns smallint language plpgsql security invoker set search_path = '' as $$
declare me text := auth.jwt() ->> 'sub'; got smallint;
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from public.seats where seen_at < now() - interval '90 seconds' and user_id <> me;
  update public.seats set tab = p_tab where user_id = me returning slot into got;
  if got is not null then return got; end if;
  for s in 1..5 loop
    insert into public.seats (slot, tab) values (s, p_tab) on conflict do nothing returning slot into got;
    if got is not null then return got; end if;
  end loop;
  return null;
end $$;
revoke execute on function public.join_campus(uuid) from public, anon;
grant execute on function public.join_campus(uuid) to authenticated;

-- ---------- live channel "campus": only people who hold a place can listen or speak ----------
drop policy if exists "campus: listen" on realtime.messages;
create policy "campus: listen" on realtime.messages for select to authenticated using (
  (select realtime.topic()) = 'campus' and realtime.messages.extension = 'broadcast'
  and exists (select 1 from public.seats where user_id = (select auth.jwt() ->> 'sub') and seen_at > now() - interval '90 seconds'));
drop policy if exists "campus: speak" on realtime.messages;
create policy "campus: speak" on realtime.messages for insert to authenticated with check (
  (select realtime.topic()) = 'campus' and realtime.messages.extension = 'broadcast'
  and exists (select 1 from public.seats where user_id = (select auth.jwt() ->> 'sub') and seen_at > now() - interval '90 seconds'));
