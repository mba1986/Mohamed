-- Beta 17 additive changes; no financial catalog changes.
alter table public.dafati_releases add column archived boolean not null default false;
grant select(archived),insert(archived),update(archived) on public.dafati_releases to authenticated;
-- Old clients continue to receive current active notes. Archived releases are deactivated explicitly.
create table public.dafati_personal_profiles(
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 display_name text not null default '' check(char_length(display_name)<=100),
 phone text not null default '' check(char_length(phone)<=30),
 avatar text check(char_length(avatar)<=100000 and avatar ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'),
 updated_at timestamptz not null default now()
);
alter table public.dafati_personal_profiles enable row level security;
revoke all on public.dafati_personal_profiles from public,anon,authenticated;
grant select on public.dafati_personal_profiles to authenticated;
grant insert(display_name,phone,avatar,updated_at),update(display_name,phone,avatar,updated_at) on public.dafati_personal_profiles to authenticated;
create policy personal_read on public.dafati_personal_profiles for select to authenticated using(user_id=(select auth.uid()) and exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled));
create policy personal_insert on public.dafati_personal_profiles for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled));
create policy personal_update on public.dafati_personal_profiles for update to authenticated using(user_id=(select auth.uid()) and exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled)) with check(user_id=(select auth.uid()) and exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled));
create policy notices_seen_history on public.dafati_notices for select to authenticated using(exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled) and exists(select 1 from public.dafati_notice_views v where v.notice_id=dafati_notices.id and v.user_id=(select auth.uid())));
-- Preserve prior release notes. Hide previous releases only in the owner panel.

-- Only one update announcement active at a time. Invoker rights and existing owner RLS apply.
create function dafati_private.archive_previous_release() returns trigger language plpgsql security invoker set search_path='' as $$begin if new.active then update public.dafati_releases set active=false,archived=true where version<>new.version and active; end if; return new; end$$;
revoke all on function dafati_private.archive_previous_release() from public,anon;
grant execute on function dafati_private.archive_previous_release() to authenticated;
create trigger dafati_archive_previous_release after insert or update of active on public.dafati_releases for each row when(new.active) execute function dafati_private.archive_previous_release();
update public.dafati_releases set archived=true where active=false;
