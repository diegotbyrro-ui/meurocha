import { respostaJson } from '@/lib/portal-guard';
import { acessarSecretaria, atividadeRecente, erroSecretaria } from '@/lib/secretaria/servidor';

export async function GET(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const r = await atividadeRecente(acesso.db, acesso.sessao.id);
  return r.error ? erroSecretaria(r.error, 'Não foi possível atualizar a atividade.') : respostaJson({ atividades: r.data });
}
