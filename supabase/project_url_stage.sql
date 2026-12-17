-- QA Hub: adiciona um link externo ao projeto e atualiza a RPC de criacao.
-- Execute no SQL Editor do Supabase antes de usar o campo Link do projeto.

begin;

alter table public.projects
  add column if not exists project_url text;

create or replace function public.create_project(
  p_name text,
  p_description text default null,
  p_project_url text default null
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

  if p_project_url is not null and p_project_url !~* '^https?://' then
    raise exception 'O link do projeto precisa usar http ou https.'
      using errcode = '22023';
  end if;

  insert into public.projects (name, description, project_url, owner_id)
  values (p_name, p_description, nullif(btrim(p_project_url), ''), v_actor_id)
  returning id into v_project_id;

  return v_project_id;
end;
$$;

revoke all on function public.create_project(text, text, text)
  from public, anon, authenticated;
grant execute on function public.create_project(text, text, text)
  to authenticated;

commit;
