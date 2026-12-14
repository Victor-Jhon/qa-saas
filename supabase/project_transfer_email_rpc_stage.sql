-- QA Hub: permite ao proprietario iniciar a transferencia informando o email.
-- Revisar e executar manualmente depois de project_ownership_transfer_stage.sql.
-- A funcao interna valida novamente o usuario e grava a auditoria atomica.

begin;

do $$
begin
  if to_regprocedure('public.transfer_project_ownership_to_email(uuid,text)') is not null then
    raise exception 'Etapa interrompida: public.transfer_project_ownership_to_email(uuid,text) ja existe.';
  end if;
end;
$$;

create function public.transfer_project_ownership_to_email(
  p_project_id uuid,
  p_new_owner_email text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_actor_id uuid := auth.uid();
  v_current_owner_id uuid;
  v_new_owner_id uuid;
begin
  if v_actor_id is null then
    raise exception 'Autenticacao obrigatoria.' using errcode = '42501';
  end if;

  -- Confirma que o chamador e proprietario antes de consultar o email.
  select p.owner_id
    into v_current_owner_id
  from public.projects as p
  where p.id = p_project_id
  for update;

  if not found or v_current_owner_id is distinct from v_actor_id then
    raise exception 'Projeto nao encontrado ou usuario sem permissao.'
      using errcode = '42501';
  end if;

  if nullif(btrim(p_new_owner_email), '') is null then
    raise exception 'Informe o email da conta de destino.' using errcode = '22004';
  end if;

  select u.id
    into v_new_owner_id
  from auth.users as u
  where lower(u.email) = lower(btrim(p_new_owner_email));

  if not found then
    raise exception 'Nao foi encontrada uma conta com esse email.'
      using errcode = '22023';
  end if;

  perform public.transfer_project_ownership(p_project_id, v_new_owner_id);
end;
$$;

revoke all on function public.transfer_project_ownership_to_email(uuid, text)
  from public, anon, authenticated;
grant execute on function public.transfer_project_ownership_to_email(uuid, text)
  to authenticated;

commit;
