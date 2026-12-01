import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
