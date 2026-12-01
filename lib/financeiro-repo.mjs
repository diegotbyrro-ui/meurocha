// R92 - Financeiro de vendas: acesso ao banco. Funções que recebem o cliente `db` como 1º parâmetro
// (testáveis com tests/helpers/fake-supabase.mjs). Nunca lançam: retornam { ok: true, ... } ou { ok: false, erro, status }.
// Ligação com o espelho: criar contrato marca a unidade como vendida; distrato devolve a unidade para venda.
import {
  INDICES, avaliarParcela, normalizarEncargos, validarEncargos, dataValida, gerarParcelas, hojeLocal, numeroContrato, painelRecebiveis, primeiroDoMes,
  resumoContrato, validarContrato, validarPagamento,
} from './financeiro.mjs';
import { aplicarAcao, empreendimentoValido } from './espelho-vendas-repo.mjs';
import { registrarAuditoria } from './portal-permissoes-repo.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MENSAGEM_ERRO = 'Não foi possível concluir agora. Tente de novo em instantes.';
const COLUNAS_CONTRATO = 'id, numero, empreendimento_id, unidade_id, cliente_nome, cliente_documento, cliente_email, cliente_telefone, corretor, data_venda, valor_contrato, indice, mes_base, status, motivo_distrato, observacao, criado_em, atualizado_em';
const COLUNAS_PARCELA = 'id, contrato_id, ordem, tipo, descricao, vencimento, valor, status, pago_em, valor_pago, forma, observacao, atualizado_em';
const PAGINA = 1000; // o Supabase devolve no máximo 1000 linhas por consulta

const falha = (erro, status = 400) => ({ ok: false, erro, status });
const uuid = (v) => typeof v === 'string' && UUID.test(v);
const pessoaId = (p) => (p && uuid(String(p.id)) ? p.id : null);
const numeros = (linha, campos) => {
  const r = { ...linha };
  for (const c of campos) if (r[c] !== null && r[c] !== undefined) r[c] = Number(r[c]);
  return r;
};
const normContrato = (c) => numeros(c, ['valor_contrato']);
const normParcela = (p) => numeros(p, ['valor', 'valor_pago', 'ordem']);

/** Lê todas as linhas de uma consulta, de 1000 em 1000. `montar` devolve a consulta nova a cada página. */
async function lerTudo(montar) {
  const todas = [];
  for (let inicio = 0; inicio < 200_000; inicio += PAGINA) {
    const { data, error } = await montar().range(inicio, inicio + PAGINA - 1);
    if (error) return null;
    todas.push(...(data || []));
    if (!data || data.length < PAGINA) break;
  }
  return todas;
}

async function registrar(db, linhas) {
  if (linhas.length) await db.from('fin_historico').insert(linhas);
}

export async function listarIndices(db) {
  try {
    const dados = await lerTudo(() => db.from('fin_indices').select('indice, mes, percentual').order('mes', { ascending: true }));
    if (!dados) return falha(MENSAGEM_ERRO, 500);
    return { ok: true, indices: dados.map((i) => ({ ...i, mes: primeiroDoMes(i.mes), percentual: Number(i.percentual) })) };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Lança ou corrige o índice de um mês. percentual null apaga o mês. */
export async function salvarIndice(db, dados, pessoa) {
  try {
    const indice = dados?.indice;
    if (!['INCC', 'IPCA', 'IGPM'].includes(indice)) return falha('Escolha o índice (INCC, IPCA ou IGP-M).');
    const mes = typeof dados?.mes === 'string' && /^\d{4}-\d{2}$/.test(dados.mes) ? `${dados.mes}-01` : dados?.mes;
    if (!dataValida(mes) || mes.slice(8) !== '01') return falha('Mês inválido. Use AAAA-MM.');
    if (dados.percentual === null || dados.percentual === '') {
      const { error } = await db.from('fin_indices').delete().eq('indice', indice).eq('mes', mes);
      if (error) return falha(MENSAGEM_ERRO, 500);
      return { ok: true, removido: true };
    }
    const n = typeof dados.percentual === 'number' ? dados.percentual : Number(String(dados.percentual).replace('%', '').replace(',', '.').trim());
    if (!Number.isFinite(n) || n < -50 || n > 50) return falha('Percentual entre -50 e 50 (ex.: 0,45).');
    const linha = { indice, mes, percentual: Math.round(n * 10000) / 10000, atualizado_por: pessoaId(pessoa) };
    const { data, error } = await db.from('fin_indices').upsert(linha, { onConflict: 'indice,mes' }).select('indice, mes, percentual').maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);
    return { ok: true, indice: { ...data, percentual: Number(data?.percentual ?? linha.percentual) } };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Multa, juros e carência cadastrados pelo diretor (ou "sem encargos" enquanto não cadastrar). */
export async function lerEncargos(db) {
  try {
    const { data, error } = await db.from('fin_config').select('multa_pct, juros_mes_pct, carencia_dias, atualizado_em').eq('id', 1).maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);
    return { ok: true, encargos: { ...normalizarEncargos(data), atualizado_em: data?.atualizado_em ?? null } };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Só diretoria e desenvolvedor (`eu.admin`) cadastram os encargos. */
export async function salvarEncargos(db, eu, dados) {
  try {
    if (!eu?.admin) return falha('Só a diretoria e o desenvolvedor cadastram multa e juros.', 403);
    const v = validarEncargos(dados);
    if (!v.ok) return falha(v.erro);
    const antes = await lerEncargos(db);
    const { error } = await db.from('fin_config').upsert({ id: 1, ...v.encargos, atualizado_por: UUID.test(String(eu.id)) ? eu.id : null }, { onConflict: 'id' });
    if (error) return falha(MENSAGEM_ERRO, 500);
    await registrarAuditoria(db, eu, 'encargos', 'financeiro', antes.ok ? antes.encargos : {}, v.encargos);
    return { ok: true, encargos: { ...v.encargos, cadastrado: true } };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

async function carregarBase(db, empreendimentoId) {
  const contratos = await lerTudo(() => {
    let q = db.from('fin_contratos').select(COLUNAS_CONTRATO);
    if (empreendimentoId) q = q.eq('empreendimento_id', empreendimentoId);
    return q.order('data_venda', { ascending: false });
  });
  if (!contratos) return null;
  const ids = new Set(contratos.map((c) => c.id));
  const parcelas = ids.size === 0 ? [] : await lerTudo(() => db.from('fin_parcelas').select(COLUNAS_PARCELA).order('vencimento', { ascending: true }));
  if (!parcelas) return null;
  const ind = await listarIndices(db);
  if (!ind.ok) return null;
  const enc = await lerEncargos(db);
  if (!enc.ok) return null;
  return {
    encargos: enc.encargos,
    contratos: contratos.map(normContrato),
    parcelas: parcelas.filter((p) => ids.has(p.contrato_id)).map(normParcela),
    indices: ind.indices,
  };
}

/** Painel de recebíveis + lista de contratos com o resumo de cada um. */
export async function painelFinanceiro(db, empreendimentoId, { hoje = hojeLocal() } = {}) {
  try {
    if (empreendimentoId && !empreendimentoValido(empreendimentoId)) return falha('Empreendimento não encontrado.', 404);
    const base = await carregarBase(db, empreendimentoId);
    if (!base) return falha(MENSAGEM_ERRO, 500);
    const painel = painelRecebiveis(base.contratos, base.parcelas, base.indices, hoje, { encargos: base.encargos });
    const porContrato = new Map();
    for (const p of base.parcelas) {
      if (!porContrato.has(p.contrato_id)) porContrato.set(p.contrato_id, []);
      porContrato.get(p.contrato_id).push(p);
    }
    const unidades = await unidadesPorId(db, base.contratos.map((c) => c.unidade_id));
    const contratos = base.contratos.map((c) => ({
      ...c,
      unidade: unidades.get(c.unidade_id) || null,
      resumo: resumoContrato(c, porContrato.get(c.id) || [], base.indices, hoje, base.encargos),
    }));
    // Índice "desatualizado": contrato ativo usa o índice e não há lançamento nos últimos 2 meses.
    const limite = mesesAtras(hoje, 2);
    const faltaIndice = INDICES.filter((i) => i !== 'nenhum' && contratos.some((c) => c.status === 'ativo' && c.indice === i))
      .filter((i) => !base.indices.some((x) => x.indice === i && x.mes >= limite));
    return { ok: true, hoje, painel, contratos, indicesDesatualizados: faltaIndice, encargos: base.encargos };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

function mesesAtras(hoje, n) {
  const d = new Date(`${primeiroDoMes(hoje)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 10);
}

async function unidadesPorId(db, ids) {
  const mapa = new Map();
  const unicos = [...new Set(ids.filter(uuid))];
  for (let i = 0; i < unicos.length; i += 150) {
    const { data } = await db.from('espelho_unidades').select('id, bloco, andar, numero, tipologia, area_privativa').in('id', unicos.slice(i, i + 150));
    for (const u of data || []) mapa.set(u.id, u);
  }
  return mapa;
}

/** Unidades que podem receber contrato: sem contrato ativo e não bloqueadas. */
export async function unidadesParaContrato(db, empreendimentoId) {
  try {
    if (!empreendimentoValido(empreendimentoId)) return falha('Empreendimento não encontrado.', 404);
    const unidades = await lerTudo(() => db.from('espelho_unidades')
      .select('id, bloco, andar, terminacao, numero, tipologia, area_privativa, preco_tabela, desconto_tipo, desconto_valor, status, cliente, corretor')
      .eq('empreendimento_id', empreendimentoId).order('bloco', { ascending: true }).order('andar', { ascending: true }).order('terminacao', { ascending: true }));
    if (!unidades) return falha(MENSAGEM_ERRO, 500);
    const contratos = await lerTudo(() => db.from('fin_contratos').select('id, unidade_id, status').eq('empreendimento_id', empreendimentoId));
    if (!contratos) return falha(MENSAGEM_ERRO, 500);
    const ocupadas = new Set(contratos.filter((c) => c.status !== 'distratado').map((c) => c.unidade_id));
    return {
      ok: true,
      unidades: unidades.filter((u) => !ocupadas.has(u.id) && u.status !== 'bloqueado').map((u) => numeros(u, ['preco_tabela', 'desconto_valor', 'area_privativa'])),
      // Para abrir direto o contrato quando o espelho manda uma unidade que já tem contrato.
      contratoPorUnidade: Object.fromEntries(contratos.filter((c) => c.status !== 'distratado').map((c) => [c.unidade_id, c.id])),
    };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/**
 * Cria o contrato com o plano de pagamento. A soma das parcelas precisa bater com o valor do contrato.
 * Se a unidade estava disponível ou reservada, ela passa a vendida no espelho.
 */
export async function criarContrato(db, empreendimentoId, dados, pessoa) {
  try {
    if (!empreendimentoValido(empreendimentoId)) return falha('Empreendimento não encontrado.', 404);
    if (!uuid(dados?.unidade_id)) return falha('Escolha a unidade.');
    const v = validarContrato(dados);
    if (!v.ok) return falha(v.erro);
    const plano = gerarParcelas(dados.series);
    if (!plano.ok) return falha(plano.erro);
    if (Math.abs(plano.total - v.contrato.valor_contrato) > 0.009) {
      const dif = Math.round((v.contrato.valor_contrato - plano.total) * 100) / 100;
      return falha(`O plano soma ${plano.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} e o contrato é de ${v.contrato.valor_contrato.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} (${dif > 0 ? 'faltam' : 'sobram'} ${Math.abs(dif).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}).`);
    }

    const { data: unidade, error: eU } = await db.from('espelho_unidades').select('id, empreendimento_id, bloco, numero, status').eq('id', dados.unidade_id).maybeSingle();
    if (eU) return falha(MENSAGEM_ERRO, 500);
    if (!unidade || unidade.empreendimento_id !== empreendimentoId) return falha('Unidade não encontrada.', 404);
    if (unidade.status === 'bloqueado') return falha('Esta unidade está bloqueada no espelho. Libere antes de fazer o contrato.');
    const { data: existentes, error: eC } = await db.from('fin_contratos').select('id, numero, status, unidade_id').eq('unidade_id', unidade.id);
    if (eC) return falha(MENSAGEM_ERRO, 500);
    if ((existentes || []).some((c) => c.status !== 'distratado')) return falha('Esta unidade já tem um contrato ativo.', 409);

    // Número único (se houve distrato da mesma unidade no mesmo ano, ganha -2, -3...).
    let numero = numeroContrato(empreendimentoId, unidade, v.contrato.data_venda);
    const { data: mesmos } = await db.from('fin_contratos').select('numero').ilike('numero', `${numero}%`);
    const usados = new Set((mesmos || []).map((c) => c.numero));
    for (let n = 2; usados.has(numero); n++) numero = `${numeroContrato(empreendimentoId, unidade, v.contrato.data_venda)}-${n}`;

    const { data: contrato, error: eIns } = await db.from('fin_contratos')
      .insert({ ...v.contrato, numero, empreendimento_id: empreendimentoId, unidade_id: unidade.id, status: 'ativo', criado_por: pessoaId(pessoa) })
      .select(COLUNAS_CONTRATO).single();
    if (eIns || !contrato) return falha(eIns?.code === '23505' ? 'Esta unidade já tem um contrato ativo.' : MENSAGEM_ERRO, eIns?.code === '23505' ? 409 : 500);

    const linhas = plano.parcelas.map((p) => ({ ...p, contrato_id: contrato.id, status: 'aberta' }));
    for (let i = 0; i < linhas.length; i += 500) {
      const { error } = await db.from('fin_parcelas').insert(linhas.slice(i, i + 500));
      if (error) {
        await db.from('fin_contratos').delete().eq('id', contrato.id); // desfaz para não ficar contrato sem plano
        return falha(MENSAGEM_ERRO, 500);
      }
    }

    let avisoEspelho = '';
    if (unidade.status === 'disponivel' || unidade.status === 'reservado') {
      const r = await aplicarAcao(db, empreendimentoId, { alvo: { ids: [unidade.id] }, acao: 'vender', dados: { cliente: v.contrato.cliente_nome, corretor: v.contrato.corretor } }, pessoa);
      if (!r.ok || r.alteradas.length === 0) avisoEspelho = 'O contrato foi salvo, mas a unidade não mudou para vendida no espelho. Confira lá.';
    }
    await registrar(db, [{ contrato_id: contrato.id, acao: 'contrato_criado', antes: {}, depois: { numero, valor_contrato: v.contrato.valor_contrato, parcelas: linhas.length }, pessoa_id: pessoaId(pessoa), pessoa_nome: String(pessoa?.nome || '').slice(0, 80) }]);
    return { ok: true, contrato: normContrato(contrato), parcelas: linhas.length, aviso: avisoEspelho };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Contrato completo: dados, unidade, parcelas avaliadas hoje, resumo e histórico. */
export async function carregarContrato(db, id, { hoje = hojeLocal() } = {}) {
  try {
    if (!uuid(id)) return falha('Contrato não encontrado.', 404);
    const { data: c, error } = await db.from('fin_contratos').select(COLUNAS_CONTRATO).eq('id', id).maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);
    if (!c) return falha('Contrato não encontrado.', 404);
    const contrato = normContrato(c);
    const parcelas = await lerTudo(() => db.from('fin_parcelas').select(COLUNAS_PARCELA).eq('contrato_id', id).order('ordem', { ascending: true }));
    if (!parcelas) return falha(MENSAGEM_ERRO, 500);
    const ind = await listarIndices(db);
    if (!ind.ok) return falha(MENSAGEM_ERRO, 500);
    const enc = await lerEncargos(db);
    if (!enc.ok) return falha(MENSAGEM_ERRO, 500);
    const { data: unidade } = await db.from('espelho_unidades').select('id, bloco, andar, numero, tipologia, area_privativa, status').eq('id', contrato.unidade_id).maybeSingle();
    const { data: historico } = await db.from('fin_historico').select('id, parcela_id, acao, antes, depois, pessoa_nome, em').eq('contrato_id', id).order('em', { ascending: false }).limit(50);
    const lista = parcelas.map(normParcela).map((p) => ({ ...p, ...avaliarParcela(p, contrato, ind.indices, hoje, enc.encargos) }));
    return { ok: true, hoje, contrato, unidade: unidade || null, parcelas: lista, resumo: resumoContrato(contrato, lista, ind.indices, hoje, enc.encargos), historico: historico || [], indices: ind.indices, encargos: enc.encargos };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

async function atualizarQuitacao(db, contratoId) {
  const parcelas = await lerTudo(() => db.from('fin_parcelas').select('id, status').eq('contrato_id', contratoId));
  if (!parcelas) return null;
  const quitado = parcelas.length > 0 && parcelas.every((p) => p.status !== 'aberta');
  const { data: c } = await db.from('fin_contratos').select('status').eq('id', contratoId).maybeSingle();
  if (!c || c.status === 'distratado') return c?.status ?? null;
  const novo = quitado ? 'quitado' : 'ativo';
  if (novo !== c.status) await db.from('fin_contratos').update({ status: novo }).eq('id', contratoId);
  return novo;
}

/** Dá baixa em uma parcela (só parcelas em aberto de contrato não distratado). */
export async function registrarPagamento(db, parcelaId, dados, pessoa, { hoje = hojeLocal() } = {}) {
  try {
    if (!uuid(parcelaId)) return falha('Parcela não encontrada.', 404);
    const v = validarPagamento(dados, hoje);
    if (!v.ok) return falha(v.erro);
    const { data: p, error } = await db.from('fin_parcelas').select(COLUNAS_PARCELA).eq('id', parcelaId).maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);
    if (!p) return falha('Parcela não encontrada.', 404);
    if (p.status !== 'aberta') return falha(p.status === 'paga' ? 'Esta parcela já está paga.' : 'Esta parcela foi cancelada.', 409);
    const { data: c } = await db.from('fin_contratos').select('id, status').eq('id', p.contrato_id).maybeSingle();
    if (!c || c.status === 'distratado') return falha('Contrato distratado: não recebe pagamentos.', 409);
    const { data: nova, error: e2 } = await db.from('fin_parcelas')
      .update({ status: 'paga', ...v.pagamento, atualizado_por: pessoaId(pessoa) })
      .eq('id', parcelaId).eq('status', 'aberta').select(COLUNAS_PARCELA).maybeSingle();
    if (e2) return falha(MENSAGEM_ERRO, 500);
    if (!nova) return falha('Outra pessoa mexeu nesta parcela agora. Atualize a tela.', 409);
    await registrar(db, [{ contrato_id: p.contrato_id, parcela_id: p.id, acao: 'pagamento', antes: { status: 'aberta' }, depois: { status: 'paga', ...v.pagamento }, pessoa_id: pessoaId(pessoa), pessoa_nome: String(pessoa?.nome || '').slice(0, 80) }]);
    const statusContrato = await atualizarQuitacao(db, p.contrato_id);
    return { ok: true, parcela: normParcela(nova), statusContrato };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Estorna uma baixa feita por engano. */
export async function desfazerPagamento(db, parcelaId, pessoa) {
  try {
    if (!uuid(parcelaId)) return falha('Parcela não encontrada.', 404);
    const { data: p, error } = await db.from('fin_parcelas').select(COLUNAS_PARCELA).eq('id', parcelaId).maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);
    if (!p) return falha('Parcela não encontrada.', 404);
    if (p.status !== 'paga') return falha('Esta parcela não está paga.', 409);
    const { data: c } = await db.from('fin_contratos').select('id, status').eq('id', p.contrato_id).maybeSingle();
    if (!c || c.status === 'distratado') return falha('Contrato distratado: não pode ser alterado.', 409);
    const { data: nova, error: e2 } = await db.from('fin_parcelas')
      .update({ status: 'aberta', pago_em: null, valor_pago: null, forma: '', atualizado_por: pessoaId(pessoa) })
      .eq('id', parcelaId).eq('status', 'paga').select(COLUNAS_PARCELA).maybeSingle();
    if (e2) return falha(MENSAGEM_ERRO, 500);
    if (!nova) return falha('Outra pessoa mexeu nesta parcela agora. Atualize a tela.', 409);
    await registrar(db, [{ contrato_id: p.contrato_id, parcela_id: p.id, acao: 'pagamento_estornado', antes: { status: 'paga', pago_em: p.pago_em, valor_pago: p.valor_pago, forma: p.forma }, depois: { status: 'aberta' }, pessoa_id: pessoaId(pessoa), pessoa_nome: String(pessoa?.nome || '').slice(0, 80) }]);
    const statusContrato = await atualizarQuitacao(db, p.contrato_id);
    return { ok: true, parcela: normParcela(nova), statusContrato };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/**
 * Distrato: o contrato fica como distratado, as parcelas em aberto são canceladas
 * (as pagas ficam registradas) e a unidade volta a ficar disponível no espelho.
 */
export async function distratarContrato(db, contratoId, dados, pessoa) {
  try {
    if (!uuid(contratoId)) return falha('Contrato não encontrado.', 404);
    const motivo = typeof dados?.motivo === 'string' ? dados.motivo.trim().replace(/\s+/g, ' ').slice(0, 300) : '';
    if (motivo.length < 5) return falha('Escreva o motivo do distrato (ao menos 5 letras).');
    const { data: c, error } = await db.from('fin_contratos').select(COLUNAS_CONTRATO).eq('id', contratoId).maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);
    if (!c) return falha('Contrato não encontrado.', 404);
    if (c.status === 'distratado') return falha('Este contrato já foi distratado.', 409);
    const { data: atualizado, error: e2 } = await db.from('fin_contratos').update({ status: 'distratado', motivo_distrato: motivo })
      .eq('id', contratoId).neq('status', 'distratado').select(COLUNAS_CONTRATO).maybeSingle();
    if (e2) return falha(MENSAGEM_ERRO, 500);
    if (!atualizado) return falha('Outra pessoa mexeu neste contrato agora. Atualize a tela.', 409);
    const { data: canceladas } = await db.from('fin_parcelas').update({ status: 'cancelada', atualizado_por: pessoaId(pessoa) })
      .eq('contrato_id', contratoId).eq('status', 'aberta').select('id');
    let avisoEspelho = '';
    const r = await aplicarAcao(db, c.empreendimento_id, { alvo: { ids: [c.unidade_id] }, acao: 'cancelar_venda', dados: {} }, pessoa);
    if (!r.ok || r.alteradas.length === 0) avisoEspelho = 'O contrato foi distratado, mas a unidade não voltou para disponível no espelho. Confira lá.';
    await registrar(db, [{ contrato_id: contratoId, acao: 'distrato', antes: { status: c.status }, depois: { status: 'distratado', motivo, parcelas_canceladas: (canceladas || []).length }, pessoa_id: pessoaId(pessoa), pessoa_nome: String(pessoa?.nome || '').slice(0, 80) }]);
    return { ok: true, contrato: normContrato(atualizado), parcelasCanceladas: (canceladas || []).length, aviso: avisoEspelho };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Corrige dados de cadastro do cliente (valor e plano não mudam por aqui). */
export async function editarContrato(db, contratoId, dados, pessoa) {
  try {
    if (!uuid(contratoId)) return falha('Contrato não encontrado.', 404);
    const { data: c, error } = await db.from('fin_contratos').select(COLUNAS_CONTRATO).eq('id', contratoId).maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);
    if (!c) return falha('Contrato não encontrado.', 404);
    const junto = { ...c, ...Object.fromEntries(Object.entries(dados || {}).filter(([k]) => ['cliente_nome', 'cliente_documento', 'cliente_email', 'cliente_telefone', 'corretor', 'observacao', 'indice'].includes(k))) };
    const v = validarContrato({ ...junto, valor_contrato: Number(c.valor_contrato) });
    if (!v.ok) return falha(v.erro);
    const patch = {};
    for (const k of ['cliente_nome', 'cliente_documento', 'cliente_email', 'cliente_telefone', 'corretor', 'observacao', 'indice']) if (v.contrato[k] !== c[k]) patch[k] = v.contrato[k];
    if (Object.keys(patch).length === 0) return falha('Nada para alterar.');
    const { data: novo, error: e2 } = await db.from('fin_contratos').update(patch).eq('id', contratoId).select(COLUNAS_CONTRATO).maybeSingle();
    if (e2 || !novo) return falha(MENSAGEM_ERRO, 500);
    await registrar(db, [{ contrato_id: contratoId, acao: 'cadastro_editado', antes: Object.fromEntries(Object.keys(patch).map((k) => [k, c[k]])), depois: patch, pessoa_id: pessoaId(pessoa), pessoa_nome: String(pessoa?.nome || '').slice(0, 80) }]);
    return { ok: true, contrato: normContrato(novo) };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}
