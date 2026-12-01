import type { Metadata } from 'next';
import { exigirEquipe } from '@/lib/portal-guard';
import IndicesClient from './IndicesClient';

export const metadata: Metadata = { title: 'Índices | Portal Rocha', robots: { index: false, follow: false, nocache: true } };
export const dynamic = 'force-dynamic';

export default async function PaginaIndices() {
  await exigirEquipe();
  return <IndicesClient />;
}
