import type { Metadata } from 'next';
import CorretoresClient from './CorretoresClient';
import { exigirEquipe } from '@/lib/portal-guard';
import { exigirArea } from '@/lib/portal-permissoes-server';

export const metadata: Metadata = {
  title: 'Corretores | Portal Rocha',
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = 'force-dynamic';

export default async function PortalCorretores() {
  const sessao = await exigirEquipe();
  await exigirArea(sessao, 'corretores');
  return <CorretoresClient />;
}
