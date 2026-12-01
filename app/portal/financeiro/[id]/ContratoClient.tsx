'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import Icone from '../../ui/Icone';
import CabecalhoPagina from '../../ui/CabecalhoPagina';
import { FORMAS_PAGAMENTO, hojeLocal } from '@/lib/financeiro.mjs';
import {
  NOME_ACAO, NOME_SITUACAO, NOME_STATUS, chamar, data, documento, reais, telefone, textoEncargos, valorParaCampo,
  type Contrato, type Encargos, type Historico, type Parcela, type ResumoContrato, type Unidade,
} from '../comum';
import '../financeiro.css';

type Dados = { hoje: string; contrato: Contrato; unidade: (Unidade & { status: string }) | null; parcelas: Parcela[]; resumo: ResumoContrato; historico: Historico[]; encargos?: Encargos };
type Filtro = 'todas' | 'abertas' | 'atrasadas' | 'pagas';

// R92 - Um contrato: resumo, parcelas com baixa e estorno, cadastro do cliente, distrato e histórico.
export default function ContratoClient({ id, avisoEspelho, podeEditar = true }: { id: string; avisoEspelho: boolean; podeEditar?: boolean }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('abertas');
  const [recebendo, setRecebendo] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [painel, setPainel] = useState<'' | 'cadastro' | 'distrato'>('');

  const carregar = useCallback(async () => {
    const r = await chamar<Dados>(`/api/portal/financeiro/contratos/${encodeURIComponent(id)}`);
    if (r.ok) { setDados(r.dados); setErro(''); } else setErro(r.erro);
  }, [id]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); }, [toast]);

  const parcelas = useMemo(() => (dados?.parcelas || []).filter((p) => {
    if (filtro === 'abertas') return p.status === 'aberta';
    if (filtro === 'atrasadas') return p.situacao === 'atrasada';
    if (filtro === 'pagas') return p.status === 'paga';
    return true;
  }), [dados, filtro]);

  if (erro && !dados) return <div className="fin"><div className="fin-aviso fin-aviso-erro" role="alert"><Icone nome="alerta" tamanho={20} /><span>{erro}</span><Link href="/portal/financeiro" className="r84-btn-sec">Voltar</Link></div></div>;
  if (!dados) return <div className="fin"><p className="fin-carregando">Carregando o contrato…</p></div>;

  const { contrato: c, resumo: r, unidade: u } = dados;
  const distratado = c.status === 'distratado';
  const bloqueado = distratado || !podeEditar; // sem permissão de mexer: só consulta
  const pct = r.total > 0 ? Math.round((r.pago / r.total) * 100) : 0;
  const contagem = {
    todas: dados.parcelas.length,
    abertas: dados.parcelas.filter((p) => p.status === 'aberta').length,
    atrasadas: dados.parcelas.filter((p) => p.situacao === 'atrasada').length,
    pagas: dados.parcelas.filter((p) => p.status === 'paga').length,
  };

  async function estornar(p: Parcela) {
    if (!window.confirm(`Desfazer o recebimento de "${p.descricao}" (${reais(p.valor_pago)})?`)) return;
    const res = await chamar(`/api/portal/financeiro/parcelas/${p.id}`, { method: 'PATCH', body: JSON.stringify({ acao: 'estornar' }) });
    if (!res.ok) { setToast(res.erro); return; }
    setToast('Recebimento desfeito.');
    carregar();
  }

  return <div className="fin" data-area="financeiro">
    <CabecalhoPagina area="financeiro" icone="documento" titulo={`Contrato ${c.numero}`}
      antes={<Link href="/portal/financeiro" className="fin-voltar"><Icone nome="setaEsquerda" tamanho={16} /> Financeiro</Link>}
      descricao={<>{c.cliente_nome} · {u ? `Bloco ${u.bloco}, apto ${u.numero} (${u.tipologia})` : 'unidade'} · venda em {data(c.data_venda)}</>}>
      <a href={`/api/portal/financeiro/contratos/${c.id}?formato=csv`} className="r84-btn-sec"><Icone nome="baixar" tamanho={18} /> Planilha</a>
      {!bloqueado ? <button type="button" className="r84-btn-sec" onClick={() => setPainel(painel === 'distrato' ? '' : 'distrato')}><Icone nome="fechar" tamanho={18} /> Distrato</button> : null}
    </CabecalhoPagina>

    {avisoEspelho ? <div className="fin-aviso" role="status"><Icone nome="info" tamanho={20} /><span>O contrato foi salvo, mas a unidade não mudou para vendida no espelho. Confira no Espelho de vendas.</span></div> : null}
    {distratado ? <div className="fin-aviso fin-aviso-erro"><Icone nome="alerta" tamanho={20} /><span>Contrato distratado. Motivo: {c.motivo_distrato || '—'}. Parcelas em aberto foram canceladas; os recebimentos continuam registrados.</span></div> : null}
    {painel === 'distrato' ? <Distrato id={c.id} aoFechar={() => setPainel('')} aoConcluir={(msg) => { setPainel(''); setToast(msg); carregar(); }} /> : null}

    <section className="fin-kpis" aria-label="Resumo do contrato">
      <div className="r84-cartao fin-kpi"><span className="r84-icone-bloco" aria-hidden="true"><Icone nome="documento" tamanho={20} /></span>
        <div><small>Valor do contrato</small><strong>{reais(c.valor_contrato)}</strong><span>{NOME_STATUS[c.status]} · {c.indice === 'nenhum' ? 'sem correção' : `corrige por ${c.indice}`}</span></div></div>
      <div className="r84-cartao fin-kpi fin-kpi-verde"><span className="r84-icone-bloco" aria-hidden="true"><Icone nome="checkCirculo" tamanho={20} /></span>
        <div><small>Recebido</small><strong>{reais(r.pago)}</strong><span>{r.pagas} de {r.quantidade} parcelas · {pct}%</span></div></div>
      <div className="r84-cartao fin-kpi"><span className="r84-icone-bloco" aria-hidden="true"><Icone nome="carteira" tamanho={20} /></span>
        <div><small>Em aberto (corrigido)</small><strong>{reais(r.aberto)}</strong><span>{r.proxima ? `Próxima: ${data(r.proxima.vencimento)}` : 'Nada a vencer'}</span></div></div>
      <div className={`r84-cartao fin-kpi${r.atrasado > 0 ? ' fin-kpi-vermelho' : ''}`}><span className="r84-icone-bloco" aria-hidden="true"><Icone nome="alerta" tamanho={20} /></span>
        <div><small>Em atraso</small><strong>{reais(r.atrasado)}</strong><span>{r.parcelasAtrasadas ? `${r.parcelasAtrasadas} parcelas · até ${r.maiorAtraso} dias` : 'Em dia'}</span></div></div>
    </section>
    <div className="fin-progresso fin-progresso-grande" aria-label={`${pct}% recebido`}><span style={{ width: `${pct}%` }} /></div>

    <section className="r84-cartao fin-listas">
      <div className="fin-titulo">
        <h2><Icone nome="tabela" tamanho={20} /> Parcelas</h2>
        <div className="fin-chips" role="group" aria-label="Filtrar parcelas">
          {(['abertas', 'atrasadas', 'pagas', 'todas'] as const).map((f) => <button key={f} type="button" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
            {{ abertas: 'Em aberto', atrasadas: 'Em atraso', pagas: 'Pagas', todas: 'Todas' }[f]} <b>{contagem[f]}</b></button>)}
        </div>
      </div>
      {parcelas.length === 0 ? <p className="fin-dica fin-vazio-curto">Nenhuma parcela neste filtro.</p> :
        <div className="fin-tabela-rolagem"><table className="fin-tabela">
          <thead><tr><th>Parcela</th><th>Vencimento</th><th className="fin-num">Valor</th><th className="fin-num">Atualizado</th><th>Situação</th><th>Recebimento</th><th><span className="fin-sr">Ações</span></th></tr></thead>
          <tbody>{parcelas.map((p) => <ParcelaLinha key={p.id} p={p} distratado={bloqueado} aberta={recebendo === p.id}
            aoReceber={() => setRecebendo(recebendo === p.id ? null : p.id)} aoEstornar={() => estornar(p)}
            aoConcluir={(msg) => { setRecebendo(null); setToast(msg); carregar(); }} />)}</tbody>
        </table></div>}
      <p className="fin-dica">{textoEncargos(dados.encargos)} O valor sugerido no recebimento já inclui os encargos; você pode mudar.</p>
    </section>

    <div className="fin-duas">
      <section className="r84-cartao fin-secao">
        <div className="fin-titulo"><h2><Icone nome="usuarios" tamanho={20} /> Cliente</h2>
          {!bloqueado ? <button type="button" className="r84-btn-sec" onClick={() => setPainel(painel === 'cadastro' ? '' : 'cadastro')}><Icone nome="editar" tamanho={16} /> Corrigir</button> : null}</div>
        {painel === 'cadastro' ? <Cadastro c={c} aoFechar={() => setPainel('')} aoConcluir={(msg) => { setPainel(''); setToast(msg); carregar(); }} /> :
          <dl className="fin-dl">
            <div><dt>Nome</dt><dd>{c.cliente_nome}</dd></div>
            <div><dt>CPF/CNPJ</dt><dd>{c.cliente_documento ? documento(c.cliente_documento) : '—'}</dd></div>
            <div><dt>Telefone</dt><dd>{c.cliente_telefone ? <a className="fin-link" href={`https://wa.me/55${c.cliente_telefone}`} target="_blank" rel="noopener noreferrer">{telefone(c.cliente_telefone)}</a> : '—'}</dd></div>
            <div><dt>E-mail</dt><dd>{c.cliente_email ? <a className="fin-link" href={`mailto:${c.cliente_email}`}>{c.cliente_email}</a> : '—'}</dd></div>
            <div><dt>Corretor</dt><dd>{c.corretor || '—'}</dd></div>
            {c.observacao ? <div><dt>Observação</dt><dd>{c.observacao}</dd></div> : null}
          </dl>}
      </section>
      <section className="r84-cartao fin-secao">
        <h2><Icone nome="relogio" tamanho={20} /> Histórico</h2>
        {dados.historico.length === 0 ? <p className="fin-dica">Sem registros.</p> : <ol className="fin-historico">
          {dados.historico.map((h) => <li key={h.id}><strong>{NOME_ACAO[h.acao] || h.acao}</strong><small>{h.pessoa_nome || 'Equipe'}{Number.isFinite(Date.parse(h.em)) ? ` · ${new Date(h.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}</small>
            {h.acao === 'pagamento' && typeof h.depois.valor_pago === 'number' ? <span>{reais(h.depois.valor_pago)} em {data(String(h.depois.pago_em))} · {String(h.depois.forma || '')}</span> : null}
            {h.acao === 'distrato' ? <span>{String(h.depois.motivo || '')}</span> : null}
          </li>)}
        </ol>}
      </section>
    </div>
    {toast ? <div className="r84-toast" role="status">{toast}</div> : null}
  </div>;
}

function ParcelaLinha({ p, distratado, aberta, aoReceber, aoEstornar, aoConcluir }: {
  p: Parcela; distratado: boolean; aberta: boolean; aoReceber: () => void; aoEstornar: () => void; aoConcluir: (msg: string) => void;
}) {
  const classe = { paga: 'fin-selo-verde', atrasada: 'fin-selo-vermelho', a_vencer: 'fin-selo-neutro', cancelada: 'fin-selo-cinza' }[p.situacao];
  return <>
    <tr className={aberta ? 'fin-linha-ativa' : undefined}>
      <td>{p.descricao}</td>
      <td>{data(p.vencimento)}</td>
      <td className="fin-num">{reais(p.valor)}</td>
      <td className="fin-num">{p.status === 'aberta' ? <>{reais(p.valorAtualizado)}{p.situacao === 'atrasada' ? <small>c/ encargos {reais(p.total)}</small> : null}</> : '—'}</td>
      <td><span className={`fin-selo ${classe}`}>{NOME_SITUACAO[p.situacao]}{p.situacao === 'atrasada' ? ` · ${p.diasAtraso}d` : ''}</span></td>
      <td>{p.status === 'paga' ? <>{data(p.pago_em)}<small>{reais(p.valor_pago)} · {p.forma}</small></> : '—'}</td>
      <td className="fin-acoes-linha">
        {!distratado && p.status === 'aberta' ? <button type="button" className={!aberta && p.situacao === 'atrasada' ? 'r84-btn' : 'r84-btn-sec'} onClick={aoReceber}>{aberta ? 'Fechar' : 'Receber'}</button> : null}
        {!distratado && p.status === 'paga' ? <button type="button" className="fin-link-btn" onClick={aoEstornar}>Estornar</button> : null}
      </td>
    </tr>
    {aberta ? <tr className="fin-linha-form"><td colSpan={7}><Receber p={p} aoConcluir={aoConcluir} /></td></tr> : null}
  </>;
}

function Receber({ p, aoConcluir }: { p: Parcela; aoConcluir: (msg: string) => void }) {
  const [pagoEm, setPagoEm] = useState(hojeLocal());
  const [valor, setValor] = useState(valorParaCampo(p.total || p.valorAtualizado || p.valor));
  const [forma, setForma] = useState('PIX');
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true); setErro('');
    const r = await chamar(`/api/portal/financeiro/parcelas/${p.id}`, { method: 'PATCH', body: JSON.stringify({ acao: 'pagar', pago_em: pagoEm, valor_pago: valor, forma, observacao: obs }) });
    setSalvando(false);
    if (!r.ok) { setErro(r.erro); return; }
    aoConcluir(`Recebimento de ${p.descricao} registrado.`);
  }
  return <form className="fin-receber" onSubmit={enviar}>
    <label className="fin-campo"><span>Recebido em</span><input type="date" value={pagoEm} max={hojeLocal()} onChange={(e) => setPagoEm(e.target.value)} /></label>
    <label className="fin-campo"><span>Valor recebido (R$)</span><input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></label>
    <label className="fin-campo"><span>Forma</span><select value={forma} onChange={(e) => setForma(e.target.value)}>{FORMAS_PAGAMENTO.map((f) => <option key={f}>{f}</option>)}</select></label>
    <label className="fin-campo fin-campo-largo"><span>Observação</span><input value={obs} maxLength={300} onChange={(e) => setObs(e.target.value)} /></label>
    {p.situacao === 'atrasada' ? <p className="fin-dica fin-campo-largo">Parcela {reais(p.valorAtualizado)} + multa {reais(p.multa)} + juros {reais(p.juros)} ({p.diasAtraso} dias) = {reais(p.total)}</p> : null}
    {erro ? <p className="fin-alerta-texto fin-campo-largo" role="alert">{erro}</p> : null}
    <button type="submit" className="r84-btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Confirmar recebimento'}</button>
  </form>;
}

function Cadastro({ c, aoFechar, aoConcluir }: { c: Contrato; aoFechar: () => void; aoConcluir: (msg: string) => void }) {
  const [f, setF] = useState({ cliente_nome: c.cliente_nome, cliente_documento: c.cliente_documento, cliente_telefone: c.cliente_telefone, cliente_email: c.cliente_email, corretor: c.corretor, indice: c.indice, observacao: c.observacao });
  const [erro, setErro] = useState('');
  async function enviar(e: FormEvent) {
    e.preventDefault();
    const r = await chamar(`/api/portal/financeiro/contratos/${c.id}`, { method: 'PATCH', body: JSON.stringify(f) });
    if (!r.ok) { setErro(r.erro); return; }
    aoConcluir('Cadastro corrigido.');
  }
  const campo = (k: Exclude<keyof typeof f, 'indice'>, rotulo: string, extra: { inputMode?: 'numeric' | 'tel'; type?: 'email' } = {}) => <label className="fin-campo"><span>{rotulo}</span><input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} inputMode={extra.inputMode} type={extra.type} /></label>;
  return <form className="fin-grade" onSubmit={enviar}>
    {campo('cliente_nome', 'Nome')}
    {campo('cliente_documento', 'CPF ou CNPJ', { inputMode: 'numeric' })}
    {campo('cliente_telefone', 'Telefone', { inputMode: 'tel' })}
    {campo('cliente_email', 'E-mail', { type: 'email' })}
    {campo('corretor', 'Corretor')}
    <label className="fin-campo"><span>Correção</span><select value={f.indice} onChange={(e) => setF({ ...f, indice: e.target.value as Contrato['indice'] })}>
      <option value="INCC">INCC</option><option value="IPCA">IPCA</option><option value="IGPM">IGP-M</option><option value="nenhum">Sem correção</option></select></label>
    <label className="fin-campo fin-campo-largo"><span>Observação</span><textarea rows={2} value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} /></label>
    {erro ? <p className="fin-alerta-texto fin-campo-largo" role="alert">{erro}</p> : null}
    <div className="fin-form-acoes fin-campo-largo"><button type="submit" className="r84-btn">Salvar</button><button type="button" className="r84-btn-sec" onClick={aoFechar}>Cancelar</button></div>
  </form>;
}

function Distrato({ id, aoFechar, aoConcluir }: { id: string; aoFechar: () => void; aoConcluir: (msg: string) => void }) {
  const [motivo, setMotivo] = useState('');
  const [confirmo, setConfirmo] = useState(false);
  const [erro, setErro] = useState('');
  async function enviar(e: FormEvent) {
    e.preventDefault();
    const r = await chamar<{ aviso: string }>(`/api/portal/financeiro/contratos/${id}`, { method: 'PATCH', body: JSON.stringify({ acao: 'distratar', motivo }) });
    if (!r.ok) { setErro(r.erro); return; }
    aoConcluir(r.dados.aviso || 'Contrato distratado. A unidade voltou a ficar disponível no espelho.');
  }
  return <form className="r84-cartao fin-secao fin-distrato" onSubmit={enviar}>
    <h2><Icone nome="alerta" tamanho={20} /> Distrato</h2>
    <p>As parcelas em aberto serão canceladas e a unidade volta a ficar disponível no espelho. Os recebimentos já feitos continuam registrados. Não dá para desfazer pelo portal.</p>
    <label className="fin-campo"><span>Motivo</span><textarea rows={2} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
    <label className="fin-check"><input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} /> Confirmo o distrato deste contrato</label>
    {erro ? <p className="fin-alerta-texto" role="alert">{erro}</p> : null}
    <div className="fin-form-acoes"><button type="submit" className="r84-btn" disabled={!confirmo || motivo.trim().length < 5}>Distratar contrato</button><button type="button" className="r84-btn-sec" onClick={aoFechar}>Cancelar</button></div>
  </form>;
}
