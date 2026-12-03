'use client';

import { useEffect, useRef } from 'react';
import { montarExplorador } from '@/lib/erm-predio-explorar.mjs';

// R104 - Prédio 3D da seção Plantas (lib/erm-predio-explorar.mjs). Os dados vêm de
// /api/publico/espelho/[emp]/apresentacao: sem publicação da diretoria só a estrutura (cores das plantas);
// publicado (ou prévia de quem está logado no portal) traz a situação de cada apartamento.

export default function PredioExplorar({ empreendimentoId, nomesPlanta, aoVerPlanta }: {
  empreendimentoId: string;
  nomesPlanta: Record<string, string>;
  aoVerPlanta: (planta: string, terminacao: number) => void;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const ver = useRef(aoVerPlanta);
  useEffect(() => { ver.current = aoVerPlanta; }, [aoVerPlanta]);

  useEffect(() => {
    if (!raiz.current) return;
    const app = montarExplorador(raiz.current, {
      empreendimentoId,
      nomesPlanta,
      atualizarACadaMs: 30000,
      carregar: async () => {
        const r = await fetch(`/api/publico/espelho/${encodeURIComponent(empreendimentoId)}/apresentacao`, { cache: 'no-store', credentials: 'same-origin' });
        let dados: Record<string, unknown> = {};
        try { dados = await r.json(); } catch { dados = {}; }
        return r.ok ? dados : { erro: typeof dados.erro === 'string' ? dados.erro : 'Não foi possível abrir o prédio agora.' };
      },
      aoVerPlanta: (planta: string, terminacao: number) => ver.current?.(planta, terminacao),
    });
    return () => app.destruir();
    // nomesPlanta é fixo na apresentação
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empreendimentoId]);

  return <div ref={raiz} className="ermx-raiz" />;
}
