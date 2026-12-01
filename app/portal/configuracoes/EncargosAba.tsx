'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Icone from '../ui/Icone';
import { chamar } from '../ui/api';

type Encargos = { multa_pct: number; juros_mes_pct: number; carencia_dias: number; cadastrado: boolean; atualizado_em: string | null };
const num = (v: string) => Number(v.replace(',', '.'));
const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// R93 - Multa, juros e carência de atraso. Valem para todas as parcelas em atraso no Financeiro.
export default function EncargosAba({ aoMudar }: { aoMudar: (msg: string) => void }) {
  const [e, setE] = useState<Encargos | null>(null);
  const [f, setF] = useState({ multa: '', juros: '', carencia: '0' });
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    chamar<{ encargos: Encargos }>('/api/portal/configuracoes/encargos').then((r) => {
      if (!r.ok) { setErro(r.erro); return; }
      setE(r.dados.encargos);
      if (r.dados.encargos.cadastrado) setF({ multa: String(r.dados.encargos.multa_pct).replace('.', ','), juros: String(r.dados.encargos.juros_mes_pct).replace('.', ','), carencia: String(r.dados.encargos.carencia_dias) });
    });
  }, []);

  async function salvar(ev: FormEvent) {
    ev.preventDefault();
    setSalvando(true); setErro('');
    const r = await chamar<{ encargos: Encargos }>('/api/portal/configuracoes/encargos', { method: 'PUT', body: JSON.stringify({ multa_pct: f.multa, juros_mes_pct: f.juros, carencia_dias: Number(f.carencia || 0) }) });
    setSalvando(false);
    if (!r.ok) { setErro(r.erro); return; }
    setE({ ...r.dados.encargos, atualizado_em: new Date().toISOString() });
    aoMudar('Multa e juros salvos. O financeiro já usa os novos valores.');
  }

  // Exemplo ao vivo: parcela de R$ 1.000 com 30 dias de atraso.
  const m = num(f.multa), j = num(f.juros), c = Number(f.carencia || 0);
  const valido = Number.isFinite(m) && Number.isFinite(j) && f.multa !== '' && f.juros !== '';
  const cobra = 30 > c;
  const exemplo = valido ? 1000 + (cobra ? 1000 * m / 100 + 1000 * (j / 100) : 0) : null;

  return <div className="cfg-secao cfg-duas">
    <form className="r84-cartao cfg-cartao" onSubmit={salvar}>
      <h2><Icone nome="moedas" tamanho={20} /> Multa e juros de atraso</h2>
      {e && !e.cadastrado ? <p className="cfg-alerta"><Icone nome="info" tamanho={18} /> Ainda não cadastrado: hoje o financeiro não cobra nada a mais nas parcelas atrasadas.</p> : null}
      <label className="cfg-campo"><span>Multa (% sobre a parcela, cobrada uma vez)</span><input inputMode="decimal" placeholder="Ex.: 2" value={f.multa} onChange={(x) => setF({ ...f, multa: x.target.value })} /></label>
      <label className="cfg-campo"><span>Juros (% ao mês, contados por dia)</span><input inputMode="decimal" placeholder="Ex.: 1" value={f.juros} onChange={(x) => setF({ ...f, juros: x.target.value })} /></label>
      <label className="cfg-campo"><span>Carência (dias sem multa e juros depois do vencimento)</span><input inputMode="numeric" value={f.carencia} onChange={(x) => setF({ ...f, carencia: x.target.value.replace(/\D/g, '').slice(0, 2) })} /></label>
      {erro ? <p className="cfg-erro" role="alert">{erro}</p> : null}
      <button type="submit" className="r84-btn" disabled={salvando || !valido}>{salvando ? 'Salvando…' : <><Icone nome="check" tamanho={18} /> Salvar</>}</button>
      {e?.atualizado_em ? <small className="cfg-dica">Última mudança: {new Date(e.atualizado_em).toLocaleString('pt-BR')}</small> : null}
    </form>
    <div className="r84-cartao cfg-cartao">
      <h2><Icone nome="calculadora" tamanho={20} /> Exemplo</h2>
      <p>Parcela de <strong>R$ 1.000,00</strong> paga com <strong>30 dias</strong> de atraso:</p>
      {exemplo !== null ? <dl className="cfg-dl">
        <div><dt>Multa</dt><dd>{cobra ? reais(1000 * m / 100) : 'na carência'}</dd></div>
        <div><dt>Juros (30 dias)</dt><dd>{cobra ? reais(1000 * j / 100) : 'na carência'}</dd></div>
        <div className="cfg-total"><dt>Total</dt><dd>{reais(exemplo)}</dd></div>
      </dl> : <p className="cfg-dica">Preencha multa e juros para ver o exemplo.</p>}
      <p className="cfg-dica">Confira com o contrato de compra e venda da Rocha. O valor sugerido na baixa da parcela pode ser mudado na hora de receber.</p>
    </div>
  </div>;
}
