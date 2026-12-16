-- Cria projetos usando a identidade da sessao validada pelo Supabase.
-- Execute no SQL Editor do projeto antes de usar a criacao via RPC no app.

begin;

create or replace function public.create_project(
  p_name text,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_actor_id uuid := auth.uid();
  v_project_id uuid;
begin
  if v_actor_id is null then
    raise exception 'Autenticacao obrigatoria.'
      using errcode = '42501';
  end if;

  if p_name is null or btrim(p_name) = '' then
    raise exception 'O nome do projeto e obrigatorio.'
      using errcode = '22023';
  end if;

  insert into public.projects (name, description, owner_id)
  values (p_name, p_description, v_actor_id)
  returning id into v_project_id;

  return v_project_id;
end;
$$;

revoke all on function public.create_project(text, text)
  from public, anon, authenticated;
grant execute on function public.create_project(text, text)
  to authenticated;

commit;
