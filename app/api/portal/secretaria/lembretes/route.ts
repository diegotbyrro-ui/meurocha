import { respostaJson } from '@/lib/portal-guard';
import { UUID } from '@/lib/secretaria/agenda';
import { acessarSecretaria, corpoSecretaria, erroSecretaria } from '@/lib/secretaria/servidor';

export async function GET(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const ids = (new URL(request.url).searchParams.get('eventos') ?? '').split(',');
  if (ids.length > 100 || ids.some(id => !UUID.test(id))) return respostaJson({ erro: 'Selecione compromissos válidos.' }, 400);
  const r = await acesso.db.from('secretaria_lembretes').select('evento_id, minutos_antes, modelo').in('evento_id', ids);
  return r.error ? erroSecretaria(r.error, 'Não foi possível consultar os lembretes.') : respostaJson({ lembretes: r.data });
}

export async function POST(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const corpo = await corpoSecretaria(request);
  if (corpo instanceof Response) return corpo;
  const { operacao, evento_id, minutos_antes, modelo } = corpo;
  if (typeof operacao !== 'string' || !UUID.test(operacao) || typeof evento_id !== 'string' || !UUID.test(evento_id) ||
      typeof minutos_antes !== 'number' || ![15, 30, 60, 1440].includes(minutos_antes) ||
      typeof modelo !== 'string' || !/^[a-z0-9_]{2,100}$/.test(modelo)) {
    return respostaJson({ erro: 'Escolha o compromisso, a antecedência e o nome do modelo na Meta.' }, 400);
  }
  const { db, ator } = acesso;
  const r = await db.rpc('secretaria_preparar_lembrete', {
    p_operacao: operacao, p_evento_id: evento_id, p_minutos: minutos_antes, p_modelo: modelo,
    p_ator_id: ator.ator_id, p_ator: ator.ator,
  });
  if (r.error?.code === 'PT409') return respostaJson({ erro: 'Escolha um compromisso com antecedência suficiente.' }, 409);
  return r.error ? erroSecretaria(r.error, 'Não foi possível salvar o lembrete.') : respostaJson({ ok: true });
}
