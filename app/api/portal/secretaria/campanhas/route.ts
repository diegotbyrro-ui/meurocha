import { respostaJson } from '@/lib/portal-guard';
import { UUID } from '@/lib/secretaria/agenda';
import { acessarSecretaria, corpoSecretaria, erroSecretaria } from '@/lib/secretaria/servidor';

export async function GET(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const r = await acesso.db.from('secretaria_campanhas').select('id, nome, publico, modelo, criado_em')
    .order('criado_em', { ascending: false }).limit(40);
  return r.error ? erroSecretaria(r.error, 'Não foi possível carregar as campanhas.') : respostaJson({ campanhas: r.data });
}

export async function POST(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const corpo = await corpoSecretaria(request);
  if (corpo instanceof Response) return corpo;
  const { id, nome, publico, modelo } = corpo;
  if (typeof id !== 'string' || !UUID.test(id) ||
      typeof nome !== 'string' || nome.trim().length < 2 || nome.trim().length > 100 ||
      typeof publico !== 'string' || publico.trim().length < 2 || publico.trim().length > 160 ||
      typeof modelo !== 'string' || !/^[a-z0-9_]{2,100}$/.test(modelo)) {
    return respostaJson({ erro: 'Informe nome, público e o identificador do modelo da Meta.' }, 400);
  }

  const { db, ator } = acesso;
  const r = await db.rpc('secretaria_criar_campanha', {
    p_id: id, p_nome: nome.trim(), p_publico: publico.trim(), p_modelo: modelo,
    p_ator_id: ator.ator_id, p_ator: ator.ator,
  });
  return r.error ? erroSecretaria(r.error, 'Não foi possível salvar o rascunho.') : respostaJson({ ok: true }, 201);
}
