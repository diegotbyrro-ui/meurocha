begin;

create table public.secretaria_eventos (
  id uuid primary key,
  titulo text not null check (char_length(titulo) between 2 and 160),
  local text not null check (char_length(local) <= 200),
  inicio timestamptz not null,
  fim timestamptz not null check (fim > inicio),
  versao uuid not null default gen_random_uuid()
);
create index secretaria_eventos_periodo on public.secretaria_eventos using gist (tstzrange(inicio, fim, '[)'));

create table public.secretaria_atividade (
  id uuid primary key default gen_random_uuid(),
  origem text not null check (origem in ('rocha', 'google', 'outlook', 'whatsapp', 'assistente')),
  acao text not null check (acao in ('criou_evento', 'editou_evento', 'criou_campanha', 'preparou_lembrete', 'recebeu_mensagem', 'preparou_evento', 'consultou_empreendimentos', 'consultou_financeiro')),
  estado text not null check (estado in ('pendente', 'concluida', 'falhou', 'incerta')),
  ator text,
  ator_id uuid,
  criado_em timestamptz not null default now()
);
create index secretaria_atividade_recente on public.secretaria_atividade (criado_em desc, id desc);

create table public.secretaria_campanhas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 100),
  publico text not null check (char_length(publico) between 2 and 160),
  modelo text not null check (modelo ~ '^[a-z0-9_]{2,100}$'),
  criado_em timestamptz not null default now()
);
create index secretaria_campanhas_recentes on public.secretaria_campanhas (criado_em desc);

create table public.secretaria_lembretes (
  evento_id uuid primary key references public.secretaria_eventos(id) on delete cascade,
  minutos_antes integer not null check (minutos_antes in (15, 30, 60, 1440)),
  modelo text not null check (modelo ~ '^[a-z0-9_]{2,100}$')
);

create table public.secretaria_whatsapp_inbox (
  meta_id text primary key,
  remetente text not null,
  tipo text not null,
  texto text,
  recebido_em timestamptz not null default now()
);

alter table public.secretaria_eventos enable row level security;
alter table public.secretaria_atividade enable row level security;
alter table public.secretaria_campanhas enable row level security;
alter table public.secretaria_lembretes enable row level security;
alter table public.secretaria_whatsapp_inbox enable row level security;

revoke all on public.secretaria_eventos, public.secretaria_atividade,
  public.secretaria_campanhas, public.secretaria_lembretes, public.secretaria_whatsapp_inbox from public, anon, authenticated;
grant select, insert, update on public.secretaria_eventos, public.secretaria_atividade to service_role;
grant select, insert, update on public.secretaria_lembretes to service_role;
grant select, insert on public.secretaria_campanhas, public.secretaria_whatsapp_inbox to service_role;

create function public.secretaria_listar_eventos(p_inicio timestamptz, p_fim timestamptz)
returns setof public.secretaria_eventos
language sql stable security invoker set search_path = ''
as $$
  select e.* from public.secretaria_eventos e
  where tstzrange(e.inicio, e.fim, '[)') && tstzrange(p_inicio, p_fim, '[)')
  order by e.inicio, e.id
  limit 501
$$;

create function public.secretaria_salvar_evento(
  p_operacao uuid, p_id uuid, p_versao uuid, p_titulo text, p_local text,
  p_inicio timestamptz, p_fim timestamptz, p_ator_id uuid, p_ator text
)
returns boolean
language plpgsql security invoker set search_path = ''
as $$
begin
  insert into public.secretaria_atividade (id, origem, acao, estado, ator_id, ator)
  values (p_operacao, 'rocha', case when p_id is null then 'criou_evento' else 'editou_evento' end,
    'concluida', p_ator_id, p_ator);

  if p_id is null then
    insert into public.secretaria_eventos (id, titulo, local, inicio, fim)
    values (p_operacao, p_titulo, p_local, p_inicio, p_fim);
  else
    update public.secretaria_eventos
    set titulo = p_titulo, local = p_local, inicio = p_inicio, fim = p_fim, versao = gen_random_uuid()
    where id = p_id and versao = p_versao;
    if not found then
      raise sqlstate 'PT409' using message = 'Compromisso alterado. Atualize a agenda.';
    end if;
  end if;
  return true;
end;
$$;

create function public.secretaria_criar_campanha(
  p_id uuid, p_nome text, p_publico text, p_modelo text, p_ator_id uuid, p_ator text
)
returns boolean
language plpgsql security invoker set search_path = ''
as $$
begin
  insert into public.secretaria_campanhas (id, nome, publico, modelo) values (p_id, p_nome, p_publico, p_modelo);
  insert into public.secretaria_atividade (id, origem, acao, estado, ator_id, ator)
  values (p_id, 'whatsapp', 'criou_campanha', 'concluida', p_ator_id, p_ator);
  return true;
end;
$$;

create function public.secretaria_preparar_lembrete(
  p_operacao uuid, p_evento_id uuid, p_minutos integer, p_modelo text, p_ator_id uuid, p_ator text
)
returns boolean
language plpgsql security invoker set search_path = ''
as $$
begin
  if not exists (select 1 from public.secretaria_eventos where id = p_evento_id
    and inicio > now() + make_interval(mins => p_minutos)) then
    raise sqlstate 'PT409' using message = 'Escolha um compromisso com antecedência suficiente.';
  end if;

  insert into public.secretaria_atividade (id, origem, acao, estado, ator_id, ator)
  values (p_operacao, 'whatsapp', 'preparou_lembrete', 'concluida', p_ator_id, p_ator);

  insert into public.secretaria_lembretes (evento_id, minutos_antes, modelo)
  values (p_evento_id, p_minutos, p_modelo)
  on conflict (evento_id) do update
  set minutos_antes = excluded.minutos_antes, modelo = excluded.modelo;
  return true;
end;
$$;

create function public.secretaria_registrar_whatsapp()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  insert into public.secretaria_atividade (origem, acao, estado)
  values ('whatsapp', 'recebeu_mensagem', 'pendente');
  return new;
end;
$$;

create trigger secretaria_atividade_whatsapp after insert on public.secretaria_whatsapp_inbox
for each row execute function public.secretaria_registrar_whatsapp();

revoke all on function public.secretaria_listar_eventos(timestamptz, timestamptz),
  public.secretaria_salvar_evento(uuid, uuid, uuid, text, text, timestamptz, timestamptz, uuid, text),
  public.secretaria_criar_campanha(uuid, text, text, text, uuid, text),
  public.secretaria_preparar_lembrete(uuid, uuid, integer, text, uuid, text),
  public.secretaria_registrar_whatsapp() from public, anon, authenticated;
grant execute on function public.secretaria_listar_eventos(timestamptz, timestamptz),
  public.secretaria_salvar_evento(uuid, uuid, uuid, text, text, timestamptz, timestamptz, uuid, text),
  public.secretaria_criar_campanha(uuid, text, text, text, uuid, text),
  public.secretaria_preparar_lembrete(uuid, uuid, integer, text, uuid, text),
  public.secretaria_registrar_whatsapp() to service_role;

commit;
