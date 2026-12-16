-- QA Hub: exclusao permanente de projetos arquivados e dados vinculados.
-- Revisar e executar manualmente no SQL Editor do Supabase.
-- Exige proprietario, projeto arquivado e ausencia de membros.

begin;

create or replace function public.permanently_delete_archived_project(
  p_project_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_owner_id uuid;
  v_deleted_at timestamptz;
  v_auth_method text;
  v_password_auth_at bigint;
begin
  if auth.uid() is null then
    raise exception 'Autenticacao obrigatoria.' using errcode = '42501';
  end if;

  v_auth_method := auth.jwt() #>> '{amr,0,method}';
  v_password_auth_at := nullif(auth.jwt() #>> '{amr,0,timestamp}', '')::bigint;
  if v_auth_method is distinct from 'password'
    or v_password_auth_at is null
    or v_password_auth_at < extract(epoch from now() - interval '5 minutes')::bigint then
    raise exception 'Confirme sua senha antes de excluir permanentemente o projeto.'
      using errcode = '42501';
  end if;

  select p.owner_id, p.deleted_at
    into v_owner_id, v_deleted_at
  from public.projects as p
  where p.id = p_project_id
  for update;

  if not found then
    raise exception 'Projeto nao encontrado.' using errcode = 'P0002';
  end if;

  if v_owner_id is distinct from auth.uid() then
    raise exception 'Voce nao e proprietario deste projeto.' using errcode = '42501';
  end if;

  if v_deleted_at is null then
    raise exception 'Arquive o projeto antes de exclui-lo permanentemente.' using errcode = '23514';
  end if;

  if exists (
    select 1
    from public.project_members as pm
    where pm.project_id = p_project_id
  ) then
    raise exception 'Remova todos os membros antes de excluir permanentemente o projeto.'
      using errcode = '23514';
  end if;

  -- Bloqueia novas execucoes e cenarios ate o fim da exclusao.
  lock table public.test_executions in share row exclusive mode;
  lock table public.test_cases in share row exclusive mode;

  -- O historico e os cenarios pertencem ao projeto e sao removidos na mesma transacao.
  delete from public.test_executions as execution
  using public.test_cases as test_case
  where execution.test_case_id = test_case.id
    and lower(btrim(test_case.project_id)) = lower(p_project_id::text);

  delete from public.test_cases as test_case
  where lower(btrim(test_case.project_id)) = lower(p_project_id::text);

  -- Remove somente o mapeamento auxiliar para satisfazer sua FK RESTRICT.
  delete from public.project_owner_backfill as m
  where m.project_id = p_project_id;

  delete from public.projects as p
  where p.id = p_project_id
    and p.owner_id = auth.uid()
    and p.deleted_at is not null;

  if not found then
    raise exception 'Projeto nao foi excluido; nenhuma alteracao foi confirmada.'
      using errcode = '40001';
  end if;
end;
$$;

revoke all on function public.permanently_delete_archived_project(uuid)
  from public, anon, authenticated;
grant execute on function public.permanently_delete_archived_project(uuid)
  to authenticated;

create or replace function public.leave_project(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_actor_id uuid := auth.uid();
begin
  if v_actor_id is null then
    raise exception 'Autenticacao obrigatoria.' using errcode = '42501';
  end if;

  delete from public.project_members as pm
  using public.projects as p
  where pm.project_id = p_project_id
    and pm.user_id = v_actor_id
    and p.id = pm.project_id
    and p.deleted_at is null;

  if not found then
    raise exception 'Voce nao e membro ativo deste projeto.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.leave_project(uuid)
  from public, anon, authenticated;
grant execute on function public.leave_project(uuid)
  to authenticated;

commit;
