// R102 - Preços em massa: regra (base por planta + acréscimo por andar), colagem do Excel, escopo e gravação em lote.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarFakeSupabase } from './helpers/fake-supabase.mjs';
import { colagemEmBloco, gerarPrecosPelaRegra, lerColagem, unidadesDoEscopo, validarListaPrecos, LIMITE_PRECOS_POR_VEZ } from '../lib/espelho-precos.mjs';
import { aplicarPrecos } from '../lib/espelho-vendas-repo.mjs';
import { areaDaApi } from '../lib/portal-permissoes.mjs';

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const EMP = 'easy-rota-do-mar';
const PESSOA = { id: uuid(900), nome: 'Diego' };
const tipo = (t) => (t === 1 || t === 8 ? 'Slim' : t === 2 || t === 3 ? 'Premium' : t === 6 || t === 7 ? 'Master' : 'Spazzio');
function unidades() {
  const lista = [];
  let n = 1;
  for (const bloco of ['A', 'B']) for (let andar = 1; andar <= 3; andar++) for (let t = 1; t <= 8; t++) {
    lista.push({
      id: uuid(n++), empreendimento_id: EMP, bloco, andar, terminacao: t, numero: String(andar * 100 + t), tipologia: tipo(t),
      area_privativa: 45.21, preco_tabela: null, desconto_tipo: 'nenhum', desconto_valor: 0, condicao: '',
      status: 'disponivel', motivo_bloqueio: '', cliente: '', corretor: '', reserva_ate: null, observacao: '', atualizado_em: '2026-11-01T00:00:00Z',
    });
  }
  lista[0].status = 'vendido'; lista[0].preco_tabela = 250000; // A 101 vendido
  lista[9].preco_tabela = 280000; // A 202 já tem preço
  return lista;
}

test('regra: base por planta + R$ por andar + diferença do bloco + arredondamento', () => {
  const us = unidades();
  const r = gerarPrecosPelaRegra(us, { base: { Slim: '289.900', Premium: '319.900,00', Master: 334900, Spazzio: 'R$ 399.900' }, porAndar: { tipo: 'valor', valor: '2.000' }, porBloco: { B: '-3.000' }, arredondar: 100 });
  assert.equal(r.ok, true);
  const p = (bloco, num) => r.precos.get(us.find((u) => u.bloco === bloco && u.numero === num).id);
  assert.equal(p('A', '101'), undefined, 'vendida não muda');
  assert.equal(p('A', '108'), 289900);
  assert.equal(p('A', '308'), 293900);
  assert.equal(p('A', '204'), 401900);
  assert.equal(p('B', '101'), 286900);
  assert.equal(r.precos.size, 47);
});

test('regra: % composto por andar, só os sem preço e planta sem base', () => {
  const us = unidades();
  const r = gerarPrecosPelaRegra(us, { base: { Slim: 300000 }, porAndar: { tipo: 'percentual', valor: '1' }, arredondar: 1, apenasSemPreco: true });
  assert.equal(r.ok, true);
  assert.deepEqual(r.semBase.sort(), ['Master', 'Premium', 'Spazzio']);
  assert.equal(r.precos.get(us.find((u) => u.bloco === 'A' && u.numero === '308').id), 306030);
  assert.equal(r.precos.has(us[9].id), false, 'quem já tem preço fica');
});

test('regra: erros claros', () => {
  assert.equal(gerarPrecosPelaRegra(unidades(), { base: {} }).ok, false);
  assert.match(gerarPrecosPelaRegra(unidades(), { base: { Slim: 'abc' } }).erro, /Slim/);
  assert.match(gerarPrecosPelaRegra(unidades(), { base: { Slim: 1 }, porAndar: { tipo: 'percentual', valor: 50 } }).erro, /20%/);
  assert.match(gerarPrecosPelaRegra(unidades(), { base: { Slim: 1 }, porBloco: { B: 'x' } }).erro, /bloco B/);
});

test('colagem do Excel: tabulação, ponto e vírgula, moeda e células vazias', () => {
  assert.deepEqual(lerColagem('R$ 389.900,00\t390000\t\n391.000\t-\txyz\r\n'), [[389900, 390000, null], [391000, null, undefined]]);
  assert.deepEqual(lerColagem('1.000,50;2000'), [[1000.5, 2000]]);
  assert.equal(colagemEmBloco('389.900'), false);
  assert.equal(colagemEmBloco('1\t2'), true);
  assert.equal(colagemEmBloco('1\n2\n'), true);
});

test('escopo: bloco, planta, faixa de andares e situação', () => {
  const us = unidades();
  us[2].status = 'bloqueado';
  assert.equal(unidadesDoEscopo(us, {}).length, 47);
  assert.equal(unidadesDoEscopo(us, { situacao: 'disponivel' }).length, 46);
  assert.equal(unidadesDoEscopo(us, { situacao: 'bloqueado' }).length, 1);
  assert.equal(unidadesDoEscopo(us, { bloco: 'B', tipologia: 'Slim', andarDe: 2, andarAte: 3 }).length, 4);
  assert.equal(unidadesDoEscopo(us, { andarDe: 3, andarAte: 2 }).length, 32, 'faixa invertida também vale');
});

test('lista de preços: valida antes de ir ao banco', () => {
  assert.equal(validarListaPrecos([]).ok, false);
  assert.equal(validarListaPrecos([{ id: 'x', preco: 1 }]).ok, false);
  assert.equal(validarListaPrecos([{ id: uuid(1), preco: 'abc' }]).ok, false);
  assert.equal(validarListaPrecos([{ id: uuid(1), preco: 1 }, { id: uuid(1), preco: 2 }]).ok, false, 'repetido');
  assert.equal(validarListaPrecos(Array.from({ length: LIMITE_PRECOS_POR_VEZ + 1 }, (_, i) => ({ id: uuid(i + 1), preco: 1 }))).ok, false);
  assert.deepEqual(validarListaPrecos([{ id: uuid(1), preco: '389.900,00' }, { id: uuid(2), preco: null }]).lista, [{ id: uuid(1), preco: 389900 }, { id: uuid(2), preco: null }]);
});

test('gravação em lote: grava diferentes preços, pula vendida e iguais, guarda histórico', async () => {
  const us = unidades();
  const db = criarFakeSupabase({ espelho_unidades: us, espelho_historico: [] });
  const lista = [
    { id: us[0].id, preco: 999 }, // vendida
    { id: us[1].id, preco: '310.000,00' },
    { id: us[2].id, preco: 320000 },
    { id: us[9].id, preco: 280000 }, // igual
    { id: uuid(777), preco: 1 }, // outro empreendimento
  ];
  const r = await aplicarPrecos(db, EMP, lista, PESSOA, { paralelo: 2 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.alteradas.map((u) => u.preco_tabela).sort(), [310000, 320000]);
  assert.equal(r.ignoradas.length, 2);
  assert.ok(r.ignoradas.some((i) => i.motivo === 'já vendida'));
  const hist = db.tabelas ? db.tabelas.espelho_historico : null;
  if (hist) assert.equal(hist.length, 2);
  assert.equal((await aplicarPrecos(db, 'x', lista, PESSOA)).ok, false);
});

test('permissão e arquivos: rota exige "Mexer no espelho" e a tela usa a gravação em lote', () => {
  assert.equal(areaDaApi('/api/portal/espelho/precos', 'POST'), 'espelho_editar');
  const rota = readFileSync(new URL('../app/api/portal/espelho/precos/route.ts', import.meta.url), 'utf8');
  assert.match(rota, /protegerApi\(request, 'equipe'\)/);
  assert.match(rota, /aplicarPrecos\(/);
  const app = readFileSync(new URL('../lib/espelho-app.mjs', import.meta.url), 'utf8');
  assert.match(app, /visao\('precos', 'Preços em massa'\)/);
  assert.match(app, /opcoes\.api\.precos\(m\)/);
  assert.match(readFileSync(new URL('../app/_espelho/EspelhoMontado.tsx', import.meta.url), 'utf8'), /\/api\/portal\/espelho\/precos/);
});
