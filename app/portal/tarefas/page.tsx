import type { Metadata } from 'next';
import TarefasClient from './TarefasClient';
import { exigirEquipe } from '@/lib/portal-guard';
import { exigirArea } from '@/lib/portal-permissoes-server';

export const metadata: Metadata = {
  title: 'Tarefas e projetos | Portal Rocha',
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = 'force-dynamic';

export default async function PortalTarefas() {
  const sessao = await exigirEquipe();
  await exigirArea(sessao, 'tarefas');
  return <TarefasClient eu={{ id: sessao.id, nome: sessao.nome }} />;
}
