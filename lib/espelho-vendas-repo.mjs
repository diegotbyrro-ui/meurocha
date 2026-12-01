// R90 - Espelho de vendas: acesso ao banco. Funções puras que recebem o cliente `db` como 1º parâmetro
// (testáveis com tests/helpers/fake-supabase.mjs). Nunca lançam: retornam { ok: true, ... } ou { ok: false, erro, status }.
import {
  ACOES, LIMITE_UNIDADES_POR_ACAO, STATUS, normalizarBlocos, prepararAcao, projecaoCorretor, projecaoPublica,
  reservaVencida, resumoEspelho,
} from './espelho-vendas.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMP = /^[a-z0-9-]{3,60}$/;
const MENSAGEM_ERRO = 'Não foi possível concluir agora. Tente de novo em instantes.';
const COLUNAS_CONFIG = 'empreendimento_id, nome, blocos, exibir_precos_site, reserva_horas_padrao, atualizado_em';
const COLUNAS_UNIDADE = 'id, empreendimento_id, bloco, andar, terminacao, numero, tipologia, area_privativa, preco_tabela, desconto_tipo, desconto_valor, condicao, status, motivo_bloqueio, cliente, corretor, reserva_ate, observacao, atualizado_em';
// Campos guardados no histórico (antes/depois) quando mudam.
const CAMPOS_HISTORICO = ['preco_tabela', 'desconto_tipo', 'desconto_valor', 'condicao', 'status', 'motivo_bloqueio', 'cliente', 'corretor', 'reserva_ate', 'observacao'];

const falha = (erro, status = 400) => ({ ok: false, erro, status });

export function empreendimentoValido(id) {
  return typeof id === 'string' && EMP.test(id);
}

async function lerConfig(db, empreendimentoId) {
  const { data, error } = await db.from('espelho_config').select(COLUNAS_CONFIG).eq('empreendimento_id', empreendimentoId).maybeSingle();
  if (error) return { erro: true };
  if (!data) return { config: null };
  return { config: { ...data, blocos: normalizarBlocos(data.blocos) } };
}

async function lerUnidades(db, empreendimentoId) {
  const { data, error } = await db.from('espelho_unidades').select(COLUNAS_UNIDADE)
    .eq('empreendimento_id', empreendimentoId)
    .order('bloco', { ascending: true })
    .order('andar', { ascending: true })
    .order('terminacao', { ascending: true });
  if (error) return null;
  return (data || []).map((u) => ({
    ...u,
    preco_tabela: u.preco_tabela === null || u.preco_tabela === undefined ? null : Number(u.preco_tabela),
    desconto_valor: Number(u.desconto_valor) || 0,
    area_privativa: u.area_privativa === null || u.area_privativa === undefined ? null : Number(u.area_privativa),
  }));
}

/** Reservas com prazo vencido voltam a ficar disponíveis (e o histórico registra). */
async function liberarReservasVencidas(db, empreendimentoId, unidades, agora) {
  const vencidas = unidades.filter((u) => reservaVencida(u, agora));
  if (vencidas.length === 0) return;
  const ids = vencidas.map((u) => u.id);
  const { error } = await db.from('espelho_unidades')
    .update({ status: 'disponivel', cliente: '', corretor: '', reserva_ate: null })
    .in('id', ids).eq('status', 'reservado');
  if (error) return;
  await db.from('espelho_historico').insert(vencidas.map((u) => ({
    empreendimento_id: empreendimentoId, unidade_id: u.id, acao: 'reserva_vencida',
    antes: { status: 'reservado', cliente: u.cliente, reserva_ate: u.reserva_ate }, depois: { status: 'disponivel' },
    pessoa_id: null, pessoa_nome: 'Sistema',
  })));
  for (const u of vencidas) Object.assign(u, { status: 'disponivel', cliente: '', corretor: '', reserva_ate: null });
}

/**
 * Espelho completo para o portal. `perfil` = 'equipe' (tudo) ou 'corretor' (sem nomes nem anotações).
 */
export async function carregarEspelho(db, empreendimentoId, { perfil = 'equipe', agora = Date.now() } = {}) {
  try {
    if (!empreendimentoValido(empreendimentoId)) return falha('Empreendimento não encontrado.', 404);
    const c = await lerConfig(db, empreendimentoId);
    if (c.erro) return falha(MENSAGEM_ERRO, 500);
    if (!c.config) return falha('Este empreendimento ainda não tem espelho de vendas. Rode database/espelho-vendas.sql no Supabase.', 404);
    const unidades = await lerUnidades(db, empreendimentoId);
    if (!unidades) return falha(MENSAGEM_ERRO, 500);
    if (perfil === 'equipe') await liberarReservasVencidas(db, empreendimentoId, unidades, agora);
    const resumo = resumoEspelho(unidades, agora);
    if (perfil === 'equipe') return { ok: true, config: c.config, unidades, resumo };
    return {
      ok: true,
      config: { empreendimento_id: c.config.empreendimento_id, nome: c.config.nome, blocos: c.config.blocos },
      unidades: projecaoCorretor(unidades, agora),
      resumo: { total: resumo.total, disponivel: resumo.disponivel, reservado: resumo.reservado, vendido: resumo.vendido, bloqueado: resumo.bloqueado },
    };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Espelho para o site público (sem login). */
export async function espelhoPublico(db, empreendimentoId, { agora = Date.now() } = {}) {
  try {
    if (!empreendimentoValido(empreendimentoId)) return falha('Empreendimento não encontrado.', 404);
    const c = await lerConfig(db, empreendimentoId);
    if (c.erro) return falha(MENSAGEM_ERRO, 500);
    if (!c.config) return falha('Empreendimento não encontrado.', 404);
    const unidades = await lerUnidades(db, empreendimentoId);
    if (!unidades) return falha(MENSAGEM_ERRO, 500);
    const publicas = projecaoPublica(unidades, c.config, agora);
    const contagem = { total: publicas.length, disponivel: 0, reservado: 0, vendido: 0, indisponivel: 0 };
    for (const u of publicas) contagem[u.status] += 1;
    return {
      ok: true,
      config: { empreendimento_id: c.config.empreendimento_id, nome: c.config.nome, blocos: c.config.blocos, exibir_precos_site: c.config.exibir_precos_site },
      unidades: publicas,
      resumo: contagem,
    };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/**
 * Quais unidades a ação atinge: { ids: [...] } ou { bloco, andar } (andar inteiro) ou { bloco } (bloco inteiro).
 */
function filtrarAlvo(unidades, alvo) {
  if (!alvo || typeof alvo !== 'object') return { erro: 'Escolha as unidades.' };
  if (Array.isArray(alvo.ids)) {
    const ids = [...new Set(alvo.ids)];
    if (ids.length === 0) return { erro: 'Escolha ao menos uma unidade.' };
    if (ids.length > LIMITE_UNIDADES_POR_ACAO) return { erro: `No máximo ${LIMITE_UNIDADES_POR_ACAO} unidades por vez.` };
    if (!ids.every((id) => typeof id === 'string' && UUID.test(id))) return { erro: 'Unidade inválida.' };
    const lista = unidades.filter((u) => ids.includes(u.id));
    if (lista.length !== ids.length) return { erro: 'Alguma unidade não foi encontrada. Atualize a tela.' };
    return { lista };
  }
  const bloco = typeof alvo.bloco === 'string' ? alvo.bloco : '';
  if (!bloco) return { erro: 'Escolha o bloco.' };
  let lista = unidades.filter((u) => u.bloco === bloco);
  if (alvo.andar !== undefined && alvo.andar !== null) {
    const andar = Number(alvo.andar);
    if (!Number.isInteger(andar)) return { erro: 'Andar inválido.' };
    lista = lista.filter((u) => u.andar === andar);
  }
  if (lista.length === 0) return { erro: 'Nenhuma unidade nesse andar ou bloco.' };
  return { lista };
}

function diferenca(antes, patch) {
  const a = {}, d = {};
  for (const campo of CAMPOS_HISTORICO) {
    if (!(campo in patch)) continue;
    const va = antes[campo] ?? null, vd = patch[campo] ?? null;
    if (String(va) !== String(vd)) { a[campo] = va; d[campo] = vd; }
  }
  return { antes: a, depois: d, mudou: Object.keys(d).length > 0 };
}

/**
 * Aplica uma ação (preço, reajuste, desconto, condição, reserva, venda, bloqueio...) em uma ou várias unidades.
 * Cada gravação confere a situação anterior (evita dois corretores pegarem a mesma unidade ao mesmo tempo).
 * @param {any} db
 * @param {string} empreendimentoId
 * @param {{ alvo: any, acao: string, dados?: Record<string, unknown> }} pedido
 * @param {{ id: string, nome: string }} pessoa
 */
export async function aplicarAcao(db, empreendimentoId, pedido, pessoa, { agora = Date.now() } = {}) {
  try {
    if (!empreendimentoValido(empreendimentoId)) return falha('Empreendimento não encontrado.', 404);
    if (!pedido || !ACOES.includes(pedido.acao)) return falha('Ação desconhecida.');
    const c = await lerConfig(db, empreendimentoId);
    if (c.erro) return falha(MENSAGEM_ERRO, 500);
    if (!c.config) return falha('Empreendimento não encontrado.', 404);
    const preparo = prepararAcao(pedido.acao, pedido.dados || {}, { agora, reservaHorasPadrao: c.config.reserva_horas_padrao });
    if (!preparo.ok) return falha(preparo.erro);
    const unidades = await lerUnidades(db, empreendimentoId);
    if (!unidades) return falha(MENSAGEM_ERRO, 500);
    const alvo = filtrarAlvo(unidades, pedido.alvo);
    if (alvo.erro) return falha(alvo.erro, 400);

    const alteradas = [];
    const ignoradas = [];
    const historico = [];
    const pessoaId = pessoa && UUID.test(String(pessoa.id)) ? pessoa.id : null;
    for (const u of alvo.lista) {
      const r = preparo.mudar(u);
      if (!r.ok) { ignoradas.push({ id: u.id, numero: u.numero, bloco: u.bloco, motivo: r.motivo }); continue; }
      const dif = diferenca(u, r.patch);
      if (!dif.mudou) { ignoradas.push({ id: u.id, numero: u.numero, bloco: u.bloco, motivo: 'sem mudança' }); continue; }
      const { data, error } = await db.from('espelho_unidades')
        .update({ ...r.patch, atualizado_por: pessoaId })
        .eq('id', u.id).eq('status', u.status)
        .select(COLUNAS_UNIDADE).maybeSingle();
      if (error) return falha(MENSAGEM_ERRO, 500);
      if (!data) { ignoradas.push({ id: u.id, numero: u.numero, bloco: u.bloco, motivo: 'mudou enquanto você editava' }); continue; }
      alteradas.push({
        ...data,
        preco_tabela: data.preco_tabela === null || data.preco_tabela === undefined ? null : Number(data.preco_tabela),
        desconto_valor: Number(data.desconto_valor) || 0,
        area_privativa: data.area_privativa === null || data.area_privativa === undefined ? null : Number(data.area_privativa),
      });
      historico.push({
        empreendimento_id: empreendimentoId, unidade_id: u.id, acao: pedido.acao,
        antes: dif.antes, depois: dif.depois, pessoa_id: pessoaId, pessoa_nome: String(pessoa?.nome || '').slice(0, 80),
      });
    }
    if (historico.length) await db.from('espelho_historico').insert(historico);
    return { ok: true, alteradas, ignoradas };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Últimas mudanças de uma unidade (para o painel lateral). */
export async function historicoUnidade(db, unidadeId, limite = 20) {
  try {
    if (typeof unidadeId !== 'string' || !UUID.test(unidadeId)) return falha('Unidade não encontrada.', 404);
    const { data, error } = await db.from('espelho_historico')
      .select('id, acao, antes, depois, pessoa_nome, em')
      .eq('unidade_id', unidadeId).order('em', { ascending: false }).limit(Math.min(Math.max(Number(limite) || 20, 1), 50));
    if (error) return falha(MENSAGEM_ERRO, 500);
    return { ok: true, historico: data || [] };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Regras do site e da reserva: mostrar preços no site e prazo padrão da reserva. */
export async function salvarConfig(db, empreendimentoId, dados, pessoa) {
  try {
    if (!empreendimentoValido(empreendimentoId)) return falha('Empreendimento não encontrado.', 404);
    const patch = {};
    if (dados?.exibir_precos_site !== undefined) {
      if (typeof dados.exibir_precos_site !== 'boolean') return falha('Valor inválido para "mostrar preços no site".');
      patch.exibir_precos_site = dados.exibir_precos_site;
    }
    if (dados?.reserva_horas_padrao !== undefined) {
      const h = Number(dados.reserva_horas_padrao);
      if (!Number.isInteger(h) || h < 1 || h > 720) return falha('Prazo da reserva deve ficar entre 1 e 720 horas.');
      patch.reserva_horas_padrao = h;
    }
    if (Object.keys(patch).length === 0) return falha('Nada para alterar.');
    patch.atualizado_por = pessoa && UUID.test(String(pessoa.id)) ? pessoa.id : null;
    const { data, error } = await db.from('espelho_config').update(patch).eq('empreendimento_id', empreendimentoId).select(COLUNAS_CONFIG).maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);
    if (!data) return falha('Empreendimento não encontrado.', 404);
    return { ok: true, config: { ...data, blocos: normalizarBlocos(data.blocos) } };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

export { STATUS };
