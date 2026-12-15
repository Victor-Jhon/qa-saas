-- QA Hub: compartilha projetos com contas existentes sem trocar o proprietario.
-- Revisar e executar manualmente no SQL Editor do Supabase.
-- A tabela atual test_cases.project_id e TEXT; os helpers tratam essa coluna.
-- Esta etapa substitui as politicas RLS de projects, test_cases e
-- test_executions pelas politicas de proprietario/membro descritas no plano.

begin;

do $$
begin
  if to_regclass('public.projects') is null
    or to_regclass('public.test_cases') is null
    or to_regclass('public.test_executions') is null then
    raise exception 'Etapa interrompida: projects, test_cases e test_executions precisam existir.';
  end if;

  if to_regclass('public.project_members') is not null then
    raise exception 'Etapa interrompida: public.project_members ja existe. Revise o estado antes de continuar.';
  end if;

  if exists (
    select 1 from public.projects where owner_id is null
  ) then
    raise exception 'Etapa interrompida: existem projetos sem owner_id.';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'projects'
      and column_name = 'deleted_at'
  ) then
    raise exception 'Etapa interrompida: projects.deleted_at nao existe.';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'test_cases'
      and column_name = 'project_id' and data_type = 'text'
  ) then
    raise exception 'Etapa interrompida: test_cases.project_id precisa ser TEXT.';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'test_executions'
      and column_name = 'executed_by'
  ) then
    raise exception 'Etapa interrompida: test_executions.executed_by nao existe. Aplique e valide a etapa correta do historico primeiro.';
  end if;

  if exists (
    select 1 from public.test_cases tc
    where not exists (
      select 1 from public.projects p
      where lower(p.id::text) = lower(btrim(tc.project_id))
    )
  ) then
    raise exception 'Etapa interrompida: existem cenarios sem projeto correspondente.';
  end if;

  if to_regprocedure('public.project_sharing_can_access(text)') is not null
    or to_regprocedure('public.project_sharing_is_owner(text)') is not null
    or to_regprocedure('public.share_project_with_email(uuid,text)') is not null
    or to_regprocedure('public.list_project_members(uuid)') is not null
    or to_regprocedure('public.remove_project_member(uuid,uuid)') is not null then
    raise exception 'Etapa interrompida: uma funcao desta etapa ja existe. Revise o estado antes de continuar.';
  end if;
end;
$$;

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'editor' check (role = 'editor'),
  invited_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create index project_members_user_project_idx
  on public.project_members (user_id, project_id);

alter table public.project_members enable row level security;
revoke all privileges on table public.project_members
  from public, anon, authenticated;
grant select on table public.project_members to authenticated;

create policy project_members_select_self
  on public.project_members for select to authenticated
  using (user_id = (select auth.uid()));

-- SECURITY DEFINER helpers avoid recursive RLS checks when a project policy
-- consults its membership rows. They expose only boolean access decisions.
create function public.project_sharing_is_owner(p_project_id text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select exists (
    select 1
    from public.projects as p
    where lower(p.id::text) = lower(btrim(p_project_id))
      and p.owner_id = (select auth.uid())
  );
$$;

create function public.project_sharing_can_access(p_project_id text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select exists (
    select 1
    from public.projects as p
    where lower(p.id::text) = lower(btrim(p_project_id))
      and (
        p.owner_id = (select auth.uid())
        or (
          p.deleted_at is null
          and exists (
            select 1
            from public.project_members as pm
            where pm.project_id = p.id
              and pm.user_id = (select auth.uid())
          )
        )
      )
  );
$$;

create function public.share_project_with_email(
  p_project_id uuid,
  p_email text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_actor_id uuid := auth.uid();
  v_owner_id uuid;
  v_member_id uuid;
begin
  if v_actor_id is null then
    raise exception 'Autenticacao obrigatoria.' using errcode = '42501';
  end if;

  select p.owner_id
    into v_owner_id
  from public.projects as p
  where p.id = p_project_id
    and p.deleted_at is null
  for update;

  if not found or v_owner_id is distinct from v_actor_id then
    raise exception 'Projeto nao encontrado ou usuario sem permissao.'
      using errcode = '42501';
  end if;

  if nullif(btrim(p_email), '') is null then
    raise exception 'Informe o email da conta que recebera acesso.'
      using errcode = '22004';
  end if;

  select u.id
    into v_member_id
  from auth.users as u
  where lower(u.email) = lower(btrim(p_email));

  if not found then
    raise exception 'Nao foi encontrada uma conta do QA Hub com esse email.'
      using errcode = '22023';
  end if;

  if v_member_id = v_actor_id then
    raise exception 'O proprietario ja tem acesso a este projeto.'
      using errcode = '22023';
  end if;

  insert into public.project_members (project_id, user_id, role, invited_by)
  values (p_project_id, v_member_id, 'editor', v_actor_id)
  on conflict (project_id, user_id) do nothing;
end;
$$;

create function public.list_project_members(p_project_id uuid)
returns table (
  member_user_id uuid,
  member_email text,
  member_role text,
  added_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_owner_id uuid;
begin
  select p.owner_id
    into v_owner_id
  from public.projects as p
  where p.id = p_project_id;

  if not found or v_owner_id is distinct from (select auth.uid()) then
    raise exception 'Projeto nao encontrado ou usuario sem permissao.'
      using errcode = '42501';
  end if;

  return query
  select pm.user_id, u.email::text, pm.role, pm.created_at
  from public.project_members as pm
  join auth.users as u on u.id = pm.user_id
  where pm.project_id = p_project_id
  order by pm.created_at asc;
end;
$$;

create function public.remove_project_member(
  p_project_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_owner_id uuid;
begin
  select p.owner_id
    into v_owner_id
  from public.projects as p
  where p.id = p_project_id
  for update;

  if not found or v_owner_id is distinct from (select auth.uid()) then
    raise exception 'Projeto nao encontrado ou usuario sem permissao.'
      using errcode = '42501';
  end if;

  if p_user_id = v_owner_id then
    raise exception 'O proprietario nao pode ser removido do projeto.'
      using errcode = '22023';
  end if;

  delete from public.project_members as pm
  where pm.project_id = p_project_id
    and pm.user_id = p_user_id;

  if not found then
    raise exception 'Essa conta nao e membro deste projeto.'
      using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.project_sharing_is_owner(text)
  from public, anon;
revoke all on function public.project_sharing_can_access(text)
  from public, anon;
revoke all on function public.share_project_with_email(uuid, text)
  from public, anon, authenticated;
revoke all on function public.list_project_members(uuid)
  from public, anon, authenticated;
revoke all on function public.remove_project_member(uuid, uuid)
  from public, anon, authenticated;

grant execute on function public.project_sharing_is_owner(text)
  to authenticated;
grant execute on function public.project_sharing_can_access(text)
  to authenticated;
grant execute on function public.share_project_with_email(uuid, text)
  to authenticated;
grant execute on function public.list_project_members(uuid)
  to authenticated;
grant execute on function public.remove_project_member(uuid, uuid)
  to authenticated;

-- Remove policy antiga: PostgreSQL combina politicas permissivas por OR.
do $$
declare
  v_policy record;
begin
  for v_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('projects', 'test_cases', 'test_executions')
  loop
    execute format(
      'drop policy %I on %I.%I',
      v_policy.policyname,
      v_policy.schemaname,
      v_policy.tablename
    );
  end loop;
end;
$$;

alter table public.projects enable row level security;
alter table public.test_cases enable row level security;
alter table public.test_executions enable row level security;
alter table public.projects alter column owner_id set default auth.uid();

revoke all privileges on table public.projects, public.test_cases
  from public, anon, authenticated;
grant select, insert, update, delete
  on table public.projects to authenticated;
grant select, delete on table public.test_cases to authenticated;
grant insert (title, notes, project_id, status)
  on table public.test_cases to authenticated;
grant update (title, notes, status)
  on table public.test_cases to authenticated;

revoke all privileges on table public.test_executions
  from public, anon, authenticated;
grant select on table public.test_executions to authenticated;
grant insert (test_case_id, test_case_title, result, observations)
  on table public.test_executions to authenticated;

-- A lista de projetos inclui projetos proprios e compartilhados ativos.
create policy projects_select_owner_or_member
  on public.projects for select to authenticated
  using (public.project_sharing_can_access(id::text));

create policy projects_insert_owner
  on public.projects for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy projects_update_owner
  on public.projects for update to authenticated
  using (public.project_sharing_is_owner(id::text))
  with check (public.project_sharing_is_owner(id::text));

create policy projects_delete_owner
  on public.projects for delete to authenticated
  using (public.project_sharing_is_owner(id::text));

create policy test_cases_select_project_access
  on public.test_cases for select to authenticated
  using (public.project_sharing_can_access(project_id));

create policy test_cases_insert_project_access
  on public.test_cases for insert to authenticated
  with check (public.project_sharing_can_access(project_id));

create policy test_cases_update_project_access
  on public.test_cases for update to authenticated
  using (public.project_sharing_can_access(project_id))
  with check (public.project_sharing_can_access(project_id));

create policy test_cases_delete_owner
  on public.test_cases for delete to authenticated
  using (exists (
    select 1
    from public.projects as p
    where lower(p.id::text) = lower(btrim(test_cases.project_id))
      and public.project_sharing_is_owner(p.id::text)
  ));

create policy test_executions_select_project_access
  on public.test_executions for select to authenticated
  using (exists (
    select 1
    from public.test_cases as tc
    where tc.id = test_executions.test_case_id
      and public.project_sharing_can_access(tc.project_id)
  ));

create policy test_executions_insert_project_access
  on public.test_executions for insert to authenticated
  with check (
    executed_by = (select auth.uid())
    and exists (
      select 1
      from public.test_cases as tc
      where tc.id = test_executions.test_case_id
        and public.project_sharing_can_access(tc.project_id)
    )
  );

commit;

-- Apos aplicar, verifique com duas contas diferentes: o proprietario e um membro.
-- Confirme a leitura, criacao de cenario, registro de execucao e remocao de acesso.
