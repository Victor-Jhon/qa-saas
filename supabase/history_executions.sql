-- QA Hub: histórico de execuções.
-- Proposta para revisão; este arquivo não foi executado.
-- Confirme antes que public.test_cases.id seja uuid.
-- Não altera nem cria políticas RLS. Revise o acesso da nova tabela antes de aplicar.

create table public.test_executions (
  id uuid primary key default gen_random_uuid(),
  test_case_id uuid references public.test_cases(id) on delete set null,
  test_case_title text not null,
  result text not null
    check (result in ('passou', 'falhou', 'pendente')),
  executed_at timestamptz not null default now(),
  observations text
);

create index test_executions_case_date_idx
  on public.test_executions (test_case_id, executed_at desc);

create function public.sync_test_case_status_from_execution()
returns trigger
language plpgsql
as $$
begin
  if new.test_case_id is not null then
    update public.test_cases
    set status = new.result
    where id = new.test_case_id;
  end if;

  return new;
end;
$$;

create trigger test_execution_updates_case_status
after insert on public.test_executions
for each row
execute function public.sync_test_case_status_from_execution();
