'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ORIGENS, horarioLocal, somarDias, type Atividade, type Evento, type Origem, type RegistroOrigem } from '@/lib/secretaria/agenda';
import CabecalhoPagina from '../ui/CabecalhoPagina';
import Icone from '../ui/Icone';
import { chamar } from '../ui/api';
import { Assistente, Atividades, WhatsApp } from './Paineis';

const API = '/api/portal/secretaria';
const DIAS = 7;
const origens = Object.keys(ORIGENS) as Origem[];
const dataLegivel = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const diaDaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const dataDoDia = (dia: string) => new Date(`${dia}T12:00:00Z`);
const rotuloData = (dia: string) => dataLegivel.format(dataDoDia(dia));

type Painel = {
  eventos: Evento[];
  atividades: Atividade[];
  origens: Record<Origem, RegistroOrigem>;
  permissoes: { marketing: boolean; financeiro: boolean };
  whatsapp: boolean;
  assistente: boolean;
};
export type Proposta = { titulo: string; inicio: string; fim: string; local: string };
type Formulario = Proposta & { origem: Origem; id?: string; versao?: string; operacao: string };
type Aba = 'agenda' | 'assistente' | 'whatsapp';
const abas = { agenda: 'Agenda', assistente: 'Assistente', whatsapp: 'WhatsApp' } as const;
const estados = { configurar: 'A configurar', ok: 'Em dia', falhou: 'Sem conexão', parcial: 'Parcial' } as const;

function formularioNovo(dia: string, proposta?: Proposta): Formulario {
  return {
    titulo: '', local: '', inicio: `${dia}T09:00`, fim: `${dia}T10:00`, ...proposta,
    origem: 'rocha', operacao: crypto.randomUUID(),
  };
}

function dataEvento(valor: string) {
  return valor.length === 10 ? valor : horarioLocal(valor).slice(0, 10);
}

function eventosDoDia(eventos: Evento[], dia: string) {
  const fimDia = `${somarDias(dia, 1)}T00:00`;
  return eventos.filter(e => {
    const inicio = e.inicio.length === 10 ? `${e.inicio}T00:00` : horarioLocal(e.inicio);
    const fim = e.fim.length === 10 ? `${e.fim}T00:00` : horarioLocal(e.fim);
    return inicio < fimDia && fim > `${dia}T00:00`;
  });
}

export default function SecretariaClient({ demonstracao }: { demonstracao: boolean }) {
  const [hoje] = useState(() => horarioLocal(new Date()).slice(0, 10));
  const [de, setDe] = useState(hoje);
  const [dia, setDia] = useState(hoje);
  const [aba, setAba] = useState<Aba>('agenda');
  const [filtro, setFiltro] = useState<Origem | 'todas'>('todas');
  const [busca, setBusca] = useState('');
  const [painel, setPainel] = useState<Painel | null>(null);
  const [atividades, setAtividades] = useState<Atividade[]>([]);
  const [conexao, setConexao] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [formulario, setFormulario] = useState<Formulario | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroFormulario, setErroFormulario] = useState('');
  const consultaAtual = useRef<AbortController | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const ate = somarDias(de, DIAS);
  const dias = Array.from({ length: DIAS }, (_, i) => somarDias(de, i));

  const atualizarAgenda = useCallback(async () => {
    consultaAtual.current?.abort();
    const consulta = new AbortController();
    consultaAtual.current = consulta;
    const params = new URLSearchParams({ de, ate });
    const r = await chamar<Painel>(`${API}?${params}`, { signal: consulta.signal });
    if (consulta.signal.aborted) return;
    if (!r.ok) { setErro(r.erro); return; }
    setPainel(r.dados);
    setErro('');
  }, [de, ate]);

  const atualizarAtividade = useCallback(async (signal?: AbortSignal) => {
    const r = await chamar<{ atividades: Atividade[] }>(`${API}/atividade`, { signal });
    if (signal?.aborted) return;
    setConexao(r.ok);
    if (r.ok) setAtividades(r.dados.atividades);
  }, []);

  useEffect(() => {
    void atualizarAgenda();
    const timer = window.setInterval(() => {
      if (!document.hidden) void atualizarAgenda();
    }, 45000);
    return () => { window.clearInterval(timer); consultaAtual.current?.abort(); };
  }, [atualizarAgenda]);

  useEffect(() => {
    const signal = new AbortController();
    let ocupado = false;
    async function ler() {
      if (document.hidden || ocupado) return;
      ocupado = true;
      await atualizarAtividade(signal.signal);
      ocupado = false;
    }
    void ler();
    const timer = window.setInterval(ler, 5000);
    document.addEventListener('visibilitychange', ler);
    return () => {
      signal.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', ler);
    };
  }, [atualizarAtividade]);

  useEffect(() => {
    const elemento = dialogo.current;
    if (formulario && elemento && !elemento.open) elemento.showModal();
    if (!formulario && elemento?.open) elemento.close();
  }, [formulario]);

  function irPara(data: string) {
    setDia(data);
    setDe(data);
    setPainel(null);
    setErro('');
  }

  function abrir(form: Formulario) {
    setErroFormulario('');
    setFormulario(form);
  }

  function editar(e: Evento) {
    abrir({
      origem: e.origem, id: e.id, versao: e.versao, titulo: e.titulo, local: e.local,
      inicio: horarioLocal(e.inicio), fim: horarioLocal(e.fim), operacao: crypto.randomUUID(),
    });
  }

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!formulario || salvando) return;
    setSalvando(true);
    setErroFormulario('');
    const r = await chamar<{ ok: true }>(`${API}/eventos`, { method: 'POST', body: JSON.stringify(formulario) });
    setSalvando(false);
    if (!r.ok) { setErroFormulario(r.erro); void atualizarAtividade(); return; }
    setFormulario(null);
    setAviso('Compromisso salvo.');
    const data = formulario.inicio.slice(0, 10);
    if (data >= de && data < ate) { setDia(data); void atualizarAgenda(); } else irPara(data);
    setAba('agenda');
    void atualizarAtividade();
  }

  const todos = painel?.eventos ?? [];
  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const visiveis = todos.filter(e => (filtro === 'todas' || filtro === e.origem) &&
    (!termo || `${e.titulo} ${e.local}`.toLocaleLowerCase('pt-BR').includes(termo)));
  const agenda = eventosDoDia(visiveis, dia);

  return <div className="secretaria" data-area="tarefas">
    <CabecalhoPagina area="tarefas" icone="calendario" titulo="Secretaria Rocha" descricao="Acompanhe a agenda, os compromissos e a atividade da secretária.">
      <button className="r84-btn r84-btn--primario" onClick={() => abrir(formularioNovo(dia))} disabled={!painel}>
        <Icone nome="calendario" tamanho={17} /> Novo compromisso
      </button>
    </CabecalhoPagina>
    {demonstracao && <p className="secretaria-aviso">Demonstração com dados fictícios.</p>}
    <div className="secretaria-origens" aria-label="Calendários">
      {origens.map(origem => {
        const info = painel?.origens[origem];
        return <div className="secretaria-origem" key={origem}>
          <span className="secretaria-origem-icone" data-origem={origem}><Icone nome="calendario" tamanho={19} /></span>
          <div><strong>{ORIGENS[origem]}</strong><small>{info ? estados[info.estado] : 'Aguardando conexão'}</small></div>
          <span className="secretaria-ponto" data-estado={info?.estado} aria-hidden="true" />
        </div>;
      })}
    </div>

    <nav className="secretaria-abas" aria-label="Área da Secretaria">
      {(Object.keys(abas) as Aba[]).map(valor => <button key={valor} type="button" aria-pressed={aba === valor}
        onClick={() => { setAba(valor); setAviso(''); }}>{abas[valor]}</button>)}
    </nav>
    {aviso && <p className="secretaria-aviso" role="status">{aviso}</p>}
    {erro && <p className="secretaria-erro" role="alert">{erro} <button type="button" onClick={atualizarAgenda}>Tentar novamente</button></p>}

    <div className="secretaria-colunas">
      <section className="secretaria-cartao" aria-label={abas[aba]}>
        {aba === 'agenda' && <>
          <div className="secretaria-cabecalho">
            <div><h2>Agenda</h2><p>{rotuloData(de)} a {rotuloData(somarDias(ate, -1))} · horário de Fortaleza</p></div>
            <div className="secretaria-navegacao">
              <button aria-label="Semana anterior" type="button" onClick={() => irPara(somarDias(de, -DIAS))}>‹</button>
              <button type="button" onClick={() => { if (de !== hoje) irPara(hoje); else setDia(hoje); }}>Hoje</button>
              <button aria-label="Próxima semana" type="button" onClick={() => irPara(somarDias(de, DIAS))}>›</button>
            </div>
          </div>
          <div className="secretaria-semana" aria-label="Dias da agenda">
            {dias.map(data => <button key={data} type="button" aria-label={rotuloData(data)} aria-pressed={dia === data} onClick={() => setDia(data)}>
              <small>{diaDaSemana.format(dataDoDia(data)).replace('.', '')}</small>
              <strong>{Number(data.slice(8, 10))}</strong>
              <span aria-hidden="true" data-eventos={eventosDoDia(visiveis, data).length > 0} />
            </button>)}
          </div>
          <div className="secretaria-filtros">
            <input aria-label="Buscar compromisso" placeholder="Buscar nesta semana" value={busca} onChange={e => setBusca(e.target.value)} />
            <select aria-label="Filtrar calendário" value={filtro} onChange={e => setFiltro(e.target.value as Origem | 'todas')}>
              <option value="todas">Todos os calendários</option>
              {origens.map(o => <option key={o} value={o}>{ORIGENS[o]}</option>)}
            </select>
          </div>
          {busca.trim() ? <h3>Resultados na semana</h3> : <h3>{rotuloData(dia)}</h3>}
          {painel ? <ListaEventos eventos={termo ? visiveis : agenda} dia={termo ? null : dia} editar={editar} />
            : <p className="secretaria-vazio">{erro ? 'Agenda indisponível.' : 'Carregando compromissos…'}</p>}
        </>}
        {aba === 'assistente' && <Assistente habilitado={painel?.assistente === true} financeiro={painel?.permissoes.financeiro === true}
          consultar={!!painel} depoisDeOperar={atualizarAtividade} revisar={proposta => abrir(formularioNovo(dia, proposta))} />}
        {aba === 'whatsapp' && <WhatsApp configurado={painel?.whatsapp === true} campanhas={painel?.permissoes.marketing === true}
          eventos={todos} depoisDeOperar={atualizarAtividade} />}
      </section>
      <Atividades atividades={atividades} conectado={conexao} />
    </div>

    <dialog className="secretaria-dialogo" ref={dialogo} onCancel={e => { e.preventDefault(); if (!salvando) setFormulario(null); }}
      aria-labelledby="secretaria-titulo-form">
      {formulario && <form onSubmit={salvar}>
        <div className="secretaria-cabecalho"><h2 id="secretaria-titulo-form">{formulario.id ? 'Editar compromisso' : 'Novo compromisso'}</h2>
          <button type="button" className="secretaria-fechar" disabled={salvando} onClick={() => setFormulario(null)} aria-label="Fechar">
            <Icone nome="fechar" tamanho={20} />
          </button>
        </div>
        <label>Calendário<select value={formulario.origem} disabled={!!formulario.id}
          onChange={e => setFormulario({ ...formulario, origem: e.target.value as Origem })}>
          {origens.filter(o => painel?.origens[o].editavel || o === formulario.origem).map(o => <option value={o} key={o}>{ORIGENS[o]}</option>)}
        </select></label>
        <label>Título<input autoFocus required minLength={2} maxLength={160} value={formulario.titulo}
          onChange={e => setFormulario({ ...formulario, titulo: e.target.value })} /></label>
        <div className="secretaria-horarios">
          <label>Início<input required type="datetime-local" value={formulario.inicio}
            onChange={e => setFormulario({ ...formulario, inicio: e.target.value })} /></label>
          <label>Fim<input required type="datetime-local" value={formulario.fim}
            onChange={e => setFormulario({ ...formulario, fim: e.target.value })} /></label>
        </div>
        <label>Local <span>(opcional)</span><input maxLength={200} value={formulario.local}
          onChange={e => setFormulario({ ...formulario, local: e.target.value })} /></label>
        <p>Horário de Fortaleza (UTC−03).</p>
        {erroFormulario && <p className="secretaria-erro" role="alert">{erroFormulario}</p>}
        <button className="r84-btn r84-btn--primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar compromisso'}</button>
      </form>}
    </dialog>
  </div>;
}

function ListaEventos({ eventos, dia, editar }: { eventos: Evento[]; dia: string | null; editar: (e: Evento) => void }) {
  if (!eventos.length) return <p className="secretaria-vazio">Nenhum compromisso encontrado.</p>;
  return <ul className="secretaria-eventos">
    {eventos.map(evento => {
      const data = dataEvento(evento.inicio);
      const cruzaDias = data !== dataEvento(evento.fim);
      const horario = evento.diaInteiro ? 'Dia inteiro' : cruzaDias
        ? `${rotuloData(data)} ${horarioLocal(evento.inicio).slice(11)} até ${rotuloData(dataEvento(evento.fim))} ${horarioLocal(evento.fim).slice(11)}`
        : `${!dia ? `${rotuloData(data)} · ` : ''}${horarioLocal(evento.inicio).slice(11)}–${horarioLocal(evento.fim).slice(11)}`;
      return <li key={`${evento.origem}:${evento.id}`} data-origem={evento.origem}>
        <div><small>{horario}</small><strong>{evento.titulo}</strong>
          <span>{ORIGENS[evento.origem]}{evento.local ? ` · ${evento.local}` : ''}</span>
        </div>
        {evento.editavel && <button className="secretaria-acao" type="button" onClick={() => editar(evento)} aria-label={`Editar ${evento.titulo}`}>
          <Icone nome="editar" tamanho={16} /> Editar
        </button>}
      </li>;
    })}
  </ul>;
}
