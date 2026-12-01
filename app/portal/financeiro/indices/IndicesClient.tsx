'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icone from '../../ui/Icone';
import CabecalhoPagina from '../../ui/CabecalhoPagina';
import { hojeLocal } from '@/lib/financeiro.mjs';
import { chamar, mesAno } from '../comum';
import '../financeiro.css';

type Indice = { indice: 'INCC' | 'IPCA' | 'IGPM'; mes: string; percentual: number };
const NOMES = { INCC: 'INCC (construção)', IPCA: 'IPCA (inflação)', IGPM: 'IGP-M' } as const;

// R92 - Índices mensais para corrigir as parcelas. A equipe lança o percentual de cada mês
// (fonte: FGV para INCC e IGP-M; IBGE para IPCA). Correção vale do mês seguinte ao mês-base do contrato.
export default function IndicesClient({ podeEditar = true }: { podeEditar?: boolean }) {
  const [indices, setIndices] = useState<Indice[] | null>(null);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState<Indice['indice']>('INCC');
  const [mes, setMes] = useState(hojeLocal().slice(0, 7));
  const [pct, setPct] = useState('');
  const [aviso, setAviso] = useState('');

  const carregar = useCallback(async () => {
    const r = await chamar<{ indices: Indice[] }>('/api/portal/financeiro/indices');
    if (r.ok) { setIndices(r.dados.indices); setErro(''); } else setErro(r.erro);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const lista = useMemo(() => (indices || []).filter((i) => i.indice === aba).sort((a, b) => (a.mes < b.mes ? 1 : -1)), [indices, aba]);
  const acumulado12 = useMemo(() => {
    const ult = lista.slice(0, 12);
    if (ult.length === 0) return null;
    return Math.round((ult.reduce((f, i) => f * (1 + i.percentual / 100), 1) - 1) * 10000) / 100;
  }, [lista]);

  async function salvar(e: { preventDefault: () => void }, valor: string | null = pct, mesAlvo = mes) {
    e.preventDefault();
    setAviso('');
    const r = await chamar<{ removido: boolean }>('/api/portal/financeiro/indices', { method: 'PUT', body: JSON.stringify({ indice: aba, mes: mesAlvo, percentual: valor }) });
    if (!r.ok) { setAviso(r.erro); return; }
    setAviso(r.dados.removido ? 'Mês apagado.' : `${aba} de ${mesAno(`${mesAlvo}-01`)} salvo.`);
    setPct('');
    carregar();
  }

  return <div className="fin" data-area="financeiro">
    <CabecalhoPagina area="financeiro" icone="grafico" titulo="Índices de correção"
      antes={<Link href="/portal/financeiro" className="fin-voltar"><Icone nome="setaEsquerda" tamanho={16} /> Financeiro</Link>}
      descricao="Lance o percentual de cada mês. As parcelas dos contratos são corrigidas a partir do mês seguinte ao mês da venda, até o vencimento." />
    {erro ? <div className="fin-aviso fin-aviso-erro" role="alert"><Icone nome="alerta" tamanho={20} /><span>{erro}</span></div> : null}
    <div className="fin-duas">
      <section className="r84-cartao fin-secao">
        <div className="fin-chips" role="group" aria-label="Índice">
          {(Object.keys(NOMES) as Indice['indice'][]).map((k) => <button key={k} type="button" aria-pressed={aba === k} onClick={() => setAba(k)}>{NOMES[k]}</button>)}
        </div>
        {podeEditar ? <form className="fin-receber" onSubmit={(e) => salvar(e)}>
          <label className="fin-campo"><span>Mês</span><input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></label>
          <label className="fin-campo"><span>Percentual do mês (%)</span><input inputMode="decimal" placeholder="Ex.: 0,45" value={pct} onChange={(e) => setPct(e.target.value)} /></label>
          <button type="submit" className="r84-btn" disabled={!pct.trim()}><Icone nome="check" tamanho={18} /> Salvar</button>
        </form> : <p className="fin-dica">Você pode consultar os índices. Para lançar, peça a permissão &quot;Mexer no financeiro&quot; à diretoria.</p>}
        {aviso ? <p className="fin-dica" role="status">{aviso}</p> : null}
        <p className="fin-dica">Se lançar um mês que já existe, o valor é trocado. Para apagar, use a lixeira na tabela.</p>
      </section>
      <section className="r84-cartao fin-secao">
        <div className="fin-titulo"><h2>{NOMES[aba]}</h2>{acumulado12 !== null ? <span className="fin-selo fin-selo-neutro">Últimos 12 lançados: {acumulado12.toLocaleString('pt-BR')}%</span> : null}</div>
        {!indices ? <p className="fin-carregando">Carregando…</p> : lista.length === 0 ? <p className="fin-dica">Nenhum mês lançado ainda.</p> :
          <div className="fin-tabela-rolagem"><table className="fin-tabela">
            <thead><tr><th>Mês</th><th className="fin-num">Percentual</th><th><span className="fin-sr">Apagar</span></th></tr></thead>
            <tbody>{lista.map((i) => <tr key={i.mes}>
              <td>{mesAno(i.mes)}</td>
              <td className="fin-num">{i.percentual.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%</td>
              <td>{podeEditar ? <button type="button" className="fin-icone-btn" aria-label={`Apagar ${mesAno(i.mes)}`} onClick={(e) => { if (window.confirm(`Apagar ${aba} de ${mesAno(i.mes)}?`)) salvar(e, null, i.mes.slice(0, 7)); }}><Icone nome="lixeira" tamanho={16} /></button> : null}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>
    </div>
  </div>;
}
