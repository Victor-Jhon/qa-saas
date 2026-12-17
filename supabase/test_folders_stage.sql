-- QA Hub: adiciona uma categoria/pasta opcional a cada cenario.
-- Execute no SQL Editor do Supabase antes de criar ou organizar pastas.

begin;

alter table public.test_cases
  add column if not exists folder_name text;

-- O compartilhamento concede escrita em colunas especificas de test_cases.
-- Liberar a nova coluna mantem o mesmo escopo para criar e organizar cenarios.
grant insert (folder_name) on table public.test_cases to authenticated;
grant update (folder_name) on table public.test_cases to authenticated;

commit;
