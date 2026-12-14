-- Dafati V6 closed beta: additive only; no account or project deletion.
create table public.dafati_settings (
 id smallint primary key check(id=1),
 registration_mode text not null check(registration_mode in ('private','public','closed'))
);
insert into public.dafati_settings values (1,'private');
alter table public.dafati_settings enable row level security;
revoke all on public.dafati_settings from public,anon,authenticated;
grant select on public.dafati_settings to anon,authenticated;
grant update(registration_mode) on public.dafati_settings to authenticated;
create function dafati_private.is_owner() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.role='owner' and p.enabled);
$$;
revoke all on function dafati_private.is_owner() from public,anon,authenticated;
grant execute on function dafati_private.is_owner() to authenticated;
create policy settings_read on public.dafati_settings for select to anon,authenticated using (id=1);
create policy settings_owner_update on public.dafati_settings for update to authenticated using (id=1 and (select dafati_private.is_owner())) with check (id=1 and (select dafati_private.is_owner()));
alter table public.dafati_profiles add column approved_at timestamptz;
update public.dafati_profiles set approved_at=created_at where enabled;
create policy profiles_owner_metadata on public.dafati_profiles for select to authenticated using ((select dafati_private.is_owner()));
-- Closed rejects new account creation; private creates pending accounts.
-- Existing accounts and catalog rows never change when the mode changes.
create or replace function dafati_private.new_user() returns trigger language plpgsql security definer set search_path='' as $$
declare m text;
begin
 select registration_mode into m from public.dafati_settings where id=1;
 if m is null or m='closed' then raise exception 'Registration is closed' using errcode='42501'; end if;
 insert into public.dafati_profiles(user_id,enabled,approved_at) values(new.id,m='public',case when m='public' then now() else null end) on conflict do nothing;
 return new;
end $$;
create or replace function dafati_private.dafati_set_user_enabled(target uuid, active boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not dafati_private.is_owner() then raise exception 'not authorized' using errcode='42501'; end if;
 update public.dafati_profiles p set enabled=active,approved_at=case when active then coalesce(p.approved_at,now()) else p.approved_at end where p.user_id=target and p.role='user';
 if not found then raise exception 'ordinary user not found'; end if;
end $$;
create table public.dafati_feedback (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 category text not null check(category in ('suggestion','bug','design','general','security','data_loss')),
 title text not null check(char_length(btrim(title)) between 1 and 160),
 body text not null check(char_length(btrim(body)) between 1 and 4000),
 ai_review_consent boolean not null default false,
 status text not null default 'new' check(status in ('new','reviewing','accepted','deferred','declined','resolved')),
 created_at timestamptz not null default now()
);
create index dafati_feedback_created_idx on public.dafati_feedback(created_at desc);
create index dafati_feedback_user_idx on public.dafati_feedback(user_id);
alter table public.dafati_feedback enable row level security;
revoke all on public.dafati_feedback from public,anon,authenticated;
grant select on public.dafati_feedback to authenticated;
grant insert(id,user_id,category,title,body,ai_review_consent) on public.dafati_feedback to authenticated;
grant update(status) on public.dafati_feedback to authenticated;
create policy feedback_read on public.dafati_feedback for select to authenticated using ((select dafati_private.active_user()) and (user_id=(select auth.uid()) or (select dafati_private.is_owner())));
create policy feedback_submit on public.dafati_feedback for insert to authenticated with check (user_id=(select auth.uid()) and (select dafati_private.active_user()));
create policy feedback_owner_status on public.dafati_feedback for update to authenticated using ((select dafati_private.is_owner())) with check ((select dafati_private.is_owner()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('dafati-feedback-images','dafati-feedback-images',false,5242880,array['image/jpeg','image/png','image/webp']);
-- Path: user UUID/feedback UUID/filename. Only images intentionally submitted to feedback.
create policy feedback_image_read on storage.objects for select to authenticated using (
 bucket_id='dafati-feedback-images' and (select dafati_private.active_user()) and exists (
 select 1 from public.dafati_feedback f where f.id::text=(storage.foldername(name))[2] and f.user_id::text=(storage.foldername(name))[1] and (f.user_id=(select auth.uid()) or (select dafati_private.is_owner()))));
create policy feedback_image_insert on storage.objects for insert to authenticated with check (
 bucket_id='dafati-feedback-images' and (select dafati_private.active_user()) and (storage.foldername(name))[1]=(select auth.uid())::text and exists (
 select 1 from public.dafati_feedback f where f.id::text=(storage.foldername(name))[2] and f.user_id=(select auth.uid())));
-- No image overwrites. App should disclose owner access and AI text-review consent before submit.
