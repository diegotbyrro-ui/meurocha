import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { obterSessao } from '@/lib/portal-guard';
import { pode } from '@/lib/portal-permissoes.mjs';
import { exigirArea } from '@/lib/portal-permissoes-server';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { nomesEmpreendimentos } from '@/lib/espelho-empreendimentos-repo.mjs';
import CabecalhoPagina from '../ui/CabecalhoPagina';
import Icone from '../ui/Icone';
import SeletorEmpreendimento from '../ui/SeletorEmpreendimento';
import EspelhoMontado from '../../_espelho/EspelhoMontado';

export const metadata: Metadata = {
  title: 'Espelho de vendas | Portal Rocha',
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = 'force-dynamic';

const PADRAO = 'easy-rota-do-mar';

// R90 - Espelho de vendas 3D. Equipe vê e muda tudo; corretor vê situação, preço e condição.
// R93 - Permissões por pessoa e escolha do empreendimento (?emp=). Estrutura em Configurações > Empreendimentos.
export default async function PortalEspelho({ searchParams }: { searchParams: Promise<{ emp?: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) redirect('/portal');
  const equipe = sessao.t === 'equipe';
  // R93: equipe precisa de "Espelho de vendas"; para mudar preços e situação, de "Mexer no espelho".
  const perfil = equipe ? await exigirArea(sessao, 'espelho_ver') : null;
  const editar = equipe && pode(perfil, 'espelho_editar');

  let lista: { id: string; nome: string }[] = [{ id: PADRAO, nome: 'Easy Rota do Mar' }];
  if (supabaseConfigurado()) {
    const r: { ok: boolean; empreendimentos?: { id: string; nome: string }[] } = await nomesEmpreendimentos(supabaseAdmin());
    if (r.ok && r.empreendimentos && r.empreendimentos.length) lista = r.empreendimentos;
  }
  const { emp } = await searchParams;
  const atual = lista.find((e) => e.id === emp)?.id || lista.find((e) => e.id === PADRAO)?.id || lista[0].id;

  return <>
    <CabecalhoPagina
      area="central"
      icone="camadas"
      titulo="Espelho de vendas"
      descricao={editar
        ? 'Clique no apartamento para reservar, vender, bloquear ou mudar o preço. Clique no andar para ações em lote. Tudo aparece no site em até 30 segundos.'
        : 'Veja o que está disponível, o valor e as condições de cada apartamento. Para reservar, fale com a equipe Rocha.'}
    />
    <div className="r93-barra">
      <SeletorEmpreendimento lista={lista} atual={atual} />
      {perfil?.admin ? <Link href="/portal/configuracoes?aba=empreendimentos" className="r84-btn-sec"><Icone nome="engrenagem" tamanho={16} /> Cadastrar ou editar empreendimento</Link> : null}
    </div>
    <EspelhoMontado key={atual} modo={equipe ? 'equipe' : 'corretor'} podeEditar={editar} podeSite={Boolean(perfil?.admin)} empreendimentoId={atual} simuladorUrl="/portal/simulador" financeiroUrl={equipe && pode(perfil, 'financeiro_editar') ? '/portal/financeiro/novo' : undefined} />
  </>;
}
