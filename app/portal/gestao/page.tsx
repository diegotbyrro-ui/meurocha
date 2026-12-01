import GestaoClient from '../../plataforma/gestao/GestaoClient';
import '../../plataforma/gestao/gestao.css';
import { exigirEquipe } from '@/lib/portal-guard';
import { exigirArea } from '@/lib/portal-permissoes-server';
export const dynamic='force-dynamic';
export default async function Gestao() {const sessao = await exigirEquipe();
  await exigirArea(sessao, 'gestao'); return <GestaoClient dentroDoPortal />;}
