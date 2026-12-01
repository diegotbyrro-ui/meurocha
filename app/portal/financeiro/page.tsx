import type { Metadata } from 'next';
import { exigirEquipe } from '@/lib/portal-guard';
import FinanceiroClient from './FinanceiroClient';

export const metadata: Metadata = { title: 'Financeiro | Portal Rocha', robots: { index: false, follow: false, nocache: true } };
export const dynamic = 'force-dynamic';

// R92 - Financeiro de vendas (só a equipe Rocha).
export default async function PortalFinanceiro() {
  await exigirEquipe();
  return <FinanceiroClient />;
}
