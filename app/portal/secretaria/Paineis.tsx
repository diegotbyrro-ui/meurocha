'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { FUSO_ROCHA, ORIGENS, type Atividade, type Campanha, type Evento, type Lembrete } from '@/lib/secretaria/agenda';
import Icone from '../ui/Icone';
import { chamar } from '../ui/api';
import type { Proposta } from './SecretariaClient';

const API = '/api/portal/secretaria';
const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: FUSO_ROCHA });
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const acoes: Record<string, string> = {
  criou_evento: 'Criou um compromisso', editou_evento: 'Editou um compromisso', preparou_evento: 'Preparou um compromisso',
  preparou_lembrete: 'Preparou um lembrete', criou_campanha: 'Salvou um rascunho de campanha', recebeu_mensagem: 'Recebeu uma mensagem',
  consultou_financeiro: 'Consultou os recebíveis', consultou_empreendimentos: 'Consultou os empreendimentos',
};
const origem: Record<string, string> = { ...ORIGENS, whatsapp: 'WhatsApp', assistente: 'Assistente' };
const estados = { pendente: 'Pendente', concluida: 'Concluída', falhou: 'Falhou', incerta: 'A conferir' } as const;

export function Atividades({ atividades, conectado }: { atividades: Atividade[]; conectado: boolean }) {
  return <aside className="secretaria-cartao secretaria-atividade">
    <div className="secretaria-cabecalho">
      <div><h2>Atividade</h2><p>Operações da Secretaria</p></div>
      <span className="secretaria-acompanhamento" data-conectado={conectado}>
        <i aria-hidden="true" /> {conectado ? 'A cada 5 s' : 'Sem atualização'}
      </span>
    </div>
    {atividades.length === 0 ? <p className="secretaria-vazio">As operações registradas aparecerão aqui.</p>
      : <ol className="secretaria-trilha">{atividades.map(a => <li key={a.id}>
        <span className="secretaria-trilha-icone" data-estado={a.estado}><Icone nome={a.estado === 'concluida' ? 'check' : 'relogio'} tamanho={16} /></span>
        <div><strong>{acoes[a.acao] ?? 'Operação da Secretaria'}</strong>
          <small>{origem[a.origem] ?? a.origem}{a.ator ? ` · ${a.ator}` : ''}</small>
          <small>{dataHora.format(new Date(a.criado_em))} · {estados[a.estado]}</small></div>
      </li>)}</ol>}
  </aside>;
}

type Resumo = { contratosAtivos: number; aReceber: number; recebidoNoMes: number; emAtraso: number };
type Consulta = { financeiro?: Resumo; empreendimentos?: { id: string; nome: string }[] };

export function Assistente({ habilitado, financeiro, consultar, revisar, depoisDeOperar }: {
  habilitado: boolean;
  financeiro: boolean;
  consultar: boolean;
  revisar: (proposta: Proposta) => void;
  depoisDeOperar: () => Promise<void>;
}) {
  const [pedido, setPedido] = useState('');
  const [erro, setErro] = useState('');
  const [pergunta, setPergunta] = useState('');
  const [resultado, setResultado] = useState<Consulta | null>(null);
  const [aguardando, setAguardando] = useState(false);

  async function preparar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAguardando(true);
    setErro('');
    setPergunta('');
    const r = await chamar<{ proposta?: Proposta; pergunta?: string }>(`${API}/preparar`, {
      method: 'POST', body: JSON.stringify({ pedido }),
    });
    setAguardando(false);
    if (!r.ok) { setErro(r.erro); return; }
    if (r.dados.proposta) { revisar(r.dados.proposta); void depoisDeOperar(); }
    else setPergunta(r.dados.pergunta ?? '');
  }

  async function consultarDados(consulta: 'empreendimentos' | 'financeiro') {
    setAguardando(true);
    setErro('');
    setResultado(null);
    const r = await chamar<Consulta>(`${API}/consultas`, { method: 'POST', body: JSON.stringify({ consulta }) });
    setAguardando(false);
    if (!r.ok) { setErro(r.erro); return; }
    setResultado(r.dados);
    void depoisDeOperar();
  }

  return <div className="secretaria-painel">
    <h2>Assistente</h2>
    <p>Descreva o compromisso. Revise o formulário antes de salvar na agenda.</p>
    <form onSubmit={preparar}>
      <label>Qual compromisso você quer preparar?
        <textarea value={pedido} onChange={e => setPedido(e.target.value)} required minLength={8} maxLength={600}
          placeholder="Reunião com a equipe amanhã, das 9h às 10h, na sala comercial" disabled={!habilitado} />
      </label>
      <button className="r84-btn r84-btn--primario" disabled={!habilitado || aguardando}>Preparar compromisso</button>
      {!habilitado && <small>A interpretação de texto está aguardando configuração.</small>}
      {habilitado && <small>O texto deste pedido é processado pela OpenAI.</small>}
    </form>
    {pergunta && <p className="secretaria-aviso" role="status">{pergunta}</p>}
    <div className="secretaria-divisor">
      <h3>Consultar o portal</h3>
      <div className="secretaria-botoes">
        <button type="button" className="r84-btn" onClick={() => consultarDados('empreendimentos')} disabled={!consultar || aguardando}>Empreendimentos</button>
        {financeiro && <button type="button" className="r84-btn" onClick={() => consultarDados('financeiro')} disabled={aguardando}>Resumo financeiro</button>}
      </div>
      {aguardando && <p role="status">Processando…</p>}
      {erro && <p className="secretaria-erro" role="alert">{erro}</p>}
      {resultado?.empreendimentos && <ul className="secretaria-resultado">
        {resultado.empreendimentos.length ? resultado.empreendimentos.map(emp => <li key={emp.id}>{emp.nome}</li>)
          : <li>Nenhum empreendimento encontrado.</li>}
      </ul>}
      {resultado?.financeiro && financeiro && <dl className="secretaria-resumo">
        <div><dt>Contratos ativos</dt><dd>{resultado.financeiro.contratosAtivos}</dd></div>
        <div><dt>A receber</dt><dd>{moeda.format(resultado.financeiro.aReceber)}</dd></div>
        <div><dt>Recebido no mês</dt><dd>{moeda.format(resultado.financeiro.recebidoNoMes)}</dd></div>
        <div><dt>Em atraso</dt><dd>{moeda.format(resultado.financeiro.emAtraso)}</dd></div>
      </dl>}
    </div>
  </div>;
}

export function WhatsApp({ configurado, campanhas, eventos, depoisDeOperar }: {
  configurado: boolean; campanhas: boolean; eventos: Evento[]; depoisDeOperar: () => Promise<void>;
}) {
  const [lista, setLista] = useState<Campanha[]>([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!campanhas) return;
    const controle = new AbortController();
    void chamar<{ campanhas: Campanha[] }>(`${API}/campanhas`, { signal: controle.signal }).then(r => {
      if (controle.signal.aborted) return;
      if (r.ok) setLista(r.dados.campanhas);
      else setErro(r.erro);
    });
    return () => controle.abort();
  }, [campanhas]);

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (salvando) return;
    const form = e.currentTarget;
    const dados = new FormData(form);
    const nome = String(dados.get('nome') ?? '').trim();
    const publico = String(dados.get('publico') ?? '').trim();
    const modelo = String(dados.get('modelo') ?? '');
    const id = crypto.randomUUID();
    setSalvando(true);
    setAviso('');
    setErro('');
    const r = await chamar(`${API}/campanhas`, { method: 'POST', body: JSON.stringify({ id, nome, publico, modelo }) });
    setSalvando(false);
    if (!r.ok) { setErro(r.erro); return; }
    setLista(anterior => [{ id, nome, publico, modelo, criado_em: new Date().toISOString() }, ...anterior]);
    form.reset();
    setAviso('Rascunho salvo.');
    void depoisDeOperar();
  }

  return <div className="secretaria-painel">
    <h2>WhatsApp</h2>
    <p>{configurado ? 'Recebimento configurado no servidor. A atividade mostra as mensagens que chegarem.' : 'Recebimento pela API oficial da Meta aguardando configuração.'}</p>
    <p>Respostas, lembretes e envios de campanha aguardam ativação.</p>
    <Lembretes eventos={eventos} depoisDeOperar={depoisDeOperar} />
    {campanhas && <div className="secretaria-divisor">
      <h3>Rascunhos de campanha</h3>
      <form onSubmit={salvar}>
        <label>Nome da campanha<input required name="nome" minLength={2} maxLength={100} /></label>
        <label>Público previsto<input required name="publico" minLength={2} maxLength={160} placeholder="Ex. Corretores inscritos para receber novidades" /></label>
        <label>Nome do modelo na Meta<input required name="modelo" pattern="[a-z0-9_]{2,100}" placeholder="ex. novidades_rocha" /></label>
        <button className="r84-btn r84-btn--primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar rascunho'}</button>
      </form>
      {erro && <p className="secretaria-erro" role="alert">{erro}</p>}
      {aviso && <p className="secretaria-aviso" role="status">{aviso}</p>}
      <ul className="secretaria-eventos">{lista.map(c => <li key={c.id}>
        <div><strong>{c.nome}</strong><span>{c.publico} · {c.modelo}</span></div><small>Rascunho</small>
      </li>)}</ul>
    </div>}
  </div>;
}

function Lembretes({ eventos, depoisDeOperar }: { eventos: Evento[]; depoisDeOperar: () => Promise<void> }) {
  const [lembretes, setLembretes] = useState<Lembrete[]>([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [salvando, setSalvando] = useState(false);
  const futuros = eventos.filter(e => e.origem === 'rocha' && Date.parse(e.inicio) > Date.now()).slice(0, 100);
  const ids = futuros.map(e => e.id).join(',');

  useEffect(() => {
    if (!ids) return;
    const controle = new AbortController();
    void chamar<{ lembretes: Lembrete[] }>(`${API}/lembretes?eventos=${encodeURIComponent(ids)}`, { signal: controle.signal }).then(r => {
      if (controle.signal.aborted) return;
      if (r.ok) setLembretes(r.dados.lembretes);
      else setErro(r.erro);
    });
    return () => controle.abort();
  }, [ids]);

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (salvando) return;
    const dados = new FormData(e.currentTarget);
    const lembrete = {
      evento_id: String(dados.get('evento_id') ?? ''),
      minutos_antes: Number(dados.get('minutos_antes')),
      modelo: String(dados.get('modelo') ?? ''),
    };
    setSalvando(true);
    setAviso('');
    setErro('');
    const r = await chamar(`${API}/lembretes`, {
      method: 'POST', body: JSON.stringify({ ...lembrete, operacao: crypto.randomUUID() }),
    });
    setSalvando(false);
    if (!r.ok) { setErro(r.erro); return; }
    setLembretes(anterior => [lembrete, ...anterior.filter(l => l.evento_id !== lembrete.evento_id)]);
    setAviso('Lembrete preparado.');
    void depoisDeOperar();
  }

  return <div className="secretaria-divisor">
    <h3>Preparar lembrete</h3>
    {futuros.length === 0 ? <p>Escolha uma semana com compromissos futuros da Agenda Rocha.</p> : <>
      <form onSubmit={salvar}>
        <label>Compromisso<select required name="evento_id">
          {futuros.map(e => <option value={e.id} key={e.id}>{e.titulo} · {dataHora.format(new Date(e.inicio))}</option>)}
        </select></label>
        <label>Antecedência<select name="minutos_antes" defaultValue="60">
          <option value="15">15 minutos</option><option value="30">30 minutos</option>
          <option value="60">1 hora</option><option value="1440">1 dia</option>
        </select></label>
        <label>Nome do modelo na Meta<input required name="modelo" pattern="[a-z0-9_]{2,100}" placeholder="ex. lembrete_compromisso" /></label>
        <button className="r84-btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar lembrete'}</button>
      </form>
      {erro && <p className="secretaria-erro" role="alert">{erro}</p>}
      {aviso && <p className="secretaria-aviso" role="status">{aviso}</p>}
      <ul className="secretaria-eventos">{lembretes.filter(l => futuros.some(e => e.id === l.evento_id)).map(l => <li key={l.evento_id}>
        <div><strong>{futuros.find(e => e.id === l.evento_id)?.titulo}</strong><span>{l.minutos_antes} min antes · {l.modelo}</span></div>
        <small>Rascunho</small>
      </li>)}</ul>
    </>}
  </div>;
}
