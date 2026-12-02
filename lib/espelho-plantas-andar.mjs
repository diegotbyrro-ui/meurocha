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
    // R98: versão maior para o piso da maquete 3D e as paredes tiradas da própria planta (retângulos em 1/10000).
    imagem3d: '/experiencia/easy-rota-do-mar/planta-andar-3d.webp',
    paredes: '/experiencia/easy-rota-do-mar/paredes-andar.json',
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

/**
 * R97: paredes do contorno de cada apartamento (divisas, corredor e fachada), para levantar em 3D
 * por cima da planta no corte do prédio. Trechos repetidos (a divisa entre dois apartamentos) entram uma vez só;
 * trechos sobrepostos na mesma linha são unidos.
 * @returns {Array<[[number, number], [number, number]]>} segmentos horizontais ou verticais, em (u, v)
 */
export function paredesDaPlanta(planta) {
  if (!planta) return [];
  const linhas = new Map(); // "h|v" ou "v|u" -> lista de [ini, fim]
  const arred = (n) => Math.round(n * 1e4) / 1e4;
  for (const pts of Object.values(planta.unidades)) {
    for (let i = 0; i < pts.length; i++) {
      const [u0, v0] = pts[i];
      const [u1, v1] = pts[(i + 1) % pts.length];
      if (arred(v0) === arred(v1)) {
        const k = `h|${arred(v0)}`;
        (linhas.get(k) || linhas.set(k, []).get(k)).push([Math.min(u0, u1), Math.max(u0, u1)]);
      } else if (arred(u0) === arred(u1)) {
        const k = `v|${arred(u0)}`;
        (linhas.get(k) || linhas.set(k, []).get(k)).push([Math.min(v0, v1), Math.max(v0, v1)]);
      }
    }
  }
  const segmentos = [];
  for (const [k, trechos] of linhas) {
    const [tipo, pos] = k.split('|');
    const p = Number(pos);
    trechos.sort((a, b) => a[0] - b[0]);
    let atual = null;
    const fechar = () => {
      if (!atual || atual[1] - atual[0] < 1e-6) return;
      segmentos.push(tipo === 'h' ? [[atual[0], p], [atual[1], p]] : [[p, atual[0]], [p, atual[1]]]);
    };
    for (const t of trechos) {
      if (atual && t[0] <= atual[1] + 1e-6) atual[1] = Math.max(atual[1], t[1]);
      else { fechar(); atual = [...t]; }
    }
    fechar();
  }
  return segmentos;
}

/**
 * R98: lê o arquivo de paredes (gerado por scripts/modelo-3d/paredes_da_planta.py).
 * @returns {Array<[number, number, number, number]>} retângulos [u0, v0, u1, v1] de 0 a 1
 */
export function lerParedes(json) {
  const q = Number(json?.escala) || 0;
  if (!q || !Array.isArray(json?.paredes)) return [];
  return json.paredes
    .filter((r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite) && r[2] > r[0] && r[3] > r[1])
    .map((r) => [r[0] / q, r[1] / q, r[2] / q, r[3] / q]);
}
