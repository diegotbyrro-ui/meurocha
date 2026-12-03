import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {GLOSSARIO, obterTermo} from '../lib/portal-glossario.mjs';

const read = (p) => readFileSync(join(process.cwd(), p), 'utf8');

const ARQUIVOS = [
  'lib/portal-glossario.mjs',
  'app/portal/ajuda/BuscaGlossario.tsx',
  'app/portal/ajuda/page.tsx',
  'app/portal/ajuda/ajuda.css',
];

const IDS_OBRIGATORIOS = [
  'ato', 'ato-parcelado', 'mensais', 'intercaladas', 'entrega-chaves', 'incc', 'fgts', 'subsidio',
  'price', 'sac', 'comprometimento', 'financiamento', 'desconto', 'avaliacao', 'entrada', 'pix',
  'cnpj', 'book', 'memorial', 'perspectivas', 'tabela-precos', 'link-https',
];

test('R83 ajuda: glossario tem todos os ids obrigatorios com definicao curta', () => {
  for (const id of IDS_OBRIGATORIOS) {
    assert.ok(Object.prototype.hasOwnProperty.call(GLOSSARIO, id), `id ausente: ${id}`);
    const entrada = GLOSSARIO[id];
    assert.equal(typeof entrada.termo, 'string', id);
    assert.ok(entrada.termo.trim().length > 0, `termo vazio: ${id}`);
    assert.equal(typeof entrada.definicao, 'string', id);
    assert.ok(entrada.definicao.trim().length > 0, `definicao vazia: ${id}`);
    assert.ok(entrada.definicao.length <= 260, `definicao longa (${entrada.definicao.length}): ${id}`);
  }
});

test('R83 ajuda: obterTermo devolve entrada ou null', () => {
  assert.equal(obterTermo('xyz'), null);
  assert.equal(obterTermo('pix').termo, 'PIX');
  assert.equal(obterTermo('__proto__'), null);
});

test('R83 ajuda: arquivos existem', () => {
  for (const p of ARQUIVOS) assert.ok(existsSync(join(process.cwd(), p)), p);
});

test('Glossário mantém o endereço de ajuda e exibe os termos sem FAQ', () => {
  const src = read('app/portal/ajuda/page.tsx');
  assert.match(src, /export const dynamic = 'force-dynamic'/);
  assert.match(src, /import '\.\/ajuda\.css'/);
  assert.match(src, /titulo="Glossário"/);
  assert.match(src, /<BuscaGlossario glossario=\{glossarioOrdenado\}/);
  assert.doesNotMatch(src, /Perguntas frequentes|Para que serve cada área|AjudaPagina/);
});

test('R83 glossário: CSS fica limitado à página e termos não usam fetch', () => {
  assert.doesNotMatch(read('app/portal/ajuda/ajuda.css'), /^\s*(?:body|html|:root)\b[^{]*\{/m);
  for (const p of ARQUIVOS) {
    if (p.endsWith('.css')) continue;
    assert.doesNotMatch(read(p), /fetch\(/, p);
  }
});
