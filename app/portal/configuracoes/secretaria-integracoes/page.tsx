import Link from 'next/link';
import { redirect } from 'next/navigation';
import { exigirEquipe } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import ConfigurarOAuth from './ConfigurarOAuth';
import '../../secretaria/secretaria.css';

export const dynamic = 'force-dynamic';

export default async function SecretariaIntegracoesPage() {
  const sessao = await exigirEquipe();
  if (!supabaseConfigurado()) redirect('/portal');
  const pessoa = await supabaseAdmin().from('portal_equipe').select('setor,ativo').eq('id', sessao.id).maybeSingle();
  if (pessoa.error || !pessoa.data?.ativo || pessoa.data.setor !== 'desenvolvedor') redirect('/portal?aviso=sem-permissao');
  return <div className="secretaria">
    <div><Link href="/portal/configuracoes">Configurações e contas</Link></div>
    <ConfigurarOAuth />
  </div>;
}
