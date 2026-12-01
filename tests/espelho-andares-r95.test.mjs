// R95 - Andares do espelho (régua, plantinha do andar e resumo por andar).
import test from 'node:test';
import assert from 'node:assert/strict';
import { andarVizinho, andaresDoBloco, faixaDoAndar, plantaDoAndar, primeiroAndar, resumoDoAndar } from '../lib/espelho-andares.mjs';
import { caixasDasUnidades, MODELOS_3D } from '../lib/espelho-modelos.mjs';

const bloco = { id: 'A', nome: 'Bloco A', andares: 13, terminacoes: 8 };

test('andares do bloco: do mais alto para o mais baixo, respeitando o primeiro andar', () => {
  assert.deepEqual(andaresDoBloco(bloco).slice(0, 3), [13, 12, 11]);
  assert.equal(andaresDoBloco(bloco).at(-1), 1);
  assert.equal(andaresDoBloco(bloco).length, 13);
  assert.deepEqual(andaresDoBloco({ ...bloco, andares: 3, primeiro_andar: 2 }), [4, 3, 2]);
  assert.deepEqual(andaresDoBloco({ andares: 0 }), []);
  assert.equal(primeiroAndar({}), 1);
});

test('andar vizinho para nos limites', () => {
  assert.equal(andarVizinho(bloco, 7, 1), 8);
  assert.equal(andarVizinho(bloco, 7, -1), 6);
  assert.equal(andarVizinho(bloco, 13, 1), null);
  assert.equal(andarVizinho(bloco, 1, -1), null);
  assert.equal(andarVizinho({ ...bloco, primeiro_andar: 2 }, 2, -1), null);
});

test('plantinha do andar: frente 1..metade, fundos do maior para o menor', () => {
  assert.deepEqual(plantaDoAndar(8), { fundos: [8, 7, 6, 5], frente: [1, 2, 3, 4] });
  assert.deepEqual(plantaDoAndar(5), { fundos: [5, 4], frente: [1, 2, 3] });
  assert.deepEqual(plantaDoAndar(1), { fundos: [], frente: [1] });
  assert.deepEqual(plantaDoAndar(0), { fundos: [], frente: [] });
});

test('plantinha bate com as caixas do prédio 3D (mesmo lado e mesma ordem)', () => {
  const m = MODELOS_3D['easy-rota-do-mar'];
  const caixas = caixasDasUnidades(m, [bloco]).filter((c) => c.andar === 1);
  const x = (t) => { const c = caixas.find((k) => k.terminacao === t); return (c.min[0] + c.max[0]) / 2; };
  const z = (t) => { const c = caixas.find((k) => k.terminacao === t); return (c.min[2] + c.max[2]) / 2; };
  const { fundos, frente } = plantaDoAndar(8);
  // Bloco A tem a frente em +z: da esquerda para a direita = x crescente, na plantinha e no 3D.
  for (let i = 1; i < frente.length; i++) assert.ok(x(frente[i]) > x(frente[i - 1]));
  for (let i = 1; i < fundos.length; i++) assert.ok(x(fundos[i]) > x(fundos[i - 1]));
  for (const t of frente) for (const f of fundos) assert.ok(z(t) > z(f));
});

test('resumo do andar conta situações e acha o menor preço disponível', () => {
  const us = [
    { terminacao: 1, _status: 'disponivel', p: 300 },
    { terminacao: 2, _status: 'disponivel', p: 250 },
    { terminacao: 3, _status: 'disponivel', p: null },
    { terminacao: 4, _status: 'vendido', p: 100 },
    { terminacao: 5, status: 'reservado', p: 200 },
    { terminacao: 6, _status: 'bloqueado', p: 50 },
  ];
  const r = resumoDoAndar(us, (u) => u.p);
  assert.equal(r.total, 6);
  assert.equal(r.disponivel, 3);
  assert.equal(r.vendido, 1);
  assert.equal(r.reservado, 1);
  assert.equal(r.bloqueado, 1);
  assert.equal(r.menorPreco, 250);
  assert.equal(r.semPreco, 1);
  assert.equal(resumoDoAndar(us).menorPreco, null);
});

test('faixa do andar segue a ordem dos finais e marca final que não existe', () => {
  const us = [{ terminacao: 2, _status: 'vendido' }, { terminacao: 1, status: 'disponivel' }];
  assert.deepEqual(faixaDoAndar(us, 3), ['disponivel', 'vendido', null]);
});
