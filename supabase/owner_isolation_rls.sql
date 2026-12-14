-- QA Hub: etapa de isolamento por proprietario para projects e test_cases.
-- Revisar e executar manualmente no SQL Editor do Supabase.
-- Mantem test_cases.project_id como TEXT e nao altera dados existentes.
-- Substitui as politicas atuais destas duas tabelas para evitar que uma
-- politica permissiva antiga amplie o acesso (politicas permissivas usam OR).

begin;

-- Falha sem alterar as politicas se houver dados ainda sem proprietario
-- ou cenarios que nao possam herdar a autorizacao de um projeto.
do $$
begin
  if exists (
    select 1 from public.projects where owner_id is null
  ) then
    raise exception 'Etapa interrompida: ainda existem projetos sem owner_id.';
  end if;

  if exists (
    select 1
    from public.test_cases as tc
    where not exists (
      select 1
      from public.projects as p
      where lower(p.id::text) = lower(btrim(tc.project_id))
    )
  ) then
    raise exception 'Etapa interrompida: existem cenarios sem projeto correspondente.';
  end if;
end;
$$;

-- Remove as politicas anteriores dessas tabelas para que as regras abaixo
-- sejam a unica fonte de autorizacao por RLS.
do $$
declare
  v_policy record;
begin
  for v_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('projects', 'test_cases')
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

revoke all privileges on table public.projects, public.test_cases
  from public, anon, authenticated;
grant select, insert, update, delete on table public.projects, public.test_cases
  to authenticated;

-- Novos projetos criados pelo frontend atual recebem o usuario autenticado.
-- O WITH CHECK abaixo impede que o cliente informe outro proprietario.
alter table public.projects
  alter column owner_id set default auth.uid();

alter table public.projects enable row level security;
alter table public.test_cases enable row level security;

create policy projects_select_owner
  on public.projects for select to authenticated
  using (owner_id = (select auth.uid()));

create policy projects_insert_owner
  on public.projects for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy projects_update_owner
  on public.projects for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy projects_delete_owner
  on public.projects for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy test_cases_select_project_owner
  on public.test_cases for select to authenticated
  using (
    exists (
      select 1
      from public.projects as p
      where lower(p.id::text) = lower(btrim(test_cases.project_id))
        and p.owner_id = (select auth.uid())
    )
  );

create policy test_cases_insert_project_owner
  on public.test_cases for insert to authenticated
  with check (
    exists (
      select 1
      from public.projects as p
      where lower(p.id::text) = lower(btrim(test_cases.project_id))
        and p.owner_id = (select auth.uid())
    )
  );

create policy test_cases_update_project_owner
  on public.test_cases for update to authenticated
  using (
    exists (
      select 1
      from public.projects as p
      where lower(p.id::text) = lower(btrim(test_cases.project_id))
        and p.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.projects as p
      where lower(p.id::text) = lower(btrim(test_cases.project_id))
        and p.owner_id = (select auth.uid())
    )
  );

create policy test_cases_delete_project_owner
  on public.test_cases for delete to authenticated
  using (
    exists (
      select 1
      from public.projects as p
      where lower(p.id::text) = lower(btrim(test_cases.project_id))
        and p.owner_id = (select auth.uid())
    )
  );

commit;

-- Em caso de sucesso, valide a etapa antes de continuar a migracao.
