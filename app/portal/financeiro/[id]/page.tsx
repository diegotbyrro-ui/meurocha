import type { Metadata } from 'next';
import { exigirEquipe } from '@/lib/portal-guard';
import { exigirArea } from '@/lib/portal-permissoes-server';
import { pode } from '@/lib/portal-permissoes.mjs';
import ContratoClient from './ContratoClient';

export const metadata: Metadata = { title: 'Contrato | Portal Rocha', robots: { index: false, follow: false, nocache: true } };
export const dynamic = 'force-dynamic';

export default async function PaginaContrato({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aviso?: string }> }) {
  const sessao = await exigirEquipe();
  const perfil = await exigirArea(sessao, 'financeiro_ver');
  const { id } = await params;
  const { aviso } = await searchParams;
  return <ContratoClient id={id} avisoEspelho={aviso === 'espelho'} podeEditar={pode(perfil, 'financeiro_editar')} />;
}
