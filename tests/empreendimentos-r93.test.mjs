import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { criarFakeSupabase } from './helpers/fake-supabase.mjs';
import { montarEstrutura, gerarIdEmpreendimento, numeroDoApto, resumoEstrutura } from '../lib/espelho-empreendimentos.mjs';
import { salvarEmpreendimento, listarEmpreendimentos, nomesEmpreendimentos } from '../lib/espelho-empreendimentos-repo.mjs';
import { aplicarAcao } from '../lib/espelho-vendas-repo.mjs';
import {
  areasEfetivas, padraoDoSetor, pode, areaDaRota, areaDaApi, ehAdmin, limparAjustes,
} from '../lib/portal-permissoes.mjs';
import { perfilDaPessoa, listarPermissoes, salvarAreas } from '../lib/portal-permissoes-repo.mjs';
import { salvarEncargos, lerEncargos } from '../lib/financeiro-repo.mjs';

const read = (f) => readFileSync(join(process.cwd(), f), 'utf8');
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ADMIN = { id: uuid(1), nome: 'Diego', admin: true };
const ERM = {
  novo: true, nome: 'Easy Rota do Mar', blocos: [
    { id: 'A', andares: 13, por_andar: 8, numeracao: 'andar', tipologias: [{ final: 1, tipologia: 'Slim', area: '39,19' }, { final: 8, tipologia: 'Slim', area: 39.19 }] },
    { id: 'B', andares: 13, por_andar: 8, numeracao: 'andar' },
  ],
};

// ---------- Estrutura ----------

test('R93 estrutura: numeração por andar (101 a 1308)', () => {
  const e = montarEstrutura(ERM);
  assert.equal(e.ok, true, e.erro);
  assert.equal(e.config.empreendimento_id, 'easy-rota-do-mar');
  assert.equal(e.unidades.length, 208);
  const a = e.unidades.filter((u) => u.bloco === 'A');
  assert.equal(a[0].numero, '101');
  assert.equal(a[a.length - 1].numero, '1308');
  assert.equal(a[0].tipologia, 'Slim');
  assert.equal(a[0].area_privativa, 39.19);
  assert.equal(a[1].tipologia, 'Tipo');
  assert.equal(e.config.blocos[0].terminacoes, 8);
  const r = resumoEstrutura(e);
  assert.equal(r.blocos[0].primeiro, '101');
  assert.equal(r.blocos[0].andares, '1º ao 13º');
});

test('R93 estrutura: sequencial de X a Y precisa bater com andares × aptos', () => {
  const ok = montarEstrutura({ nome: 'Residencial Sol', blocos: [{ id: 't1', andares: 4, primeiro_andar: 2, por_andar: 4, numeracao: 'sequencial', inicio: 201, fim: 216 }] });
  assert.equal(ok.ok, true, ok.erro);
  assert.equal(ok.blocos[0].id, 'T1');
  assert.deepEqual(ok.unidades.slice(0, 5).map((u) => [u.andar, u.terminacao, u.numero]), [[2, 1, '201'], [2, 2, '202'], [2, 3, '203'], [2, 4, '204'], [3, 1, '205']]);
  const ruim = montarEstrutura({ nome: 'Residencial Sol', blocos: [{ id: 'A', andares: 4, por_andar: 4, numeracao: 'sequencial', inicio: 1, fim: 20 }] });
  assert.match(ruim.erro, /dá 20 números, mas 4 andares × 4 = 16/);
  assert.equal(montarEstrutura({ nome: 'X Y', blocos: [{ id: 'A', andares: 2, por_andar: 2 }, { id: 'a', andares: 1, por_andar: 1 }] }).ok, false, 'bloco repetido');
  assert.equal(gerarIdEmpreendimento('Edifício São João'), 'edificio-sao-joao');
  assert.equal(numeroDoApto({ numeracao: 'andar', por_andar: 120, primeiro_andar: 1 }, 3, 15), '3015');
});

// ---------- Cadastro no banco ----------

const banco = (extra = {}) => criarFakeSupabase({ espelho_config: [], espelho_unidades: [], espelho_historico: [], fin_contratos: [], portal_auditoria: [], ...extra });

test('R93 cadastro: cria, refaz enquanto não há venda e trava depois', async () => {
  const db = banco();
  assert.equal((await salvarEmpreendimento(db, { ...ADMIN, admin: false }, ERM)).status, 403);
  const r = await salvarEmpreendimento(db, ADMIN, ERM);
  assert.equal(r.ok, true, r.erro);
  assert.equal(db.tabelas.espelho_unidades.length, 208);
  assert.equal((await salvarEmpreendimento(db, ADMIN, ERM)).status, 409, 'novo com código repetido');
  // refaz: muda para 12 andares
  const doze = { ...ERM, novo: false, id: 'easy-rota-do-mar', blocos: [{ ...ERM.blocos[0], andares: 12 }, ERM.blocos[1]] };
  const refeito = await salvarEmpreendimento(db, ADMIN, doze);
  assert.equal(refeito.refeito, true);
  assert.equal(db.tabelas.espelho_unidades.length, 200);
  // vende uma unidade: trava a estrutura do bloco A
  const u = db.tabelas.espelho_unidades.find((x) => x.bloco === 'A');
  await aplicarAcao(db, 'easy-rota-do-mar', { alvo: { ids: [u.id] }, acao: 'vender', dados: { cliente: 'Maria' } }, ADMIN);
  const mudaAndares = await salvarEmpreendimento(db, ADMIN, { ...doze, blocos: [{ ...doze.blocos[0], andares: 10 }, doze.blocos[1]] });
  assert.equal(mudaAndares.status, 409);
  // ainda pode: trocar tipologia por final e acrescentar bloco
  const ok = await salvarEmpreendimento(db, ADMIN, { ...doze, blocos: [{ ...doze.blocos[0], tipologias: [{ final: 2, tipologia: 'Premium', area: 45.21 }] }, doze.blocos[1], { id: 'C', andares: 2, por_andar: 2 }] });
  assert.equal(ok.ok, true, ok.erro);
  assert.equal(ok.unidadesNovas, 4);
  assert.equal(db.tabelas.espelho_unidades.filter((x) => x.bloco === 'A' && x.terminacao === 2).every((x) => x.tipologia === 'Premium'), true);
  assert.equal(db.tabelas.espelho_unidades.find((x) => x.id === u.id).status, 'vendido', 'unidade vendida continua lá');
  const lista = await listarEmpreendimentos(db);
  assert.equal(lista.empreendimentos[0].travado, true);
  assert.equal(lista.empreendimentos[0].blocos[0].tipologias[1].tipologia, 'Slim');
  assert.deepEqual((await nomesEmpreendimentos(db)).empreendimentos, [{ id: 'easy-rota-do-mar', nome: 'Easy Rota do Mar' }]);
  assert.ok(db.tabelas.portal_auditoria.some((a) => a.acao === 'empreendimento_criado'));
});

// ---------- Permissões ----------

test('R93 permissões: padrão por setor, ajustes e regras fixas', () => {
  assert.equal(ehAdmin('diretoria'), true);
  assert.equal(ehAdmin('desenvolvedor'), true);
  assert.equal(padraoDoSetor('marketing').financeiro_ver, false);
  assert.equal(padraoDoSetor('equipe').espelho_editar, true);
  const a = areasEfetivas('marketing', { financeiro_editar: true, inventada: true });
  assert.equal(a.financeiro_editar, false, 'mexer sem ver não vale');
  assert.equal('inventada' in limparAjustes({ inventada: true }), false);
  assert.equal(areasEfetivas('diretoria', { financeiro_ver: false }).financeiro_ver, true, 'diretoria sempre tudo');
  assert.equal(areaDaRota('/portal/financeiro/novo'), 'financeiro_editar');
  assert.equal(areaDaRota('/portal/financeiro/123'), 'financeiro_ver');
  assert.equal(areaDaRota('/portal/configuracoes'), 'admin');
  assert.equal(areaDaRota('/portal/central'), null);
  assert.equal(areaDaApi('/api/portal/financeiro', 'GET'), 'financeiro_ver');
  assert.equal(areaDaApi('/api/portal/financeiro/parcelas/x', 'PATCH'), 'financeiro_editar');
  assert.equal(areaDaApi('/api/portal/espelho/acoes', 'POST'), 'espelho_editar');
  assert.equal(areaDaApi('/api/portal/espelho', 'GET'), 'espelho_ver');
  assert.equal(areaDaApi('/api/portal/configuracoes/permissoes', 'GET'), 'admin');
  assert.equal(pode({ setor: 'equipe', areas: { tarefas: true } }, 'admin'), false);
  assert.equal(pode({ setor: 'diretoria' }, 'admin'), true);
  assert.equal(pode(null, null), true);
});

test('Equipe tem Secretaria por padrão, com permissão adicional para campanhas', () => {
  const perfil = ajustes => ({ setor: 'marketing', areas: areasEfetivas('marketing', ajustes) });
  const agenda = areaDaApi('/api/portal/secretaria/eventos', 'POST');
  const campanha = areaDaApi('/api/portal/secretaria/campanhas', 'POST');
  assert.equal(areaDaRota('/portal/secretaria'), agenda);
  assert.equal(areaDaApi('/api/portal/secretaria/atividade', 'GET'), agenda);
  assert.equal(pode(perfil({}), agenda), true);
  assert.equal(pode(perfil({ secretaria: false }), agenda), false);
  assert.equal(pode(perfil({ secretaria: true }), agenda), true);
  assert.equal(pode(perfil({}), campanha), false);
  assert.equal(pode(perfil({ secretaria: false, secretaria_marketing: true }), campanha), false);
  assert.equal(pode(perfil({ secretaria: true, secretaria_marketing: true }), campanha), true);
  assert.equal(pode(perfil({ secretaria: true }), 'financeiro_ver'), false);
});

test('R93 permissões no banco: só administrador muda e nunca tira acesso da diretoria', async () => {
  const pessoas = [
    { id: uuid(1), nome: 'Diego', email: 'd@x.com', setor: 'diretoria', ativo: true },
    { id: uuid(2), nome: 'Ana', email: 'a@x.com', setor: 'marketing', ativo: true },
  ];
  const db = criarFakeSupabase({ portal_equipe: pessoas, portal_permissoes: [], portal_auditoria: [] });
  const ana = await perfilDaPessoa(db, uuid(2));
  assert.equal(ana.perfil.admin, false);
  assert.equal(ana.perfil.areas.financeiro_ver, false);
  assert.equal((await salvarAreas(db, { id: uuid(2), admin: false }, uuid(2), { financeiro_ver: true })).status, 403);
  const r = await salvarAreas(db, ADMIN, uuid(2), { financeiro_ver: true, tarefas: true, atualizar: false });
  assert.equal(r.ok, true, r.erro);
  assert.deepEqual(db.tabelas.portal_permissoes[0].ajustes, { financeiro_ver: true, atualizar: false }, 'guarda só o que difere do padrão');
  assert.equal((await perfilDaPessoa(db, uuid(2))).perfil.areas.financeiro_ver, true);
  assert.equal((await salvarAreas(db, ADMIN, uuid(1), { financeiro_ver: false })).status, 409);
  const lista = await listarPermissoes(db);
  assert.equal(lista.pessoas.length, 2);
  assert.equal(lista.semAdministrador, false);
  // Sem nenhum administrador ativo: todos valem como administradores (portal nunca fica trancado).
  const sem = criarFakeSupabase({ portal_equipe: [{ ...pessoas[1] }], portal_permissoes: [] });
  assert.equal((await perfilDaPessoa(sem, uuid(2))).perfil.admin, true);
});

test('R93 encargos: só administrador cadastra', async () => {
  const db = criarFakeSupabase({ fin_config: [], portal_auditoria: [] });
  assert.equal((await lerEncargos(db)).encargos.cadastrado, false);
  assert.equal((await salvarEncargos(db, { id: uuid(2), admin: false }, { multa_pct: 2, juros_mes_pct: 1 })).status, 403);
  const r = await salvarEncargos(db, ADMIN, { multa_pct: '2', juros_mes_pct: '1', carencia_dias: 5 });
  assert.equal(r.ok, true, r.erro);
  const e = (await lerEncargos(db)).encargos;
  assert.equal(e.cadastrado, true);
  assert.equal(e.carencia_dias, 5);
  assert.equal((await salvarEncargos(db, ADMIN, { multa_pct: 2, juros_mes_pct: 99 })).ok, false);
});

test('R93 arquivos: SQL, porteiro das APIs, páginas e menu', () => {
  const sql = read('database/configuracoes.sql');
  assert.match(sql, /'diretoria', 'desenvolvedor', 'marketing', 'equipe'/);
  assert.match(sql, /revoke all on public\.portal_permissoes, public\.fin_config, public\.portal_auditoria from anon, authenticated/);
  const guard = read('lib/portal-guard.ts');
  assert.match(guard, /areaDaApi\(new URL\(request\.url\)\.pathname, request\.method\)/);
  for (const [p, area] of [['tarefas', 'tarefas'], ['financeiro', 'financeiro_ver'], ['financeiro/novo', 'financeiro_editar'], ['equipe', 'equipe'], ['corretores', 'corretores']]) {
    assert.match(read(`app/portal/${p}/page.tsx`), new RegExp(`exigirArea\\(sessao, '${area}'\\)`), p);
  }
  assert.match(read('app/portal/configuracoes/page.tsx'), /exigirArea\(sessao, 'admin'\)/);
  const layout = read('app/portal/layout.tsx');
  assert.match(layout, /perfil\?\.admin \? <Link href="\/portal\/configuracoes"/);
  assert.match(read('app/api/portal/equipe/[id]/route.ts'), /if \(!eu\?\.admin\)/);
});
