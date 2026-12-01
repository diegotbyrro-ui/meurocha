import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { criarFakeSupabase } from './helpers/fake-supabase.mjs';
import {
  somarMeses, dataValida, gerarParcelas, normalizarEncargos, validarEncargos, validarContrato, documentoValido, fatorCorrecao, avaliarParcela,
  resumoContrato, painelRecebiveis, validarPagamento, csvParcelas, numeroContrato, hojeLocal,
} from '../lib/financeiro.mjs';
import {
  criarContrato, carregarContrato, registrarPagamento, desfazerPagamento, distratarContrato, painelFinanceiro,
  unidadesParaContrato, salvarIndice, listarIndices, editarContrato,
} from '../lib/financeiro-repo.mjs';

const read = (f) => readFileSync(join(process.cwd(), f), 'utf8');
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const EMP = 'easy-rota-do-mar';
const PESSOA = { id: uuid(900), nome: 'Diego' };
const HOJE = '2027-03-15';
const CPF_OK = '52998224725';

// ---------- Datas e plano ----------

test('R92 datas: soma meses mantendo o dia e respeitando fim de mês', () => {
  assert.equal(somarMeses('2027-01-31', 1), '2027-02-28');
  assert.equal(somarMeses('2028-01-31', 1), '2028-02-29');
  assert.equal(somarMeses('2027-11-10', 3), '2028-02-10');
  assert.equal(dataValida('2027-02-30'), false);
  assert.equal(dataValida('2027-02-28'), true);
  assert.equal(hojeLocal(Date.parse('2027-03-15T02:00:00Z')), '2027-03-14', 'Maceió é UTC-3');
});

test('R92 plano: gera parcelas por série, em ordem de vencimento', () => {
  const r = gerarParcelas([
    { tipo: 'mensal', quantidade: 3, valor: '1.000,00', primeiro_vencimento: '2027-02-10' },
    { tipo: 'ato', quantidade: 1, valor: 5000, primeiro_vencimento: '2027-01-15' },
    { tipo: 'intermediaria', quantidade: 2, valor: 10000, primeiro_vencimento: '2027-06-30' },
  ]);
  assert.equal(r.ok, true);
  assert.equal(r.parcelas.length, 6);
  assert.equal(r.total, 28000);
  assert.deepEqual(r.parcelas.map((p) => p.vencimento), ['2027-01-15', '2027-02-10', '2027-03-10', '2027-04-10', '2027-06-30', '2027-12-30']);
  assert.equal(r.parcelas[1].descricao, 'Mensal 1/3');
  assert.equal(r.parcelas[0].ordem, 1);
  assert.equal(gerarParcelas([]).ok, false);
  assert.match(gerarParcelas([{ tipo: 'mensal', quantidade: 0, valor: 1, primeiro_vencimento: '2027-01-01' }]).erro, /quantidade/);
  assert.match(gerarParcelas([{ tipo: 'x', quantidade: 1, valor: 1, primeiro_vencimento: '2027-01-01' }]).erro, /tipo/);
});

test('R92 contrato: valida cliente, CPF/CNPJ e define o mês-base', () => {
  assert.equal(documentoValido(CPF_OK), true);
  assert.equal(documentoValido('11111111111'), false);
  assert.equal(documentoValido('11222333000181'), true);
  assert.equal(documentoValido(''), true);
  const ok = validarContrato({ cliente_nome: ' Maria  Souza ', cliente_documento: '529.982.247-25', data_venda: '2027-01-20', valor_contrato: '300.000,00' });
  assert.equal(ok.ok, true);
  assert.equal(ok.contrato.cliente_nome, 'Maria Souza');
  assert.equal(ok.contrato.mes_base, '2027-01-01');
  assert.equal(ok.contrato.indice, 'INCC');
  assert.equal(validarContrato({ cliente_nome: 'Maria', cliente_documento: '123', data_venda: '2027-01-20', valor_contrato: 1 }).ok, false);
  assert.equal(numeroContrato(EMP, { bloco: 'A', numero: '1104' }, '2027-01-20'), 'ERDM-A1104-2027');
});

test('R92 correção: INCC acumulado do mês-base até o vencimento', () => {
  const indices = [
    { indice: 'INCC', mes: '2027-01-01', percentual: 1 },
    { indice: 'INCC', mes: '2027-02-01', percentual: 1 },
    { indice: 'INCC', mes: '2027-03-01', percentual: 2 },
    { indice: 'IPCA', mes: '2027-02-01', percentual: 5 },
  ];
  assert.equal(fatorCorrecao(indices, 'INCC', '2027-01-01', '2027-03-01'), 1.0302);
  assert.equal(fatorCorrecao(indices, 'nenhum', '2027-01-01', '2027-03-01'), 1);
  const contrato = { indice: 'INCC', mes_base: '2027-01-01' };
  const a = avaliarParcela({ status: 'aberta', valor: 1000, vencimento: '2027-02-10', tipo: 'mensal' }, contrato, indices, '2027-02-05');
  assert.equal(a.situacao, 'a_vencer');
  assert.equal(a.valorAtualizado, 1010);
  const fin = avaliarParcela({ status: 'aberta', valor: 1000, vencimento: '2027-02-10', tipo: 'financiamento' }, contrato, indices, '2027-02-05');
  assert.equal(fin.valorAtualizado, 1000, 'financiamento bancário não corrige');
});

test('R92/R93 atraso: multa e juros cadastrados pelo diretor, com carência', () => {
  const p = { status: 'aberta', valor: 1000, vencimento: '2027-03-01', tipo: 'mensal' };
  const sem = avaliarParcela(p, { indice: 'nenhum' }, [], '2027-03-31');
  assert.equal(sem.situacao, 'atrasada');
  assert.equal(sem.total, 1000, 'sem encargos cadastrados não cobra multa nem juros');
  const enc = normalizarEncargos({ multa_pct: 2, juros_mes_pct: 1, carencia_dias: 0 });
  assert.equal(validarEncargos({ multa_pct: '2,5', juros_mes_pct: 1, carencia_dias: 3 }).encargos.multa_pct, 2.5);
  assert.equal(validarEncargos({ multa_pct: 30, juros_mes_pct: 1 }).ok, false);
  assert.equal(avaliarParcela(p, { indice: 'nenhum' }, [], '2027-03-04', { ...enc, carencia_dias: 5 }).multa, 0, 'dentro da carência');
  const a = avaliarParcela(p, { indice: 'nenhum' }, [], '2027-03-31', enc);
  assert.equal(a.situacao, 'atrasada');
  assert.equal(a.diasAtraso, 30);
  assert.equal(a.multa, 20);
  assert.equal(a.juros, 10);
  assert.equal(a.total, 1030);
});

test('R92 painel: recebido, a receber, atraso e inadimplência', () => {
  const contratos = [{ id: 'c1', numero: 'C1', cliente_nome: 'Ana', status: 'ativo', indice: 'nenhum', mes_base: '2027-01-01' }, { id: 'c2', numero: 'C2', cliente_nome: 'Bia', status: 'distratado', indice: 'nenhum', mes_base: '2027-01-01' }];
  const parcelas = [
    { id: 'p1', contrato_id: 'c1', status: 'paga', valor: 1000, valor_pago: 1000, pago_em: '2027-03-05', vencimento: '2027-03-05', tipo: 'mensal' },
    { id: 'p2', contrato_id: 'c1', status: 'aberta', valor: 1000, vencimento: '2027-02-05', tipo: 'mensal' },
    { id: 'p3', contrato_id: 'c1', status: 'aberta', valor: 2000, vencimento: '2027-04-05', tipo: 'mensal' },
    { id: 'p4', contrato_id: 'c2', status: 'aberta', valor: 9999, vencimento: '2027-01-05', tipo: 'mensal' },
  ];
  const r = painelRecebiveis(contratos, parcelas, [], HOJE);
  assert.equal(r.recebido, 1000);
  assert.equal(r.recebidoNoMes, 1000);
  assert.equal(r.aReceber, 3000);
  assert.equal(r.emAtraso, 1000);
  assert.equal(r.venceEm30, 2000);
  assert.equal(r.contratosInadimplentes, 1);
  assert.equal(r.inadimplenciaPct, 50);
  assert.equal(r.atrasadas[0].id, 'p2');
  assert.equal(r.fluxo[5].mes, '2027-03');
  assert.equal(r.fluxo[5].atual, true);
  assert.equal(r.fluxo[5].recebido, 1000);
  assert.equal(r.fluxo[4].previsto, 1000, 'fevereiro: parcela em atraso');
  assert.equal(r.fluxo[6].previsto, 2000);
  assert.equal(validarPagamento({ pago_em: '2027-03-20', valor_pago: 10 }, HOJE).ok, false, 'pagamento no futuro');
  const csv = csvParcelas({ numero: 'C1', cliente_nome: '=Ana', indice: 'nenhum' }, parcelas.slice(0, 2), [], HOJE);
  assert.match(csv, /'=Ana/, 'protege contra fórmula no Excel');
  assert.match(csv, /Em atraso/);
});

// ---------- Repositório ----------

function banco() {
  const unidades = [1, 2, 3].map((n) => ({
    id: uuid(n), empreendimento_id: EMP, bloco: 'A', andar: 1, terminacao: n, numero: String(100 + n), tipologia: 'Slim', area_privativa: 39.19,
    preco_tabela: 300000, desconto_tipo: 'nenhum', desconto_valor: 0, condicao: '', status: n === 3 ? 'bloqueado' : 'disponivel',
    motivo_bloqueio: '', cliente: '', corretor: '', reserva_ate: null, observacao: '', atualizado_em: '2027-01-01T00:00:00Z',
  }));
  return criarFakeSupabase({
    espelho_config: [{ empreendimento_id: EMP, nome: 'Easy Rota do Mar', blocos: [{ id: 'A', nome: 'Bloco A', andares: 1, terminacoes: 3 }], exibir_precos_site: false, reserva_horas_padrao: 48 }],
    espelho_unidades: unidades, espelho_historico: [], fin_contratos: [], fin_parcelas: [], fin_indices: [], fin_historico: [],
  });
}
const pedido = (o = {}) => ({
  unidade_id: uuid(1), cliente_nome: 'Maria Souza', cliente_documento: CPF_OK, corretor: 'João', data_venda: '2027-01-20', valor_contrato: '30.000,00', indice: 'INCC',
  series: [{ tipo: 'ato', quantidade: 1, valor: 6000, primeiro_vencimento: '2027-01-20' }, { tipo: 'mensal', quantidade: 24, valor: 1000, primeiro_vencimento: '2027-02-20' }],
  ...o,
});

test('R92 repo: cria contrato, gera parcelas e marca a unidade como vendida', async () => {
  const db = banco();
  const r = await criarContrato(db, EMP, pedido(), PESSOA);
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.contrato.numero, 'ERDM-A101-2027');
  assert.equal(db.tabelas.fin_parcelas.length, 25);
  assert.equal(db.tabelas.espelho_unidades.find((u) => u.id === uuid(1)).status, 'vendido');
  assert.equal(db.tabelas.espelho_unidades.find((u) => u.id === uuid(1)).cliente, 'Maria Souza');
  assert.equal(db.tabelas.fin_historico[0].acao, 'contrato_criado');
  const de_novo = await criarContrato(db, EMP, pedido(), PESSOA);
  assert.equal(de_novo.status, 409);
});

test('R92 repo: recusa plano que não fecha com o valor e unidade bloqueada', async () => {
  const db = banco();
  const r = await criarContrato(db, EMP, pedido({ valor_contrato: 31000 }), PESSOA);
  assert.equal(r.ok, false);
  assert.match(r.erro, /faltam R\$\s?1\.000,00/);
  assert.equal((await criarContrato(db, EMP, pedido({ unidade_id: uuid(3) }), PESSOA)).ok, false);
  assert.equal(db.tabelas.fin_contratos.length, 0);
  const livres = await unidadesParaContrato(db, EMP);
  assert.deepEqual(livres.unidades.map((u) => u.numero), ['101', '102']);
});

test('R92 repo: pagamento, quitação e estorno', async () => {
  const db = banco();
  const { contrato } = await criarContrato(db, EMP, pedido({ valor_contrato: 7000, series: [{ tipo: 'ato', quantidade: 1, valor: 6000, primeiro_vencimento: '2027-01-20' }, { tipo: 'chaves', quantidade: 1, valor: 1000, primeiro_vencimento: '2027-02-20' }] }), PESSOA);
  const [p1, p2] = db.tabelas.fin_parcelas;
  assert.equal((await registrarPagamento(db, p1.id, { pago_em: '2027-01-20', valor_pago: '6.000,00', forma: 'PIX' }, PESSOA, { hoje: HOJE })).statusContrato, 'ativo');
  assert.equal((await registrarPagamento(db, p1.id, { pago_em: '2027-01-20', valor_pago: 6000 }, PESSOA, { hoje: HOJE })).status, 409, 'não paga duas vezes');
  const r2 = await registrarPagamento(db, p2.id, { pago_em: '2027-02-21', valor_pago: 1000, forma: 'Boleto' }, PESSOA, { hoje: HOJE });
  assert.equal(r2.statusContrato, 'quitado');
  const est = await desfazerPagamento(db, p2.id, PESSOA);
  assert.equal(est.statusContrato, 'ativo');
  const c = await carregarContrato(db, contrato.id, { hoje: HOJE });
  assert.equal(c.ok, true);
  assert.equal(c.resumo.pago, 6000);
  assert.equal(c.parcelas[1].situacao, 'atrasada');
  assert.ok(c.historico.some((h) => h.acao === 'pagamento_estornado'));
});

test('R92 repo: distrato cancela o que falta e devolve a unidade ao espelho', async () => {
  const db = banco();
  const { contrato } = await criarContrato(db, EMP, pedido(), PESSOA);
  await registrarPagamento(db, db.tabelas.fin_parcelas[0].id, { pago_em: '2027-01-20', valor_pago: 6000 }, PESSOA, { hoje: HOJE });
  assert.equal((await distratarContrato(db, contrato.id, { motivo: 'x' }, PESSOA)).ok, false, 'motivo obrigatório');
  const r = await distratarContrato(db, contrato.id, { motivo: 'Cliente desistiu da compra' }, PESSOA);
  assert.equal(r.ok, true);
  assert.equal(r.parcelasCanceladas, 24);
  assert.equal(db.tabelas.fin_parcelas.filter((p) => p.status === 'paga').length, 1, 'o que foi pago fica registrado');
  assert.equal(db.tabelas.espelho_unidades.find((u) => u.id === uuid(1)).status, 'disponivel');
  assert.equal((await registrarPagamento(db, db.tabelas.fin_parcelas[1].id, { pago_em: '2027-02-20', valor_pago: 1000 }, PESSOA, { hoje: HOJE })).status, 409);
  const novo = await criarContrato(db, EMP, pedido({ cliente_nome: 'Outra Pessoa' }), PESSOA);
  assert.equal(novo.ok, true, 'unidade distratada pode ser vendida de novo');
  assert.equal(novo.contrato.numero, 'ERDM-A101-2027-2');
});

test('R92 repo: índices, painel e edição de cadastro', async () => {
  const db = banco();
  assert.equal((await salvarIndice(db, { indice: 'INCC', mes: '2027-02', percentual: '0,5' }, PESSOA)).ok, true);
  assert.equal((await salvarIndice(db, { indice: 'INCC', mes: '2027-02', percentual: '0,6' }, PESSOA)).indice.percentual, 0.6, 'corrige o mesmo mês');
  assert.equal((await salvarIndice(db, { indice: 'XPTO', mes: '2027-02', percentual: 1 }, PESSOA)).ok, false);
  assert.equal((await listarIndices(db)).indices.length, 1);
  const { contrato } = await criarContrato(db, EMP, pedido(), PESSOA);
  const p = await painelFinanceiro(db, EMP, { hoje: HOJE });
  assert.equal(p.ok, true);
  assert.equal(p.contratos.length, 1);
  assert.equal(p.contratos[0].unidade.numero, '101');
  assert.equal(p.painel.contratosAtivos, 1);
  assert.ok(p.painel.emAtraso > 0);
  assert.deepEqual(p.indicesDesatualizados, [], 'INCC de fevereiro lançado: em março está em dia');
  assert.deepEqual((await painelFinanceiro(db, EMP, { hoje: '2027-08-10' })).indicesDesatualizados, ['INCC'], 'em agosto faltam meses');
  const e = await editarContrato(db, contrato.id, { cliente_telefone: '(82) 99999-0000', valor_contrato: 1 }, PESSOA);
  assert.equal(e.ok, true);
  assert.equal(e.contrato.cliente_telefone, '82999990000');
  assert.equal(e.contrato.valor_contrato, 30000, 'valor não muda pela edição');
});

test('R92 arquivos: SQL com RLS e APIs só da equipe', () => {
  const sql = read('database/financeiro.sql');
  assert.match(sql, /revoke all on public\.fin_contratos, public\.fin_parcelas, public\.fin_indices, public\.fin_historico from anon, authenticated/);
  assert.match(sql, /fin_contratos_unidade_ativa_idx/);
  for (const f of ['app/api/portal/financeiro/route.ts', 'app/api/portal/financeiro/contratos/route.ts', 'app/api/portal/financeiro/contratos/[id]/route.ts', 'app/api/portal/financeiro/parcelas/[id]/route.ts', 'app/api/portal/financeiro/indices/route.ts']) {
    const api = read(f);
    assert.match(api, /protegerApi\(request, 'equipe'\)/, f);
    assert.doesNotMatch(api, /'qualquer'/, f);
  }
  assert.match(read('lib/portal-acesso.mjs'), /'\/portal\/financeiro'/);
});

test('R92 menu: Financeiro só no menu da equipe', () => {
  const layout = read('app/portal/layout.tsx');
  const equipe = layout.indexOf('{equipe ? <>');
  const link = layout.indexOf('href="/portal/financeiro"');
  assert.ok(equipe > 0 && link > equipe, 'link dentro do bloco da equipe');
  assert.match(read('app/portal/espelho/page.tsx'), /financeiroUrl=\{equipe && pode\(perfil, 'financeiro_editar'\) \? '\/portal\/financeiro\/novo' : undefined\}/);
  assert.match(layout, /ve\('financeiro_ver'\) \? <Link href="\/portal\/financeiro"/);
});
