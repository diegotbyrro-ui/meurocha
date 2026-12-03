begin;

alter table public.portal_equipe drop constraint if exists portal_equipe_setor_check;
alter table public.portal_equipe add constraint portal_equipe_setor_check
  check (setor in ('diretoria', 'desenvolvedor', 'diretor_comercial', 'supervisor', 'gerente_comercial', 'marketing', 'equipe'));

create table public.secretaria_oauth_aplicativos (
  provedor text primary key check (provedor in ('google', 'outlook')),
  cliente_id text not null,
  segredo_cifrado text not null,
  tenant text,
  alterado_em timestamptz not null default now()
);

create table public.secretaria_conexoes (
  id uuid primary key default gen_random_uuid(),
  dono_id uuid not null references public.portal_equipe(id) on delete cascade,
  provedor text not null check (provedor in ('google','outlook')),
  conta_id text not null,
  conta_nome text not null,
  token_cifrado text not null,
  unique (dono_id, provedor, conta_id)
);

create table public.secretaria_agendas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 1 and 100),
  dono_id uuid references public.portal_equipe(id) on delete set null,
  visibilidade text not null default 'privada' check (visibilidade in ('privada','equipe')),
  cor text not null check (cor in ('azul','verde','violeta','rosa','laranja','cinza')),
  origem text not null default 'rocha' check (origem in ('rocha','google','outlook')),
  conexao_id uuid references public.secretaria_conexoes(id) on delete cascade,
  externo_id text,
  pode_gravar boolean not null default true,
  unique (conexao_id, externo_id),
  check ((conexao_id is null and externo_id is null) or (origem in ('google','outlook') and conexao_id is not null and externo_id is not null))
);
create index secretaria_agendas_dono on public.secretaria_agendas(dono_id);
insert into public.secretaria_agendas (id,nome,visibilidade,cor,origem)
values
  ('00000000-0000-4000-8000-000000000001','Agenda Rocha','equipe','azul','rocha'),
  ('00000000-0000-4000-8000-000000000002','Google Calendar da Rocha','equipe','verde','google'),
  ('00000000-0000-4000-8000-000000000003','Outlook da Rocha','equipe','violeta','outlook');

alter table public.secretaria_eventos add column agenda_id uuid not null
  default '00000000-0000-4000-8000-000000000001' references public.secretaria_agendas(id) on delete restrict;
alter table public.secretaria_atividade add column agenda_id uuid references public.secretaria_agendas(id) on delete set null;
update public.secretaria_atividade set agenda_id = '00000000-0000-4000-8000-000000000001'
  where origem = 'rocha' and acao in ('criou_evento','editou_evento');
create index secretaria_eventos_agenda on public.secretaria_eventos (agenda_id);
create index secretaria_atividade_agenda on public.secretaria_atividade (agenda_id, criado_em desc);

alter table public.secretaria_oauth_aplicativos enable row level security;
alter table public.secretaria_conexoes enable row level security;
alter table public.secretaria_agendas enable row level security;
revoke all on public.secretaria_oauth_aplicativos, public.secretaria_conexoes, public.secretaria_agendas from public, anon, authenticated;
grant select, insert, update on public.secretaria_oauth_aplicativos, public.secretaria_agendas to service_role;
grant select, insert, update, delete on public.secretaria_conexoes to service_role;

-- Somente a diretoria efetiva tem visibilidade global. O perfil administrativo genérico
-- do portal (desenvolvedor ou recuperação) não concede acesso às agendas privadas.
create function public.secretaria_agendas_visiveis(p_pessoa uuid)
returns setof public.secretaria_agendas
language sql stable security invoker set search_path = ''
as $$
  select a.* from public.secretaria_agendas a
  cross join public.portal_equipe p
  where p.id = p_pessoa and p.ativo
    and (a.dono_id = p.id or a.visibilidade = 'equipe' or p.setor = 'diretoria')
  order by a.nome, a.id
$$;

create function public.secretaria_listar_agendados(p_pessoa uuid, p_inicio timestamptz, p_fim timestamptz)
returns setof public.secretaria_eventos
language sql stable security invoker set search_path = ''
as $$
  select e.* from public.secretaria_eventos e
  join public.secretaria_agendas_visiveis(p_pessoa) a on a.id = e.agenda_id
  where tstzrange(e.inicio,e.fim,'[)') && tstzrange(p_inicio,p_fim,'[)')
  order by e.inicio,e.id limit 501
$$;

-- Compatível com a versão publicada anteriormente, inclusive em um rollback.
create or replace function public.secretaria_listar_eventos(p_inicio timestamptz, p_fim timestamptz)
returns setof public.secretaria_eventos
language sql stable security invoker set search_path = ''
as $$
  select e.* from public.secretaria_eventos e
  where e.agenda_id = '00000000-0000-4000-8000-000000000001'
    and tstzrange(e.inicio,e.fim,'[)') && tstzrange(p_inicio,p_fim,'[)')
  order by e.inicio,e.id limit 501
$$;

create function public.secretaria_salvar_agendado(
  p_agenda uuid, p_operacao uuid, p_id uuid, p_versao uuid, p_titulo text, p_local text,
  p_inicio timestamptz, p_fim timestamptz, p_ator_id uuid, p_ator text
)
returns boolean
language plpgsql security invoker set search_path = ''
as $$
begin
  if not exists (select 1 from public.secretaria_agendas_visiveis(p_ator_id) a
    where a.id = p_agenda and a.origem = 'rocha'
      and (a.dono_id = p_ator_id or a.visibilidade = 'equipe')) then
    raise sqlstate 'PT403' using message = 'Sem permissão para alterar esta agenda.';
  end if;
  insert into public.secretaria_atividade (id, origem, acao, estado, ator_id, ator, agenda_id)
  values (p_operacao, 'rocha', case when p_id is null then 'criou_evento' else 'editou_evento' end,
    'concluida', p_ator_id, p_ator, p_agenda);
  if p_id is null then
    insert into public.secretaria_eventos (id, titulo, local, inicio, fim, agenda_id)
    values (p_operacao,p_titulo,p_local,p_inicio,p_fim,p_agenda);
  else
    update public.secretaria_eventos
    set titulo=p_titulo,local=p_local,inicio=p_inicio,fim=p_fim,versao=gen_random_uuid()
    where id=p_id and agenda_id=p_agenda and versao=p_versao;
    if not found then
      raise sqlstate 'PT409' using message = 'O compromisso mudou. Atualize a agenda.';
    end if;
  end if;
  return true;
end;
$$;

create or replace function public.secretaria_salvar_evento(
  p_operacao uuid, p_id uuid, p_versao uuid, p_titulo text, p_local text,
  p_inicio timestamptz, p_fim timestamptz, p_ator_id uuid, p_ator text
)
returns boolean
language sql security invoker set search_path = ''
as $$
  select public.secretaria_salvar_agendado('00000000-0000-4000-8000-000000000001',
    p_operacao,p_id,p_versao,p_titulo,p_local,p_inicio,p_fim,p_ator_id,p_ator)
$$;

create function public.secretaria_atividade_visivel(p_pessoa uuid)
returns table(id uuid, origem text, acao text, estado text, ator text, criado_em timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select h.id,h.origem,h.acao,h.estado,h.ator,h.criado_em
  from public.secretaria_atividade h
  cross join public.portal_equipe p
  where p.id = p_pessoa and p.ativo and (
    p.setor = 'diretoria' or h.ator_id = p.id or
    h.agenda_id in (select a.id from public.secretaria_agendas_visiveis(p_pessoa) a)
  )
  order by h.criado_em desc,h.id desc limit 35
$$;

create function public.secretaria_lembretes_visiveis(p_pessoa uuid,p_eventos uuid[])
returns setof public.secretaria_lembretes
language sql stable security invoker set search_path = ''
as $$
  select l.* from public.secretaria_lembretes l
  join public.secretaria_eventos e on e.id=l.evento_id
  join public.secretaria_agendas_visiveis(p_pessoa) a on a.id=e.agenda_id
  where e.id=any(p_eventos) and (a.dono_id=p_pessoa or a.visibilidade='equipe')
$$;

create or replace function public.secretaria_preparar_lembrete(
  p_operacao uuid, p_evento_id uuid, p_minutos integer, p_modelo text, p_ator_id uuid, p_ator text
)
returns boolean
language plpgsql security invoker set search_path = ''
as $$
declare agenda uuid;
begin
  select e.agenda_id into agenda from public.secretaria_eventos e
  join public.secretaria_agendas_visiveis(p_ator_id) a on a.id=e.agenda_id
  where e.id=p_evento_id and e.inicio > now() + make_interval(mins => p_minutos)
    and (a.dono_id=p_ator_id or a.visibilidade='equipe');
  if not found then
    raise sqlstate 'PT409' using message = 'Escolha um compromisso com antecedência suficiente.';
  end if;
  insert into public.secretaria_atividade (id,origem,acao,estado,ator_id,ator,agenda_id)
  values (p_operacao,'whatsapp','preparou_lembrete','concluida',p_ator_id,p_ator,agenda);
  insert into public.secretaria_lembretes (evento_id,minutos_antes,modelo)
  values (p_evento_id,p_minutos,p_modelo)
  on conflict (evento_id) do update set minutos_antes=excluded.minutos_antes, modelo=excluded.modelo;
  return true;
end;
$$;

revoke all on function public.secretaria_agendas_visiveis(uuid),
  public.secretaria_listar_agendados(uuid,timestamptz,timestamptz),
  public.secretaria_salvar_agendado(uuid,uuid,uuid,uuid,text,text,timestamptz,timestamptz,uuid,text),
  public.secretaria_atividade_visivel(uuid), public.secretaria_lembretes_visiveis(uuid,uuid[])
  from public, anon, authenticated;
grant execute on function public.secretaria_agendas_visiveis(uuid),
  public.secretaria_listar_agendados(uuid,timestamptz,timestamptz),
  public.secretaria_salvar_agendado(uuid,uuid,uuid,uuid,text,text,timestamptz,timestamptz,uuid,text),
  public.secretaria_atividade_visivel(uuid), public.secretaria_lembretes_visiveis(uuid,uuid[])
  to service_role;

commit;
