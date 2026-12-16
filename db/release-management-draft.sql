-- Draft migration: apply only after owner approves Beta 11.
-- This table contains public release notes only. No customer or financial data.
create table public.dafati_releases (
 version text primary key check (version ~ '^[0-9]{1,4}[.][0-9]{1,4}[.][0-9]{1,4}(-beta[.][0-9]{1,4})?$'),
 title_ar text not null check (char_length(btrim(title_ar)) between 1 and 120),
 title_en text not null default 'New update available' check (char_length(btrim(title_en)) between 1 and 120),
 notes_ar text not null check (char_length(btrim(notes_ar)) between 1 and 3000),
 notes_en text not null default '' check (char_length(notes_en)<=3000),
 active boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.dafati_releases enable row level security;
revoke all on public.dafati_releases from public,anon,authenticated;
grant select on public.dafati_releases to anon,authenticated;
grant insert(version,title_ar,title_en,notes_ar,notes_en,active,updated_at),update(title_ar,title_en,notes_ar,notes_en,active,updated_at) on public.dafati_releases to authenticated;
create policy dafati_release_public on public.dafati_releases for select to anon,authenticated using (active);
create policy dafati_release_owner_read on public.dafati_releases for select to authenticated using (exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner'));
create policy dafati_release_owner_insert on public.dafati_releases for insert to authenticated with check (exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner'));
create policy dafati_release_owner_update on public.dafati_releases for update to authenticated using (exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner')) with check (exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner'));
-- No announcements seeded. Owner publishes manually after confirming deployment.
