-- Amélie · salvar na nuvem
-- Cole tudo isto no SQL Editor do Supabase e clique em "Run".

create table if not exists public.amelie_dados (
  chave text primary key,
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

-- Ninguém lê nem grava a tabela diretamente: só pelas duas funções abaixo.
alter table public.amelie_dados enable row level security;

create or replace function public.amelie_carregar(p_chave text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select dados from public.amelie_dados where chave = p_chave;
$$;

create or replace function public.amelie_salvar(p_chave text, p_dados jsonb)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  t timestamptz;
begin
  if p_chave is null or length(p_chave) <> 64 then
    raise exception 'chave inválida';
  end if;
  if pg_column_size(p_dados) > 500000 then
    raise exception 'dados grandes demais';
  end if;
  insert into public.amelie_dados (chave, dados, atualizado_em)
  values (p_chave, p_dados, now())
  on conflict (chave) do update
    set dados = excluded.dados, atualizado_em = now()
  returning atualizado_em into t;
  return t;
end;
$$;

revoke all on function public.amelie_carregar(text) from public;
revoke all on function public.amelie_salvar(text, jsonb) from public;
grant execute on function public.amelie_carregar(text) to anon;
grant execute on function public.amelie_salvar(text, jsonb) to anon;
