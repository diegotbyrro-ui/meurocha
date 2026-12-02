import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';

const read = (p) => readFileSync(join(process.cwd(), p), 'utf8');

test('R82: menu lateral e mobile levam à Central e ao simulador de entrada', () => {
  const layout = read('app/portal/layout.tsx');
  // R101: menu lateral, menu do celular e pílulas do topo.
  assert.equal((layout.match(/href="\/portal\/central"/g) || []).length, 3);
  assert.equal((layout.match(/href="\/portal\/simulador"/g) || []).length, 3);
  assert.match(layout, /if\(!portalCookieValid\(cookie\)\)/);
  assert.doesNotMatch(layout, /localStorage|mockAdmin/);
});

test('R82: Central dos empreendimentos com abas do quadro do cliente', () => {
  for (const p of ['app/portal/central/page.tsx', 'app/portal/central/[id]/page.tsx', 'app/portal/central/CentralEmpreendimentoClient.tsx', 'app/portal/central/central.css']) assert.ok(existsSync(p), p);
  const client = read('app/portal/central/CentralEmpreendimentoClient.tsx');
  for (const token of ['Dados e pagamento', 'Materiais', 'Vídeos', 'Redes sociais', 'Simulador', 'Copiar CNPJ', 'Copiar chave PIX', 'rel="noopener noreferrer"', '/portal/simulador?emp=']) assert.ok(client.includes(token), token);
  assert.match(read('app/portal/central/[id]/page.tsx'), /notFound\(\)/);
  for (const p of ['app/portal/central/page.tsx', 'app/portal/central/CentralEmpreendimentoClient.tsx']) assert.doesNotMatch(read(p), /fetch\(|createClient\(|service_role|localStorage/);
  const css = read('app/portal/central/central.css');
  assert.doesNotMatch(css, /^(?:\s*)(?:body|html|:root)\s*\{/m);
});

test('R83 postagens: Redes sociais é uma lista unica, sem meses, com filtro e textos de uso', () => {
  const client = read('app/portal/central/CentralEmpreendimentoClient.tsx');
  for (const token of [
    'Redes sociais',
    'Vídeos e postagens prontos para você baixar e publicar nas suas redes.',
    'Abrir (nova aba)',
    'Copiar link',
    'Ainda não há postagens cadastradas.',
    'Cadastrar agora',
    '/portal/atualizar?emp=',
    'Antes de publicar, confira se a legenda e o contato são os seus.',
    'aria-pressed',
    'r82-post-grid',
    'r82-badge',
  ]) assert.ok(client.includes(token), token);
  assert.match(client, /target="_blank" rel="noopener noreferrer"/);
  for (const p of ['app/portal/central/CentralEmpreendimentoClient.tsx', 'app/portal/central/[id]/page.tsx', 'app/portal/central/page.tsx', 'app/portal/atualizar/AtualizarClient.tsx', 'app/portal/atualizar/page.tsx', 'app/portal/central/central.css', 'app/portal/atualizar/atualizar.css']) {
    const src = read(p);
    assert.doesNotMatch(src, /mes(?:Atual|esComPostagem)|mesesCom|MESES|meses=|r82-month|r83u-mes\b|janeiro a dezembro/, p);
  }
  assert.match(read('app/portal/atualizar/AtualizarClient.tsx'), /TIPOS_POSTAGEM|tiposPostagem/);
  assert.match(read('app/portal/atualizar/AtualizarClient.tsx'), /Adicionar postagem/);
});

test('R82: simulador de entrada no portal, com o painel R6 preservado', () => {
  const page = read('app/portal/simulador/page.tsx');
  assert.match(page, /SimuladorEntradaClient/);
  assert.match(page, /SimuladorNativo/);
  assert.match(page, /searchParams/);
  const client = read('app/portal/simulador/SimuladorEntradaClient.tsx');
  assert.match(client, /@\/lib\/simulador-entrada\.mjs/);
  for (const token of ['recalcular', 'cronograma', 'planoEntrada', 'calcularEntrada', 'window.print', 'Imprimir proposta']) assert.ok(client.includes(token), token);
  assert.doesNotMatch(client, /fetch\(|createClient\(|localStorage/);
  const css = read('app/portal/simulador/simulador-entrada.css');
  assert.doesNotMatch(css, /^(?:\s*)(?:body|html|:root)\s*\{/m);
});

test('R82: atalhos do painel apontam para a Central', () => {
  const dash = read('app/portal/DashboardClient.tsx');
  assert.match(dash, /href="\/portal\/central"/);
});
