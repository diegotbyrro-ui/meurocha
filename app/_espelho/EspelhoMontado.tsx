'use client';

import { useEffect, useRef } from 'react';
import { montarEspelho } from '@/lib/espelho-app.mjs';
import './espelho.css';

// R90 - Monta a tela do espelho de vendas (lib/espelho-app.mjs) dentro do React.
// A mesma tela serve à equipe, ao corretor e ao site público; muda só o `modo` e as rotas usadas.
// A pasta começa com "_" para o Next não criar uma página aqui.

type Modo = 'equipe' | 'corretor' | 'publico';

async function pedir(url: string, init?: RequestInit) {
  const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  let dados: Record<string, unknown> = {};
  try { dados = await r.json(); } catch { dados = {}; }
  if (!r.ok) return { erro: typeof dados.erro === 'string' ? dados.erro : 'Não foi possível concluir agora.' };
  return dados;
}

export default function EspelhoMontado({ modo, podeEditar = false, podeSite = false, empreendimentoId, contatoUrl, simuladorUrl, financeiroUrl }: {
  modo: Modo;
  podeEditar?: boolean;
  /** R100: pode mudar o que aparece no site (diretoria / desenvolvedor). */
  podeSite?: boolean;
  empreendimentoId: string;
  contatoUrl?: string;
  simuladorUrl?: string;
  financeiroUrl?: string;
}) {
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!raiz.current) return;
    const emp = encodeURIComponent(empreendimentoId);
    const api = modo === 'publico'
      ? { carregar: () => pedir(`/api/publico/espelho/${emp}`) }
      : {
          carregar: () => pedir(`/api/portal/espelho?emp=${emp}`),
          ...(modo === 'equipe' ? { historico: (id: string) => pedir(`/api/portal/espelho/historico/${encodeURIComponent(id)}`) } : {}),
          ...(modo === 'equipe' && podeEditar ? {
            acao: (pedido: unknown) => pedir('/api/portal/espelho/acoes', { method: 'POST', body: JSON.stringify(pedido) }),
            precos: (lista: unknown) => pedir('/api/portal/espelho/precos', { method: 'POST', body: JSON.stringify({ empreendimento: empreendimentoId, precos: lista }) }),
            config: (dados: unknown) => pedir(`/api/portal/espelho/config?emp=${emp}`, { method: 'PATCH', body: JSON.stringify(dados) }),
          } : {}),
        };
    const app = montarEspelho(raiz.current, { modo, empreendimentoId, api, contatoUrl, simuladorUrl, financeiroUrl, podeSite, atualizarACadaMs: 30000 });
    return () => app.destruir();
  }, [modo, podeEditar, podeSite, empreendimentoId, contatoUrl, simuladorUrl, financeiroUrl]);

  return <div ref={raiz} className="esp-raiz" />;
}
