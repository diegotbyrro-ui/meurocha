-- =====================================================================
-- R92 - FINANCEIRO DE VENDAS (contratos, parcelas, índices) - Portal Rocha
-- Como usar: Supabase > SQL Editor > New query > cole TUDO > Run.
-- Rode DEPOIS de database/portal-supabase.sql e database/espelho-vendas.sql.
-- Pode rodar mais de uma vez: só cria o que ainda não existe.
--
-- O que guarda:
--  - fin_contratos: o contrato de cada venda (cliente, valor, índice de correção, situação).
--  - fin_parcelas: o plano de pagamento (ato, mensais, intermediárias, chaves, financiamento)
--    e cada pagamento recebido.
--  - fin_indices: INCC, IPCA e IGP-M de cada mês, lançados pela equipe, para corrigir as parcelas.
--  - fin_historico: tudo o que muda (quem, quando, antes e depois).
--
-- Segurança: igual ao resto do portal. RLS ligado e SEM políticas públicas.
-- Só o servidor do portal (chave service_role) lê e grava. Corretores e site não acessam.
-- =====================================================================

create table if not exists public.fin_contratos (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique check (char_length(numero) between 3 and 40),
  empreendimento_id text not null references public.espelho_config (empreendimento_id) on delete restrict,
  unidade_id uuid not null references public.espelho_unidades (id) on delete restrict,
  cliente_nome text not null check (char_length(cliente_nome) between 2 and 120),
  cliente_documento text not null default '' check (cliente_documento ~ '^([0-9]{11}|[0-9]{14})?$'),
  cliente_email text not null default '' check (char_length(cliente_email) <= 120),
  cliente_telefone text not null default '' check (cliente_telefone ~ '^([0-9]{10,13})?$'),
  corretor text not null default '' check (char_length(corretor) <= 120),
  data_venda date not null,
  valor_contrato numeric(14,2) not null check (valor_contrato > 0),
  indice text not null default 'INCC' check (indice in ('INCC', 'IPCA', 'IGPM', 'nenhum')),
  mes_base date not null check (extract(day from mes_base) = 1),
  status text not null default 'ativo' check (status in ('ativo', 'quitado', 'distratado')),
  motivo_distrato text not null default '' check (char_length(motivo_distrato) <= 300),
  observacao text not null default '' check (char_length(observacao) <= 1000),
  criado_por uuid references public.portal_equipe (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
-- Uma unidade só pode ter um contrato que não foi distratado.
create unique index if not exists fin_contratos_unidade_ativa_idx on public.fin_contratos (unidade_id) where status <> 'distratado';
create index if not exists fin_contratos_emp_idx on public.fin_contratos (empreendimento_id, status);

create table if not exists public.fin_parcelas (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references public.fin_contratos (id) on delete cascade,
  ordem integer not null check (ordem between 1 and 2000),
  tipo text not null check (tipo in ('ato', 'mensal', 'intermediaria', 'chaves', 'financiamento', 'outra')),
  descricao text not null default '' check (char_length(descricao) <= 80),
  vencimento date not null,
  valor numeric(14,2) not null check (valor > 0),
  status text not null default 'aberta' check (status in ('aberta', 'paga', 'cancelada')),
  pago_em date,
  valor_pago numeric(14,2) check (valor_pago is null or valor_pago >= 0),
  forma text not null default '' check (char_length(forma) <= 40),
  observacao text not null default '' check (char_length(observacao) <= 300),
  atualizado_por uuid references public.portal_equipe (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  unique (contrato_id, ordem)
);
create index if not exists fin_parcelas_contrato_idx on public.fin_parcelas (contrato_id, vencimento);
create index if not exists fin_parcelas_status_idx on public.fin_parcelas (status, vencimento);

create table if not exists public.fin_indices (
  indice text not null check (indice in ('INCC', 'IPCA', 'IGPM')),
  mes date not null check (extract(day from mes) = 1),
  percentual numeric(8,4) not null check (percentual between -50 and 50),
  atualizado_por uuid references public.portal_equipe (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  primary key (indice, mes)
);

create table if not exists public.fin_historico (
  id bigint generated always as identity primary key,
  contrato_id uuid references public.fin_contratos (id) on delete cascade,
  parcela_id uuid,
  acao text not null check (char_length(acao) between 2 and 40),
  antes jsonb not null default '{}'::jsonb,
  depois jsonb not null default '{}'::jsonb,
  pessoa_id uuid,
  pessoa_nome text not null default '',
  em timestamptz not null default now()
);
create index if not exists fin_historico_contrato_idx on public.fin_historico (contrato_id, em desc);

drop trigger if exists fin_contratos_atualizado_em on public.fin_contratos;
create trigger fin_contratos_atualizado_em before update on public.fin_contratos
  for each row execute function public.portal_tocar_atualizado_em();
drop trigger if exists fin_parcelas_atualizado_em on public.fin_parcelas;
create trigger fin_parcelas_atualizado_em before update on public.fin_parcelas
  for each row execute function public.portal_tocar_atualizado_em();
drop trigger if exists fin_indices_atualizado_em on public.fin_indices;
create trigger fin_indices_atualizado_em before update on public.fin_indices
  for each row execute function public.portal_tocar_atualizado_em();

alter table public.fin_contratos enable row level security;
alter table public.fin_parcelas enable row level security;
alter table public.fin_indices enable row level security;
alter table public.fin_historico enable row level security;
revoke all on public.fin_contratos, public.fin_parcelas, public.fin_indices, public.fin_historico from anon, authenticated;

-- Conferência rápida:
-- select status, count(*), sum(valor_contrato) from public.fin_contratos group by status;
-- select status, count(*), sum(valor) from public.fin_parcelas group by status;
