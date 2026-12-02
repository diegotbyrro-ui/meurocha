'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icone from '../ui/Icone';
import { chamar } from '../ui/api';
import { gerarIdEmpreendimento, montarEstrutura, resumoEstrutura } from '@/lib/espelho-empreendimentos.mjs';

type ResumoBloco = { id: string; nome: string; total: number; primeiro?: number | string; ultimo?: number | string; andares: string; tipos: Record<string, number> };

type Tipologia = { tipologia: string; area: number | null };
type BlocoSalvo = { id: string; nome: string; andares: number; primeiro_andar: number; por_andar: number; numeracao: 'andar' | 'sequencial'; inicio: number | null; fim: number | null; tipologias: Record<string, Tipologia> };
type Emp = { id: string; nome: string; blocos: BlocoSalvo[]; unidades: number; contagem: Record<string, number>; contratos: number; travado: boolean };

type BlocoForm = {
  chave: number; id: string; nome: string; andares: string; primeiro_andar: string; por_andar: string;
  numeracao: 'andar' | 'sequencial'; inicio: string; fim: string; tipologias: Record<string, { tipologia: string; area: string }>; aberto: boolean;
};
type Form = { novo: boolean; id: string; nome: string; idManual: boolean; blocos: BlocoForm[] };

let chaves = 1;
const LETRAS = 'ABCDEFGHIJKL';
const blocoVazio = (i: number, base?: Partial<BlocoForm>): BlocoForm => ({
  chave: chaves++, id: LETRAS[i] || String(i + 1), nome: `Bloco ${LETRAS[i] || i + 1}`, andares: '10', primeiro_andar: '1', por_andar: '4',
  numeracao: 'andar', inicio: '', fim: '', tipologias: {}, aberto: false, ...base,
});
const doSalvo = (b: BlocoSalvo): BlocoForm => ({
  chave: chaves++, id: b.id, nome: b.nome, andares: String(b.andares), primeiro_andar: String(b.primeiro_andar ?? 1), por_andar: String(b.por_andar),
  numeracao: b.numeracao || 'andar', inicio: b.inicio === null || b.inicio === undefined ? '' : String(b.inicio), fim: b.fim === null || b.fim === undefined ? '' : String(b.fim),
  tipologias: Object.fromEntries(Object.entries(b.tipologias || {}).map(([k, t]) => [k, { tipologia: t.tipologia, area: t.area === null ? '' : String(t.area).replace('.', ',') }])),
  aberto: false,
});
const paraEnvio = (f: Form) => ({
  novo: f.novo, id: f.id, nome: f.nome,
  blocos: f.blocos.map((b) => ({
    id: b.id, nome: b.nome, andares: b.andares, primeiro_andar: b.primeiro_andar, por_andar: b.por_andar, numeracao: b.numeracao,
    inicio: b.inicio, fim: b.fim,
    tipologias: Object.entries(b.tipologias).filter(([, t]) => t.tipologia.trim() || t.area.trim()).map(([final, t]) => ({ final: Number(final), tipologia: t.tipologia, area: t.area })),
  })),
});

// R93 - Empreendimentos do espelho de vendas: quantos blocos, andares, apartamentos por andar e a numeração.
export default function EmpreendimentosAba({ aoMudar }: { aoMudar: (msg: string) => void }) {
  const [lista, setLista] = useState<Emp[] | null>(null);
  const [erro, setErro] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [travado, setTravado] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState('');

  async function carregar() {
    const r = await chamar<{ empreendimentos: Emp[] }>('/api/portal/configuracoes/empreendimentos');
    if (r.ok) { setLista(r.dados.empreendimentos); setErro(''); } else setErro(r.erro);
  }
  useEffect(() => { carregar(); }, []);

  const estrutura = useMemo(() => (form ? montarEstrutura(paraEnvio(form)) : null), [form]);
  const resumo = useMemo(() => (estrutura ? resumoEstrutura(estrutura) : null), [estrutura]);

  function novo() { setErroForm(''); setTravado(false); setForm({ novo: true, id: '', nome: '', idManual: false, blocos: [blocoVazio(0)] }); }
  function editar(e: Emp) { setErroForm(''); setTravado(e.travado); setForm({ novo: false, id: e.id, nome: e.nome, idManual: true, blocos: e.blocos.map(doSalvo) }); }
  const mudarBloco = (chave: number, patch: Partial<BlocoForm>) => setForm((f) => (f ? { ...f, blocos: f.blocos.map((b) => (b.chave === chave ? { ...b, ...patch } : b)) } : f));
  const mudarTipologia = (chave: number, final: number, campo: 'tipologia' | 'area', valor: string) => setForm((f) => (f ? {
    ...f, blocos: f.blocos.map((b) => (b.chave === chave ? { ...b, tipologias: { ...b.tipologias, [final]: { tipologia: b.tipologias[final]?.tipologia || '', area: b.tipologias[final]?.area || '', [campo]: valor } } } : b)),
  } : f));
  const copiarTipologias = (de: BlocoForm) => setForm((f) => (f ? { ...f, blocos: f.blocos.map((b) => (b.chave === de.chave || b.por_andar !== de.por_andar ? b : { ...b, tipologias: { ...de.tipologias } })) } : f));

  async function salvar() {
    if (!form) return;
    if (!estrutura?.ok) { setErroForm(estrutura?.erro || 'Confira os dados.'); return; }
    setSalvando(true); setErroForm('');
    const r = await chamar<{ criado: boolean; refeito: boolean; editado: boolean; unidades: number | null; unidadesNovas: number; tipologiasAtualizadas: number; empreendimento: { id: string; nome: string } }>(
      '/api/portal/configuracoes/empreendimentos', { method: 'POST', body: JSON.stringify(paraEnvio(form)) });
    setSalvando(false);
    if (!r.ok) { setErroForm(r.erro); return; }
    const d = r.dados;
    aoMudar(d.criado ? `${d.empreendimento.nome} criado com ${d.unidades} unidades.` : d.refeito ? `${d.empreendimento.nome} refeito com ${d.unidades} unidades.` : `${d.empreendimento.nome} atualizado${d.unidadesNovas ? `: ${d.unidadesNovas} unidades novas` : ''}${d.tipologiasAtualizadas ? `, ${d.tipologiasAtualizadas} unidades com tipologia nova` : ''}.`);
    setForm(null);
    carregar();
  }

  if (erro) return <p className="cfg-erro" role="alert">{erro}</p>;

  if (form) return <div className="cfg-secao">
    <div className="cfg-titulo"><h2>{form.novo ? 'Novo empreendimento' : `Editar ${form.nome}`}</h2><button type="button" className="r84-btn-sec" onClick={() => setForm(null)}><Icone nome="setaEsquerda" tamanho={16} /> Voltar</button></div>
    {travado ? <p className="cfg-alerta"><Icone nome="info" tamanho={18} /> Este empreendimento já tem preços, vendas ou contratos. Dá para mudar o nome, as tipologias e áreas por final e acrescentar blocos novos. Andares, aptos por andar e numeração dos blocos que já existem ficam como estão.</p> : null}
    <div className="cfg-editor">
      <div className="cfg-editor-campos">
        <section className="r84-cartao cfg-cartao">
          <div className="cfg-grade">
            <label className="cfg-campo"><span>Nome do empreendimento</span><input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value, id: form.idManual ? form.id : gerarIdEmpreendimento(e.target.value) })} placeholder="Ex.: Easy Rota do Mar" /></label>
            <label className="cfg-campo"><span>Código (vai no endereço da página)</span><input value={form.id} disabled={!form.novo} onChange={(e) => setForm({ ...form, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''), idManual: true })} /></label>
          </div>
        </section>
        {form.blocos.map((b, i) => {
          const finais = Math.min(Math.max(Number(b.por_andar) || 0, 0), 30);
          return <section key={b.chave} className="r84-cartao cfg-cartao">
            <div className="cfg-titulo"><h3><span className="cfg-passo">{b.id || i + 1}</span> {b.nome || `Bloco ${i + 1}`}</h3>
              {form.blocos.length > 1 ? <button type="button" className="cfg-icone-btn" aria-label={`Remover ${b.nome}`} onClick={() => setForm({ ...form, blocos: form.blocos.filter((x) => x.chave !== b.chave) })}><Icone nome="lixeira" tamanho={16} /></button> : null}</div>
            <div className="cfg-grade cfg-grade-bloco">
              <label className="cfg-campo"><span>Identificação</span><input value={b.id} maxLength={3} onChange={(e) => mudarBloco(b.chave, { id: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} placeholder="A" /></label>
              <label className="cfg-campo"><span>Nome</span><input value={b.nome} onChange={(e) => mudarBloco(b.chave, { nome: e.target.value })} placeholder="Bloco A / Torre 1" /></label>
              <label className="cfg-campo"><span>Andares com apartamento</span><input inputMode="numeric" value={b.andares} onChange={(e) => mudarBloco(b.chave, { andares: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></label>
              <label className="cfg-campo"><span>Primeiro andar com apto</span><input inputMode="numeric" value={b.primeiro_andar} onChange={(e) => mudarBloco(b.chave, { primeiro_andar: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></label>
              <label className="cfg-campo"><span>Apartamentos por andar</span><input inputMode="numeric" value={b.por_andar} onChange={(e) => mudarBloco(b.chave, { por_andar: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></label>
            </div>
            <fieldset className="cfg-numeracao">
              <legend>Numeração</legend>
              <label className="cfg-check"><input type="radio" name={`num-${b.chave}`} checked={b.numeracao === 'andar'} onChange={() => mudarBloco(b.chave, { numeracao: 'andar' })} /> Andar + final (ex.: 101, 102 … 1308)</label>
              <label className="cfg-check"><input type="radio" name={`num-${b.chave}`} checked={b.numeracao === 'sequencial'} onChange={() => mudarBloco(b.chave, { numeracao: 'sequencial' })} /> Sequencial de</label>
              {b.numeracao === 'sequencial' ? <span className="cfg-intervalo">
                <input aria-label="Número inicial" inputMode="numeric" value={b.inicio} onChange={(e) => mudarBloco(b.chave, { inicio: e.target.value.replace(/\D/g, '').slice(0, 6) })} placeholder="X" />
                <span>a</span>
                <input aria-label="Número final" inputMode="numeric" value={b.fim} onChange={(e) => mudarBloco(b.chave, { fim: e.target.value.replace(/\D/g, '').slice(0, 6) })} placeholder="Y" />
                <button type="button" className="cfg-link-btn" onClick={() => { const ini = Number(b.inicio || 1); mudarBloco(b.chave, { inicio: String(ini), fim: String(ini + (Number(b.andares) || 0) * (Number(b.por_andar) || 0) - 1) }); }}>Calcular o Y</button>
              </span> : null}
            </fieldset>
            <button type="button" className="cfg-link-btn" aria-expanded={b.aberto} onClick={() => mudarBloco(b.chave, { aberto: !b.aberto })}>
              {b.aberto ? 'Esconder' : 'Definir'} tipologia e área de cada final (opcional)</button>
            {b.aberto && finais > 0 ? <div className="cfg-tipologias">
              <table className="cfg-tabela"><thead><tr><th>Final</th><th>Tipologia</th><th>Área privativa (m²)</th></tr></thead>
                <tbody>{Array.from({ length: finais }, (_, k) => k + 1).map((final) => <tr key={final}>
                  <td>{String(final).padStart(2, '0')}</td>
                  <td><input aria-label={`Tipologia do final ${final}`} value={b.tipologias[final]?.tipologia || ''} placeholder="Tipo" onChange={(e) => mudarTipologia(b.chave, final, 'tipologia', e.target.value)} /></td>
                  <td><input aria-label={`Área do final ${final}`} inputMode="decimal" value={b.tipologias[final]?.area || ''} placeholder="Ex.: 45,21" onChange={(e) => mudarTipologia(b.chave, final, 'area', e.target.value)} /></td>
                </tr>)}</tbody></table>
              {form.blocos.length > 1 ? <button type="button" className="cfg-link-btn" onClick={() => copiarTipologias(b)}>Copiar para os outros blocos com {b.por_andar} aptos por andar</button> : null}
            </div> : null}
          </section>;
        })}
        <button type="button" className="r84-btn-sec cfg-adicionar" disabled={form.blocos.length >= 12} onClick={() => setForm({ ...form, blocos: [...form.blocos, blocoVazio(form.blocos.length, { andares: form.blocos[form.blocos.length - 1]?.andares, por_andar: form.blocos[form.blocos.length - 1]?.por_andar })] })}>
          <Icone nome="mais" tamanho={16} /> Adicionar bloco</button>
      </div>
      <aside className="r84-cartao cfg-cartao cfg-previa" aria-live="polite">
        <h3>Prévia</h3>
        {estrutura && !estrutura.ok ? <p className="cfg-erro">{estrutura.erro}</p> : null}
        {resumo ? <>
          <p className="cfg-total-grande"><strong>{resumo.total}</strong> unidades</p>
          <ul className="cfg-previa-blocos">{resumo.blocos.map((b: ResumoBloco) => <li key={b.id}>
            <strong>{b.nome}</strong>
            <span>{b.total} aptos · andares {b.andares}</span>
            <span>Numeração {b.primeiro} a {b.ultimo}</span>
            <small>{Object.entries(b.tipos).map(([t, n]) => `${t}: ${n}`).join(' · ')}</small>
          </li>)}</ul>
        </> : null}
        {erroForm ? <p className="cfg-erro" role="alert">{erroForm}</p> : null}
        <button type="button" className="r84-btn cfg-largo" disabled={salvando || !estrutura?.ok} onClick={salvar}>{salvando ? 'Salvando…' : <><Icone nome="check" tamanho={18} /> {form.novo ? 'Criar empreendimento' : 'Salvar mudanças'}</>}</button>
        <small className="cfg-dica">{form.novo ? 'As unidades entram disponíveis e sem preço. Os preços são lançados no Espelho de vendas.' : travado ? 'Unidades vendidas, reservadas e contratos não mudam.' : 'Como ainda não há preço nem venda, as unidades serão refeitas do zero.'}</small>
      </aside>
    </div>
  </div>;

  return <div className="cfg-secao">
    <div className="cfg-titulo"><p className="cfg-intro-curta">Cadastre aqui os blocos e a numeração. O Espelho de vendas e o Financeiro usam esta estrutura.</p>
      <button type="button" className="r84-btn" onClick={novo}><Icone nome="mais" tamanho={18} /> Novo empreendimento</button></div>
    {!lista ? <p className="cfg-dica">Carregando…</p> : lista.length === 0 ? <p className="cfg-dica">Nenhum empreendimento cadastrado ainda.</p> :
      <div className="cfg-cards">{lista.map((e) => <article key={e.id} className="r84-cartao cfg-cartao">
        <div className="cfg-titulo"><h3>{e.nome}</h3>{e.travado ? <span className="cfg-selo" title="Já tem preços, vendas ou contratos">Em vendas</span> : <span className="cfg-selo cfg-selo-neutro">Sem vendas</span>}</div>
        <p className="cfg-dica">{e.unidades} unidades · {e.blocos.length} {e.blocos.length === 1 ? 'bloco' : 'blocos'} · {e.contratos} contratos</p>
        <ul className="cfg-mini">{e.blocos.map((b) => <li key={b.id}><strong>{b.nome}</strong> {b.andares} andares × {b.por_andar} aptos{b.numeracao === 'sequencial' ? ` · ${b.inicio} a ${b.fim}` : ''}</li>)}</ul>
        <p className="cfg-contagem">{(['disponivel', 'reservado', 'vendido', 'bloqueado'] as const).map((k) => <span key={k} className={`cfg-pill cfg-pill-${k}`}>{e.contagem[k] || 0} {{ disponivel: 'disponíveis', reservado: 'reservadas', vendido: 'vendidas', bloqueado: 'bloqueadas' }[k]}</span>)}</p>
        <div className="cfg-botoes"><button type="button" className="r84-btn-sec" onClick={() => editar(e)}><Icone nome="editar" tamanho={16} /> Editar estrutura</button>
          <Link className="r84-btn-sec" href={`/portal/espelho?emp=${e.id}`}><Icone nome="camadas" tamanho={16} /> Abrir espelho</Link></div>
      </article>)}</div>}
  </div>;
}
