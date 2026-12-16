begin;

create or replace function public.list_project_people_with_avatars(p_project_id uuid)
returns table (
  person_user_id uuid,
  person_name text,
  person_email text,
  is_owner boolean,
  person_avatar_url text
)
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_owner_id uuid;
  v_actor_id uuid := auth.uid();
begin
  select p.owner_id
    into v_owner_id
  from public.projects as p
  where p.id = p_project_id
    and p.deleted_at is null;

  if not found or v_actor_id is null or (
    v_owner_id is distinct from v_actor_id
    and not exists (
      select 1
      from public.project_members as actor_membership
      where actor_membership.project_id = p_project_id
        and actor_membership.user_id = v_actor_id
    )
  ) then
    raise exception 'Projeto nao encontrado ou usuario sem permissao.'
      using errcode = '42501';
  end if;

  return query
  select
    owner_user.id,
    coalesce(
      nullif(btrim(owner_user.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(owner_user.raw_user_meta_data ->> 'name'), ''),
      owner_user.email
    )::text,
    owner_user.email::text,
    true,
    nullif(btrim(owner_user.raw_user_meta_data ->> 'avatar_url'), '')::text
  from auth.users as owner_user
  where owner_user.id = v_owner_id

  union all

  select
    member_user.id,
    coalesce(
      nullif(btrim(member_user.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(member_user.raw_user_meta_data ->> 'name'), ''),
      member_user.email
    )::text,
    member_user.email::text,
    false,
    nullif(btrim(member_user.raw_user_meta_data ->> 'avatar_url'), '')::text
  from public.project_members as pm
  join auth.users as member_user on member_user.id = pm.user_id
  where pm.project_id = p_project_id
  order by 4 desc, 2 asc;
end;
$$;

revoke all on function public.list_project_people_with_avatars(uuid)
  from public, anon, authenticated;
grant execute on function public.list_project_people_with_avatars(uuid)
  to authenticated;

commit;
