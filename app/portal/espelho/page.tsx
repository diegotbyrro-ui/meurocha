import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { obterSessao } from '@/lib/portal-guard';
import CabecalhoPagina from '../ui/CabecalhoPagina';
import EspelhoMontado from '../../_espelho/EspelhoMontado';

export const metadata: Metadata = {
  title: 'Espelho de vendas | Portal Rocha',
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = 'force-dynamic';

// R90 - Espelho de vendas 3D. Equipe vê e muda tudo; corretor vê situação, preço e condição.
// O site público usa a mesma tela em /experiencia/easy-rota-do-mar/disponibilidade.
export default async function PortalEspelho() {
  const sessao = await obterSessao();
  if (!sessao) redirect('/portal');
  const equipe = sessao.t === 'equipe';
  return <>
    <CabecalhoPagina
      area="central"
      icone="camadas"
      titulo="Espelho de vendas"
      descricao={equipe
        ? 'Clique no apartamento para reservar, vender, bloquear ou mudar o preço. Clique no andar para ações em lote. Tudo aparece no site em até 30 segundos.'
        : 'Veja o que está disponível, o valor e as condições de cada apartamento. Para reservar, fale com a equipe Rocha.'}
    />
    <EspelhoMontado modo={equipe ? 'equipe' : 'corretor'} empreendimentoId="easy-rota-do-mar" simuladorUrl="/portal/simulador" financeiroUrl={equipe ? '/portal/financeiro/novo' : undefined} />
  </>;
}
