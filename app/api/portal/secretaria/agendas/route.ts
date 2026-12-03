import { respostaJson } from '@/lib/portal-guard';
import { CORES_AGENDA, UUID } from '@/lib/secretaria/agenda';
import { agendasVisiveis, podeGerenciarAgenda, type LinhaAgenda } from '@/lib/secretaria/agendas-servidor';
import { acessarSecretaria, corpoSecretaria, erroSecretaria } from '@/lib/secretaria/servidor';

export async function POST(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const dados = await corpoSecretaria(request);
  if (dados instanceof Response) return dados;
  const { id, cor, donoId, visibilidade } = dados;
  const nome = typeof dados.nome === 'string' ? dados.nome.trim() : '';
  if (nome.length < 2 || nome.length > 100 || typeof cor !== 'string' || !Object.hasOwn(CORES_AGENDA, cor) ||
      (visibilidade !== 'privada' && visibilidade !== 'equipe') ||
      (id !== undefined && (typeof id !== 'string' || !UUID.test(id))) ||
      (donoId !== undefined && (typeof donoId !== 'string' || !UUID.test(donoId)))) {
    return respostaJson({ erro: 'Confira o nome, a cor e a visibilidade da agenda.' }, 400);
  }

  const { db, sessao, setor } = acesso;
  if (id) {
    const visiveis = await agendasVisiveis(db, sessao.id);
    if (visiveis.error) return erroSecretaria(visiveis.error, 'Não foi possível localizar a agenda.');
    const agenda = (visiveis.data as LinhaAgenda[]).find(a => a.id === id);
    if (!agenda || !podeGerenciarAgenda(agenda, sessao.id, setor) || (!agenda.dono_id && visibilidade !== 'equipe')) {
      return respostaJson({ erro: 'Você não pode configurar esta agenda.' }, 403);
    }
    const r = await db.from('secretaria_agendas').update({ nome, cor, visibilidade }).eq('id', id);
    return r.error ? erroSecretaria(r.error, 'Não foi possível guardar a agenda.') : respostaJson({ ok: true });
  }

  const dono = donoId || sessao.id;
  if (dono !== sessao.id) {
    if (setor !== 'diretoria') return respostaJson({ erro: 'Somente a diretoria pode criar uma agenda para outra pessoa.' }, 403);
    const r = await db.from('portal_equipe').select('id').eq('id', dono).eq('ativo', true).maybeSingle();
    if (r.error || !r.data) return respostaJson({ erro: 'Escolha uma pessoa ativa da equipe.' }, 400);
  }
  const r = await db.from('secretaria_agendas').insert({ nome, cor, visibilidade, dono_id: dono });
  return r.error ? erroSecretaria(r.error, 'Não foi possível criar a agenda.') : respostaJson({ ok: true }, 201);
}

export async function GET(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  if (acesso.setor !== 'diretoria') return respostaJson({ erro: 'Apenas a diretoria pode atribuir agendas à equipe.' }, 403);
  const r = await acesso.db.from('portal_equipe').select('id,nome,setor').eq('ativo', true).order('nome');
  return r.error ? erroSecretaria(r.error, 'Não foi possível consultar a equipe.') : respostaJson({ equipe: r.data });
}
