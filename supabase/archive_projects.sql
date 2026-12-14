-- QA Hub: exclusao permanente controlada de projetos arquivados.
-- Revisar e executar manualmente no SQL Editor do Supabase.
-- A funcao bloqueia a exclusao enquanto houver cenarios vinculados.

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
begin
  if auth.uid() is null then
    raise exception 'Autenticacao obrigatoria.' using errcode = '42501';
  end if;

  -- test_cases.project_id e TEXT sem FK; bloqueia escritas concorrentes
  -- enquanto validamos que nao existem cenarios ligados ao projeto.
  lock table public.test_cases in share row exclusive mode;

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
    from public.test_cases as tc
    where lower(btrim(tc.project_id)) = lower(p_project_id::text)
  ) then
    raise exception 'O projeto ainda possui cenarios. Remova ou mova-os por um fluxo aprovado antes da exclusao.'
      using errcode = '23503';
  end if;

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
