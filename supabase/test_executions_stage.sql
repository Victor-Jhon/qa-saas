-- QA Hub: etapa de criacao do historico append-only de execucoes.
-- Revisar e executar manualmente no SQL Editor do Supabase.
-- Nao cria trigger, nao altera test_cases.status e nao altera dados existentes.

begin;

do $$
begin
  if to_regclass('public.test_executions') is not null then
    raise exception 'Etapa interrompida: public.test_executions ja existe. Revise o estado antes de continuar.';
  end if;
end;
$$;

create table public.test_executions (
  id uuid primary key default gen_random_uuid(),
  test_case_id uuid not null
    references public.test_cases(id)
    on delete restrict,
  test_case_title text not null,
  result text not null
    check (result in ('passou', 'falhou', 'pendente')),
  executed_at timestamptz not null default clock_timestamp(),
  executed_by uuid not null default auth.uid(),
  observations text
);

create index test_executions_case_date_idx
  on public.test_executions (test_case_id, executed_at desc, id desc);

alter table public.test_executions enable row level security;

-- O historico herda o acesso do projeto atual do cenario.
create policy test_executions_select_project_owner
  on public.test_executions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.test_cases as tc
      join public.projects as p
        on lower(p.id::text) = lower(btrim(tc.project_id))
      where tc.id = test_executions.test_case_id
        and p.owner_id = (select auth.uid())
    )
  );

create policy test_executions_insert_project_owner
  on public.test_executions
  for insert
  to authenticated
  with check (
    executed_by = (select auth.uid())
    and exists (
      select 1
      from public.test_cases as tc
      join public.projects as p
        on lower(p.id::text) = lower(btrim(tc.project_id))
      where tc.id = test_executions.test_case_id
        and p.owner_id = (select auth.uid())
    )
  );

-- Libera somente leitura e insercao dos campos enviados pelo frontend.
-- id, executed_at e executed_by ficam sob defaults do banco.
revoke all privileges on table public.test_executions
  from public, anon, authenticated;

grant select on table public.test_executions to authenticated;
grant insert (test_case_id, test_case_title, result, observations)
  on public.test_executions to authenticated;

commit;
