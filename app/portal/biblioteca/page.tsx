import { bibliotecaCategorias } from '@/lib/biblioteca.mjs';
import BibliotecaClient from './BibliotecaClient';
import { exigirEquipe } from '@/lib/portal-guard';
import { exigirArea } from '@/lib/portal-permissoes-server';

export const dynamic = 'force-dynamic';

export default async function Biblioteca() {
  const sessao = await exigirEquipe();
  await exigirArea(sessao, 'biblioteca');
  return <BibliotecaClient categorias={bibliotecaCategorias} />;
}
