'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Icone from '../../ui/Icone';
import CabecalhoPagina from '../../ui/CabecalhoPagina';
import { gerarParcelas, hojeLocal, lerValor, somarMeses, TIPOS_PARCELA } from '@/lib/financeiro.mjs';
import { precoFinal } from '@/lib/espelho-vendas.mjs';
import { EMPREENDIMENTO_PADRAO, NOME_TIPO, chamar, data, reais, valorParaCampo } from '../comum';
import '../financeiro.css';

type UnidadeLivre = {
  id: string; bloco: string; andar: number; numero: string; tipologia: string; area_privativa: number | null;
  preco_tabela: number | null; desconto_tipo: string; desconto_valor: number; status: string; cliente: string; corretor: string;
};
type Serie = { chave: number; tipo: string; quantidade: string; valor: string; primeiro_vencimento: string; intervalo_meses: string };

const NOME_STATUS_UNIDADE: Record<string, string> = { disponivel: 'disponível', reservado: 'reservada', vendido: 'vendida' };
let proximaChave = 1;
const novaSerie = (tipo: string, quantidade: number, valor: number, venc: string, intervalo = 1): Serie => ({
  chave: proximaChave++, tipo, quantidade: String(quantidade), valor: valor > 0 ? valorParaCampo(valor) : '', primeiro_vencimento: venc, intervalo_meses: String(intervalo),
});

/** Modelo inicial: 10% de ato, 36 mensais com 20%, 3 intermediárias anuais com 15% e o restante nas chaves. */
function modeloPadrao(valor: number, hoje: string): Serie[] {
  if (!(valor > 0)) return [novaSerie('ato', 1, 0, hoje)];
  const ato = Math.round(valor * 0.1 * 100) / 100;
  const mensal = Math.round((valor * 0.2 / 36) * 100) / 100;
  const inter = Math.round((valor * 0.15 / 3) * 100) / 100;
  const chaves = Math.round((valor - ato - mensal * 36 - inter * 3) * 100) / 100;
  const mes1 = somarMeses(hoje, 1);
  return [
    novaSerie('ato', 1, ato, hoje),
    novaSerie('mensal', 36, mensal, mes1),
    novaSerie('intermediaria', 3, inter, somarMeses(hoje, 12), 12),
    novaSerie('chaves', 1, chaves, somarMeses(hoje, 37)),
  ];
}

// R92 - Novo contrato: escolher a unidade, preencher o cliente e montar o plano de pagamento.
// A soma do plano precisa bater com o valor; a tela mostra a diferença e ajusta a última linha num clique.
export default function NovoContratoClient() {
  const router = useRouter();
  const params = useSearchParams();
  const hoje = hojeLocal();
  const [emps, setEmps] = useState<{ id: string; nome: string }[]>([]);
  const [emp, setEmp] = useState(params.get('emp') || EMPREENDIMENTO_PADRAO);
  const [unidades, setUnidades] = useState<UnidadeLivre[] | null>(null);
  const [erroCarga, setErroCarga] = useState('');
  const [unidadeId, setUnidadeId] = useState(params.get('unidade') || '');
  const [cliente, setCliente] = useState({ nome: '', documento: '', telefone: '', email: '', corretor: '' });
  const [venda, setVenda] = useState({ data: hoje, valor: '', indice: 'INCC', observacao: '' });
  const [series, setSeries] = useState<Serie[]>(() => modeloPadrao(0, hoje));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    chamar<{ empreendimentos: { id: string; nome: string }[] }>('/api/portal/empreendimentos').then((r) => { if (r.ok) setEmps(r.dados.empreendimentos); });
  }, []);
  useEffect(() => {
    setUnidades(null);
    chamar<{ unidades: UnidadeLivre[]; contratoPorUnidade: Record<string, string> }>(`/api/portal/financeiro/unidades?emp=${encodeURIComponent(emp)}`).then((r) => {
      if (!r.ok) { setErroCarga(r.erro); return; }
      // Veio do espelho com uma unidade que já tem contrato: abre o contrato.
      const pedida = params.get('unidade');
      const existente = pedida ? r.dados.contratoPorUnidade?.[pedida] : undefined;
      if (existente) { router.replace(`/portal/financeiro/${existente}`); return; }
      setUnidades(r.dados.unidades);
    });
  }, [params, router, emp]);

  const unidade = unidades?.find((u) => u.id === unidadeId) || null;
  // Ao escolher a unidade: valor = preço final do espelho; cliente e corretor da reserva/venda, se houver.
  useEffect(() => {
    if (!unidade) return;
    const pf = precoFinal(unidade);
    if (pf) { setVenda((v) => ({ ...v, valor: valorParaCampo(pf) })); setSeries(modeloPadrao(pf, hoje)); }
    if (unidade.cliente || unidade.corretor) setCliente((c) => ({ ...c, nome: c.nome || unidade.cliente, corretor: c.corretor || unidade.corretor }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unidade?.id]);

  const valorContrato = lerValor(venda.valor) ?? 0;
  const plano = useMemo(() => gerarParcelas(series.map((s) => ({ ...s, quantidade: Number(s.quantidade) }))), [series]);
  const totalPlano = useMemo(() => series.reduce((soma, s) => soma + (lerValor(s.valor) ?? 0) * (Number(s.quantidade) || 0), 0), [series]);
  const diferenca = Math.round((valorContrato - totalPlano) * 100) / 100;
  const fecha = valorContrato > 0 && Math.abs(diferenca) < 0.01;

  const mudarSerie = (chave: number, campo: keyof Serie, valor: string) => setSeries((lista) => lista.map((s) => (s.chave === chave ? { ...s, [campo]: valor } : s)));
  const removerSerie = (chave: number) => setSeries((lista) => (lista.length > 1 ? lista.filter((s) => s.chave !== chave) : lista));
  const adicionarSerie = () => setSeries((lista) => [...lista, novaSerie('mensal', 12, 0, somarMeses(hoje, 1))]);
  const ajustarUltima = () => setSeries((lista) => {
    const ult = lista[lista.length - 1];
    const qtd = Number(ult.quantidade) || 1;
    const atual = (lerValor(ult.valor) ?? 0) * qtd;
    const novo = Math.round(((atual + diferenca) / qtd) * 100) / 100;
    if (novo <= 0) return lista;
    return lista.map((s) => (s.chave === ult.chave ? { ...s, valor: valorParaCampo(novo) } : s));
  });

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    if (!unidade) { setErro('Escolha a unidade.'); return; }
    if (!plano.ok) { setErro(plano.erro); return; }
    if (!fecha) { setErro(`O plano precisa somar ${reais(valorContrato)}. Diferença: ${reais(diferenca)}.`); return; }
    setSalvando(true);
    const r = await chamar<{ contrato: { id: string }; aviso: string }>('/api/portal/financeiro/contratos', {
      method: 'POST',
      body: JSON.stringify({
        empreendimento: emp, unidade_id: unidade.id,
        cliente_nome: cliente.nome, cliente_documento: cliente.documento, cliente_telefone: cliente.telefone, cliente_email: cliente.email, corretor: cliente.corretor,
        data_venda: venda.data, valor_contrato: venda.valor, indice: venda.indice, observacao: venda.observacao,
        series: series.map((s) => ({ tipo: s.tipo, quantidade: Number(s.quantidade), valor: s.valor, primeiro_vencimento: s.primeiro_vencimento, intervalo_meses: Number(s.intervalo_meses) })),
      }),
    });
    setSalvando(false);
    if (!r.ok) { setErro(r.erro); return; }
    router.push(`/portal/financeiro/${r.dados.contrato.id}${r.dados.aviso ? '?aviso=espelho' : ''}`);
  }

  const blocos = useMemo(() => [...new Set((unidades || []).map((u) => u.bloco))], [unidades]);

  return <form className="fin" data-area="financeiro" onSubmit={salvar} noValidate>
    <CabecalhoPagina area="financeiro" icone="documento" titulo="Novo contrato"
      antes={<Link href="/portal/financeiro" className="fin-voltar"><Icone nome="setaEsquerda" tamanho={16} /> Financeiro</Link>}
      descricao="Escolha a unidade, preencha o cliente e monte o plano de pagamento. Ao salvar, a unidade fica vendida no espelho." />

    {erroCarga ? <div className="fin-aviso fin-aviso-erro" role="alert"><Icone nome="alerta" tamanho={20} /><span>{erroCarga}</span></div> : null}

    <div className="fin-novo">
      <div className="fin-novo-campos">
        <section className="r84-cartao fin-secao">
          <h2><span className="fin-passo">1</span> Unidade</h2>
          {emps.length > 1 ? <label className="fin-campo"><span>Empreendimento</span>
            <select value={emp} onChange={(e) => { setUnidadeId(''); setEmp(e.target.value); }}>{emps.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label> : null}
          <label className="fin-campo"><span>Apartamento</span>
            <select value={unidadeId} onChange={(e) => setUnidadeId(e.target.value)} required disabled={!unidades}>
              <option value="">{unidades ? 'Escolha…' : 'Carregando…'}</option>
              {blocos.map((b) => <optgroup key={b} label={`Bloco ${b}`}>
                {(unidades || []).filter((u) => u.bloco === b).map((u) => <option key={u.id} value={u.id}>
                  {u.numero} · {u.tipologia} · {NOME_STATUS_UNIDADE[u.status] || u.status}{precoFinal(u) ? ` · ${reais(precoFinal(u))}` : ''}
                </option>)}
              </optgroup>)}
            </select>
            <small>Só aparecem unidades sem contrato e que não estão bloqueadas no espelho.</small>
          </label>
          {params.get('unidade') && unidades && !unidade ? <p className="fin-alerta-texto">Essa unidade está bloqueada no espelho. Libere lá antes de fazer o contrato.</p> : null}
        </section>

        <section className="r84-cartao fin-secao">
          <h2><span className="fin-passo">2</span> Cliente</h2>
          <div className="fin-grade">
            <label className="fin-campo fin-campo-largo"><span>Nome completo</span><input value={cliente.nome} onChange={(e) => setCliente({ ...cliente, nome: e.target.value })} required autoComplete="off" /></label>
            <label className="fin-campo"><span>CPF ou CNPJ</span><input value={cliente.documento} onChange={(e) => setCliente({ ...cliente, documento: e.target.value })} inputMode="numeric" placeholder="Só números" /></label>
            <label className="fin-campo"><span>Telefone (com DDD)</span><input value={cliente.telefone} onChange={(e) => setCliente({ ...cliente, telefone: e.target.value })} inputMode="tel" /></label>
            <label className="fin-campo"><span>E-mail</span><input type="email" value={cliente.email} onChange={(e) => setCliente({ ...cliente, email: e.target.value })} /></label>
            <label className="fin-campo"><span>Corretor / imobiliária</span><input value={cliente.corretor} onChange={(e) => setCliente({ ...cliente, corretor: e.target.value })} /></label>
          </div>
        </section>

        <section className="r84-cartao fin-secao">
          <h2><span className="fin-passo">3</span> Venda</h2>
          <div className="fin-grade">
            <label className="fin-campo"><span>Data da venda</span><input type="date" value={venda.data} max={hoje} onChange={(e) => setVenda({ ...venda, data: e.target.value })} required /></label>
            <label className="fin-campo"><span>Valor do contrato (R$)</span><input value={venda.valor} inputMode="decimal" placeholder="Ex.: 389.900,00" onChange={(e) => setVenda({ ...venda, valor: e.target.value })}
              onBlur={() => { const v = lerValor(venda.valor); if (v) setVenda((x) => ({ ...x, valor: valorParaCampo(v) })); }} required /></label>
            <label className="fin-campo"><span>Correção das parcelas</span>
              <select value={venda.indice} onChange={(e) => setVenda({ ...venda, indice: e.target.value })}>
                <option value="INCC">INCC (obra)</option><option value="IPCA">IPCA</option><option value="IGPM">IGP-M</option><option value="nenhum">Sem correção</option>
              </select></label>
            <label className="fin-campo fin-campo-largo"><span>Observação (só a equipe vê)</span><textarea rows={2} maxLength={1000} value={venda.observacao} onChange={(e) => setVenda({ ...venda, observacao: e.target.value })} /></label>
          </div>
        </section>

        <section className="r84-cartao fin-secao">
          <div className="fin-titulo"><h2><span className="fin-passo">4</span> Plano de pagamento</h2>
            <button type="button" className="r84-btn-sec" onClick={() => setSeries(modeloPadrao(valorContrato, hoje))} disabled={!(valorContrato > 0)}>
              <Icone nome="refazer" tamanho={16} /> Usar modelo 10% · 36x · 3 anuais · chaves</button></div>
          <div className="fin-tabela-rolagem"><table className="fin-tabela fin-plano">
            <thead><tr><th>Tipo</th><th>Qtd.</th><th>Valor de cada (R$)</th><th>1º vencimento</th><th>A cada (meses)</th><th className="fin-num">Subtotal</th><th><span className="fin-sr">Remover</span></th></tr></thead>
            <tbody>{series.map((s) => <tr key={s.chave}>
              <td><select aria-label="Tipo" value={s.tipo} onChange={(e) => mudarSerie(s.chave, 'tipo', e.target.value)}>
                {Object.keys(TIPOS_PARCELA).map((t) => <option key={t} value={t}>{NOME_TIPO[t]}</option>)}</select></td>
              <td><input aria-label="Quantidade" className="fin-curto" inputMode="numeric" value={s.quantidade} onChange={(e) => mudarSerie(s.chave, 'quantidade', e.target.value.replace(/\D/g, '').slice(0, 3))} /></td>
              <td><input aria-label="Valor de cada parcela" inputMode="decimal" value={s.valor} onChange={(e) => mudarSerie(s.chave, 'valor', e.target.value)} /></td>
              <td><input aria-label="Primeiro vencimento" type="date" value={s.primeiro_vencimento} onChange={(e) => mudarSerie(s.chave, 'primeiro_vencimento', e.target.value)} /></td>
              <td><input aria-label="Intervalo em meses" className="fin-curto" inputMode="numeric" value={s.intervalo_meses} disabled={s.quantidade === '1'} onChange={(e) => mudarSerie(s.chave, 'intervalo_meses', e.target.value.replace(/\D/g, '').slice(0, 2))} /></td>
              <td className="fin-num">{reais((lerValor(s.valor) ?? 0) * (Number(s.quantidade) || 0))}</td>
              <td><button type="button" className="fin-icone-btn" aria-label="Remover linha" onClick={() => removerSerie(s.chave)} disabled={series.length === 1}><Icone nome="lixeira" tamanho={16} /></button></td>
            </tr>)}</tbody>
          </table></div>
          <button type="button" className="r84-btn-sec fin-adicionar" onClick={adicionarSerie}><Icone nome="mais" tamanho={16} /> Adicionar linha</button>
        </section>
      </div>

      <aside className="r84-cartao fin-resumo-novo" aria-live="polite">
        <h2>Resumo</h2>
        {unidade ? <p className="fin-resumo-unidade"><strong>Bloco {unidade.bloco} · Apto {unidade.numero}</strong><span>{unidade.tipologia}{unidade.area_privativa ? ` · ${unidade.area_privativa.toLocaleString('pt-BR')} m²` : ''}</span></p> : <p className="fin-dica">Escolha a unidade.</p>}
        <dl className="fin-dl">
          <div><dt>Valor do contrato</dt><dd>{reais(valorContrato)}</dd></div>
          <div><dt>Soma do plano</dt><dd>{reais(totalPlano)}</dd></div>
          <div className={fecha ? 'fin-ok' : 'fin-falta'}><dt>{fecha ? 'Plano fechado' : diferenca > 0 ? 'Falta distribuir' : 'Passou do valor'}</dt><dd>{fecha ? <Icone nome="check" tamanho={18} /> : reais(Math.abs(diferenca))}</dd></div>
        </dl>
        {!fecha && valorContrato > 0 ? <button type="button" className="r84-btn-sec fin-largo" onClick={ajustarUltima}>Ajustar a última linha</button> : null}
        {plano.ok ? <p className="fin-dica">{plano.parcelas.length} parcelas, de {data(plano.parcelas[0].vencimento)} a {data(plano.parcelas[plano.parcelas.length - 1].vencimento)}.</p> : <p className="fin-alerta-texto">{plano.erro}</p>}
        {erro ? <p className="fin-alerta-texto" role="alert">{erro}</p> : null}
        <button type="submit" className="r84-btn fin-largo" disabled={salvando}>{salvando ? 'Salvando…' : <><Icone nome="check" tamanho={18} /> Salvar contrato</>}</button>
      </aside>
    </div>
  </form>;
}
