-- QA Hub: public profile photos and authenticated account deletion.
-- Review and run in the Supabase SQL Editor before enabling these UI actions.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-photos',
  'profile-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists profile_photos_insert_own on storage.objects;
create policy profile_photos_insert_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists profile_photos_update_own on storage.objects;
create policy profile_photos_update_own
  on storage.objects for update to authenticated
  using (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists profile_photos_delete_own on storage.objects;
create policy profile_photos_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create or replace function public.delete_account_data(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'Operacao nao autorizada.' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'Conta invalida.' using errcode = '22004';
  end if;

  -- Remove account and owned-project notifications before membership triggers
  -- can create new activity rows during cleanup.
  if to_regclass('public.project_notifications') is not null then
    execute $sql$
      delete from public.project_notifications
      where recipient_id = $1
         or project_id in (select id from public.projects where owner_id = $1)
    $sql$ using p_user_id;
  end if;

  -- The transfer table deliberately keeps historical IDs without foreign keys.
  if to_regclass('public.project_owner_transfers') is not null then
    execute $sql$
      delete from public.project_owner_transfers
      where previous_owner_id = $1
         or new_owner_id = $1
         or transferred_by = $1
         or project_id in (select id from public.projects where owner_id = $1)
    $sql$ using p_user_id;
  end if;

  -- This legacy mapping uses RESTRICT when a project is deleted.
  if to_regclass('public.project_owner_backfill') is not null then
    execute $sql$
      delete from public.project_owner_backfill
      where project_id in (select id from public.projects where owner_id = $1)
    $sql$ using p_user_id;
  end if;

  -- Remove memberships both on owned projects and on projects shared by others.
  if to_regclass('public.project_members') is not null then
    execute $sql$
      delete from public.project_members
      where user_id = $1
         or invited_by = $1
         or project_id in (select id from public.projects where owner_id = $1)
    $sql$ using p_user_id;
  end if;

  -- test_cases.project_id is TEXT and has no project FK; execution rows also
  -- restrict test-case deletion, so delete both levels explicitly first.
  delete from public.test_executions as execution
  using public.test_cases as test_case, public.projects as project
  where execution.test_case_id = test_case.id
    and lower(btrim(test_case.project_id)) = lower(project.id::text)
    and project.owner_id = p_user_id;

  delete from public.test_executions where executed_by = p_user_id;

  delete from public.test_cases as test_case
  using public.projects as project
  where lower(btrim(test_case.project_id)) = lower(project.id::text)
    and project.owner_id = p_user_id;

  delete from public.projects where owner_id = p_user_id;
end;
$$;

revoke all on function public.delete_account_data(uuid)
  from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid)
  to service_role;
