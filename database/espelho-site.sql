-- =====================================================================
-- R100 - Site e vendas: o que a página pública mostra passa a ser decidido
-- pela diretoria no portal (Espelho de vendas → "Site e vendas").
--   publicado_site      : a disponibilidade aparece no site? (começa DESLIGADO)
--   vendas_abertas_site : vendas abertas? Fechadas = no site tudo aparece como
--                         indisponível, com o aviso "Vendas temporariamente fechadas".
-- Rodar no Supabase (SQL Editor). Seguro rodar de novo; não apaga nada.
-- =====================================================================
alter table public.espelho_config add column if not exists publicado_site boolean not null default false;
alter table public.espelho_config add column if not exists vendas_abertas_site boolean not null default true;

-- Conferência
select empreendimento_id, publicado_site, vendas_abertas_site, exibir_precos_site from public.espelho_config order by empreendimento_id;
