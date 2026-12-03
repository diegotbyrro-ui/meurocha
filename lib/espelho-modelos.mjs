// R94 - Modelos 3D (GLB) dos empreendimentos e onde fica cada apartamento dentro deles.
// Funções puras (sem navegador). Testadas em tests/espelho-glb-r94.test.mjs.
//
// Como ajustar um modelo novo: abra o GLB, veja as medidas (o Easy Rota do Mar tem ~0,94 × 0,98 × 0,74)
// e preencha: altura do térreo e da cobertura, o retângulo (x, z) de cada torre, de que lado fica a
// frente (onde estão os finais 1, 2, 3...) e a faixa da coluna central (sem apartamentos).
// As caixas coloridas por cima do prédio saem daqui.

export const MODELOS_3D = Object.freeze({
  'easy-rota-do-mar': Object.freeze({
    url: '/experiencia/easy-rota-do-mar/predio-3d.glb',
    // Medidas no espaço do arquivo (y para cima). Lajes medidas no modelo: térreo até 0,082; cobertura em 0,902.
    terreo: 0.082,
    cobertura: 0.902,
    // Coluna central (núcleo de escada e elevador), sem apartamentos.
    nucleo: [-0.026, 0.028], // R96: faixa da escada que vale para as duas torres (pela planta)
    blocos: Object.freeze({
      // Torre Norte, na frente: fachada com a coluna azul em +z.
      A: Object.freeze({ nome: 'Torre Norte', x: [-0.462, 0.468], z: [0.12, 0.37], frente: '+z' }),
      // Torre Sul, atrás: fachada principal em -z.
      B: Object.freeze({ nome: 'Torre Sul', x: [-0.468, 0.466], z: [-0.37, -0.122], frente: '-z' }),
    }),
    // R da Rocha no topo da coluna central de cada torre (centro, lado para onde olha e largura).
    marcas: Object.freeze([
      Object.freeze({ centro: [0.002, 0.944], lado: '+z', z: 0.37, largura: 0.05 }),
      Object.freeze({ centro: [0.002, 0.944], lado: '-z', z: -0.37, largura: 0.05 }),
    ]),
    centro: Object.freeze([0, 0.5, 0]),
    // R96: largura de cada apartamento ao longo da torre, tirada da planta do pavimento tipo
    // (fração da largura da torre; da esquerda para a direita de quem olha a frente).
    colunas: Object.freeze([[0, 0.2089], [0.2089, 0.4544], [0.5302, 0.7744], [0.7744, 1]]),
  }),
});

/** Modelo do empreendimento, se todos os blocos dele estiverem mapeados no GLB. */
export function modeloDoEmpreendimento(empreendimentoId, blocos) {
  const m = MODELOS_3D[empreendimentoId];
  if (!m || !Array.isArray(blocos) || blocos.length === 0) return null;
  return blocos.every((b) => m.blocos[b.id]) ? m : null;
}

/** Divide [x0, x1] em n vagas; com número par, metade de cada lado da coluna central. */
export function vagasNoEixo(n, x0, x1, nucleo) {
  const corta = (a, b, k) => Array.from({ length: k }, (_, i) => [a + ((b - a) * i) / k, a + ((b - a) * (i + 1)) / k]);
  if (nucleo && n % 2 === 0 && nucleo[0] > x0 && nucleo[1] < x1) return [...corta(x0, nucleo[0], n / 2), ...corta(nucleo[1], x1, n / 2)];
  return corta(x0, x1, n);
}

/**
 * Caixa (min, max) de cada apartamento, no espaço do modelo.
 * Frente: finais 1..metade, da esquerda para a direita de quem olha a fachada da frente.
 * Fundos: os outros finais, da esquerda para a direita de quem olha a fachada de trás.
 * @returns {{ chave: string, bloco: string, andar: number, terminacao: number, min: number[], max: number[] }[] | null}
 */
export function caixasDasUnidades(modelo, blocos) {
  if (!modelo) return null;
  const caixas = [];
  const folga = 0.004; // a caixa sai um pouco para fora da fachada, para a cor aparecer por cima
  for (const b of blocos) {
    const t = modelo.blocos[b.id];
    if (!t) return null;
    const base = Number.isInteger(b.primeiro_andar) ? b.primeiro_andar : 1;
    const h = (modelo.cobertura - modelo.terreo) / b.andares;
    const total = b.terminacoes;
    const meio = Math.ceil(total / 2);
    const fundos = total - meio;
    const zMeio = (t.z[0] + t.z[1]) / 2;
    const frenteMais = t.frente !== '-z';
    const zFrente = frenteMais ? [zMeio + 0.002, t.z[1] + folga] : [t.z[0] - folga, zMeio - 0.002];
    const zFundos = frenteMais ? [t.z[0] - folga, zMeio - 0.002] : [zMeio + 0.002, t.z[1] + folga];
    // R96: com as colunas da planta, cada apartamento tem a largura real; senão, divide igual.
    const doModelo = Array.isArray(modelo.colunas) && modelo.colunas.length === meio && fundos === meio
      ? (frenteMais ? modelo.colunas : modelo.colunas.map(([a, c]) => [1 - c, 1 - a]).reverse()).map(([a, c]) => [t.x[0] + a * (t.x[1] - t.x[0]), t.x[0] + c * (t.x[1] - t.x[0])])
      : null;
    const vFrente = doModelo || vagasNoEixo(meio, t.x[0], t.x[1], modelo.nucleo);
    const vFundos = fundos > 0 ? doModelo || vagasNoEixo(fundos, t.x[0], t.x[1], modelo.nucleo) : [];
    for (let k = 0; k < b.andares; k++) {
      const andar = base + k;
      const y0 = modelo.terreo + k * h + h * 0.06;
      const y1 = modelo.terreo + (k + 1) * h - h * 0.06;
      for (let i = 0; i < meio; i++) {
        const vaga = vFrente[frenteMais ? i : meio - 1 - i];
        caixas.push({ chave: `${b.id}|${andar}|${i + 1}`, bloco: b.id, andar, terminacao: i + 1, min: [vaga[0] + 0.003, y0, zFrente[0]], max: [vaga[1] - 0.003, y1, zFrente[1]] });
      }
      for (let i = 0; i < fundos; i++) {
        const vaga = vFundos[frenteMais ? fundos - 1 - i : i];
        caixas.push({ chave: `${b.id}|${andar}|${meio + 1 + i}`, bloco: b.id, andar, terminacao: meio + 1 + i, min: [vaga[0] + 0.003, y0, zFundos[0]], max: [vaga[1] - 0.003, y1, zFundos[1]] });
      }
    }
  }
  return caixas;
}
