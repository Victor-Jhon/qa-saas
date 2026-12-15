-- QA Hub: project activity notifications for owners and current members.
-- Review and run once in the Supabase SQL Editor after project_sharing_stage.sql.

begin;

do $$
begin
  if to_regclass('public.project_notifications') is not null then
    raise exception 'Etapa interrompida: public.project_notifications ja existe. Revise o estado antes de continuar.';
  end if;
end;
$$;

create table public.project_notifications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  project_name text not null,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_name text not null,
  event_type text not null,
  summary text not null,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz
);

create index project_notifications_recipient_date_idx
  on public.project_notifications (recipient_id, created_at desc);
create index project_notifications_unread_idx
  on public.project_notifications (recipient_id)
  where read_at is null;

alter table public.project_notifications enable row level security;
revoke all privileges on table public.project_notifications
  from public, anon, authenticated;
grant select on table public.project_notifications to authenticated;
grant update (read_at) on table public.project_notifications to authenticated;

create policy project_notifications_select_self
  on public.project_notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy project_notifications_update_self
  on public.project_notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

create function public.emit_project_notification(
  p_project_id uuid,
  p_event_type text,
  p_summary text,
  p_actor_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_project_name text;
  v_owner_id uuid;
  v_actor_name text;
  v_recipient record;
begin
  select p.name, p.owner_id
    into v_project_name, v_owner_id
  from public.projects as p
  where p.id = p_project_id;

  if not found then
    return;
  end if;

  -- Ordinary activity is recorded only after a project has been shared.
  -- Membership events are included even when the last member is removed.
  if p_event_type not in ('member_added', 'member_removed') and not exists (
    select 1 from public.project_members as pm where pm.project_id = p_project_id
  ) then
    return;
  end if;

  select coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
    u.email,
    'Uma pessoa'
  )
    into v_actor_name
  from auth.users as u
  where u.id = p_actor_id;
  v_actor_name := coalesce(v_actor_name, 'Uma pessoa');

  for v_recipient in
    select participants.user_id
    from (
      select v_owner_id as user_id
      union
      select pm.user_id
      from public.project_members as pm
      where pm.project_id = p_project_id
    ) as participants
    where participants.user_id is not null
  loop
    insert into public.project_notifications (
      project_id, project_name, recipient_id, actor_name,
      event_type, summary
    ) values (
      p_project_id, v_project_name, v_recipient.user_id, v_actor_name,
      p_event_type, p_summary
    );
  end loop;
end;
$$;

create function public.notify_project_membership_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_target_name text;
begin
  if tg_op = 'INSERT' then
    select coalesce(
      nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
      u.email,
      'uma pessoa'
    ) into v_target_name
    from auth.users as u where u.id = new.user_id;

    perform public.emit_project_notification(
      new.project_id, 'member_added',
      'adicionou ' || coalesce(v_target_name, 'uma pessoa') || ' ao projeto',
      new.invited_by
    );
    return new;
  end if;

  select coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
    u.email,
    'uma pessoa'
  ) into v_target_name
  from auth.users as u where u.id = old.user_id;

  perform public.emit_project_notification(
    old.project_id, 'member_removed',
    'removeu ' || coalesce(v_target_name, 'uma pessoa') || ' do projeto',
    auth.uid()
  );
  return old;
end;
$$;

create trigger project_member_added_notification
  after insert on public.project_members
  for each row execute function public.notify_project_membership_change();
create trigger project_member_removed_notification
  after delete on public.project_members
  for each row execute function public.notify_project_membership_change();

create function public.notify_project_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if old.name is distinct from new.name then
    perform public.emit_project_notification(
      new.id, 'project_renamed', 'renomeou o projeto para "' || new.name || '"', auth.uid()
    );
  elsif old.description is distinct from new.description then
    perform public.emit_project_notification(
      new.id, 'project_updated', 'atualizou a descrição do projeto', auth.uid()
    );
  elsif old.deleted_at is distinct from new.deleted_at then
    perform public.emit_project_notification(
      new.id,
      case when new.deleted_at is null then 'project_restored' else 'project_archived' end,
      case when new.deleted_at is null then 'restaurou o projeto' else 'arquivou o projeto' end,
      auth.uid()
    );
  else
    return new;
  end if;
  return new;
end;
$$;

create trigger project_updated_notification
  after update on public.projects
  for each row execute function public.notify_project_change();

create function public.notify_test_case_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_project_text text;
  v_project_id uuid;
  v_title text;
  v_event_type text;
  v_summary text;
begin
  if tg_op = 'DELETE' then
    v_project_text := old.project_id;
    v_title := old.title;
    v_event_type := 'test_deleted';
    v_summary := 'removeu o cenário "' || coalesce(v_title, 'sem título') || '"';
  elsif tg_op = 'INSERT' then
    v_project_text := new.project_id;
    v_title := new.title;
    v_event_type := 'test_created';
    v_summary := 'adicionou o cenário "' || coalesce(v_title, 'sem título') || '"';
  else
    if old.title is not distinct from new.title
      and old.notes is not distinct from new.notes
      and old.project_id is not distinct from new.project_id then
      return new;
    end if;
    v_project_text := new.project_id;
    v_title := new.title;
    v_event_type := 'test_updated';
    v_summary := 'atualizou o cenário "' || coalesce(v_title, 'sem título') || '"';
  end if;

  select p.id into v_project_id
  from public.projects as p
  where lower(p.id::text) = lower(btrim(v_project_text));

  if v_project_id is not null then
    perform public.emit_project_notification(v_project_id, v_event_type, v_summary, auth.uid());
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger test_case_activity_notification
  after insert or update or delete on public.test_cases
  for each row execute function public.notify_test_case_change();

create function public.notify_test_execution()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_project_text text;
  v_project_id uuid;
  v_summary text;
begin
  select tc.project_id into v_project_text
  from public.test_cases as tc
  where tc.id = new.test_case_id;

  select p.id into v_project_id
  from public.projects as p
  where lower(p.id::text) = lower(btrim(v_project_text));

  if v_project_id is not null then
    if new.result = 'falhou' then
      v_summary := 'registrou uma falha no cenário "' || new.test_case_title || '"';
    else
      v_summary := 'registrou resultado ' || new.result || ' no cenário "' || new.test_case_title || '"';
    end if;
    perform public.emit_project_notification(
      v_project_id, 'test_execution', v_summary, new.executed_by
    );
  end if;
  return new;
end;
$$;

create trigger test_execution_activity_notification
  after insert on public.test_executions
  for each row execute function public.notify_test_execution();

revoke all on function public.emit_project_notification(uuid, text, text, uuid)
  from public, anon, authenticated;
revoke all on function public.notify_project_membership_change()
  from public, anon, authenticated;
revoke all on function public.notify_project_change()
  from public, anon, authenticated;
revoke all on function public.notify_test_case_change()
  from public, anon, authenticated;
revoke all on function public.notify_test_execution()
  from public, anon, authenticated;

commit;
