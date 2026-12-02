// R93 - Estrutura de vendas de um empreendimento: blocos, andares, apartamentos por andar e numeração.
// Funções puras (sem banco). Testadas em tests/empreendimentos-r93.test.mjs.
//
// Numeração de cada bloco:
//  - 'andar': número = andar × 100 + final (1º andar: 101, 102...; 13º: 1301...). Com 100 ou mais aptos
//    por andar, vira andar × 1000 + final.
//  - 'sequencial': de X a Y, andar por andar, de baixo para cima (ex.: 1 a 104 em 13 andares de 8).
//
// Tipologia e área podem ser definidas por final (ex.: finais 1 e 8 = Slim, 39,19 m²).

const ID_EMP = /^[a-z0-9-]{3,60}$/;
const ID_BLOCO = /^[A-Z0-9]{1,3}$/;
export const LIMITE_UNIDADES = 5000;

const texto = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

/** 'Easy Rota do Mar' -> 'easy-rota-do-mar' */
export function gerarIdEmpreendimento(nome) {
  return texto(nome, 80).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

const inteiro = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

/**
 * Confere um bloco e devolve a versão limpa.
 * @returns {{ ok: true, bloco: any } | { ok: false, erro: string }}
 */
export function validarBloco(b, i = 0) {
  const nomeLinha = `Bloco ${i + 1}`;
  if (!b || typeof b !== 'object') return { ok: false, erro: `${nomeLinha}: inválido.` };
  const id = texto(b.id, 3).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!ID_BLOCO.test(id)) return { ok: false, erro: `${nomeLinha}: use 1 a 3 letras ou números como identificação (ex.: A, B, T1).` };
  const nome = texto(b.nome, 40) || `Bloco ${id}`;
  const andares = inteiro(b.andares);
  const primeiro_andar = b.primeiro_andar === undefined || b.primeiro_andar === '' ? 1 : inteiro(b.primeiro_andar);
  const por_andar = inteiro(b.por_andar);
  if (!Number.isInteger(andares) || andares < 1 || andares > 80) return { ok: false, erro: `${nome}: andares com apartamentos entre 1 e 80.` };
  if (!Number.isInteger(primeiro_andar) || primeiro_andar < 0 || primeiro_andar > 79) return { ok: false, erro: `${nome}: primeiro andar com apartamento entre 0 e 79.` };
  if (primeiro_andar + andares - 1 > 80) return { ok: false, erro: `${nome}: o último andar passa de 80.` };
  if (!Number.isInteger(por_andar) || por_andar < 1 || por_andar > 30) return { ok: false, erro: `${nome}: apartamentos por andar entre 1 e 30.` };
  const numeracao = b.numeracao === 'sequencial' ? 'sequencial' : 'andar';
  let inicio = null, fim = null;
  if (numeracao === 'sequencial') {
    inicio = inteiro(b.inicio); fim = inteiro(b.fim);
    if (!Number.isInteger(inicio) || inicio < 0 || !Number.isInteger(fim) || fim < inicio) return { ok: false, erro: `${nome}: informe a numeração de X a Y (ex.: 1 a 104).` };
    const total = andares * por_andar;
    if (fim - inicio + 1 !== total) return { ok: false, erro: `${nome}: de ${inicio} a ${fim} dá ${fim - inicio + 1} números, mas ${andares} andares × ${por_andar} = ${total} apartamentos.` };
  }
  const tipologias = {};
  for (const t of Array.isArray(b.tipologias) ? b.tipologias : []) {
    const final = inteiro(t?.final);
    if (!Number.isInteger(final) || final < 1 || final > por_andar) continue;
    const tip = texto(t.tipologia, 40);
    const areaTxt = typeof t.area === 'string' ? t.area.replace(/\./g, '').replace(',', '.') : t.area;
    const area = areaTxt === '' || areaTxt === null || areaTxt === undefined ? null : Number(areaTxt);
    if (area !== null && (!Number.isFinite(area) || area <= 0 || area > 5000)) return { ok: false, erro: `${nome}: área do final ${final} inválida.` };
    tipologias[final] = { tipologia: tip || 'Tipo', area: area === null ? null : Math.round(area * 100) / 100 };
  }
  return { ok: true, bloco: { id, nome, andares, primeiro_andar, por_andar, numeracao, inicio, fim, tipologias } };
}

/** Número do apartamento conforme a regra do bloco. */
export function numeroDoApto(bloco, andar, final) {
  if (bloco.numeracao === 'sequencial') {
    const posicao = (andar - bloco.primeiro_andar) * bloco.por_andar + (final - 1);
    return String(bloco.inicio + posicao);
  }
  const mult = bloco.por_andar >= 100 ? 1000 : 100;
  return String(andar * mult + final);
}

/** Todas as unidades de um bloco. */
export function unidadesDoBloco(bloco) {
  const lista = [];
  for (let k = 0; k < bloco.andares; k++) {
    const andar = bloco.primeiro_andar + k;
    for (let final = 1; final <= bloco.por_andar; final++) {
      const t = bloco.tipologias?.[final];
      lista.push({ bloco: bloco.id, andar, terminacao: final, numero: numeroDoApto(bloco, andar, final), tipologia: t?.tipologia || 'Tipo', area_privativa: t?.area ?? null });
    }
  }
  return lista;
}

/**
 * Confere o cadastro inteiro e gera as unidades.
 * @returns {{ ok: true, config: { empreendimento_id: string, nome: string, blocos: any[] }, blocos: any[], unidades: any[] } | { ok: false, erro: string }}
 */
export function montarEstrutura(dados = {}) {
  const nome = texto(dados.nome, 80);
  if (nome.length < 2) return { ok: false, erro: 'Informe o nome do empreendimento.' };
  const id = texto(dados.id, 60) || gerarIdEmpreendimento(nome);
  if (!ID_EMP.test(id)) return { ok: false, erro: 'Código do empreendimento: só letras minúsculas, números e hífen (ex.: easy-rota-do-mar).' };
  if (!Array.isArray(dados.blocos) || dados.blocos.length === 0) return { ok: false, erro: 'Cadastre ao menos um bloco.' };
  if (dados.blocos.length > 12) return { ok: false, erro: 'No máximo 12 blocos por empreendimento.' };
  const blocos = [];
  for (const [i, b] of dados.blocos.entries()) {
    const v = validarBloco(b, i);
    if (!v.ok) return v;
    if (blocos.some((x) => x.id === v.bloco.id)) return { ok: false, erro: `Dois blocos com a identificação "${v.bloco.id}".` };
    blocos.push(v.bloco);
  }
  const unidades = blocos.flatMap(unidadesDoBloco);
  if (unidades.length > LIMITE_UNIDADES) return { ok: false, erro: `O cadastro passou de ${LIMITE_UNIDADES} unidades.` };
  for (const b of blocos) {
    const nums = unidades.filter((u) => u.bloco === b.id).map((u) => u.numero);
    if (new Set(nums).size !== nums.length) return { ok: false, erro: `${b.nome}: a numeração repete números.` };
  }
  return {
    ok: true,
    blocos,
    unidades,
    // O espelho (prédio 3D) usa: id, nome, andares, primeiro_andar e terminacoes (= aptos por andar).
    config: {
      empreendimento_id: id, nome,
      blocos: blocos.map((b) => ({ id: b.id, nome: b.nome, andares: b.andares, primeiro_andar: b.primeiro_andar, terminacoes: b.por_andar, numeracao: b.numeracao, inicio: b.inicio, fim: b.fim, tipologias: b.tipologias })),
    },
  };
}

/**
 * @typedef {{ id: string, nome: string, total: number, primeiro: number | string | undefined, ultimo: number | string | undefined, andares: string, tipos: Record<string, number> }} ResumoBloco
 * @typedef {{ total: number, blocos: ResumoBloco[] }} ResumoEstrutura
 */

/**
 * Resumo para a prévia: total, primeiro e último número de cada bloco e contagem por tipologia.
 * @param {any} estrutura resultado de montarEstrutura
 * @returns {ResumoEstrutura | null}
 */
export function resumoEstrutura(estrutura) {
  if (!estrutura?.ok) return null;
  return {
    total: estrutura.unidades.length,
    blocos: estrutura.blocos.map((b) => {
      const us = estrutura.unidades.filter((u) => u.bloco === b.id);
      /** @type {Record<string, number>} */
      const tipos = {};
      for (const u of us) tipos[u.tipologia] = (tipos[u.tipologia] || 0) + 1;
      return { id: b.id, nome: b.nome, total: us.length, primeiro: us[0]?.numero, ultimo: us[us.length - 1]?.numero, andares: `${b.primeiro_andar}º ao ${b.primeiro_andar + b.andares - 1}º`, tipos };
    }),
  };
}
