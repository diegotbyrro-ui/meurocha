import type { Metadata } from 'next';
import { exigirEquipe } from '@/lib/portal-guard';
import { exigirArea } from '@/lib/portal-permissoes-server';
import ConfiguracoesClient from './ConfiguracoesClient';

export const metadata: Metadata = { title: 'Configurações e contas | Portal Rocha', robots: { index: false, follow: false, nocache: true } };
export const dynamic = 'force-dynamic';

// R93 - Só diretoria e desenvolvedor (área 'admin').
export default async function PaginaConfiguracoes({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const sessao = await exigirEquipe();
  const perfil = await exigirArea(sessao, 'admin');
  const { aba } = await searchParams;
  return <ConfiguracoesClient euId={sessao.id} abaInicial={aba} desenvolvedor={perfil.setor === 'desenvolvedor'} />;
}
