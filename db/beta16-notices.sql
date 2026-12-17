-- Beta 16: preserve original release notes and add scheduled in-app messages.
alter table public.dafati_releases add column source_notes_ar text check(char_length(source_notes_ar)<=3000), add column source_notes_en text check(char_length(source_notes_en)<=3000);
grant insert(source_notes_ar,source_notes_en),update(source_notes_ar,source_notes_en) on public.dafati_releases to authenticated;
create table public.dafati_notices(
 id uuid primary key default gen_random_uuid(),
 template text not null check(template in ('ramadan','eid','national','general')),
 title text not null check(char_length(btrim(title)) between 1 and 120),
 body text not null check(char_length(btrim(body)) between 1 and 2000),
 starts_at timestamptz not null, ends_at timestamptz not null,
 active boolean not null default false,
 updated_at timestamptz not null default now(),
 check(ends_at>starts_at and ends_at<=starts_at+interval '31 days')
);
alter table public.dafati_notices enable row level security;
revoke all on public.dafati_notices from public,anon,authenticated;
grant select on public.dafati_notices to authenticated;
grant insert(template,title,body,starts_at,ends_at,active,updated_at),update(template,title,body,starts_at,ends_at,active,updated_at) on public.dafati_notices to authenticated;
create policy notices_visible on public.dafati_notices for select to authenticated using(active and starts_at<=now() and ends_at>now() and exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled));
create policy notices_owner_read on public.dafati_notices for select to authenticated using(exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner'));
create policy notices_owner_insert on public.dafati_notices for insert to authenticated with check(exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner'));
create policy notices_owner_update on public.dafati_notices for update to authenticated using(exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner')) with check(exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner'));
create table public.dafati_notice_views(
 notice_id uuid references public.dafati_notices(id) on delete cascade,
 user_id uuid default auth.uid() references auth.users(id) on delete cascade,
 viewed_at timestamptz not null default now(),
 primary key(notice_id,user_id)
);
alter table public.dafati_notice_views enable row level security;
revoke all on public.dafati_notice_views from public,anon,authenticated;
grant select on public.dafati_notice_views to authenticated;
grant insert(notice_id) on public.dafati_notice_views to authenticated;
create policy notice_views_self_read on public.dafati_notice_views for select to authenticated using(user_id=(select auth.uid()));
create policy notice_views_owner_read on public.dafati_notice_views for select to authenticated using(exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner'));
create policy notice_views_self_insert on public.dafati_notice_views for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled) and exists(select 1 from public.dafati_notices n where n.id=notice_id and n.active and n.starts_at<=now() and n.ends_at>now()));
create index dafati_notice_views_user on public.dafati_notice_views(user_id);
create function public.dafati_notice_counts() returns table(notice_id uuid,views bigint) language sql stable security invoker set search_path='' as $$select v.notice_id,count(*) from public.dafati_notice_views v where exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner') group by v.notice_id$$;
revoke all on function public.dafati_notice_counts() from public,anon,authenticated;
grant execute on function public.dafati_notice_counts() to authenticated;