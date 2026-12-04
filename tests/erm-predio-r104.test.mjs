// R104 - Prédio 3D na seção Plantas da apresentação: andares, apartamentos e situação só quando liberada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarFakeSupabase } from './helpers/fake-supabase.mjs';
import { andaresComResumo, chavePlanta, temSituacao, textoDoAndar } from '../lib/erm-predio-explorar.mjs';
import { espelhoApresentacao } from '../lib/espelho-vendas-repo.mjs';

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const EMP = 'easy-rota-do-mar';
const ler = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

function banco({ publicado = false, precos = true, vendasAbertas = true } = {}) {
  const unidades = [];
  let n = 1;
  for (const bloco of ['A', 'B']) for (let andar = 1; andar <= 2; andar++) for (let t = 1; t <= 8; t++) {
    unidades.push({
      id: uuid(n++), empreendimento_id: EMP, bloco, andar, terminacao: t, numero: String(andar * 100 + t), tipologia: t === 1 ? 'Slim' : 'Premium', area_privativa: 39.19,
      preco_tabela: 300000, desconto_tipo: 'nenhum', desconto_valor: 0, condicao: 'Entrada facilitada', status: t === 2 ? 'vendido' : t === 3 ? 'bloqueado' : 'disponivel',
      motivo_bloqueio: 'interno', cliente: t === 2 ? 'Fulano' : '', corretor: t === 2 ? 'Beltrano' : '', reserva_ate: null, observacao: 'segredo', atualizado_em: '2026-12-01T00:00:00Z',
    });
  }
  const config = [{ empreendimento_id: EMP, nome: 'Easy Rota do Mar', blocos: [{ id: 'A', nome: 'Bloco A', andares: 2, terminacoes: 8 }, { id: 'B', nome: 'Bloco B', andares: 2, terminacoes: 8 }], exibir_precos_site: precos, publicado_site: publicado, vendas_abertas_site: vendasAbertas }];
  return criarFakeSupabase({ espelho_config: config, espelho_unidades: unidades });
}

test('sem publicação: só estrutura (sem situação, preço, cliente ou anotação)', async () => {
  const r = await espelhoApresentacao(banco(), EMP);
  assert.equal(r.ok, true);
  assert.equal(r.modo, 'estrutura');
  assert.equal(r.unidades.length, 32);
  assert.equal(r.config.exibir_precos_site, false);
  assert.deepEqual(r.config.blocos.map(({ id, nome }) => [id, nome]), [
    ['A', 'Torre Norte'],
    ['B', 'Torre Sul'],
  ]);
  for (const u of r.unidades) assert.deepEqual(Object.keys(u).sort(), ['andar', 'area_privativa', 'bloco', 'id', 'numero', 'terminacao', 'tipologia']);
  assert.doesNotMatch(JSON.stringify(r), /Fulano|Beltrano|segredo|interno|vendido|disponivel|300000/);
});

test('prévia da equipe e publicado: situação como o site (bloqueado vira indisponível; nunca nomes)', async () => {
  const previa = await espelhoApresentacao(banco(), EMP, { previa: true });
  assert.equal(previa.modo, 'previa');
  const pub = await espelhoApresentacao(banco({ publicado: true }), EMP);
  assert.equal(pub.modo, 'publico');
  for (const r of [previa, pub]) {
    const st = Object.fromEntries(r.unidades.filter((u) => u.bloco === 'A' && u.andar === 1).map((u) => [u.terminacao, u.status]));
    assert.equal(st[2], 'vendido'); assert.equal(st[3], 'indisponivel'); assert.equal(st[1], 'disponivel');
    assert.doesNotMatch(JSON.stringify(r), /Fulano|Beltrano|segredo|interno/);
  }
  assert.equal(pub.unidades.find((u) => u.status === 'disponivel').preco, 300000);
  const semPreco = await espelhoApresentacao(banco({ publicado: true, precos: false }), EMP);
  assert.ok(semPreco.unidades.every((u) => u.preco === null));
  assert.equal((await espelhoApresentacao(banco(), 'X!')).ok, false);
});

test('visão comercial do tour só entrega preço e situação a equipe autorizada', async () => {
  const fechado = () => banco({ precos: false, vendasAbertas: false });
  const anonimo = await espelhoApresentacao(fechado(), EMP, { visaoComercial: true });
  assert.equal(anonimo.modo, 'estrutura');
  assert.ok(anonimo.unidades.every(u => !('status' in u) && !('preco' in u)));

  const equipe = await espelhoApresentacao(fechado(), EMP, { previa: true, visaoComercial: true });
  assert.equal(equipe.modo, 'previa_comercial');
  assert.equal(equipe.unidades.find(u => u.terminacao === 1).preco, 300000);
  assert.equal(equipe.unidades.find(u => u.terminacao === 2).status, 'vendido');
  assert.equal(equipe.unidades.find(u => u.terminacao === 3).status, 'indisponivel');
  assert.doesNotMatch(JSON.stringify(equipe), /Fulano|Beltrano|segredo|interno/);
});

test('resumo por andar, nomes das plantas e textos da lista', () => {
  assert.equal(chavePlanta('Spazzio'), 'spazzio');
  assert.equal(chavePlanta('SLIM 39,19'), 'slim');
  assert.equal(chavePlanta('Cobertura'), '');
  assert.equal(temSituacao('estrutura'), false);
  assert.equal(temSituacao('previa'), true);
  const us = [
    { id: '1', bloco: 'A', andar: 1, terminacao: 2, status: 'vendido' },
    { id: '2', bloco: 'A', andar: 1, terminacao: 1, status: 'disponivel' },
    { id: '3', bloco: 'A', andar: 2, terminacao: 1, status: 'vendido' },
    { id: '4', bloco: 'B', andar: 9, terminacao: 1, status: 'disponivel' },
  ];
  const a = andaresComResumo(us, 'A');
  assert.deepEqual(a.map((x) => x.andar), [2, 1], 'de cima para baixo');
  assert.deepEqual(a[1].unidades.map((u) => u.terminacao), [1, 2]);
  assert.equal(textoDoAndar(a[1], 'publico'), '1 disponível');
  assert.equal(textoDoAndar(a[0], 'publico'), 'Esgotado');
  assert.equal(textoDoAndar(a[0], 'estrutura'), '1 apartamento');
});

test('rota, apresentação e cores', () => {
  const rota = ler('app/api/publico/espelho/[emp]/apresentacao/route.ts');
  assert.match(rota, /private, no-store/, 'resposta depende de quem pede: nunca em cache compartilhado');
  assert.match(rota, /sessao\.t !== 'equipe'/);
  assert.match(rota, /perfil\.admin \|\| perfil\.areas\?\.espelho_ver/);
  const cliente = ler('app/experiencia/easy-rota-do-mar/EasyRotaClient.tsx');
  assert.match(cliente, /<PredioExplorar empreendimentoId="easy-rota-do-mar"/);
  assert.match(cliente, /useState<'predio' \| 'pavimento'>\('predio'\)/);
  assert.match(ler('app/experiencia/easy-rota-do-mar/PredioExplorar.tsx'), /\/apresentacao`/);
  assert.match(ler('lib/espelho-predio-glb.mjs'), /\.\.\.\(opcoes\.cores \|\| \{\}\)/);
  assert.match(ler('lib/espelho-andar-3d.mjs'), /\.\.\.\(opcoes\.cores \|\| \{\}\)/);
});
