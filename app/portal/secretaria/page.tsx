import type { Metadata } from 'next';
import { exigirEquipe } from '@/lib/portal-guard';
import { exigirArea } from '@/lib/portal-permissoes-server';
import SecretariaClient from './SecretariaClient';
import './secretaria.css';

export const metadata: Metadata = { title: 'Secretaria Rocha | Portal Rocha' };
export const dynamic = 'force-dynamic';

export default async function SecretariaPage() {
  const sessao = await exigirEquipe();
  await exigirArea(sessao, 'secretaria');
  return <SecretariaClient demonstracao={process.env.ROCHA_SECRETARIA_DEMONSTRACAO === 'true'} />;
}
