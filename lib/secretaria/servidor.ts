import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { lerCorpoJson } from '@/lib/portal-tarefas-repo.mjs';

export async function acessarSecretaria(request: Request) {
  const sessao = await protegerApi(request, 'equipe');
  if (sessao instanceof Response) return sessao;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'Conecte o Supabase do portal para usar a Secretaria.' }, 503);
  return { sessao, db: supabaseAdmin(), ator: { ator: sessao.nome, ator_id: sessao.id } };
}

export async function corpoSecretaria(request: Request) {
  const r = await lerCorpoJson(request);
  if ('valor' in r) return r.valor as Record<string, unknown>;
  return respostaJson({ erro: r.erro ?? 'Dados inválidos.' }, r.status ?? 400);
}

export function erroSecretaria(error: { code?: string } | null, mensagem: string) {
  if (error?.code === '42P01' || error?.code === '42883' || error?.code === 'PGRST205' || error?.code === 'PGRST202') {
    return respostaJson({ erro: 'A migração da Secretaria ainda precisa ser aplicada ao Supabase do portal.' }, 503);
  }
  if (error?.code === '23505' || error?.code === 'PT409') {
    return respostaJson({ erro: 'O registro já foi processado ou mudou. Atualize o painel antes de tentar novamente.' }, 409);
  }
  return respostaJson({ erro: mensagem }, 500);
}

export function atividadeRecente(db: ReturnType<typeof supabaseAdmin>) {
  return db.from('secretaria_atividade').select('id, origem, acao, estado, ator, criado_em')
    .order('criado_em', { ascending: false }).order('id', { ascending: false }).limit(35);
}
