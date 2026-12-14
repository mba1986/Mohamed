-- Dafati V6 foundation. Apply in a NEW Supabase project after review.
begin;
create schema if not exists dafati_private;
revoke all on schema dafati_private from public;
grant usage on schema dafati_private to authenticated;
create table public.dafati_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null default 'user' check(role in ('user','owner')),
 enabled boolean not null default true,
 created_at timestamptz not null default now()
);
alter table public.dafati_profiles enable row level security;
revoke all on public.dafati_profiles from public, anon, authenticated;
grant select on public.dafati_profiles to authenticated;
create policy profile_self on public.dafati_profiles for select to authenticated using (user_id=(select auth.uid()));
create function dafati_private.new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.dafati_profiles(user_id) values(new.id) on conflict do nothing;
 return new;
end $$;
revoke all on function dafati_private.new_user() from public, anon, authenticated;
create trigger dafati_new_user after insert on auth.users for each row execute function dafati_private.new_user();
insert into public.dafati_profiles(user_id) select id from auth.users on conflict do nothing;
create function dafati_private.active_user() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.dafati_profiles where user_id=(select auth.uid()) and enabled);
$$;
revoke all on function dafati_private.active_user() from public, anon, authenticated;
grant execute on function dafati_private.active_user() to authenticated;
create table public.dafati_catalogs (
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 catalog jsonb not null check(jsonb_typeof(catalog)='object' and coalesce(catalog->>'version'='2',false) and coalesce(jsonb_typeof(catalog->'projects')='array',false) and not (catalog ? 'documents') and octet_length(catalog::text)<=5242880),
 revision bigint not null default 1,
 updated_at timestamptz not null default now()
);
alter table public.dafati_catalogs enable row level security;
revoke all on public.dafati_catalogs from public, anon, authenticated;
grant select on public.dafati_catalogs to authenticated;
grant insert(user_id,catalog), update(catalog) on public.dafati_catalogs to authenticated;
create policy catalog_read on public.dafati_catalogs for select to authenticated using (user_id=(select auth.uid()) and (select dafati_private.active_user()));
create policy catalog_insert on public.dafati_catalogs for insert to authenticated with check (user_id=(select auth.uid()) and (select dafati_private.active_user()));
create policy catalog_update on public.dafati_catalogs for update to authenticated using (user_id=(select auth.uid()) and (select dafati_private.active_user())) with check (user_id=(select auth.uid()) and (select dafati_private.active_user()));
create function dafati_private.bump_revision() returns trigger language plpgsql set search_path='' as $$
begin new.revision=old.revision+1; new.updated_at=now(); return new; end $$;
revoke all on function dafati_private.bump_revision() from public, anon, authenticated;
create trigger dafati_revision before update on public.dafati_catalogs for each row execute function dafati_private.bump_revision();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('dafati-documents','dafati-documents',false,15728640,array['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']);
create policy dafati_doc_read on storage.objects for select to authenticated using (bucket_id='dafati-documents' and (storage.foldername(name))[1]=(select auth.uid())::text and (select dafati_private.active_user()));
create policy dafati_doc_insert on storage.objects for insert to authenticated with check (bucket_id='dafati-documents' and (storage.foldername(name))[1]=(select auth.uid())::text and (select dafati_private.active_user()));
create policy dafati_doc_delete on storage.objects for delete to authenticated using (bucket_id='dafati-documents' and (storage.foldername(name))[1]=(select auth.uid())::text and (select dafati_private.active_user()));
-- Owner gets account metadata ONLY, never catalog or file access through this RPC.
create function dafati_private.dafati_list_users() returns table(user_id uuid,role text,enabled boolean,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.role='owner' and p.enabled) then raise exception 'not authorized' using errcode='42501'; end if;
 return query select p.user_id,p.role,p.enabled,p.created_at from public.dafati_profiles p order by p.created_at desc;
end $$;
create function dafati_private.dafati_set_user_enabled(target uuid, active boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.role='owner' and p.enabled) then raise exception 'not authorized' using errcode='42501'; end if;
 update public.dafati_profiles p set enabled=active where p.user_id=target and p.role='user';
 if not found then raise exception 'ordinary user not found'; end if;
end $$;
revoke all on function dafati_private.dafati_list_users() from public, anon, authenticated;
grant execute on function dafati_private.dafati_list_users() to authenticated;
revoke all on function dafati_private.dafati_set_user_enabled(uuid,boolean) from public, anon, authenticated;
grant execute on function dafati_private.dafati_set_user_enabled(uuid,boolean) to authenticated;
create function public.dafati_list_users() returns table(user_id uuid,role text,enabled boolean,created_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select * from dafati_private.dafati_list_users();
$$;
create function public.dafati_set_user_enabled(target uuid, active boolean) returns void
language sql security invoker set search_path='' as $$
 select dafati_private.dafati_set_user_enabled(target,active);
$$;
revoke all on function public.dafati_list_users() from public, anon, authenticated;
revoke all on function public.dafati_set_user_enabled(uuid,boolean) from public, anon, authenticated;
grant execute on function public.dafati_list_users() to authenticated;
grant execute on function public.dafati_set_user_enabled(uuid,boolean) to authenticated;
commit;
-- Owner provisioning is deliberately manual in trusted SQL editor after verifying the UUID:
-- update public.dafati_profiles set role='owner' where user_id='VERIFIED_OWNER_UUID';
