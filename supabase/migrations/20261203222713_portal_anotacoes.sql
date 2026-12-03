create table public.portal_anotacoes (
  id uuid primary key,
  numero integer not null check (numero between 1 and 999999),
  pagina text not null check (char_length(pagina) between 1 and 420),
  contexto text not null check (char_length(contexto) <= 240),
  titulo text not null check (char_length(titulo) between 1 and 140),
  ancora text not null check (char_length(ancora) <= 700),
  x double precision not null check (x between 0 and 1),
  y double precision not null check (y between 0 and 1),
  pagina_x double precision not null check (pagina_x between 0 and 1),
  pagina_y double precision not null check (pagina_y between 0 and 1),
  vista jsonb check (vista is null or jsonb_typeof(vista) = 'object'),
  texto text not null check (char_length(btrim(texto)) between 1 and 1200),
  origem_hash text not null check (origem_hash ~ '^[a-f0-9]{64}$'),
  criado_em timestamptz not null default now()
);

alter table public.portal_anotacoes enable row level security;
revoke all on public.portal_anotacoes from public, anon, authenticated;
grant select, insert on public.portal_anotacoes to service_role;

create index portal_anotacoes_data_idx on public.portal_anotacoes (criado_em desc, id desc);
create index portal_anotacoes_origem_data_idx on public.portal_anotacoes (origem_hash, criado_em desc);

create function public.portal_enviar_anotacao(p_nota jsonb, p_origem text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := (p_nota->>'id')::uuid;
  v_desde timestamptz := now() - interval '1 hour';
begin
  -- Limites atômicos entre instâncias da aplicação. O bloqueio dura só durante o envio.
  perform pg_advisory_xact_lock(hashtextextended('portal_anotacoes_envio', 0));

  if exists (select 1 from public.portal_anotacoes where id = v_id) then
    return 'ok';
  end if;

  if (select count(*) from public.portal_anotacoes where criado_em >= v_desde) >= 500
     or (select count(*) from public.portal_anotacoes where origem_hash = p_origem and criado_em >= v_desde) >= 50 then
    return 'limite';
  end if;

  insert into public.portal_anotacoes (
    id, numero, pagina, contexto, titulo, ancora, x, y, pagina_x, pagina_y, vista, texto, origem_hash
  ) values (
    v_id, (p_nota->>'numero')::integer, p_nota->>'pagina', p_nota->>'contexto',
    p_nota->>'titulo', p_nota->>'ancora', (p_nota->>'x')::double precision,
    (p_nota->>'y')::double precision, (p_nota->>'pagina_x')::double precision,
    (p_nota->>'pagina_y')::double precision, nullif(p_nota->'vista', 'null'::jsonb), p_nota->>'texto', p_origem
  );
  return 'ok';
end;
$$;

revoke all on function public.portal_enviar_anotacao(jsonb, text) from public, anon, authenticated;
grant execute on function public.portal_enviar_anotacao(jsonb, text) to service_role;
