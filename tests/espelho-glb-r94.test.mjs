import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { MODELOS_3D, caixasDasUnidades, modeloDoEmpreendimento, vagasNoEixo } from '../lib/espelho-modelos.mjs';

const read = (f) => readFileSync(join(process.cwd(), f), 'utf8');
const ERM = MODELOS_3D['easy-rota-do-mar'];
const BLOCOS = [{ id: 'A', nome: 'Bloco A', andares: 13, terminacoes: 8, primeiro_andar: 1 }, { id: 'B', nome: 'Bloco B', andares: 13, terminacoes: 8, primeiro_andar: 1 }];

test('R94 caixas: uma por apartamento, dentro da torre e fora da coluna central', () => {
  const cx = caixasDasUnidades(ERM, BLOCOS);
  assert.equal(cx.length, 208);
  assert.equal(new Set(cx.map((c) => c.chave)).size, 208);
  for (const c of cx) {
    const t = ERM.blocos[c.bloco];
    assert.ok(c.min[0] >= t.x[0] && c.max[0] <= t.x[1], c.chave);
    assert.ok(c.min[1] >= ERM.terreo && c.max[1] <= ERM.cobertura, c.chave);
    assert.ok(c.max[0] <= ERM.nucleo[0] || c.min[0] >= ERM.nucleo[1], `fora do núcleo ${c.chave}`);
    assert.ok(c.min[0] < c.max[0] && c.min[1] < c.max[1] && c.min[2] < c.max[2]);
  }
});

test('R94 caixas: finais 1-4 na fachada da frente, da esquerda para a direita', () => {
  const cx = caixasDasUnidades(ERM, BLOCOS);
  const a = (t) => cx.find((c) => c.chave === `A|1|${t}`);
  // Torre A: frente em +z; quem olha de +z vê -x à esquerda.
  assert.ok(a(1).min[0] < a(2).min[0] && a(2).min[0] < a(3).min[0] && a(3).min[0] < a(4).min[0]);
  assert.ok(a(1).max[2] > 0.37, 'sai um pouco da fachada da frente');
  assert.ok(a(5).max[2] < a(1).min[2], 'finais 5-8 nos fundos');
  assert.ok(a(5).min[0] > a(8).min[0], 'nos fundos, o 5 fica do lado +x');
  // Torre B: frente em -z; quem olha de -z vê +x à esquerda.
  const b = (t) => cx.find((c) => c.chave === `B|1|${t}`);
  assert.ok(b(1).min[0] > b(4).min[0]);
  assert.ok(b(1).min[2] < -0.37);
  // andares sobem
  assert.ok(cx.find((c) => c.chave === 'A|13|1').min[1] > a(1).max[1]);
});

test('R94 modelo: só usa o GLB quando todos os blocos estão no arquivo', () => {
  assert.equal(modeloDoEmpreendimento('easy-rota-do-mar', BLOCOS), ERM);
  assert.equal(modeloDoEmpreendimento('easy-rota-do-mar', [...BLOCOS, { id: 'C', andares: 2, terminacoes: 2 }]), null);
  assert.equal(modeloDoEmpreendimento('outro', BLOCOS), null);
  assert.deepEqual(vagasNoEixo(2, 0, 1, [0.4, 0.6]), [[0, 0.4], [0.6, 1]]);
  assert.equal(vagasNoEixo(3, 0, 1, [0.4, 0.6]).length, 3);
});

test('R94 arquivos: three.js local, modelo leve, R da Rocha e troca para o prédio CSS se falhar', () => {
  assert.ok(existsSync('public/vendor/three/three-espelho.min.js'));
  assert.match(read('public/vendor/three/LICENSE'), /MIT License/);
  const glb = statSync('public/experiencia/easy-rota-do-mar/predio-3d.glb').size;
  assert.ok(glb > 1_000_000 && glb < 8_000_000, `modelo com ${glb} bytes`);
  assert.ok(existsSync('public/experiencia/easy-rota-do-mar/rocha-r.png'));
  const v = read('lib/espelho-predio-glb.mjs');
  assert.match(v, /import\(\/\* webpackIgnore: true \*\/ URL_THREE\)/);
  const app = read('lib/espelho-app.mjs');
  assert.match(app, /aoFalhar: \(\) => \{ st\.usarGLB = false; desenharPalco\(\); \}/);
  assert.match(app, /temWebGL\(\)/);
  assert.match(read('eslint.config.mjs'), /public\/vendor\/\*\*/);
});
