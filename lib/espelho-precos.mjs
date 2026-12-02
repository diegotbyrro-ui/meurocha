// R102 - Tabela de preços rápida: gerar preços pela regra (base por planta + acréscimo por andar),
// colar a tabela do Excel e escolher unidades em massa (bloco, planta, faixa de andares).
// Funções puras, sem navegador. Testes em tests/espelho-precos-r102.test.mjs.

import { lerValor, statusEfetivo } from './espelho-vendas.mjs';

export const LIMITE_PRECOS_POR_VEZ = 600;
export const ARREDONDAMENTOS = Object.freeze([1, 100, 500, 1000]);

const centavos = (n) => Math.round(n * 100) / 100;

/** Unidades cujo preço pode mudar na tabela: vendidas ficam como foram vendidas. */
export function podeMudarPreco(u, agora = Date.now()) {
  return statusEfetivo(u, agora) !== 'vendido';
}

/**
 * Gera preços pela regra da construtora: preço base de cada planta no primeiro andar do bloco,
 * mais um acréscimo por andar (em R$ ou em % composto), mais diferença por bloco e por final (opcionais).
 * @param {any[]} unidades
 * @param {{
 *   base: Record<string, number | string>,
 *   porAndar?: { tipo: 'valor' | 'percentual', valor: number | string },
 *   porBloco?: Record<string, number | string>,
 *   porFinal?: Record<string, number | string>,
 *   arredondar?: number,
 *   apenasSemPreco?: boolean,
 *   primeiroAndar?: Record<string, number>,
 * }} regra
 * @returns {{ ok: true, precos: Map<string, number>, semBase: string[] } | { ok: false, erro: string }}
 */
export function gerarPrecosPelaRegra(unidades, regra, agora = Date.now()) {
  if (!regra || typeof regra !== 'object' || !regra.base || typeof regra.base !== 'object') return { ok: false, erro: 'Informe o preço base de pelo menos uma planta.' };
  const base = {};
  for (const [tipo, v] of Object.entries(regra.base)) {
    if (v === '' || v === null || v === undefined) continue;
    const n = lerValor(v);
    if (n === null || n <= 0) return { ok: false, erro: `Preço base inválido para a planta ${tipo}.` };
    base[tipo] = n;
  }
  if (Object.keys(base).length === 0) return { ok: false, erro: 'Informe o preço base de pelo menos uma planta.' };
  const tipoAndar = regra.porAndar?.tipo === 'percentual' ? 'percentual' : 'valor';
  let passo = 0;
  if (regra.porAndar && regra.porAndar.valor !== '' && regra.porAndar.valor !== undefined && regra.porAndar.valor !== null) {
    passo = tipoAndar === 'percentual' ? Number(String(regra.porAndar.valor).replace(',', '.')) : lerValor(regra.porAndar.valor);
    if (passo === null || !Number.isFinite(passo) || passo < 0 || (tipoAndar === 'percentual' && passo > 20)) {
      return { ok: false, erro: tipoAndar === 'percentual' ? 'Acréscimo por andar deve ficar entre 0 e 20%.' : 'Acréscimo por andar inválido.' };
    }
  }
  const lerDelta = (mapa, chave, rotulo) => {
    const v = mapa?.[chave];
    if (v === '' || v === null || v === undefined) return 0;
    const negativo = String(v).trim().startsWith('-');
    const n = lerValor(String(v).replace('-', ''));
    if (n === null) throw new Error(`${rotulo} inválida.`);
    return negativo ? -n : n;
  };
  const arred = ARREDONDAMENTOS.includes(Number(regra.arredondar)) ? Number(regra.arredondar) : 1;
  const precos = new Map();
  const semBase = new Set();
  try {
    for (const u of unidades) {
      if (!podeMudarPreco(u, agora)) continue;
      if (regra.apenasSemPreco && u.preco_tabela !== null && u.preco_tabela !== undefined) continue;
      const b = base[u.tipologia];
      if (b === undefined) { semBase.add(u.tipologia); continue; }
      const primeiro = Number.isInteger(regra.primeiroAndar?.[u.bloco]) ? regra.primeiroAndar[u.bloco] : 1;
      const subidas = Math.max(0, u.andar - primeiro);
      let valor = tipoAndar === 'percentual' ? b * Math.pow(1 + passo / 100, subidas) : b + passo * subidas;
      valor += lerDelta(regra.porBloco, u.bloco, `Diferença do bloco ${u.bloco}`);
      valor += lerDelta(regra.porFinal, String(u.terminacao), `Diferença do final ${u.terminacao}`);
      if (valor <= 0) continue;
      valor = arred > 1 ? Math.round(valor / arred) * arred : centavos(valor);
      precos.set(u.id, valor);
    }
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : 'Regra inválida.' };
  }
  return { ok: true, precos, semBase: [...semBase] };
}

/**
 * Lê o que veio da área de transferência (Excel, Google Planilhas, CSV): linhas e colunas.
 * Aceita "R$ 389.900,00", "389900", "389.900". Célula vazia vira null (não muda nada).
 * @returns {Array<Array<number | null | undefined>>} undefined = célula ilegível
 */
export function lerColagem(texto) {
  const linhas = String(texto ?? '').replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  const sep = linhas.some((l) => l.includes('\t')) ? '\t' : linhas.some((l) => l.includes(';')) ? ';' : null;
  return linhas.map((l) => (sep ? l.split(sep) : [l]).map((c) => {
    const s = c.trim();
    if (!s || s === '-' || s === '—') return null;
    const n = lerValor(s);
    return n === null ? undefined : n;
  }));
}

/** A colagem tem mais de uma célula? (senão o campo cola normalmente) */
export function colagemEmBloco(texto) {
  const t = String(texto ?? '').replace(/\n+$/, '');
  return /\t|\n|;/.test(t);
}

/**
 * Unidades do escopo escolhido para uma ação em massa.
 * @param {{ bloco?: string, tipologia?: string, andarDe?: number, andarAte?: number, situacao?: 'disponivel' | 'nao_vendidas' | 'bloqueado' }} escopo
 */
export function unidadesDoEscopo(unidades, escopo = {}, agora = Date.now()) {
  const de = Number.isInteger(escopo.andarDe) ? escopo.andarDe : -Infinity;
  const ate = Number.isInteger(escopo.andarAte) ? escopo.andarAte : Infinity;
  return unidades.filter((u) => {
    if (escopo.bloco && u.bloco !== escopo.bloco) return false;
    if (escopo.tipologia && u.tipologia !== escopo.tipologia) return false;
    if (u.andar < Math.min(de, ate) || u.andar > Math.max(de, ate)) return false;
    const s = statusEfetivo(u, agora);
    if (escopo.situacao === 'disponivel') return s === 'disponivel';
    if (escopo.situacao === 'bloqueado') return s === 'bloqueado';
    return s !== 'vendido';
  });
}

/**
 * Valida a lista que vai para o servidor: [{ id, preco }] (preco null = tirar o preço).
 * @returns {{ ok: true, lista: { id: string, preco: number | null }[] } | { ok: false, erro: string }}
 */
export function validarListaPrecos(lista) {
  if (!Array.isArray(lista) || lista.length === 0) return { ok: false, erro: 'Nenhum preço para salvar.' };
  if (lista.length > LIMITE_PRECOS_POR_VEZ) return { ok: false, erro: `No máximo ${LIMITE_PRECOS_POR_VEZ} preços por vez.` };
  const vistos = new Set();
  const saida = [];
  for (const item of lista) {
    const id = String(item?.id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id) || vistos.has(id)) return { ok: false, erro: 'Lista de preços inválida.' };
    vistos.add(id);
    if (item.preco === null) { saida.push({ id, preco: null }); continue; }
    const n = lerValor(item.preco);
    if (n === null || n > 100_000_000) return { ok: false, erro: 'Há um preço inválido na lista. Confira os valores.' };
    saida.push({ id, preco: n });
  }
  return { ok: true, lista: saida };
}
