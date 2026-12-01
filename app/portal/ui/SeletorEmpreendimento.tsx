'use client';

import { useRouter } from 'next/navigation';

// R93 - Escolha do empreendimento (troca o ?emp= da página).
export default function SeletorEmpreendimento({ lista, atual, rotulo = 'Empreendimento' }: { lista: { id: string; nome: string }[]; atual: string; rotulo?: string }) {
  const router = useRouter();
  if (lista.length < 2) return null;
  return <label className="r93-seletor">
    <span>{rotulo}</span>
    <select value={atual} onChange={(e) => router.push(`?emp=${encodeURIComponent(e.target.value)}`)}>
      {lista.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
    </select>
  </label>;
}
