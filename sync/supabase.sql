-- Day Score sync. Run once in the Supabase SQL Editor.
-- Every row is one log entry, already encrypted on the phone or PC.
create table public.entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) <= 64),
  data text not null check (length(data) <= 100000),
  seq bigint not null default 0,
  primary key (user_id, id)
);
create sequence public.entries_seq;
create index entries_changes on public.entries (user_id, seq);

-- The server numbers every change, so devices can ask "what is new since number N?"
create function public.entries_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.user_id := auth.uid();
  new.seq := nextval('public.entries_seq');
  return new;
end $$;
revoke all on function public.entries_stamp() from public, anon, authenticated;
create trigger entries_stamp before insert or update on public.entries
  for each row execute function public.entries_stamp();

-- Only the signed-in owner can see or change a row. Visitors get nothing.
alter table public.entries enable row level security;
revoke all on public.entries from anon;
revoke all on sequence public.entries_seq from public, anon, authenticated;
grant select, insert, update, delete on public.entries to authenticated;
create policy "own rows" on public.entries for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
