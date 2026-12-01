-- =====================================================================
-- R93 - CONFIGURAÇÕES E CONTAS (permissões, encargos, auditoria) - Portal Rocha
-- Como usar: Supabase > SQL Editor > New query > cole TUDO > Run.
-- Rode DEPOIS de portal-supabase.sql, espelho-vendas.sql e financeiro.sql.
-- Pode rodar mais de uma vez.
--
-- O que faz:
--  - cria o setor "desenvolvedor" (junto com a diretoria, é quem muda permissões);
--  - portal_permissoes: o que cada pessoa pode ver ou mexer (só o que difere do padrão do setor);
--  - fin_config: multa, juros e carência de atraso, cadastrados pelo diretor;
--  - portal_auditoria: quem mudou permissões, encargos e empreendimentos.
-- Segurança: RLS ligado e sem políticas públicas. Só o servidor do portal lê e grava.
-- =====================================================================

alter table public.portal_equipe drop constraint if exists portal_equipe_setor_check;
alter table public.portal_equipe add constraint portal_equipe_setor_check
  check (setor in ('diretoria', 'desenvolvedor', 'marketing', 'equipe'));

create table if not exists public.portal_permissoes (
  pessoa_id uuid primary key references public.portal_equipe (id) on delete cascade,
  -- {"financeiro_ver": true, "espelho_editar": false, ...}  (só o que muda em relação ao setor)
  ajustes jsonb not null default '{}'::jsonb check (jsonb_typeof(ajustes) = 'object'),
  atualizado_por uuid references public.portal_equipe (id) on delete set null,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.fin_config (
  id smallint primary key default 1 check (id = 1),
  multa_pct numeric(5,2) not null check (multa_pct between 0 and 20),
  juros_mes_pct numeric(5,2) not null check (juros_mes_pct between 0 and 10),
  carencia_dias smallint not null default 0 check (carencia_dias between 0 and 60),
  atualizado_por uuid references public.portal_equipe (id) on delete set null,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.portal_auditoria (
  id bigint generated always as identity primary key,
  acao text not null check (char_length(acao) between 2 and 40),
  alvo text not null default '',
  antes jsonb not null default '{}'::jsonb,
  depois jsonb not null default '{}'::jsonb,
  pessoa_id uuid,
  pessoa_nome text not null default '',
  em timestamptz not null default now()
);
create index if not exists portal_auditoria_em_idx on public.portal_auditoria (em desc);

drop trigger if exists portal_permissoes_atualizado_em on public.portal_permissoes;
create trigger portal_permissoes_atualizado_em before update on public.portal_permissoes
  for each row execute function public.portal_tocar_atualizado_em();
drop trigger if exists fin_config_atualizado_em on public.fin_config;
create trigger fin_config_atualizado_em before update on public.fin_config
  for each row execute function public.portal_tocar_atualizado_em();

alter table public.portal_permissoes enable row level security;
alter table public.fin_config enable row level security;
alter table public.portal_auditoria enable row level security;
revoke all on public.portal_permissoes, public.fin_config, public.portal_auditoria from anon, authenticated;

-- Para virar desenvolvedor (troque o e-mail):
-- update public.portal_equipe set setor = 'desenvolvedor' where email = 'dev@exemplo.com.br';
