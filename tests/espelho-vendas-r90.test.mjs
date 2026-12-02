import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { criarFakeSupabase } from './helpers/fake-supabase.mjs';
import {
  lerValor, lerPercentual, precoFinal, prepararAcao, resumoEspelho, projecaoPublica, projecaoCorretor,
  plantaDaUnidade, normalizarBlocos, reservaVencida, formatarReais,
} from '../lib/espelho-vendas.mjs';
import { carregarEspelho, espelhoPublico, aplicarAcao, salvarConfig, historicoUnidade } from '../lib/espelho-vendas-repo.mjs';

const read = (f) => readFileSync(join(process.cwd(), f), 'utf8');
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const AGORA = Date.parse('2026-12-01T12:00:00Z');
const EMP = 'easy-rota-do-mar';
const PESSOA = { id: uuid(900), nome: 'Diego' };

const tipo = (t) => (t === 1 || t === 8 ? 'Slim' : t === 2 || t === 3 ? 'Premium' : t === 6 || t === 7 ? 'Master' : 'Spazzio');
function unidades() {
  const lista = [];
  let n = 1;
  for (const bloco of ['A', 'B']) for (let andar = 1; andar <= 3; andar++) for (let t = 1; t <= 8; t++) {
    lista.push({
      id: uuid(n++), empreendimento_id: EMP, bloco, andar, terminacao: t, numero: String(andar * 100 + t), tipologia: tipo(t),
      area_privativa: 45.21, preco_tabela: 300000 + andar * 1000, desconto_tipo: 'nenhum', desconto_valor: 0, condicao: '',
      status: 'disponivel', motivo_bloqueio: '', cliente: '', corretor: '', reserva_ate: null, observacao: '', atualizado_em: '2026-11-01T00:00:00Z',
    });
  }
  return lista;
}
const config = (o = {}) => ({
  empreendimento_id: EMP, nome: 'Easy Rota do Mar', exibir_precos_site: false, reserva_horas_padrao: 48, atualizado_em: '2026-11-01T00:00:00Z',
  blocos: [{ id: 'A', nome: 'Bloco A', andares: 3, terminacoes: 8 }, { id: 'B', nome: 'Bloco B', andares: 3, terminacoes: 8 }], ...o,
});
const banco = (us = unidades(), cfg = config()) => criarFakeSupabase({ espelho_config: [cfg], espelho_unidades: us, espelho_historico: [] });

// ---------- Regras ----------

test('R90 valores: lê reais no formato brasileiro e percentuais', () => {
  assert.equal(lerValor('R$ 389.900,50'), 389900.5);
  assert.equal(lerValor('389900.5'), 389900.5);
  assert.equal(lerValor('389.900'), 389900);
  assert.equal(lerValor(1000), 1000);
  assert.equal(lerValor('abc'), null);
  assert.equal(lerValor(-5), null);
  assert.equal(lerPercentual('3,5%'), 3.5);
  assert.equal(lerPercentual('-10'), -10);
  assert.equal(lerPercentual('150'), null);
});

test('R90 preço final: desconto em % e em reais, nunca negativo', () => {
  assert.equal(precoFinal({ preco_tabela: 400000, desconto_tipo: 'percentual', desconto_valor: 5 }), 380000);
  assert.equal(precoFinal({ preco_tabela: 400000, desconto_tipo: 'valor', desconto_valor: 15000 }), 385000);
  assert.equal(precoFinal({ preco_tabela: 1000, desconto_tipo: 'valor', desconto_valor: 5000 }), 0);
  assert.equal(precoFinal({ preco_tabela: null }), null);
  assert.equal(formatarReais(null), 'Sob consulta');
  assert.match(formatarReais(1234.5), /1\.234,50/);
});

test('R90 reajuste: aplica % sobre a tabela e pula vendidas e sem preço', () => {
  const p = prepararAcao('reajuste', { percentual: '2,5' });
  assert.equal(p.ok, true);
  assert.deepEqual(p.mudar({ preco_tabela: 400000, status: 'disponivel' }), { ok: true, patch: { preco_tabela: 410000 } });
  assert.equal(p.mudar({ preco_tabela: 400000, status: 'vendido' }).ok, false);
  assert.equal(p.mudar({ preco_tabela: null, status: 'disponivel' }).ok, false);
  assert.equal(prepararAcao('reajuste', { percentual: 0 }).ok, false);
});

test('R90 reserva: só de unidade livre, com prazo padrão e cliente obrigatório', () => {
  assert.equal(prepararAcao('reservar', { cliente: '' }).ok, false);
  const p = prepararAcao('reservar', { cliente: 'Maria Souza', corretor: 'João' }, { agora: AGORA, reservaHorasPadrao: 24 });
  const r = p.mudar({ status: 'disponivel' });
  assert.equal(r.ok, true);
  assert.equal(r.patch.status, 'reservado');
  assert.equal(r.patch.reserva_ate, '2026-12-02T12:00:00.000Z');
  assert.equal(p.mudar({ status: 'vendido' }).ok, false);
  assert.equal(p.mudar({ status: 'reservado', reserva_ate: '2026-12-05T00:00:00Z' }).ok, false);
  assert.equal(p.mudar({ status: 'reservado', reserva_ate: '2026-11-30T00:00:00Z' }).ok, true, 'reserva vencida pode ser reservada de novo');
});

test('R90 bloqueio e liberação respeitam vendas e reservas', () => {
  const b = prepararAcao('bloquear', { motivo: 'Reajuste de tabela' }, { agora: AGORA });
  assert.equal(b.mudar({ status: 'vendido' }).ok, false);
  assert.equal(b.mudar({ status: 'reservado', reserva_ate: '2026-12-09T00:00:00Z' }).ok, false);
  assert.deepEqual(b.mudar({ status: 'disponivel' }).patch, { status: 'bloqueado', motivo_bloqueio: 'Reajuste de tabela', cliente: '', corretor: '', reserva_ate: null });
  const l = prepararAcao('liberar', {});
  assert.equal(l.mudar({ status: 'vendido' }).ok, false);
  assert.equal(l.mudar({ status: 'bloqueado' }).patch.status, 'disponivel');
  assert.equal(prepararAcao('cancelar_venda', {}).mudar({ status: 'vendido' }).patch.status, 'disponivel');
});

test('R90 site público nunca vê cliente, corretor, motivo ou observação', () => {
  const us = unidades().slice(0, 4);
  us[0].status = 'reservado'; us[0].cliente = 'Maria'; us[0].corretor = 'João'; us[0].reserva_ate = '2026-12-09T00:00:00Z';
  us[1].status = 'bloqueado'; us[1].motivo_bloqueio = 'Permuta com o dono do terreno';
  us[2].observacao = 'cliente difícil'; us[2].condicao = 'Entrada em 60x';
  const semPreco = projecaoPublica(us, { exibir_precos_site: false }, AGORA);
  const texto = JSON.stringify(semPreco);
  for (const segredo of ['Maria', 'João', 'Permuta', 'cliente difícil']) assert.equal(texto.includes(segredo), false, segredo);
  assert.equal(semPreco[1].status, 'indisponivel');
  assert.equal(semPreco[2].preco, null);
  assert.equal(semPreco[2].condicao, 'Entrada em 60x');
  const comPreco = projecaoPublica(us, { exibir_precos_site: true }, AGORA);
  assert.equal(comPreco[2].preco, 301000);
  assert.equal(comPreco[0].preco, null, 'reservada não mostra preço');
});

test('R90 corretor vê preço das disponíveis e não vê nomes', () => {
  const us = unidades().slice(0, 2);
  us[0].status = 'vendido'; us[0].cliente = 'Carlos';
  const c = projecaoCorretor(us, AGORA);
  assert.equal(JSON.stringify(c).includes('Carlos'), false);
  assert.equal(c[0].preco, null);
  assert.equal(c[1].preco, 301000);
});

test('R90 resumo e plantas', () => {
  const us = unidades();
  us[0].status = 'vendido'; us[1].status = 'reservado'; us[1].reserva_ate = '2026-11-01T00:00:00Z'; us[2].status = 'bloqueado';
  const r = resumoEspelho(us, AGORA);
  assert.equal(r.total, 48);
  assert.equal(r.vendido, 1);
  assert.equal(r.reservado, 0, 'reserva vencida conta como disponível');
  assert.equal(r.bloqueado, 1);
  assert.equal(r.disponivel, 46);
  assert.equal(plantaDaUnidade(EMP, { tipologia: 'Spazzio', terminacao: 5 }).p3d.includes('spazzio-05'), true);
  assert.equal(plantaDaUnidade(EMP, { tipologia: 'Slim', terminacao: 1 }).p3d.includes('slim'), true);
  assert.equal(plantaDaUnidade('outro', { tipologia: 'Slim' }), null);
  assert.equal(reservaVencida({ status: 'reservado', reserva_ate: '2026-12-01T11:59:00Z' }, AGORA), true);
  assert.deepEqual(normalizarBlocos([{ id: 'a', andares: 13, terminacoes: 8 }, { id: '', andares: 1, terminacoes: 1 }]), [{ id: 'A', nome: 'Bloco A', andares: 13, terminacoes: 8, primeiro_andar: 1 }]);
});

// ---------- Repositório ----------

test('R90 repo: carrega o espelho e libera reservas vencidas', async () => {
  const us = unidades();
  us[3].status = 'reservado'; us[3].cliente = 'Ana'; us[3].reserva_ate = '2026-11-30T00:00:00Z';
  const db = banco(us);
  const r = await carregarEspelho(db, EMP, { agora: AGORA });
  assert.equal(r.ok, true);
  assert.equal(r.unidades.length, 48);
  assert.equal(r.unidades.find((u) => u.id === us[3].id).status, 'disponivel');
  assert.equal(db.tabelas.espelho_unidades.find((u) => u.id === us[3].id).status, 'disponivel');
  assert.equal(db.tabelas.espelho_historico[0].acao, 'reserva_vencida');
  assert.equal((await carregarEspelho(db, 'nao existe!', {})).status, 404);
});

test('R90 repo: corretor recebe a projeção sem nomes', async () => {
  const us = unidades();
  us[0].status = 'vendido'; us[0].cliente = 'Fulano de Tal';
  const r = await carregarEspelho(banco(us), EMP, { perfil: 'corretor', agora: AGORA });
  assert.equal(r.ok, true);
  assert.equal(JSON.stringify(r).includes('Fulano'), false);
  assert.equal('reserva_horas_padrao' in r.config, false);
});

test('R90 repo: bloquear o andar inteiro e registrar histórico', async () => {
  const us = unidades();
  us[8].status = 'vendido'; // A-201 vendida não muda
  const db = banco(us);
  const r = await aplicarAcao(db, EMP, { alvo: { bloco: 'A', andar: 2 }, acao: 'bloquear', dados: { motivo: 'Reajuste' } }, PESSOA, { agora: AGORA });
  assert.equal(r.ok, true);
  assert.equal(r.alteradas.length, 7);
  assert.equal(r.ignoradas.length, 1);
  assert.equal(r.ignoradas[0].numero, '201');
  const andar2 = db.tabelas.espelho_unidades.filter((u) => u.bloco === 'A' && u.andar === 2);
  assert.equal(andar2.filter((u) => u.status === 'bloqueado').length, 7);
  assert.equal(db.tabelas.espelho_historico.length, 7);
  assert.equal(db.tabelas.espelho_historico[0].pessoa_nome, 'Diego');
  assert.deepEqual(db.tabelas.espelho_historico[0].depois.status, 'bloqueado');
});

test('R90 repo: reajuste por bloco muda só o bloco escolhido', async () => {
  const db = banco();
  const r = await aplicarAcao(db, EMP, { alvo: { bloco: 'B' }, acao: 'reajuste', dados: { percentual: 10 } }, PESSOA, { agora: AGORA });
  assert.equal(r.ok, true);
  assert.equal(r.alteradas.length, 24);
  assert.equal(db.tabelas.espelho_unidades.find((u) => u.bloco === 'B' && u.numero === '101').preco_tabela, 331100);
  assert.equal(db.tabelas.espelho_unidades.find((u) => u.bloco === 'A' && u.numero === '101').preco_tabela, 301000);
});

test('R90 repo: reserva por ids e conflito quando outra pessoa já mudou', async () => {
  const us = unidades();
  const db = banco(us);
  const r = await aplicarAcao(db, EMP, { alvo: { ids: [us[0].id] }, acao: 'reservar', dados: { cliente: 'Maria', horas: 24 } }, PESSOA, { agora: AGORA });
  assert.equal(r.ok, true);
  assert.equal(r.alteradas[0].status, 'reservado');
  const de_novo = await aplicarAcao(db, EMP, { alvo: { ids: [us[0].id] }, acao: 'reservar', dados: { cliente: 'José' } }, PESSOA, { agora: AGORA });
  assert.equal(de_novo.alteradas.length, 0);
  assert.equal(de_novo.ignoradas[0].motivo, 'já reservada');
  assert.equal((await aplicarAcao(db, EMP, { alvo: { ids: ['x'] }, acao: 'reservar', dados: { cliente: 'Maria' } }, PESSOA)).status, 400);
  assert.equal((await aplicarAcao(db, EMP, { alvo: { ids: [us[1].id] }, acao: 'apagar' }, PESSOA)).ok, false);
});

test('R90 repo: config do site e histórico', async () => {
  const db = banco();
  // R100: mudar o que o site mostra é só da diretoria (podeSite).
  const negado = await salvarConfig(db, EMP, { exibir_precos_site: true }, PESSOA);
  assert.equal(negado.ok, false);
  assert.equal(negado.status, 403);
  assert.equal((await salvarConfig(db, EMP, { reserva_horas_padrao: 72 }, PESSOA)).ok, true, 'prazo da reserva não precisa ser diretoria');
  // antes de publicar, o site não recebe nada
  assert.equal((await espelhoPublico(db, EMP, { agora: AGORA })).status, 404);
  const r = await salvarConfig(db, EMP, { exibir_precos_site: true, publicado_site: true, reserva_horas_padrao: 72 }, PESSOA, { podeSite: true });
  assert.equal(r.ok, true);
  assert.equal(r.config.exibir_precos_site, true);
  assert.equal(r.config.publicado_site, true);
  assert.equal(r.config.vendas_abertas_site, true);
  assert.equal((await salvarConfig(db, EMP, { exibir_precos_site: 'sim' }, PESSOA, { podeSite: true })).ok, false);
  const pub = await espelhoPublico(db, EMP, { agora: AGORA });
  assert.equal(pub.ok, true);
  assert.equal(pub.unidades[0].preco, 301000);
  assert.equal(pub.resumo.disponivel, 48);
  await aplicarAcao(db, EMP, { alvo: { ids: [uuid(1)] }, acao: 'preco', dados: { preco: '350.000,00' } }, PESSOA, { agora: AGORA });
  const h = await historicoUnidade(db, uuid(1));
  assert.equal(h.ok, true);
  assert.equal(h.historico[0].acao, 'preco');
});

// ---------- Arquivos ----------

test('R90 arquivos: SQL com RLS, APIs protegidas e menu do portal', () => {
  const sql = read('database/espelho-vendas.sql');
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.espelho_config, public\.espelho_unidades, public\.espelho_historico from anon, authenticated/);
  assert.match(sql, /generate_series\(1, 13\)/);
  const api = read('app/api/portal/espelho/route.ts');
  assert.match(api, /protegerApi\(request, 'qualquer'\)/);
  const acoes = read('app/api/portal/espelho/acoes/route.ts');
  assert.match(acoes, /protegerApi\(request, 'equipe'\)/);
  const publico = read('app/api/publico/espelho/[emp]/route.ts');
  assert.match(publico, /espelhoPublico/);
  assert.doesNotMatch(publico, /carregarEspelho/);
  assert.match(read('app/portal/layout.tsx'), /href="\/portal\/espelho"/);
});

test('R100: site e vendas — diretoria publica, fecha vendas e o site obedece', async () => {
  const { situacaoSite } = await import('../lib/espelho-vendas-repo.mjs');
  const db = banco();
  assert.deepEqual(await situacaoSite(db, EMP), { ok: true, publicado: false });
  await salvarConfig(db, EMP, { publicado_site: true, exibir_precos_site: true }, PESSOA, { podeSite: true });
  assert.deepEqual(await situacaoSite(db, EMP), { ok: true, publicado: true });
  const aberto = await espelhoPublico(db, EMP, { agora: AGORA });
  assert.equal(aberto.ok, true);
  assert.ok(aberto.resumo.disponivel > 0);
  assert.equal(aberto.config.vendas_abertas_site, true);
  // fecha as vendas: no site, nada disponível e nenhum preço; vendidas continuam vendidas
  await salvarConfig(db, EMP, { vendas_abertas_site: false }, PESSOA, { podeSite: true });
  const fechado = await espelhoPublico(db, EMP, { agora: AGORA });
  assert.equal(fechado.resumo.disponivel, 0);
  assert.equal(fechado.resumo.reservado, 0);
  assert.equal(fechado.resumo.vendido, aberto.resumo.vendido);
  assert.ok(fechado.unidades.every((u) => u.preco === null && u.condicao === ''));
  assert.equal(fechado.config.vendas_abertas_site, false);
  // no portal nada muda
  const portal = await carregarEspelho(db, EMP, { agora: AGORA });
  assert.equal(portal.ok, true);
  // despublica: some de novo
  await salvarConfig(db, EMP, { publicado_site: false }, PESSOA, { podeSite: true });
  assert.equal((await espelhoPublico(db, EMP, { agora: AGORA })).status, 404);
});

test('R100 arquivos: página, botão e APIs públicas seguem o que está publicado', () => {
  const pagina = read('app/experiencia/easy-rota-do-mar/disponibilidade/page.tsx');
  assert.match(pagina, /if \(!r\.ok \|\| !r\.publicado\) notFound\(\);/);
  assert.match(pagina, /robots: \{ index: false, follow: false \}/);
  assert.match(pagina, /export const dynamic = 'force-dynamic'/);
  const cliente = read('app/experiencia/easy-rota-do-mar/EasyRotaClient.tsx');
  assert.match(cliente, /\{disponibilidadeNoSite \? <button[^]*?Disponibilidade<\/button> : null\}/);
  assert.match(cliente, /\/api\/publico\/espelho\/easy-rota-do-mar\/situacao/);
  const situacao = read('app/api/publico/espelho/[emp]/situacao/route.ts');
  assert.match(situacao, /situacaoSite/);
  assert.doesNotMatch(situacao, /unidades/);
  const config = read('app/api/portal/espelho/config/route.ts');
  assert.match(config, /podeSite: Boolean\(perfil\?\.admin\)/);
  assert.match(read('app/portal/espelho/page.tsx'), /podeSite=\{Boolean\(perfil\?\.admin\)\}/);
  const sql = read('database/espelho-site.sql');
  assert.match(sql, /add column if not exists publicado_site boolean not null default false/);
  assert.match(sql, /add column if not exists vendas_abertas_site boolean not null default true/);
  assert.match(read('app/portal/layout.tsx'), /href="\/portal\/espelho"/);
});
