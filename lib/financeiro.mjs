// R92 - Financeiro de vendas: regras puras (sem banco, sem rede). Testadas em tests/financeiro-r92.test.mjs.
// Datas sempre no formato 'AAAA-MM-DD' (dia do calendário, sem fuso). Valores em reais com 2 casas.

export const TIPOS_PARCELA = Object.freeze({
  ato: Object.freeze({ nome: 'Ato / sinal', curto: 'Ato' }),
  mensal: Object.freeze({ nome: 'Mensais', curto: 'Mensal' }),
  intermediaria: Object.freeze({ nome: 'Intermediárias', curto: 'Intermediária' }),
  chaves: Object.freeze({ nome: 'Chaves', curto: 'Chaves' }),
  financiamento: Object.freeze({ nome: 'Financiamento bancário', curto: 'Financiamento' }),
  outra: Object.freeze({ nome: 'Outra', curto: 'Outra' }),
});
export const INDICES = Object.freeze(['INCC', 'IPCA', 'IGPM', 'nenhum']);
export const FORMAS_PAGAMENTO = Object.freeze(['PIX', 'Boleto', 'Transferência', 'Cartão', 'Dinheiro', 'Cheque', 'Repasse bancário', 'Outra']);
// Encargos de atraso: cadastrados pelo diretor em Configurações > Encargos (tabela fin_config).
// Enquanto não forem cadastrados, nenhum encargo é cobrado e as telas mostram um aviso.
export const SEM_ENCARGOS = Object.freeze({ multa_pct: 0, juros_mes_pct: 0, carencia_dias: 0, cadastrado: false });

/** Encargos vindos do banco (ou null) no formato usado pelas contas. */
export function normalizarEncargos(cfg) {
  if (!cfg) return { ...SEM_ENCARGOS };
  return { multa_pct: Number(cfg.multa_pct) || 0, juros_mes_pct: Number(cfg.juros_mes_pct) || 0, carencia_dias: Number(cfg.carencia_dias) || 0, cadastrado: true };
}

/** Confere os encargos digitados pelo diretor. */
export function validarEncargos(d = {}) {
  const num = (v) => (typeof v === 'number' ? v : Number(String(v ?? '').replace('%', '').replace(',', '.').trim()));
  const multa = num(d.multa_pct), juros = num(d.juros_mes_pct), carencia = d.carencia_dias === '' || d.carencia_dias === undefined ? 0 : num(d.carencia_dias);
  if (!Number.isFinite(multa) || multa < 0 || multa > 20) return { ok: false, erro: 'Multa entre 0% e 20% (ex.: 2).' };
  if (!Number.isFinite(juros) || juros < 0 || juros > 10) return { ok: false, erro: 'Juros entre 0% e 10% ao mês (ex.: 1).' };
  if (!Number.isInteger(carencia) || carencia < 0 || carencia > 60) return { ok: false, erro: 'Carência entre 0 e 60 dias.' };
  return { ok: true, encargos: { multa_pct: Math.round(multa * 100) / 100, juros_mes_pct: Math.round(juros * 100) / 100, carencia_dias: carencia } };
}
export const LIMITE_PARCELAS = 600;

const centavos = (n) => Math.round(Number(n) * 100) / 100;
const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** @param {unknown} s @returns {boolean} */
export function dataValida(s) {
  if (typeof s !== 'string') return false;
  const m = DATA.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** Hoje no fuso de Maceió (UTC-3), como 'AAAA-MM-DD'. */
export function hojeLocal(agora = Date.now()) {
  return new Date(agora - 3 * 3600_000).toISOString().slice(0, 10);
}

/**
 * Soma meses mantendo o dia (31/01 + 1 mês = 28 ou 29/02).
 * @param {string} data @param {number} meses
 */
export function somarMeses(data, meses) {
  const m = DATA.exec(data);
  if (!m) return data;
  const ano = +m[1], mes = +m[2] - 1 + meses, dia = +m[3];
  const alvo = new Date(Date.UTC(ano, mes, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(dia, ultimo));
  return alvo.toISOString().slice(0, 10);
}

/** 'AAAA-MM-DD' -> 'AAAA-MM-01' */
export const primeiroDoMes = (data) => `${String(data).slice(0, 7)}-01`;

/** Dias entre duas datas (b - a). */
export function diasEntre(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400_000);
}

/** Lê "1.234,56", "1234.56" ou número. null quando inválido. */
export function lerValor(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? centavos(v) : null;
  if (typeof v !== 'string') return null;
  let s = v.replace(/[R$\s]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? centavos(n) : null;
}

export function formatarReais(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatarData(d) {
  if (!dataValida(d)) return '—';
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}

const limpar = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const digitos = (v) => (typeof v === 'string' ? v.replace(/\D/g, '') : '');

/** Confere CPF (11) ou CNPJ (14) pelos dígitos verificadores. Vazio é aceito (campo opcional). */
export function documentoValido(doc) {
  const d = digitos(doc);
  if (d === '') return true;
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11) {
    const calc = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
    return calc(9) === +d[9] && calc(10) === +d[10];
  }
  if (d.length === 14) {
    const calc = (n) => { const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; let s = 0; for (let i = 0; i < n; i++) s += +d[i] * pesos[i]; const r = s % 11; return r < 2 ? 0 : 11 - r; };
    return calc(12) === +d[12] && calc(13) === +d[13];
  }
  return false;
}

/**
 * Plano de pagamento em séries. Cada série vira N parcelas.
 * Ex.: { tipo: 'mensal', quantidade: 36, valor: 1500, primeiro_vencimento: '2027-01-10', intervalo_meses: 1 }
 * @param {unknown} series
 * @returns {{ ok: true, parcelas: {ordem:number,tipo:string,descricao:string,vencimento:string,valor:number}[], total: number } | { ok: false, erro: string }}
 */
export function gerarParcelas(series) {
  if (!Array.isArray(series) || series.length === 0) return { ok: false, erro: 'Monte o plano de pagamento com ao menos uma linha.' };
  if (series.length > 30) return { ok: false, erro: 'No máximo 30 linhas no plano.' };
  const parcelas = [];
  for (const [i, s] of series.entries()) {
    const linha = `Linha ${i + 1}`;
    if (!s || typeof s !== 'object') return { ok: false, erro: `${linha}: inválida.` };
    if (!(s.tipo in TIPOS_PARCELA)) return { ok: false, erro: `${linha}: escolha o tipo.` };
    const qtd = Number(s.quantidade);
    if (!Number.isInteger(qtd) || qtd < 1 || qtd > 480) return { ok: false, erro: `${linha}: quantidade entre 1 e 480.` };
    const valor = lerValor(s.valor);
    if (valor === null || valor <= 0) return { ok: false, erro: `${linha}: informe o valor de cada parcela.` };
    if (!dataValida(s.primeiro_vencimento)) return { ok: false, erro: `${linha}: informe a data do primeiro vencimento.` };
    const intervalo = s.intervalo_meses === undefined || s.intervalo_meses === '' ? (s.tipo === 'intermediaria' ? 6 : 1) : Number(s.intervalo_meses);
    if (!Number.isInteger(intervalo) || intervalo < 1 || intervalo > 24) return { ok: false, erro: `${linha}: intervalo entre 1 e 24 meses.` };
    for (let k = 0; k < qtd; k++) {
      const desc = qtd > 1 ? `${TIPOS_PARCELA[s.tipo].curto} ${k + 1}/${qtd}` : TIPOS_PARCELA[s.tipo].curto;
      parcelas.push({ tipo: s.tipo, descricao: limpar(s.descricao, 40) ? `${limpar(s.descricao, 40)}${qtd > 1 ? ` ${k + 1}/${qtd}` : ''}` : desc, vencimento: somarMeses(s.primeiro_vencimento, k * intervalo), valor });
    }
  }
  if (parcelas.length > LIMITE_PARCELAS) return { ok: false, erro: `O plano passou de ${LIMITE_PARCELAS} parcelas.` };
  parcelas.sort((a, b) => (a.vencimento < b.vencimento ? -1 : a.vencimento > b.vencimento ? 1 : 0));
  const comOrdem = parcelas.map((p, i) => ({ ordem: i + 1, ...p }));
  return { ok: true, parcelas: comOrdem, total: centavos(comOrdem.reduce((s, p) => s + p.valor, 0)) };
}

/**
 * Dados do contrato, já limpos. Retorna { ok, contrato } ou { ok: false, erro }.
 */
export function validarContrato(d = {}) {
  const cliente_nome = limpar(d.cliente_nome, 120);
  if (cliente_nome.length < 2) return { ok: false, erro: 'Informe o nome do cliente.' };
  const cliente_documento = digitos(d.cliente_documento);
  if (!documentoValido(cliente_documento)) return { ok: false, erro: 'CPF ou CNPJ inválido. Confira os números (ou deixe em branco).' };
  const cliente_telefone = digitos(d.cliente_telefone);
  if (cliente_telefone && (cliente_telefone.length < 10 || cliente_telefone.length > 13)) return { ok: false, erro: 'Telefone com DDD, só números (10 a 13 dígitos).' };
  const cliente_email = limpar(d.cliente_email, 120).toLowerCase();
  if (cliente_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cliente_email)) return { ok: false, erro: 'E-mail inválido.' };
  if (!dataValida(d.data_venda)) return { ok: false, erro: 'Informe a data da venda.' };
  const valor_contrato = lerValor(d.valor_contrato);
  if (valor_contrato === null || valor_contrato <= 0) return { ok: false, erro: 'Informe o valor do contrato.' };
  const indice = INDICES.includes(d.indice) ? d.indice : 'INCC';
  const mes_base = d.mes_base && dataValida(primeiroDoMes(d.mes_base)) ? primeiroDoMes(d.mes_base) : primeiroDoMes(d.data_venda);
  return {
    ok: true,
    contrato: {
      cliente_nome, cliente_documento, cliente_telefone, cliente_email,
      corretor: limpar(d.corretor, 120), data_venda: d.data_venda, valor_contrato, indice, mes_base,
      observacao: limpar(d.observacao, 1000),
    },
  };
}

/** Número do contrato: ERM-A1104-2026 (empreendimento, bloco+unidade, ano). */
export function numeroContrato(empreendimentoId, unidade, data_venda) {
  const sigla = String(empreendimentoId).split('-').filter(Boolean).map((p) => p[0]).join('').toUpperCase().slice(0, 5) || 'CT';
  return `${sigla}-${unidade.bloco}${unidade.numero}-${String(data_venda).slice(0, 4)}`;
}

/**
 * Fator de correção acumulado do índice entre o mês-base (exclusive) e o mês-alvo (inclusive).
 * Meses sem índice lançado contam como 0% (a tela avisa quando faltam meses).
 * @param {{indice:string, mes:string, percentual:number}[]} indices
 */
export function fatorCorrecao(indices, indice, mesBase, mesAlvo) {
  if (!indice || indice === 'nenhum' || !mesBase || !mesAlvo || mesAlvo <= mesBase) return 1;
  let f = 1;
  for (const i of indices || []) {
    if (i.indice !== indice) continue;
    const mes = primeiroDoMes(i.mes);
    if (mes > mesBase && mes <= mesAlvo) f *= 1 + Number(i.percentual) / 100;
  }
  return Math.round(f * 1e8) / 1e8;
}

/** Último mês com índice lançado (para não corrigir além do que se conhece). */
export function ultimoMesIndice(indices, indice) {
  let ult = null;
  for (const i of indices || []) if (i.indice === indice && (!ult || primeiroDoMes(i.mes) > ult)) ult = primeiroDoMes(i.mes);
  return ult;
}

/**
 * Situação e valores de uma parcela hoje.
 * Valor atualizado = valor × correção do índice até o mês do vencimento (ou até o último índice conhecido).
 * Em atraso: + multa + juros ao mês pro rata dia, como cadastrados em Configurações (depois da carência).
 */
export function avaliarParcela(p, contrato, indices, hoje, encargos = SEM_ENCARGOS) {
  if (p.status === 'paga') return { situacao: 'paga', diasAtraso: 0, valorAtualizado: Number(p.valor_pago ?? p.valor), multa: 0, juros: 0, total: Number(p.valor_pago ?? p.valor) };
  if (p.status === 'cancelada') return { situacao: 'cancelada', diasAtraso: 0, valorAtualizado: 0, multa: 0, juros: 0, total: 0 };
  let valorAtualizado = Number(p.valor);
  const corrige = contrato && contrato.indice && contrato.indice !== 'nenhum' && p.tipo !== 'financiamento';
  if (corrige) {
    const ultimo = ultimoMesIndice(indices, contrato.indice);
    const alvoBase = primeiroDoMes(p.vencimento < hoje ? p.vencimento : hoje);
    const alvo = ultimo && ultimo < alvoBase ? ultimo : alvoBase;
    valorAtualizado = centavos(valorAtualizado * fatorCorrecao(indices, contrato.indice, contrato.mes_base, alvo));
  }
  const dias = diasEntre(p.vencimento, hoje);
  if (dias <= 0) return { situacao: 'a_vencer', diasAtraso: 0, valorAtualizado, multa: 0, juros: 0, total: valorAtualizado };
  const e = encargos || SEM_ENCARGOS;
  const cobra = dias > (Number(e.carencia_dias) || 0);
  const multa = cobra ? centavos(valorAtualizado * (Number(e.multa_pct) || 0) / 100) : 0;
  const juros = cobra ? centavos(valorAtualizado * ((Number(e.juros_mes_pct) || 0) / 100) * (dias / 30)) : 0;
  return { situacao: 'atrasada', diasAtraso: dias, valorAtualizado, multa, juros, total: centavos(valorAtualizado + multa + juros) };
}

/** Totais de um contrato. */
export function resumoContrato(contrato, parcelas, indices, hoje, encargos = SEM_ENCARGOS) {
  const r = { total: 0, pago: 0, aberto: 0, atrasado: 0, parcelasAtrasadas: 0, maiorAtraso: 0, proxima: null, quantidade: 0, pagas: 0 };
  for (const p of parcelas || []) {
    if (p.status === 'cancelada') continue;
    r.quantidade += 1;
    r.total += Number(p.valor);
    const a = avaliarParcela(p, contrato, indices, hoje, encargos);
    if (a.situacao === 'paga') { r.pago += Number(p.valor_pago ?? p.valor); r.pagas += 1; continue; }
    r.aberto += a.valorAtualizado;
    if (a.situacao === 'atrasada') { r.atrasado += a.valorAtualizado; r.parcelasAtrasadas += 1; r.maiorAtraso = Math.max(r.maiorAtraso, a.diasAtraso); }
    if (a.situacao === 'a_vencer' && (!r.proxima || p.vencimento < r.proxima.vencimento)) r.proxima = { id: p.id, vencimento: p.vencimento, valor: a.valorAtualizado, descricao: p.descricao };
  }
  for (const k of ['total', 'pago', 'aberto', 'atrasado']) r[k] = centavos(r[k]);
  return r;
}

/**
 * Painel de recebíveis: números do topo, fluxo dos próximos meses e a lista de atrasadas.
 * @param {any[]} contratos @param {any[]} parcelas @param {any[]} indices @param {string} hoje
 */
export function painelRecebiveis(contratos, parcelas, indices, hoje, { meses = 12, mesesAntes = 5, encargos = SEM_ENCARGOS } = {}) {
  const porContrato = new Map((contratos || []).map((c) => [c.id, c]));
  const inicioMes = primeiroDoMes(hoje);
  const fimMes = somarMeses(inicioMes, 1);
  const em30 = somarMeses(hoje, 1);
  // Fluxo mensal: alguns meses para trás (o que entrou e o que ficou em atraso) e o resto para frente.
  const fluxo = Array.from({ length: meses }, (_, i) => ({ mes: somarMeses(inicioMes, i - mesesAntes).slice(0, 7), previsto: 0, recebido: 0, atual: i === mesesAntes }));
  const idxMes = new Map(fluxo.map((f, i) => [f.mes, i]));
  const r = {
    contratosAtivos: 0, carteira: 0, recebido: 0, aReceber: 0, recebidoNoMes: 0, venceEm30: 0,
    emAtraso: 0, parcelasAtrasadas: 0, contratosInadimplentes: 0, inadimplenciaPct: 0, fluxo, atrasadas: [], vencendo: [],
  };
  const inadimplentes = new Set();
  let carteiraVencida = 0;
  for (const c of contratos || []) if (c.status !== 'distratado') r.contratosAtivos += c.status === 'ativo' ? 1 : 0;
  for (const p of parcelas || []) {
    const c = porContrato.get(p.contrato_id);
    if (!c || c.status === 'distratado' || p.status === 'cancelada') continue;
    const a = avaliarParcela(p, c, indices, hoje, encargos);
    r.carteira += Number(p.valor);
    if (a.situacao === 'paga') {
      r.recebido += a.total;
      if (p.pago_em && p.pago_em >= inicioMes && p.pago_em < fimMes) r.recebidoNoMes += a.total;
      const i = p.pago_em ? idxMes.get(p.pago_em.slice(0, 7)) : undefined;
      if (i !== undefined) fluxo[i].recebido += a.total;
      if (p.vencimento <= hoje) carteiraVencida += Number(p.valor);
      continue;
    }
    r.aReceber += a.valorAtualizado;
    const i = idxMes.get(p.vencimento.slice(0, 7));
    if (i !== undefined) fluxo[i].previsto += a.valorAtualizado;
    if (a.situacao === 'atrasada') {
      r.emAtraso += a.valorAtualizado;
      r.parcelasAtrasadas += 1;
      inadimplentes.add(c.id);
      carteiraVencida += Number(p.valor);
      r.atrasadas.push({ ...p, contrato_numero: c.numero, cliente_nome: c.cliente_nome, ...a });
    } else if (p.vencimento <= em30) {
      r.venceEm30 += a.valorAtualizado;
      r.vencendo.push({ ...p, contrato_numero: c.numero, cliente_nome: c.cliente_nome, ...a });
    }
  }
  r.contratosInadimplentes = inadimplentes.size;
  r.inadimplenciaPct = carteiraVencida > 0 ? Math.round((r.emAtraso / carteiraVencida) * 1000) / 10 : 0;
  for (const k of ['carteira', 'recebido', 'aReceber', 'recebidoNoMes', 'venceEm30', 'emAtraso']) r[k] = centavos(r[k]);
  for (const f of fluxo) { f.previsto = centavos(f.previsto); f.recebido = centavos(f.recebido); }
  r.atrasadas.sort((a, b) => b.diasAtraso - a.diasAtraso);
  r.vencendo.sort((a, b) => (a.vencimento < b.vencimento ? -1 : 1));
  r.atrasadas = r.atrasadas.slice(0, 200);
  r.vencendo = r.vencendo.slice(0, 200);
  return r;
}

/** Confere um pagamento antes de gravar. */
export function validarPagamento(d = {}, hoje) {
  if (!dataValida(d.pago_em)) return { ok: false, erro: 'Informe a data do pagamento.' };
  if (d.pago_em > hoje) return { ok: false, erro: 'A data do pagamento não pode ser no futuro.' };
  const valor = lerValor(d.valor_pago);
  if (valor === null || valor <= 0) return { ok: false, erro: 'Informe o valor recebido.' };
  const forma = FORMAS_PAGAMENTO.includes(d.forma) ? d.forma : 'Outra';
  return { ok: true, pagamento: { pago_em: d.pago_em, valor_pago: valor, forma, observacao: limpar(d.observacao, 300) } };
}

/** Planilha CSV (separada por ponto e vírgula, abre direto no Excel em português). */
export function csvParcelas(contrato, parcelas, indices, hoje, encargos = SEM_ENCARGOS) {
  const esc = (v) => {
    const s = String(v ?? '');
    const seguro = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[;"\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
  };
  const num = (v) => (v === null || v === undefined ? '' : Number(v).toFixed(2).replace('.', ','));
  const linhas = [['Contrato', 'Cliente', 'Parcela', 'Tipo', 'Vencimento', 'Valor', 'Valor atualizado', 'Situação', 'Dias de atraso', 'Pago em', 'Valor pago', 'Forma']];
  for (const p of parcelas) {
    const a = avaliarParcela(p, contrato, indices, hoje, encargos);
    linhas.push([contrato.numero, contrato.cliente_nome, p.descricao, TIPOS_PARCELA[p.tipo]?.curto || p.tipo, formatarData(p.vencimento), num(p.valor),
      a.situacao === 'paga' || a.situacao === 'cancelada' ? '' : num(a.valorAtualizado),
      { paga: 'Paga', cancelada: 'Cancelada', atrasada: 'Em atraso', a_vencer: 'A vencer' }[a.situacao], a.diasAtraso || '',
      p.pago_em ? formatarData(p.pago_em) : '', num(p.valor_pago), p.forma || '']);
  }
  return '﻿' + linhas.map((l) => l.map(esc).join(';')).join('\r\n');
}
