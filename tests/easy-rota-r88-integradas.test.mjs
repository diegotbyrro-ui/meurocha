import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const ler = (arquivo) => readFileSync(arquivo, 'utf8');
const widget = ler('public/rocha-anotacoes.js');
const integracao = ler('app/experiencia/easy-rota-do-mar/anotacoes/Integradas.tsx');

test('o ponto numerado abre um comentário na posição da marcação', () => {
  assert.match(widget, /numero: proximo\+\+/);
  assert.match(widget, /clientX - rect.left/);
  assert.match(widget, /clientY - rect.top/);
  assert.match(widget, /campo.focus\(\{preventScroll: true\}\)/);
  assert.match(widget, /let esquerda = x - larguraCaixa \/ 2/);
});

test('as anotações são guardadas no navegador e enviadas somente pelo formulário', () => {
  assert.match(widget, /meurocha-r88-setas-v1/);
  assert.match(widget, /localStorage\.setItem/);
  assert.match(widget, /form\.addEventListener\('submit'/);
  assert.match(widget, /fetch\('\/api\/anotacoes'/);
  assert.match(widget, /createElement\(tag\)/);
  assert.doesNotMatch(widget, /innerHTML\s*=/);
});

test('a experiência fornece o contexto visual para reabrir o ponto', () => {
  assert.match(integracao, /rocha:anotacoes-contexto/);
  assert.match(integracao, /rocha:anotacoes-ir/);
  assert.match(widget, /naTela\(nota\)/);
  assert.match(widget, /ancoraId \+ nota\.id/);
});
