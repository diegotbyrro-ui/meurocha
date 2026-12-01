import type { Metadata } from 'next';
import { Suspense } from 'react';
import { exigirEquipe } from '@/lib/portal-guard';
import NovoContratoClient from './NovoContratoClient';

export const metadata: Metadata = { title: 'Novo contrato | Portal Rocha', robots: { index: false, follow: false, nocache: true } };
export const dynamic = 'force-dynamic';

export default async function NovoContrato() {
  await exigirEquipe();
  return <Suspense fallback={<p className="fin-carregando">Carregando…</p>}><NovoContratoClient /></Suspense>;
}
