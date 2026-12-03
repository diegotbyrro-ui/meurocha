import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const ler = (arquivo) => readFileSync(arquivo, 'utf8');
const cliente = ler('app/experiencia/easy-rota-do-mar/EasyRotaClient.tsx');

test('a ferramenta é compartilhada pelo site espelhado e pelo portal', () => {
  const {pages} = JSON.parse(ler('site-mirror-manifest.json'));
  const caminhos = new Set(['/espelho/home/index.html', ...pages.map(pagina => pagina.staticPath)]);
  for (const caminho of caminhos) {
    assert.equal(ler('public' + caminho).match(/src="\/rocha-anotacoes\.js"/g)?.length, 1, caminho);
  }
  assert.match(ler('app/layout.tsx'), /src="\/rocha-anotacoes\.js"/);
});

test('a experiência fornece contextos distintos e permite voltar ao local marcado', () => {
  for (const contexto of ['tela:abertura', 'tela:menu', 'plantas:tipologias', 'lazer:implantacao']) {
    assert.ok(cliente.includes(contexto), contexto);
  }
  for (const secao of ['localizacao','lazer','plantas','imagens','videos','ficha','institucional']) {
    assert.ok(cliente.includes("{ id: '" + secao + "'"), secao);
  }
  assert.match(cliente, /<AnotacoesIntegradas contexto=\{r89Context\} onNavegar=\{r89Navegar\}/);
  assert.match(cliente, /r88Navegar\(nota\)/);
});
