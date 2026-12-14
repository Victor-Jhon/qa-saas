-- QA Hub: sincroniza status do cenario a partir do historico append-only.
-- Revisar e executar manualmente no SQL Editor do Supabase.
-- O trigger nao altera o historico depois de inserido.

begin;

do $$
begin
  if to_regclass('public.test_executions') is null then
    raise exception 'Etapa interrompida: public.test_executions nao existe.';
  end if;

  if exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.test_executions'::regclass
      and not tgisinternal
      and tgname in (
        'test_executions_set_metadata',
        'test_execution_sync_case_status'
      )
  ) then
    raise exception 'Etapa interrompida: um dos triggers desta etapa ja existe.';
  end if;
end;
$$;

-- Timestamp e executor sempre vêm do contexto autenticado no banco.
create function public.set_test_execution_metadata()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog
as $$
declare
  v_locked_test_case_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Autenticacao obrigatoria.' using errcode = '42501';
  end if;

  -- Serializa execucoes deste cenario antes de atribuir a data. O lock e
  -- validado pela politica UPDATE de test_cases. NO KEY UPDATE e compativel
  -- com o KEY SHARE usado pela FK durante INSERTs concorrentes no historico.
  select tc.id
    into v_locked_test_case_id
  from public.test_cases as tc
  where tc.id = new.test_case_id
  for no key update;

  if not found then
    raise exception 'Cenario inexistente ou sem autorizacao para executa-lo.'
      using errcode = '42501';
  end if;

  new.executed_at := clock_timestamp();
  new.executed_by := auth.uid();
  return new;
end;
$$;

create trigger test_executions_set_metadata
before insert on public.test_executions
for each row
execute function public.set_test_execution_metadata();

-- O lock adquirido antes de atribuir executed_at permanece ate o fim da
-- transacao. O UPDATE abaixo continua sujeito aos grants e politicas RLS.
create function public.sync_test_case_status_from_execution()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog
as $$
declare
  v_latest_execution_id uuid;
  v_latest_result text;
  v_updated_rows bigint;
begin
  -- Em READ COMMITTED, enxerga a execucao confirmada pelo detentor anterior
  -- do lock no cenario.
  select e.id, e.result
    into v_latest_execution_id, v_latest_result
  from public.test_executions as e
  where e.test_case_id = new.test_case_id
  order by e.executed_at desc, e.id desc
  limit 1;

  if v_latest_execution_id = new.id then
    update public.test_cases as tc
    set status = v_latest_result
    where tc.id = new.test_case_id;

    get diagnostics v_updated_rows = row_count;
    if v_updated_rows <> 1 then
      raise exception 'Atualizacao do status nao autorizada ou cenario indisponivel.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger test_execution_sync_case_status
after insert on public.test_executions
for each row
execute function public.sync_test_case_status_from_execution();

-- As funcoes sao chamadas exclusivamente pelos triggers.
revoke all on function public.set_test_execution_metadata()
  from public, anon, authenticated;
revoke all on function public.sync_test_case_status_from_execution()
  from public, anon, authenticated;

commit;
