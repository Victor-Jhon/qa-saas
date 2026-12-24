-- QA Hub: private image evidence attached to test executions.
-- Review and run manually in the Supabase SQL Editor before deploying the UI.

begin;

do $$
begin
  if to_regclass('public.test_executions') is null
    or to_regclass('public.test_cases') is null then
    raise exception 'Etapa interrompida: test_executions e test_cases precisam existir.';
  end if;
  if to_regprocedure('public.project_sharing_can_access(text)') is null then
    raise exception 'Etapa interrompida: aplique primeiro a etapa de compartilhamento de projetos.';
  end if;
end;
$$;

alter table public.test_executions
  add column if not exists evidence_image_path text;

grant insert (id, evidence_image_path)
  on table public.test_executions to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'execution-evidence',
  'execution-evidence',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists execution_evidence_insert_project_access on storage.objects;
create policy execution_evidence_insert_project_access
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'execution-evidence'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and exists (
      select 1
      from public.test_cases as tc
      where tc.id::text = (storage.foldername(name))[1]
        and public.project_sharing_can_access(tc.project_id)
    )
  );

drop policy if exists execution_evidence_select_project_access on storage.objects;
create policy execution_evidence_select_project_access
  on storage.objects for select to authenticated
  using (
    bucket_id = 'execution-evidence'
    and exists (
      select 1
      from public.test_executions as execution
      join public.test_cases as tc on tc.id = execution.test_case_id
      where execution.evidence_image_path = storage.objects.name
        and public.project_sharing_can_access(tc.project_id)
    )
  );

drop policy if exists execution_evidence_delete_own_upload on storage.objects;
create policy execution_evidence_delete_own_upload
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'execution-evidence'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and exists (
      select 1
      from public.test_cases as tc
      where tc.id::text = (storage.foldername(name))[1]
        and public.project_sharing_can_access(tc.project_id)
    )
  );

commit;
