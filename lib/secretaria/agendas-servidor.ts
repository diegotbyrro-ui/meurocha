import type { SupabaseClient } from '@supabase/supabase-js';
import { AGENDA_ROCHA, type Agenda, type CorAgenda, type Origem } from './agenda';
import { acessoLegado, calendarioConfigurado, ErroCalendario } from './calendarios';
import { acessoDaConexao, type ConexaoServidor } from './oauth';

export type LinhaAgenda = {
  id: string; nome: string; dono_id: string | null; visibilidade: Agenda['visibilidade']; cor: CorAgenda;
  origem: Origem; conexao_id: string | null; externo_id: string | null; pode_gravar: boolean;
};
export const CAMPOS_CONEXAO = 'id,dono_id,provedor,conta_id,conta_nome,token_cifrado';

export function agendasVisiveis(db: SupabaseClient, pessoa: string) {
  return db.rpc('secretaria_agendas_visiveis', { p_pessoa: pessoa });
}

export function podeEditarAgenda(a: LinhaAgenda, pessoa: string) {
  return (a.dono_id === pessoa || a.visibilidade === 'equipe') && a.pode_gravar &&
    (a.origem === 'rocha' || Boolean(a.conexao_id) || calendarioConfigurado(a.origem)?.editavel === true);
}

export function podeGerenciarAgenda(a: LinhaAgenda, pessoa: string, setor: string) {
  return a.dono_id === pessoa || (setor === 'diretoria' && a.id === AGENDA_ROCHA);
}

export function agendaVisivel(a: LinhaAgenda) {
  return a.origem === 'rocha' || a.conexao_id !== null || Boolean(calendarioConfigurado(a.origem));
}

export function agendaParaCliente(a: LinhaAgenda, pessoa: string, setor: string): Agenda {
  return {
    id: a.id, nome: a.nome, origem: a.origem, cor: a.cor, visibilidade: a.visibilidade,
    editavel: podeEditarAgenda(a, pessoa), gerenciavel: podeGerenciarAgenda(a, pessoa, setor), estado: 'ok',
  };
}

export async function acessoDaAgenda(db: SupabaseClient, a: LinhaAgenda, pessoa: string) {
  if (a.origem === 'rocha') return null;
  const escrita = podeEditarAgenda(a, pessoa);
  if (!a.conexao_id) {
    const acesso = await acessoLegado(a.origem);
    return acesso && { ...acesso, escrita };
  }
  const { data, error } = await db.from('secretaria_conexoes').select(CAMPOS_CONEXAO).eq('id', a.conexao_id).maybeSingle();
  const conta = data as ConexaoServidor | null;
  if (error || !conta || conta.provedor !== a.origem || conta.dono_id !== a.dono_id || !a.externo_id) {
    throw new ErroCalendario(a.origem, 503);
  }
  return { acesso: await acessoDaConexao(db, conta), id: a.externo_id, escrita };
}
