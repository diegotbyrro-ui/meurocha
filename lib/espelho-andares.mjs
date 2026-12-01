// R95 - Andares do espelho: lista de andares, resumo por andar e a "plantinha" do andar
// (onde fica cada final). Funções puras, sem navegador. Testadas em tests/espelho-andares-r95.test.mjs.
//
// A plantinha segue a mesma regra das caixas do prédio 3D (lib/espelho-modelos.mjs):
// finais 1..metade na fachada da frente, da esquerda para a direita de quem olha a frente;
// os outros finais nos fundos. Vista de cima (de quem está na frente), os fundos aparecem
// do maior para o menor: 8 7 6 5 em cima, hall no meio, 1 2 3 4 embaixo.

const SITUACOES = ['disponivel', 'reservado', 'vendido', 'bloqueado', 'indisponivel'];

/** Primeiro andar do bloco (padrão 1). */
export function primeiroAndar(bloco) {
  return Number.isInteger(bloco?.primeiro_andar) ? bloco.primeiro_andar : 1;
}

/** Andares do bloco, do mais alto para o mais baixo. */
export function andaresDoBloco(bloco) {
  const base = primeiroAndar(bloco);
  const n = Number.isInteger(bloco?.andares) && bloco.andares > 0 ? bloco.andares : 0;
  return Array.from({ length: n }, (_, i) => base + n - 1 - i);
}

/** Andar vizinho (+1 sobe, -1 desce) ou null se passar do topo/térreo. */
export function andarVizinho(bloco, andar, passo) {
  const alvo = andar + passo;
  const base = primeiroAndar(bloco);
  return alvo >= base && alvo < base + (bloco?.andares || 0) ? alvo : null;
}

/** Posição dos finais no andar, vista de cima por quem olha a fachada da frente. */
export function plantaDoAndar(terminacoes) {
  const n = Number.isInteger(terminacoes) && terminacoes > 0 ? terminacoes : 0;
  const meio = Math.ceil(n / 2);
  const frente = Array.from({ length: meio }, (_, i) => i + 1);
  const fundos = Array.from({ length: n - meio }, (_, i) => n - i);
  return { fundos, frente };
}

/**
 * Resumo de um andar.
 * @param {any[]} unidades unidades já com `_status` (ou `status`)
 * @param {(u: any) => number | null | undefined} [precoDe]
 */
export function resumoDoAndar(unidades, precoDe) {
  const r = { total: unidades.length, disponivel: 0, reservado: 0, vendido: 0, bloqueado: 0, indisponivel: 0, menorPreco: null, semPreco: 0 };
  for (const u of unidades) {
    const s = u._status || u.status;
    if (SITUACOES.includes(s)) r[s] += 1;
    if (s === 'disponivel' && precoDe) {
      const p = precoDe(u);
      if (p === null || p === undefined) r.semPreco += 1;
      else if (r.menorPreco === null || p < r.menorPreco) r.menorPreco = p;
    }
  }
  return r;
}

/** Situações do andar na ordem dos finais (para a barrinha colorida da régua de andares). */
export function faixaDoAndar(unidades, terminacoes) {
  return Array.from({ length: terminacoes }, (_, i) => {
    const u = unidades.find((x) => x.terminacao === i + 1);
    return u ? u._status || u.status : null;
  });
}
