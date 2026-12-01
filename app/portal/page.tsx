import { obterSessao } from '@/lib/portal-guard';
import DashboardClient from './DashboardClient';
import InicioCorretor from './InicioCorretor';

// R81: esta é uma demonstração local, sem publicação automática de tarefas,
// materiais, dados comerciais ou alterações em empreendimentos.
// R85: corretor vê o Início de corretor; a equipe Rocha vê o painel completo.
// R93: quem tenta abrir uma área sem permissão volta para cá com ?aviso=sem-permissao.
export default async function PortalIndex({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  const sessao = await obterSessao();
  if (!sessao) return null; // o layout já barra quem não entrou
  const { aviso } = await searchParams;
  const faixa = aviso === 'sem-permissao'
    ? <p className="r84-cartao r93-aviso" role="alert">Você não tem permissão para abrir essa área. Se precisar, peça à diretoria em Configurações e contas.</p>
    : null;
  if (sessao.t === 'corretor') return <>{faixa}<InicioCorretor nome={sessao.nome} /></>;
  return <>{faixa}<DashboardClient eu={{ id: sessao.id, nome: sessao.nome }} /></>;
}
