-- Beta 17 owner overview and audit, no access to project contents.
create table public.dafati_account_versions(
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 version text not null check(version ~ '^[0-9]{1,4}[.][0-9]{1,4}[.][0-9]{1,4}(-beta[.][0-9]{1,4})?$'),
 seen_at timestamptz not null default now()
);
alter table public.dafati_account_versions enable row level security;
revoke all on public.dafati_account_versions from public,anon,authenticated;
grant select on public.dafati_account_versions to authenticated;
grant insert(version,seen_at),update(version,seen_at) on public.dafati_account_versions to authenticated;
create policy versions_self_read on public.dafati_account_versions for select to authenticated using(user_id=(select auth.uid()));
create policy versions_owner_read on public.dafati_account_versions for select to authenticated using(exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner'));
create policy versions_self_insert on public.dafati_account_versions for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled));
create policy versions_self_update on public.dafati_account_versions for update to authenticated using(user_id=(select auth.uid()) and exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled)) with check(user_id=(select auth.uid()) and exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled));
create function public.dafati_version_counts() returns table(version text,accounts bigint) language sql stable security invoker set search_path='' as $$select v.version,count(*) from public.dafati_account_versions v join public.dafati_profiles p on p.user_id=v.user_id and p.enabled where exists(select 1 from public.dafati_profiles o where o.user_id=(select auth.uid()) and o.enabled and o.role='owner') group by v.version$$;
revoke all on function public.dafati_version_counts() from public,anon;
grant execute on function public.dafati_version_counts() to authenticated;
create table public.dafati_admin_events(
 id bigint generated always as identity primary key,
 happened_at timestamptz not null default now(),
 action text not null check(action in ('release','notice','registration','account_status')),
 target text not null check(char_length(target)<=120),
 state text not null check(char_length(state)<=40)
);
alter table public.dafati_admin_events enable row level security;
revoke all on public.dafati_admin_events from public,anon,authenticated;
grant select on public.dafati_admin_events to authenticated;
create policy admin_events_owner_read on public.dafati_admin_events for select to authenticated using(exists(select 1 from public.dafati_profiles p where p.user_id=(select auth.uid()) and p.enabled and p.role='owner'));
create function dafati_private.log_admin_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.dafati_profiles p where p.user_id=auth.uid() and p.enabled and p.role='owner') then return new;end if;
 if tg_table_name='dafati_releases' then insert into public.dafati_admin_events(action,target,state) values('release',new.version,case when new.archived then 'archived' when new.active then 'active' else 'draft' end);
 elsif tg_table_name='dafati_notices' then insert into public.dafati_admin_events(action,target,state) values('notice',new.id::text,case when new.active then 'active' else 'draft' end);
 elsif tg_table_name='dafati_settings' then insert into public.dafati_admin_events(action,target,state) values('registration','registration',new.registration_mode);
 elsif tg_table_name='dafati_profiles' then insert into public.dafati_admin_events(action,target,state) values('account_status',new.user_id::text,case when new.enabled then 'enabled' else 'disabled' end);
 end if;return new;
end$$;
revoke all on function dafati_private.log_admin_event() from public,anon,authenticated;
create trigger dafati_log_release after insert or update on public.dafati_releases for each row execute function dafati_private.log_admin_event();
create trigger dafati_log_notice after insert or update on public.dafati_notices for each row execute function dafati_private.log_admin_event();
create trigger dafati_log_registration after update of registration_mode on public.dafati_settings for each row when(old.registration_mode is distinct from new.registration_mode) execute function dafati_private.log_admin_event();
create trigger dafati_log_account_status after update of enabled on public.dafati_profiles for each row when(old.enabled is distinct from new.enabled) execute function dafati_private.log_admin_event();