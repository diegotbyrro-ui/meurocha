import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f) => readFileSync(join(process.cwd(), f), 'utf8');

test('R91 tema vidro: carregado por último no layout do portal', () => {
  const layout = read('app/portal/layout.tsx');
  const pos = (s) => layout.indexOf(s);
  assert.ok(pos("import './r91-vidro-auto.css'") > pos("import './r85-acesso.css'"));
  assert.ok(pos("import './r91-vidro.css'") > pos("import './r91-vidro-auto.css'"));
});

test('R91 tema vidro: só na tela (impressão da proposta continua clara)', () => {
  for (const f of ['app/portal/r91-vidro.css', 'app/portal/r91-vidro-auto.css']) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '').trim();
    assert.match(css, /^@media screen \{/, f);
  }
  const auto = read('app/portal/r91-vidro-auto.css');
  assert.doesNotMatch(auto, /print|login/, 'login e impressão ficam de fora');
  assert.match(read('app/portal/r91-vidro.css'), /--r-surface: rgba\(255, 255, 255, 0\.07\)/);
});

test('R101: layout vidro sobre foto (trilho de ícones, pílulas no topo, cartões coloridos)', () => {
  const layout = read('app/portal/layout.tsx');
  assert.ok(layout.indexOf("import './r101-v57.css'") > layout.indexOf("import './r91-vidro.css'"), 'R101 carrega por último');
  assert.match(layout, /className="r101-pilulas" aria-label="Atalhos principais"/);
  assert.match(layout, /className="r101-avatar"/);
  // as pílulas respeitam as permissões
  assert.match(layout, /\{ve\('espelho_ver'\) \? <Link href="\/portal\/espelho"><Icone nome="camadas" tamanho=\{16\} \/> Espelho<\/Link> : null\}/);
  assert.match(layout, /\{equipe && ve\('financeiro_ver'\) \? <Link href="\/portal\/financeiro">/);
  assert.match(read('app/portal/NavAtivo.tsx'), /\.r101-pilulas a\[href\^="\/portal"\]/);
  const css = read('app/portal/r101-v57.css');
  assert.match(css, /^@media screen \{/m);
  // R103: fundo virou a foto aérea de Maceió (drone da Rocha), com véu azulado para leitura
  assert.match(css, /\/portal\/fundo-alagoas-aerea\.webp/);
  assert.doesNotMatch(css, /erm-fachada\.webp/);
  assert.ok(existsSync(join(process.cwd(), 'public/portal/fundo-alagoas-aerea.webp')));
  assert.match(css, /\.r83-sidebar:focus-within/, 'trilho abre pelo teclado também');
  assert.match(css, /prefers-reduced-motion/);
  assert.match(read('app/portal/DashboardClient.tsx'), /'Bom dia' : h < 18 \? 'Boa tarde'/);
});
