-- QA Hub: transferencia segura de propriedade com trilha de auditoria.
-- Revisar e executar manualmente no SQL Editor do Supabase.
-- Nenhum projeto e transferido por este script; ele cria tabela e funcao.

begin;

do $$
begin
  if to_regclass('public.project_owner_transfers') is not null then
    raise exception 'Etapa interrompida: public.project_owner_transfers ja existe. Revise o estado antes de continuar.';
  end if;

  if to_regprocedure('public.transfer_project_ownership(uuid,uuid)') is not null then
    raise exception 'Etapa interrompida: public.transfer_project_ownership(uuid,uuid) ja existe.';
  end if;
end;
$$;

create table public.project_owner_transfers (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  project_name text not null,
  previous_owner_id uuid not null,
  new_owner_id uuid not null,
  transferred_by uuid not null,
  transferred_at timestamptz not null default clock_timestamp(),
  check (previous_owner_id <> new_owner_id)
);

create index project_owner_transfers_project_date_idx
  on public.project_owner_transfers (project_id, transferred_at desc, id desc);

alter table public.project_owner_transfers enable row level security;

create policy project_owner_transfers_participant_read
  on public.project_owner_transfers
  for select
  to authenticated
  using (
    previous_owner_id = (select auth.uid())
    or new_owner_id = (select auth.uid())
    or transferred_by = (select auth.uid())
  );

revoke all privileges on table public.project_owner_transfers
  from public, anon, authenticated;
grant select on table public.project_owner_transfers to authenticated;

create function public.transfer_project_ownership(
  p_project_id uuid,
  p_new_owner_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_actor_id uuid := auth.uid();
  v_previous_owner_id uuid;
  v_project_name text;
begin
  if v_actor_id is null then
    raise exception 'Autenticacao obrigatoria.' using errcode = '42501';
  end if;

  if p_new_owner_id is null then
    raise exception 'O novo proprietario e obrigatorio.' using errcode = '22004';
  end if;

  -- Serializa transferencias concorrentes e confirma o proprietario atual.
  select p.owner_id, p.name
    into v_previous_owner_id, v_project_name
  from public.projects as p
  where p.id = p_project_id
  for update;

  if not found then
    raise exception 'Projeto nao encontrado.' using errcode = 'P0002';
  end if;

  if v_previous_owner_id is distinct from v_actor_id then
    raise exception 'Somente o proprietario atual pode transferir este projeto.'
      using errcode = '42501';
  end if;

  if p_new_owner_id = v_previous_owner_id then
    raise exception 'O novo proprietario ja e o proprietario atual.'
      using errcode = '22023';
  end if;

  if not exists (
    select 1 from auth.users as u where u.id = p_new_owner_id
  ) then
    raise exception 'O novo proprietario nao foi encontrado.'
      using errcode = '22023';
  end if;

  update public.projects as p
  set owner_id = p_new_owner_id
  where p.id = p_project_id
    and p.owner_id = v_actor_id;

  if not found then
    raise exception 'A propriedade do projeto nao foi alterada.'
      using errcode = '40001';
  end if;

  -- IDs ficam como snapshots sem FKs para preservar a auditoria
  -- mesmo se a conta ou o projeto forem removidos no futuro.
  insert into public.project_owner_transfers (
    project_id,
    project_name,
    previous_owner_id,
    new_owner_id,
    transferred_by
  ) values (
    p_project_id,
    v_project_name,
    v_previous_owner_id,
    p_new_owner_id,
    v_actor_id
  );
end;
$$;

revoke all on function public.transfer_project_ownership(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.transfer_project_ownership(uuid, uuid)
  to authenticated;

commit;
