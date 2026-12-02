// R96 - Planta real do pavimento tipo (painel do andar e corte do prédio 3D).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTAS_ANDAR, areaDoPoligono, centroDoPoligono, dentroDoPoligono, finalNoPonto, plantaDoAndarReal, posicaoDaPlantaNaTorre } from '../lib/espelho-plantas-andar.mjs';
import { plantaDoAndar } from '../lib/espelho-andares.mjs';
import { MODELOS_3D, caixasDasUnidades } from '../lib/espelho-modelos.mjs';
import { existsSync } from 'node:fs';

const ERM = PLANTAS_ANDAR['easy-rota-do-mar'];
const bloco = { id: 'A', nome: 'Bloco A', andares: 13, terminacoes: 8 };

test('planta do andar existe só para blocos com o mesmo número de finais', () => {
  assert.equal(plantaDoAndarReal('easy-rota-do-mar', bloco), ERM);
  assert.equal(plantaDoAndarReal('easy-rota-do-mar', { ...bloco, terminacoes: 6 }), null);
  assert.equal(plantaDoAndarReal('outro', bloco), null);
  assert.ok(existsSync(new URL(`../public${ERM.imagem}`, import.meta.url)), 'imagem da planta está em public/');
});

test('cada final tem um polígono dentro da imagem e ninguém se sobrepõe', () => {
  assert.deepEqual(Object.keys(ERM.unidades).map(Number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const pts of Object.values(ERM.unidades)) for (const [u, v] of pts) assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1);
  // o centro de cada um cai nele mesmo, e só nele
  for (const [t, pts] of Object.entries(ERM.unidades)) {
    const [cx, cy] = centroDoPoligono(pts);
    assert.equal(finalNoPonto(ERM, cx, cy), Number(t), `centro do ${t}`);
  }
  // amostra em grade: nenhum ponto em dois apartamentos
  for (let u = 0.005; u < 1; u += 0.01) for (let v = 0.005; v < 1; v += 0.01) {
    const n = Object.values(ERM.unidades).filter((pts) => dentroDoPoligono(u, v, pts)).length;
    assert.ok(n <= 1, `sobreposição em ${u},${v}`);
  }
});

test('corredor e escada não são apartamento', () => {
  assert.equal(finalNoPonto(ERM, 0.3, 0.5), null); // corredor
  assert.equal(finalNoPonto(ERM, 0.49, 0.2), null); // escada
  assert.equal(finalNoPonto(ERM, 0.49, 0.8), null); // elevadores
});

test('mesma posição da plantinha: frente embaixo (1 2 3 4), fundos em cima (8 7 6 5)', () => {
  const { fundos, frente } = plantaDoAndar(8);
  const c = (t) => centroDoPoligono(ERM.unidades[t]);
  for (let i = 1; i < 4; i++) { assert.ok(c(frente[i])[0] > c(frente[i - 1])[0]); assert.ok(c(fundos[i])[0] > c(fundos[i - 1])[0]); }
  for (const t of frente) assert.ok(c(t)[1] > 0.5);
  for (const t of fundos) assert.ok(c(t)[1] < 0.5);
});

test('áreas na planta batem com as tipologias (Slim < Premium/Master < Spazzio)', () => {
  const a = (t) => areaDoPoligono(ERM.unidades[t]);
  // Slim 39,19 · Premium 45,21 · Master 47,91 · Spazzio 58,60 m²
  assert.ok(a(1) < a(2) && a(8) < a(7));
  assert.ok(a(2) < a(4) && a(7) < a(5));
  const razao = a(4) / a(1);
  assert.ok(razao > 1.3 && razao < 1.7, `Spazzio/Slim = ${razao}`);
});

test('planta encaixa na torre do 3D: corpo nas fachadas, frente do lado certo', () => {
  const m = MODELOS_3D['easy-rota-do-mar'];
  const A = posicaoDaPlantaNaTorre(ERM, m.blocos.A);
  const [xa, za] = A.deUV(0, ERM.corpo[0]);
  const [xb, zb] = A.deUV(1, ERM.corpo[1]);
  assert.ok(Math.abs(xa - m.blocos.A.x[0]) < 1e-9 && Math.abs(xb - m.blocos.A.x[1]) < 1e-9);
  assert.ok(Math.abs(za - m.blocos.A.z[0]) < 1e-9 && Math.abs(zb - m.blocos.A.z[1]) < 1e-9);
  assert.equal(A.giro, 0);
  const B = posicaoDaPlantaNaTorre(ERM, m.blocos.B);
  assert.equal(B.giro, Math.PI);
  assert.ok(B.deUV(0.5, 1)[1] < B.deUV(0.5, 0)[1], 'na torre B a frente fica em -z');
  assert.ok(B.deUV(0, 0.5)[0] > B.deUV(1, 0.5)[0], 'na torre B a esquerda da planta fica em +x');
  assert.equal(posicaoDaPlantaNaTorre(null, m.blocos.A), null);
});

test('caixas do 3D caem em cima do apartamento certo da planta', () => {
  const m = MODELOS_3D['easy-rota-do-mar'];
  const blocos = [bloco, { id: 'B', nome: 'Bloco B', andares: 13, terminacoes: 8 }];
  for (const c of caixasDasUnidades(m, blocos).filter((k) => k.andar === 3)) {
    const torre = m.blocos[c.bloco];
    const pos = posicaoDaPlantaNaTorre(ERM, torre);
    const x = (c.min[0] + c.max[0]) / 2;
    const z = (c.min[2] + c.max[2]) / 2;
    // inverte deUV: acha (u, v) do centro da caixa
    const [x0] = pos.deUV(0, 0.5); const [x1] = pos.deUV(1, 0.5);
    const [, z0] = pos.deUV(0.5, 0); const [, z1] = pos.deUV(0.5, 1);
    const u = (x - x0) / (x1 - x0);
    const v = (z - z0) / (z1 - z0);
    // a caixa é uma faixa na fachada; procura o final na mesma coluna, do lado (frente/fundos) da caixa
    const achados = new Set();
    for (let k = -0.06; k <= 0.06; k += 0.02) { const t = finalNoPonto(ERM, u + k * 0.2, v); if (t) achados.add(t); }
    assert.ok(achados.has(c.terminacao), `${c.chave} → ${[...achados]}`);
  }
});

test('R97: paredes do contorno sem repetir a divisa entre vizinhos', async () => {
  const { paredesDaPlanta } = await import('../lib/espelho-plantas-andar.mjs');
  const quadrado = { unidades: { 1: [[0, 0], [0.5, 0], [0.5, 1], [0, 1]], 2: [[0.5, 0], [1, 0], [1, 1], [0.5, 1]] } };
  const s = paredesDaPlanta(quadrado);
  // topo e base viram uma parede só cada; divisa em u=0.5 entra uma vez; laterais u=0 e u=1
  assert.equal(s.length, 5);
  assert.equal(s.filter(([[u0], [u1]]) => u0 === 0.5 && u1 === 0.5).length, 1);
  assert.ok(s.some(([[u0, v0], [u1, v1]]) => v0 === 0 && v1 === 0 && u0 === 0 && u1 === 1));
  const erm = paredesDaPlanta(ERM);
  assert.ok(erm.length > 20 && erm.length < 80, `paredes: ${erm.length}`);
  for (const [[u0, v0], [u1, v1]] of erm) assert.ok(u0 === u1 || v0 === v1, 'só paredes retas');
  assert.deepEqual(paredesDaPlanta(null), []);
});

test('R98: arquivo de paredes da maquete é válido e cobre o pavimento', async () => {
  const { lerParedes } = await import('../lib/espelho-plantas-andar.mjs');
  const { readFileSync } = await import('node:fs');
  assert.ok(existsSync(new URL(`../public${ERM.imagem3d}`, import.meta.url)), 'imagem 3D está em public/');
  const json = JSON.parse(readFileSync(new URL(`../public${ERM.paredes}`, import.meta.url), 'utf8'));
  const ps = lerParedes(json);
  assert.ok(ps.length > 300 && ps.length < 3000, `paredes: ${ps.length}`);
  for (const [u0, v0, u1, v1] of ps) assert.ok(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u1 > u0 && v1 > v0);
  // tem parede nas quatro pontas do prédio (fachadas)
  assert.ok(ps.some(([u0]) => u0 < 0.02) && ps.some(([, , u1]) => u1 > 0.98));
  assert.ok(ps.some(([, v0]) => v0 < 0.06) && ps.some(([, , , v1]) => v1 > 0.94));
  // o corredor central fica livre (sem parede no meio dele)
  const noCorredor = ps.filter(([u0, v0, u1, v1]) => u0 < 0.35 && u1 > 0.3 && v0 < 0.5 && v1 > 0.5);
  assert.equal(noCorredor.length, 0);
  // leitura tolerante
  assert.deepEqual(lerParedes(null), []);
  assert.deepEqual(lerParedes({ escala: 100, paredes: [[0, 0, 50, 10], [5, 5, 1, 1], 'x'] }), [[0, 0, 0.5, 0.1]]);
});
