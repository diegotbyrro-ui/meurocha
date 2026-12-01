'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icone from '../ui/Icone';
import CabecalhoPagina from '../ui/CabecalhoPagina';
import {
  NOME_STATUS, chamar, data, mesAno, reais, reaisCurto, situacaoContrato,
  textoEncargos, type ContratoLista, type Encargos, type Painel, type ParcelaPainel, type StatusContrato,
} from './comum';
import './financeiro.css';

type Dados = { hoje: string; painel: Painel; contratos: ContratoLista[]; indicesDesatualizados: string[]; encargos?: Encargos };
type Aba = 'atrasadas' | 'vencendo' | 'contratos';

// R92 - Painel de recebíveis: quanto entra, quanto está atrasado e a lista de contratos.
export default function FinanceiroClient({ podeEditar = true }: { podeEditar?: boolean }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState<Aba>('atrasadas');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<'todos' | StatusContrato | 'atraso'>('todos');
  const [emp, setEmp] = useState(''); // '' = todos os empreendimentos
  const [emps, setEmps] = useState<{ id: string; nome: string }[]>([]);

  const carregar = useCallback(async () => {
    const r = await chamar<Dados>(`/api/portal/financeiro${emp ? `?emp=${encodeURIComponent(emp)}` : ''}`);
    if (r.ok) { setDados(r.dados); setErro(''); } else setErro(r.erro);
  }, [emp]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => {
    chamar<{ empreendimentos: { id: string; nome: string }[] }>('/api/portal/empreendimentos').then((r) => { if (r.ok) setEmps(r.dados.empreendimentos); });
  }, []);

  const contratos = useMemo(() => {
    if (!dados) return [];
    const t = busca.trim().toLowerCase();
    return dados.contratos.filter((c) => {
      if (filtro === 'atraso' && c.resumo.parcelasAtrasadas === 0) return false;
      if (filtro !== 'todos' && filtro !== 'atraso' && c.status !== filtro) return false;
      if (!t) return true;
      return [c.numero, c.cliente_nome, c.corretor, c.unidade?.numero, c.cliente_documento].some((v) => String(v || '').toLowerCase().includes(t));
    });
  }, [dados, busca, filtro]);

  const p = dados?.painel;
  const maiorFluxo = p ? Math.max(1, ...p.fluxo.map((f) => Math.max(f.previsto, f.recebido))) : 1;

  return <div className="fin" data-area="financeiro">
    <CabecalhoPagina area="financeiro" icone="moedas" titulo="Financeiro"
      descricao="Contratos de venda, parcelas e recebíveis. As parcelas são corrigidas pelo índice do contrato e o atraso já mostra multa e juros cadastrados pela diretoria.">
      {podeEditar ? <Link href="/portal/financeiro/novo" className="r84-btn"><Icone nome="mais" tamanho={18} /> Novo contrato</Link> : null}
      <Link href="/portal/financeiro/indices" className="r84-btn-sec"><Icone nome="grafico" tamanho={18} /> Índices</Link>
    </CabecalhoPagina>

    {emps.length > 1 ? <div className="r93-barra"><label className="r93-seletor"><span>Empreendimento</span>
      <select value={emp} onChange={(e) => { setDados(null); setEmp(e.target.value); }}>
        <option value="">Todos</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
      </select></label></div> : null}
    {erro ? <div className="fin-aviso fin-aviso-erro" role="alert"><Icone nome="alerta" tamanho={20} /><span>{erro}</span><button type="button" className="r84-btn-sec" onClick={carregar}>Tentar de novo</button></div> : null}
    {!dados && !erro ? <p className="fin-carregando">Carregando o financeiro…</p> : null}

    {dados && dados.encargos && !dados.encargos.cadastrado ? <div className="fin-aviso" role="status">
      <Icone nome="info" tamanho={20} /><span>{textoEncargos(dados.encargos)} A diretoria cadastra em Configurações e contas.</span>
    </div> : null}
    {dados && dados.indicesDesatualizados.length ? <div className="fin-aviso" role="status">
      <Icone nome="info" tamanho={20} />
      <span>Faltam lançar os últimos meses do {dados.indicesDesatualizados.join(' e do ')}. Sem eles as parcelas ficam sem correção desses meses.</span>
      {podeEditar ? <Link href="/portal/financeiro/indices" className="r84-btn-sec">Lançar índices</Link> : null}
    </div> : null}

    {p ? <>
      <section className="fin-kpis" aria-label="Números do financeiro">
        <Kpi rotulo="A receber" valor={reaisCurto(p.aReceber)} detalhe={`${p.contratosAtivos} contratos ativos`} icone="carteira" />
        <Kpi rotulo="Recebido no mês" valor={reaisCurto(p.recebidoNoMes)} detalhe={`Total recebido ${reaisCurto(p.recebido)}`} icone="checkCirculo" tom="verde" />
        <Kpi rotulo="Vence em 30 dias" valor={reaisCurto(p.venceEm30)} detalhe={`${p.vencendo.length} parcelas`} icone="calendario" />
        <Kpi rotulo="Em atraso" valor={reaisCurto(p.emAtraso)} detalhe={`${p.parcelasAtrasadas} parcelas · ${p.contratosInadimplentes} contratos`} icone="alerta" tom={p.emAtraso > 0 ? 'vermelho' : undefined} />
        <Kpi rotulo="Inadimplência" valor={`${p.inadimplenciaPct.toLocaleString('pt-BR')}%`} detalhe="do que já venceu" icone="grafico" tom={p.inadimplenciaPct > 5 ? 'vermelho' : undefined} />
      </section>

      <section className="r84-cartao fin-fluxo">
        <div className="fin-titulo"><h2><Icone nome="grafico" tamanho={20} /> Fluxo mês a mês</h2>
          <ul className="fin-legenda"><li><i className="fin-cor-recebido" /> Recebido</li><li><i className="fin-cor-previsto" /> A receber (nos meses passados: em atraso)</li></ul></div>
        <div className="fin-barras" role="img" aria-label={`Fluxo mensal: ${p.fluxo.map((f) => `${mesAno(f.mes)} ${reais(f.previsto + f.recebido)}`).join(', ')}`}>
          {p.fluxo.map((f) => <div key={f.mes} className={`fin-barra${f.atual ? ' fin-barra-atual' : ''}`} title={`${mesAno(f.mes)} · a receber ${reais(f.previsto)} · recebido ${reais(f.recebido)}`}>
            <div className="fin-barra-pilha">
              <span className="fin-barra-recebido" style={{ height: `${(f.recebido / maiorFluxo) * 100}%` }} />
              <span className="fin-barra-previsto" style={{ height: `${(f.previsto / maiorFluxo) * 100}%` }} />
            </div>
            <small>{reaisCurto(f.previsto + f.recebido)}</small>
            <strong>{mesAno(f.mes)}</strong>
          </div>)}
        </div>
      </section>

      <section className="r84-cartao fin-listas">
        <div className="fin-abas" role="tablist" aria-label="Listas">
          <button type="button" role="tab" aria-selected={aba === 'atrasadas'} onClick={() => setAba('atrasadas')}>Em atraso <b>{p.atrasadas.length}</b></button>
          <button type="button" role="tab" aria-selected={aba === 'vencendo'} onClick={() => setAba('vencendo')}>Vencendo em 30 dias <b>{p.vencendo.length}</b></button>
          <button type="button" role="tab" aria-selected={aba === 'contratos'} onClick={() => setAba('contratos')}>Contratos <b>{dados?.contratos.length ?? 0}</b></button>
        </div>
        {aba === 'atrasadas' ? <TabelaParcelas lista={p.atrasadas} vazio="Nenhuma parcela em atraso. Ótimo!" atraso /> : null}
        {aba === 'vencendo' ? <TabelaParcelas lista={p.vencendo} vazio="Nenhuma parcela vence nos próximos 30 dias." /> : null}
        {aba === 'contratos' ? <>
          <div className="fin-filtros">
            <label className="fin-busca"><Icone nome="busca" tamanho={18} /><span className="fin-sr">Buscar contrato</span>
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Cliente, contrato, apartamento ou CPF" /></label>
            <div className="fin-chips" role="group" aria-label="Filtrar contratos">
              {(['todos', 'ativo', 'atraso', 'quitado', 'distratado'] as const).map((f) => <button key={f} type="button" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
                {f === 'todos' ? 'Todos' : f === 'atraso' ? 'Com atraso' : NOME_STATUS[f]}</button>)}
            </div>
          </div>
          {contratos.length === 0 ? <Vazio texto={dados?.contratos.length ? 'Nenhum contrato com esse filtro.' : (podeEditar ? 'Ainda não há contratos. Comece pelo botão Novo contrato.' : 'Ainda não há contratos.')} /> :
            <div className="fin-tabela-rolagem"><table className="fin-tabela">
              <thead><tr><th>Contrato</th><th>Cliente</th><th>Unidade</th><th className="fin-num">Valor</th><th>Pago</th><th>Situação</th><th>Próxima parcela</th></tr></thead>
              <tbody>{contratos.map((c) => {
                const s = situacaoContrato(c);
                const pct = c.resumo.total > 0 ? Math.round((c.resumo.pago / c.resumo.total) * 100) : 0;
                return <tr key={c.id}>
                  <td><Link href={`/portal/financeiro/${c.id}`} className="fin-link">{c.numero}</Link><small>{data(c.data_venda)}</small></td>
                  <td>{c.cliente_nome}<small>{c.corretor || '—'}</small></td>
                  <td>{c.unidade ? `Bloco ${c.unidade.bloco} · ${c.unidade.numero}` : '—'}<small>{c.unidade?.tipologia || ''}</small></td>
                  <td className="fin-num">{reais(c.valor_contrato)}</td>
                  <td>{c.status === 'distratado' ? <small>{reaisCurto(c.resumo.pago)} recebidos antes do distrato</small> : <>
                    <div className="fin-progresso" aria-label={`${pct}% pago`}><span style={{ width: `${pct}%` }} /></div><small>{pct}% · {reaisCurto(c.resumo.pago)}</small></>}</td>
                  <td><span className={`fin-selo ${s.classe}`}>{s.rotulo}</span></td>
                  <td>{c.resumo.proxima ? <>{data(c.resumo.proxima.vencimento)}<small>{reais(c.resumo.proxima.valor)}</small></> : '—'}</td>
                </tr>;
              })}</tbody>
            </table></div>}
        </> : null}
      </section>
    </> : null}
  </div>;
}

function Kpi({ rotulo, valor, detalhe, icone, tom }: { rotulo: string; valor: string; detalhe: string; icone: 'carteira' | 'checkCirculo' | 'calendario' | 'alerta' | 'grafico'; tom?: 'verde' | 'vermelho' }) {
  return <div className={`r84-cartao fin-kpi${tom ? ` fin-kpi-${tom}` : ''}`}>
    <span className="r84-icone-bloco" aria-hidden="true"><Icone nome={icone} tamanho={20} /></span>
    <div><small>{rotulo}</small><strong>{valor}</strong><span>{detalhe}</span></div>
  </div>;
}

function Vazio({ texto }: { texto: string }) {
  return <div className="fin-vazio"><span className="r84-icone-bloco r84-icone-bloco-lg" aria-hidden="true"><Icone nome="moedas" tamanho={26} /></span><p>{texto}</p></div>;
}

function TabelaParcelas({ lista, vazio, atraso }: { lista: ParcelaPainel[]; vazio: string; atraso?: boolean }) {
  if (lista.length === 0) return <Vazio texto={vazio} />;
  return <div className="fin-tabela-rolagem"><table className="fin-tabela">
    <thead><tr><th>Cliente</th><th>Contrato</th><th>Parcela</th><th>Vencimento</th>{atraso ? <th className="fin-num">Dias</th> : null}<th className="fin-num">Valor atualizado</th>{atraso ? <th className="fin-num">Com multa e juros</th> : null}</tr></thead>
    <tbody>{lista.map((p) => <tr key={p.id}>
      <td>{p.cliente_nome}</td>
      <td><Link href={`/portal/financeiro/${p.contrato_id}`} className="fin-link">{p.contrato_numero}</Link></td>
      <td>{p.descricao}</td>
      <td>{data(p.vencimento)}</td>
      {atraso ? <td className="fin-num"><span className="fin-selo fin-selo-vermelho">{p.diasAtraso}</span></td> : null}
      <td className="fin-num">{reais(p.valorAtualizado)}</td>
      {atraso ? <td className="fin-num"><strong>{reais(p.total)}</strong></td> : null}
    </tr>)}</tbody>
  </table></div>;
}
