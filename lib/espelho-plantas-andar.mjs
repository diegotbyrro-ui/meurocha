// R96 - Planta real do pavimento tipo, com a área de cada apartamento marcada.
// Usada no painel do andar (planta clicável) e dentro do prédio 3D (o prédio "corta" no andar aberto
// e a planta aparece lá dentro). Funções puras. Testes em tests/espelho-planta-andar-r96.test.mjs.
//
// Coordenadas: (u, v) de 0 a 1 sobre a imagem; u da esquerda para a direita, v de cima para baixo.
// A imagem está desenhada com os FUNDOS em cima e a FRENTE embaixo (finais 1 2 3 4 embaixo, da esquerda
// para a direita; 8 7 6 5 em cima), a mesma regra das caixas do 3D e da plantinha (lib/espelho-andares.mjs).
//
// Para outro empreendimento: exporte a planta do pavimento tipo com fundo transparente, recorte no
// contorno do prédio e marque o polígono de cada final (scripts/modelo-3d/LEIA-ME.md explica).

export const PLANTAS_ANDAR = Object.freeze({
  'easy-rota-do-mar': Object.freeze({
    imagem: '/experiencia/easy-rota-do-mar/planta-andar.webp',
    largura: 2400,
    altura: 826,
    terminacoes: 8,
    // Faixa (v) do corpo do prédio, sem as varandas que avançam: é ela que encosta nas fachadas do 3D.
    corpo: Object.freeze([0.1224, 0.8771]),
    unidades: Object.freeze({
      1: [[0, 0.4997], [0.1317, 0.4997], [0.1317, 0.552], [0.2089, 0.552], [0.2089, 0.8771], [0, 0.8771]],
      2: [[0.2089, 0.552], [0.4434, 0.552], [0.4434, 0.9481], [0.3117, 0.9481], [0.3117, 0.8771], [0.2089, 0.8771]],
      3: [[0.5347, 0.552], [0.7744, 0.552], [0.7744, 0.8771], [0.6716, 0.8771], [0.6716, 0.9481], [0.5347, 0.9481]],
      4: [[0.7744, 0.552], [0.8014, 0.552], [0.8014, 0.5016], [1, 0.5016], [1, 1], [0.7744, 1]],
      5: [[0.7744, 0], [1, 0], [1, 0.4979], [0.8014, 0.4979], [0.8014, 0.4474], [0.7744, 0.4474]],
      6: [[0.5302, 0.0514], [0.6716, 0.0514], [0.6716, 0.1224], [0.7744, 0.1224], [0.7744, 0.4474], [0.5302, 0.4474]],
      7: [[0.2089, 0.1224], [0.3117, 0.1224], [0.3117, 0.0514], [0.4544, 0.0514], [0.4544, 0.4474], [0.2089, 0.4474]],
      8: [[0, 0.1224], [0.2089, 0.1224], [0.2089, 0.4474], [0.1317, 0.4474], [0.1317, 0.4997], [0, 0.4997]],
    }),
  }),
});

/** Planta do andar do empreendimento, se servir para o bloco (mesmo número de finais). */
export function plantaDoAndarReal(empreendimentoId, bloco) {
  const p = PLANTAS_ANDAR[empreendimentoId];
  if (!p || !bloco || bloco.terminacoes !== p.terminacoes) return null;
  return p;
}

/** O ponto (u, v) está dentro do polígono? (regra par-ímpar) */
export function dentroDoPoligono(u, v, pontos) {
  let dentro = false;
  for (let i = 0, j = pontos.length - 1; i < pontos.length; j = i++) {
    const [xi, yi] = pontos[i];
    const [xj, yj] = pontos[j];
    if ((yi > v) !== (yj > v) && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

/** Qual final está no ponto (u, v) da planta, ou null (corredor, escada, fora). */
export function finalNoPonto(planta, u, v) {
  if (!planta) return null;
  for (const [t, pts] of Object.entries(planta.unidades)) if (dentroDoPoligono(u, v, pts)) return Number(t);
  return null;
}

/** Centro (de massa) do polígono: onde vai o número do apartamento. */
export function centroDoPoligono(pontos) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = pontos.length - 1; i < pontos.length; j = i++) {
    const [x0, y0] = pontos[j];
    const [x1, y1] = pontos[i];
    const f = x0 * y1 - x1 * y0;
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-12) return pontos[0] || [0, 0];
  return [cx / (3 * a), cy / (3 * a)];
}

/** Área (em unidades da imagem, 0..1) — usada nos testes para conferir a proporção entre as plantas. */
export function areaDoPoligono(pontos) {
  let a = 0;
  for (let i = 0, j = pontos.length - 1; i < pontos.length; j = i++) a += pontos[j][0] * pontos[i][1] - pontos[i][0] * pontos[j][1];
  return Math.abs(a) / 2;
}

/**
 * Onde a planta fica no modelo 3D de uma torre: centro, tamanho e giro.
 * O corpo da planta (faixa `corpo`) encosta nas fachadas da torre; a frente da planta (embaixo) fica do lado `frente` da torre.
 * @returns {{ centro: [number, number], largura: number, profundidade: number, giro: number, deUV: (u: number, v: number) => [number, number] } | null}
 */
export function posicaoDaPlantaNaTorre(planta, torre) {
  if (!planta || !torre) return null;
  const [x0, x1] = torre.x;
  const [z0, z1] = torre.z;
  const [c0, c1] = planta.corpo || [0, 1];
  const porV = (z1 - z0) / (c1 - c0);
  const profundidade = porV;
  const largura = x1 - x0;
  const frenteMais = torre.frente !== '-z';
  // v = c0 (fundos) encosta na fachada de dentro; v = c1 (frente) na fachada da frente.
  const deUV = frenteMais
    ? (u, v) => [x0 + u * largura, z0 + (v - c0) * porV]
    : (u, v) => [x1 - u * largura, z1 - (v - c0) * porV];
  const [cx, cz] = deUV(0.5, 0.5);
  return { centro: [cx, cz], largura, profundidade, giro: frenteMais ? 0 : Math.PI, deUV };
}
