-- QA Hub + GitHub: vinculo de repositório e credenciais OAuth criptografadas.
-- Revisar e executar manualmente no SQL Editor do Supabase. Não rodar pelo app.

alter table public.projects
  add column if not exists github_owner text,
  add column if not exists github_repository text,
  add column if not exists github_branch text not null default 'main',
  add column if not exists github_reports_path text not null default 'qa-hub/reports';

create table if not exists public.github_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  github_login text not null,
  encrypted_access_token text not null,
  encrypted_refresh_token text,
  access_token_expires_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.github_connections enable row level security;
revoke all on public.github_connections from anon, authenticated, public;

comment on table public.github_connections is
  'Tokens GitHub criptografados; acesso exclusivo pelo servidor via SUPABASE_SECRET_KEY.';
