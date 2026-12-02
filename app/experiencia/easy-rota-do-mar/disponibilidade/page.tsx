import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { situacaoSite } from '@/lib/espelho-vendas-repo.mjs';
import EspelhoMontado from '../../../_espelho/EspelhoMontado';
import './disponibilidade.css';

export const metadata: Metadata = {
  title: 'Disponibilidade | Easy Rota do Mar · Rocha Empreendimentos',
  description: 'Escolha seu apartamento no Easy Rota do Mar: prédio em 3D, plantas e unidades disponíveis em tempo real.',
  robots: { index: false, follow: false },
};

// R90 - Página pública de disponibilidade. Os dados vêm de /api/publico/espelho (sem nomes nem anotações)
// e são atualizados a cada 30 segundos: o que a equipe muda no portal aparece aqui.
export const dynamic = 'force-dynamic';

export default async function DisponibilidadeEasyRota() {
  // R100: a página só existe quando a diretoria publica no portal (Espelho → "Site e vendas").
  if (!supabaseConfigurado()) notFound();
  const r: { ok: boolean; publicado?: boolean } = await situacaoSite(supabaseAdmin(), 'easy-rota-do-mar');
  if (!r.ok || !r.publicado) notFound();
  return <main className="disp-pagina">
    <header className="disp-topo">
      <Link href="/experiencia/easy-rota-do-mar" className="disp-voltar">← Voltar à apresentação</Link>
      <img src="/rocha-logo.png" width={132} height={43} alt="Rocha Empreendimentos" />
    </header>
    <div className="disp-titulo">
      <h1>Easy Rota do Mar</h1>
      <p>Escolha o seu apartamento. Gire o prédio, toque em uma unidade e veja a planta.</p>
    </div>
    <EspelhoMontado modo="publico" empreendimentoId="easy-rota-do-mar" />
    <p className="disp-rodape">Imagens ilustrativas. Disponibilidade e valores sujeitos a alteração sem aviso. Confirme com um corretor.</p>
  </main>;
}
