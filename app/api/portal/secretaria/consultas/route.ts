import { respostaJson } from '@/lib/portal-guard';
import { perfilDe } from '@/lib/portal-permissoes-server';
import { pode } from '@/lib/portal-permissoes.mjs';
import { nomesEmpreendimentos } from '@/lib/espelho-empreendimentos-repo.mjs';
import { painelFinanceiro } from '@/lib/financeiro-repo.mjs';
import { acessarSecretaria, corpoSecretaria, erroSecretaria } from '@/lib/secretaria/servidor';

export async function POST(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const corpo = await corpoSecretaria(request);
  if (corpo instanceof Response) return corpo;
  const { db, sessao, ator } = acesso;
  const { consulta } = corpo;
  if (consulta !== 'financeiro' && consulta !== 'empreendimentos') return respostaJson({ erro: 'Consulta inválida.' }, 400);
  if (consulta === 'financeiro' && !pode(await perfilDe(sessao), 'financeiro_ver')) {
    return respostaJson({ erro: 'Você não tem permissão para consultar o Financeiro.' }, 403);
  }

  const r = consulta === 'financeiro' ? await painelFinanceiro(db, null) : await nomesEmpreendimentos(db);
  if (!r.ok) return respostaJson({ erro: 'Não foi possível concluir a consulta agora.' }, 503);
  const registro = await db.from('secretaria_atividade').insert({
    origem: 'rocha', acao: consulta === 'financeiro' ? 'consultou_financeiro' : 'consultou_empreendimentos',
    estado: 'concluida', ...ator,
  });
  if (registro.error) return erroSecretaria(registro.error, 'Não foi possível registrar a consulta.');
  if ('empreendimentos' in r) return respostaJson({ empreendimentos: r.empreendimentos });
  if (!('painel' in r)) return respostaJson({ erro: 'Não foi possível concluir a consulta agora.' }, 503);
  const { contratosAtivos, aReceber, recebidoNoMes, emAtraso } = r.painel;
  return respostaJson({ financeiro: { contratosAtivos, aReceber, recebidoNoMes, emAtraso } });
}
