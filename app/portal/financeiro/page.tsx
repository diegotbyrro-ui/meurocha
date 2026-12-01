import type { Metadata } from 'next';
import { exigirEquipe } from '@/lib/portal-guard';
import { exigirArea } from '@/lib/portal-permissoes-server';
import { pode } from '@/lib/portal-permissoes.mjs';
import FinanceiroClient from './FinanceiroClient';

export const metadata: Metadata = { title: 'Financeiro | Portal Rocha', robots: { index: false, follow: false, nocache: true } };
export const dynamic = 'force-dynamic';

// R92 - Financeiro de vendas (só a equipe Rocha).
export default async function PortalFinanceiro() {
  const sessao = await exigirEquipe();
  const perfil = await exigirArea(sessao, 'financeiro_ver');
  return <FinanceiroClient podeEditar={pode(perfil, 'financeiro_editar')} />;
}
