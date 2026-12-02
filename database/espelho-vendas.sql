-- =====================================================================
-- R90 - ESPELHO DE VENDAS 3D (Portal Rocha)
-- Como usar: Supabase > SQL Editor > New query > cole TUDO > Run.
-- Rode DEPOIS de database/portal-supabase.sql (usa a tabela portal_equipe).
-- Pode rodar mais de uma vez: só cria o que ainda não existe e não apaga nada.
--
-- O que guarda:
--  - espelho_config: cada empreendimento, seus blocos/andares e as regras do site.
--  - espelho_unidades: uma linha por apartamento (preço, desconto, condição,
--    situação: disponível, reservado, vendido ou bloqueado).
--  - espelho_historico: tudo o que muda (quem, quando, antes e depois).
--
-- Segurança: igual ao resto do portal. RLS ligado e SEM políticas públicas.
-- Só o servidor do portal (chave service_role) lê e grava. O site público
-- recebe do servidor apenas situação, tipologia e, se a equipe permitir, o preço.
-- =====================================================================

create table if not exists public.espelho_config (
  empreendimento_id text primary key check (empreendimento_id ~ '^[a-z0-9-]{3,60}$'),
  nome text not null check (char_length(nome) between 2 and 80),
  -- [{"id":"A","nome":"Bloco A","andares":13,"terminacoes":8}]
  blocos jsonb not null default '[]'::jsonb,
  exibir_precos_site boolean not null default false,
  publicado_site boolean not null default false,       -- R100: disponibilidade aparece no site?
  vendas_abertas_site boolean not null default true,   -- R100: fechadas = tudo indisponível no site
  reserva_horas_padrao integer not null default 48 check (reserva_horas_padrao between 1 and 720),
  atualizado_por uuid references public.portal_equipe (id) on delete set null,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.espelho_unidades (
  id uuid primary key default gen_random_uuid(),
  empreendimento_id text not null references public.espelho_config (empreendimento_id) on delete cascade,
  bloco text not null check (bloco ~ '^[A-Z0-9]{1,3}$'),
  andar smallint not null check (andar between 0 and 80),
  terminacao smallint not null check (terminacao between 1 and 30),
  numero text not null check (char_length(numero) between 1 and 10),
  tipologia text not null check (char_length(tipologia) between 1 and 40),
  area_privativa numeric(8,2) check (area_privativa is null or area_privativa > 0),
  preco_tabela numeric(14,2) check (preco_tabela is null or preco_tabela >= 0),
  desconto_tipo text not null default 'nenhum' check (desconto_tipo in ('nenhum', 'percentual', 'valor')),
  desconto_valor numeric(14,2) not null default 0 check (desconto_valor >= 0),
  condicao text not null default '' check (char_length(condicao) <= 300),
  status text not null default 'disponivel' check (status in ('disponivel', 'reservado', 'vendido', 'bloqueado')),
  motivo_bloqueio text not null default '' check (char_length(motivo_bloqueio) <= 200),
  cliente text not null default '' check (char_length(cliente) <= 120),
  corretor text not null default '' check (char_length(corretor) <= 120),
  reserva_ate timestamptz,
  observacao text not null default '' check (char_length(observacao) <= 500),
  atualizado_por uuid references public.portal_equipe (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  unique (empreendimento_id, bloco, numero),
  unique (empreendimento_id, bloco, andar, terminacao)
);
create index if not exists espelho_unidades_emp_idx on public.espelho_unidades (empreendimento_id, bloco, andar);
create index if not exists espelho_unidades_status_idx on public.espelho_unidades (empreendimento_id, status);

create table if not exists public.espelho_historico (
  id bigint generated always as identity primary key,
  empreendimento_id text not null,
  unidade_id uuid references public.espelho_unidades (id) on delete cascade,
  acao text not null check (char_length(acao) between 2 and 40),
  antes jsonb not null default '{}'::jsonb,
  depois jsonb not null default '{}'::jsonb,
  pessoa_id uuid,
  pessoa_nome text not null default '',
  em timestamptz not null default now()
);
create index if not exists espelho_historico_unidade_idx on public.espelho_historico (unidade_id, em desc);
create index if not exists espelho_historico_emp_idx on public.espelho_historico (empreendimento_id, em desc);

drop trigger if exists espelho_unidades_atualizado_em on public.espelho_unidades;
create trigger espelho_unidades_atualizado_em before update on public.espelho_unidades
  for each row execute function public.portal_tocar_atualizado_em();
drop trigger if exists espelho_config_atualizado_em on public.espelho_config;
create trigger espelho_config_atualizado_em before update on public.espelho_config
  for each row execute function public.portal_tocar_atualizado_em();

alter table public.espelho_config enable row level security;
alter table public.espelho_unidades enable row level security;
alter table public.espelho_historico enable row level security;
revoke all on public.espelho_config, public.espelho_unidades, public.espelho_historico from anon, authenticated;

-- =====================================================================
-- CARGA INICIAL: Easy Rota do Mar
-- 2 blocos (A e B), 13 andares de apartamentos, 8 apartamentos por andar.
-- Numeração: andar + terminação (101, 102 ... 1308).
-- Terminações (book oficial): 1 e 8 Slim · 2 e 3 Premium · 6 e 7 Master · 4 e 5 Spazzio.
-- Preços ficam VAZIOS: a equipe preenche no portal (Espelho de vendas > Preço
-- ou Reajuste por andar/bloco). Ajuste nomes de bloco e numeração se for diferente.
-- =====================================================================
insert into public.espelho_config (empreendimento_id, nome, blocos)
values ('easy-rota-do-mar', 'Easy Rota do Mar',
  '[{"id":"A","nome":"Bloco A","andares":13,"terminacoes":8},{"id":"B","nome":"Bloco B","andares":13,"terminacoes":8}]'::jsonb)
on conflict (empreendimento_id) do nothing;

insert into public.espelho_unidades (empreendimento_id, bloco, andar, terminacao, numero, tipologia, area_privativa)
select 'easy-rota-do-mar', b.bloco, a.andar, t.terminacao,
       (a.andar * 100 + t.terminacao)::text,
       case when t.terminacao in (1, 8) then 'Slim'
            when t.terminacao in (2, 3) then 'Premium'
            when t.terminacao in (6, 7) then 'Master'
            else 'Spazzio' end,
       case when t.terminacao in (1, 8) then 39.19
            when t.terminacao in (2, 3) then 45.21
            when t.terminacao in (6, 7) then 47.91
            else 58.60 end
  from (values ('A'), ('B')) as b(bloco)
 cross join generate_series(1, 13) as a(andar)
 cross join generate_series(1, 8) as t(terminacao)
on conflict do nothing;

-- Conferência rápida (deve mostrar 208 disponíveis):
-- select status, count(*) from public.espelho_unidades where empreendimento_id = 'easy-rota-do-mar' group by status;
