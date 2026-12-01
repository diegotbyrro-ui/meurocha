import type { Metadata } from 'next';
import { exigirEquipe } from '@/lib/portal-guard';
import { exigirArea } from '@/lib/portal-permissoes-server';
import { pode } from '@/lib/portal-permissoes.mjs';
import IndicesClient from './IndicesClient';

export const metadata: Metadata = { title: 'Índices | Portal Rocha', robots: { index: false, follow: false, nocache: true } };
export const dynamic = 'force-dynamic';

export default async function PaginaIndices() {
  const sessao = await exigirEquipe();
  const perfil = await exigirArea(sessao, 'financeiro_ver');
  return <IndicesClient podeEditar={pode(perfil, 'financeiro_editar')} />;
}
