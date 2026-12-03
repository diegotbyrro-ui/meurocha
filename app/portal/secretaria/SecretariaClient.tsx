'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AGENDA_ROCHA, EXTERNAS, ORIGENS, horarioLocal, janelaCalendario, navegarCalendario, nomeVisao, UUID,
  type Agenda, type Atividade, type Conexao, type Evento, type OrigemExterna, type Visao,
} from '@/lib/secretaria/agenda';
import CabecalhoPagina from '../ui/CabecalhoPagina';
import Icone from '../ui/Icone';
import { chamar } from '../ui/api';
import Agendas from './Agendas';
import Calendario from './Calendario';
import { Assistente, Atividades, WhatsApp } from './Paineis';

const API = '/api/portal/secretaria';
const mesAno = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dataCurta = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dataDoDia = (dia: string) => new Date(`${dia}T12:00:00Z`);

type Painel = {
  eventos: Evento[]; agendas: Agenda[]; conexoes: Conexao[]; locaisParciais: boolean;
  oauth: Record<OrigemExterna, boolean>;
  permissoes: { marketing: boolean; financeiro: boolean; diretoria: boolean; desenvolvedor: boolean };
  whatsapp: boolean; assistente: boolean;
};
export type Proposta = { titulo: string; inicio: string; fim: string; local: string };
type Formulario = Proposta & { agendaId: string; id?: string; versao?: string; operacao: string };
type Aba = 'agenda' | 'agendas' | 'assistente' | 'whatsapp';
const abas: Record<Aba, string> = { agenda: 'Calendário', agendas: 'Agendas', assistente: 'Assistente', whatsapp: 'WhatsApp' };
const mensagensOAuth: Record<string,string> = {
  indisponivel: 'A configuração do aplicativo OAuth precisa ser preenchida nas Integrações da Secretária.',
  cancelado: 'A conexão foi cancelada.',
  sessao: 'A autorização expirou. Entre no Portal e inicie a conexão novamente.',
  falhou: 'O provedor não concluiu a conexão. Confira as credenciais do aplicativo e tente novamente.',
};

export default function SecretariaClient({ demonstracao, conexaoInicial, erroOAuth }: {
  demonstracao: boolean; conexaoInicial?: string; erroOAuth?: string;
}) {
  const hoje = horarioLocal(new Date()).slice(0, 10);
  const [dia, setDia] = useState(hoje);
  const [visao, setVisao] = useState<Visao>('mes');
  const [aba, setAba] = useState<Aba>(conexaoInicial ? 'agendas' : 'agenda');
  const [filtro, setFiltro] = useState('todas');
  const [busca, setBusca] = useState('');
  const [painel, setPainel] = useState<Painel | null>(null);
  const [atividades, setAtividades] = useState<Atividade[]>([]);
  const [conexao, setConexao] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState(erroOAuth ? mensagensOAuth[erroOAuth] ?? '' : '');
  const [formulario, setFormulario] = useState<Formulario | null>(null);
  const [detalhe, setDetalhe] = useState<Evento | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroFormulario, setErroFormulario] = useState('');
  const consultaAtual = useRef<AbortController | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const { de, ate } = janelaCalendario(dia, visao);

  const atualizarAgenda = useCallback(async () => {
    consultaAtual.current?.abort();
    const consulta = new AbortController();
    consultaAtual.current = consulta;
    const params = new URLSearchParams({ de, ate });
    const r = await chamar<Painel>(`${API}?${params}`, { signal: consulta.signal });
    if (consulta.signal.aborted) return;
    if (!r.ok) { setPainel(null); setErro(r.erro); return; }
    setPainel(r.dados);
    setErro('');
  }, [de, ate]);

  const atualizarAtividade = useCallback(async (signal?: AbortSignal) => {
    const r = await chamar<{ atividades: Atividade[] }>(`${API}/atividade`, { signal });
    if (signal?.aborted) return;
    setConexao(r.ok);
    if (r.ok) setAtividades(r.dados.atividades);
    else setAtividades([]);
  }, []);

  useEffect(() => {
    void atualizarAgenda();
    const timer = window.setInterval(() => {
      if (!document.hidden) void atualizarAgenda();
    }, 45000);
    return () => { window.clearInterval(timer); consultaAtual.current?.abort(); };
  }, [atualizarAgenda]);

  useEffect(() => {
    const controle = new AbortController();
    let ocupado = false;
    async function ler() {
      if (document.hidden || ocupado) return;
      ocupado = true;
      await atualizarAtividade(controle.signal);
      ocupado = false;
    }
    void ler();
    const timer = window.setInterval(ler, 5000);
    document.addEventListener('visibilitychange', ler);
    return () => {
      controle.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', ler);
    };
  }, [atualizarAtividade]);

  useEffect(() => {
    const elemento = dialogo.current;
    if ((formulario || detalhe) && elemento && !elemento.open) elemento.showModal();
    if (!formulario && !detalhe && elemento?.open) elemento.close();
  }, [formulario, detalhe]);

  const agendas = painel?.agendas ?? [];
  const editaveis = agendas.filter(a => a.editavel);
  const atual = editaveis.find(a => a.id === filtro) ?? editaveis.find(a => a.id === AGENDA_ROCHA) ?? editaveis[0];
  const titulo = visao === 'mes' ? mesAno.format(dataDoDia(dia))
    : visao === 'dia' ? dataCurta.format(dataDoDia(dia))
    : `${dataCurta.format(dataDoDia(de))} a ${dataCurta.format(new Date(+dataDoDia(ate) - 86400000))}`;
  const todos = painel?.eventos ?? [];
  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const visiveis = todos.filter(e => (filtro === 'todas' || filtro === e.agendaId) &&
    (!termo || `${e.titulo} ${e.local}`.toLocaleLowerCase('pt-BR').includes(termo)));

  function abrir(proposta?: Proposta) {
    if (!atual) return;
    setErroFormulario('');
    setFormulario({ titulo: '', local: '', inicio: `${dia}T09:00`, fim: `${dia}T10:00`, ...proposta,
      agendaId: atual.id, operacao: crypto.randomUUID() });
  }

  function abrirEvento(e: Evento) {
    if (!e.editavel) { setDetalhe(e); return; }
    setErroFormulario('');
    setFormulario({
      agendaId: e.agendaId, id: e.id, versao: e.versao, titulo: e.titulo, local: e.local,
      inicio: horarioLocal(e.inicio), fim: horarioLocal(e.fim), operacao: crypto.randomUUID(),
    });
  }

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!formulario || salvando) return;
    setSalvando(true);
    setErroFormulario('');
    const r = await chamar(`${API}/eventos`, { method: 'POST', body: JSON.stringify(formulario) });
    setSalvando(false);
    if (!r.ok) { setErroFormulario(r.erro); void atualizarAtividade(); return; }
    setFormulario(null);
    setAviso('Compromisso salvo.');
    const d = formulario.inicio.slice(0,10);
    setDia(d);
    setAba('agenda');
    if (d >= de && d < ate) void atualizarAgenda();
    void atualizarAtividade();
  }

  function fechar() {
    if (salvando) return;
    setFormulario(null);
    setDetalhe(null);
  }

  async function recarregarAgendas() {
    setFiltro('todas');
    await atualizarAgenda();
  }

  return <div className="secretaria" data-area="tarefas">
    <CabecalhoPagina area="tarefas" icone="calendario" titulo="Secretária Rocha" descricao="Calendários e compromissos da equipe.">
      <button className="r84-btn r84-btn--primario" onClick={() => abrir()} disabled={!atual}>
        <Icone nome="calendario" tamanho={17} /> Novo compromisso
      </button>
    </CabecalhoPagina>
    {demonstracao && <p className="secretaria-aviso">Demonstração com dados fictícios.</p>}
    <div className="secretaria-origens" aria-label="Calendários e conexões">
      <button className="secretaria-origem" type="button" onClick={() => setAba('agendas')}>
        <span className="secretaria-origem-icone" data-origem="rocha"><Icone nome="calendario" tamanho={19} /></span>
        <div><strong>Agendas Rocha</strong><small>Gerenciar agendas e visibilidade</small></div>
      </button>
      {EXTERNAS.map(o => {
        const prontas = painel?.conexoes.filter(c => c.provedor === o).length ?? 0;
        const ativo = painel?.oauth[o];
        const conteudo = <>
          <span className="secretaria-origem-icone" data-origem={o}><Icone nome="calendario" tamanho={19} /></span>
          <div><strong>{ORIGENS[o]}</strong><small>{ativo ? (prontas ? 'Conectar outra conta' : 'Conectar conta') : 'Configuração pendente'}</small></div>
        </>;
        return ativo ? <form key={o} method="post" action={`${API}/oauth/${o}`}>
          <button className="secretaria-origem" type="submit">{conteudo}</button>
        </form> : <button key={o} className="secretaria-origem" type="button" onClick={() => {
          setAba('agendas'); setAviso(mensagensOAuth.indisponivel);
        }}>{conteudo}</button>;
      })}
    </div>

    <nav className="secretaria-abas" aria-label="Área da Secretária">
      {(Object.keys(abas) as Aba[]).map(valor => <button key={valor} type="button" aria-pressed={aba === valor}
        onClick={() => { setAba(valor); setAviso(''); }}>{abas[valor]}</button>)}
    </nav>
    {aviso && <p className="secretaria-aviso" role="status">{aviso}</p>}
    {erro && <p className="secretaria-erro" role="alert">{erro} <button type="button" onClick={atualizarAgenda}>Tentar novamente</button></p>}
    {painel?.permissoes.desenvolvedor && aba === 'agendas' && <Link className="secretaria-integracoes" href="/portal/configuracoes/secretaria-integracoes">Configurar integrações OAuth</Link>}

    <div className="secretaria-colunas" data-calendario={aba === 'agenda'}>
      <section className="secretaria-cartao" aria-label={abas[aba]}>
        {aba === 'agenda' && <>
          <div className="secretaria-cabecalho secretaria-cabecalho-cal">
            <div><h2>{titulo}</h2><p>Horário de Fortaleza</p></div>
            <div className="secretaria-botoes">
              <div className="secretaria-navegacao">
                <button aria-label={`${nomeVisao[visao]} anterior`} type="button" onClick={() => setDia(navegarCalendario(dia, visao, -1))}>‹</button>
                <button type="button" onClick={() => setDia(hoje)}>Hoje</button>
                <button aria-label={`Próximo período: ${nomeVisao[visao]}`} type="button" onClick={() => setDia(navegarCalendario(dia, visao, 1))}>›</button>
              </div>
              <div className="secretaria-abas" aria-label="Visão do calendário">
                {(Object.keys(nomeVisao) as Visao[]).map(v => <button key={v} type="button" aria-pressed={visao === v} onClick={() => setVisao(v)}>{nomeVisao[v]}</button>)}
              </div>
            </div>
          </div>
          <div className="secretaria-filtros">
            <input aria-label="Buscar compromisso" placeholder="Buscar compromisso neste período" value={busca} onChange={e => setBusca(e.target.value)} />
            <select aria-label="Filtrar agenda" value={agendas.some(a => a.id === filtro) ? filtro : 'todas'} onChange={e => setFiltro(e.target.value)}>
              <option value="todas">Todas as agendas</option>
              {agendas.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>
          {painel?.locaisParciais && <p className="secretaria-aviso">Há mais compromissos neste período. Selecione uma semana ou um dia para ver todos.</p>}
          {agendas.some(a => a.estado !== 'ok') && <p className="secretaria-aviso">
            {agendas.filter(a => a.estado !== 'ok').map(a => `${a.nome} (${a.estado === 'parcial' ? 'parcial' : 'indisponível'})`).join(' · ')}
          </p>}
          <Calendario de={de} ate={ate} dia={dia} visao={visao} hoje={hoje} eventos={visiveis} agendas={agendas}
            selecionarDia={d => { setDia(d); setVisao('dia'); }} abrirEvento={abrirEvento} />
          {agendas.length > 0 && <div className="secretaria-legenda" aria-label="Cores das agendas">
            {agendas.map(a => <button key={a.id} type="button" aria-pressed={filtro === a.id}
              onClick={() => setFiltro(filtro === a.id ? 'todas' : a.id)} data-cor={a.cor}>{a.nome}</button>)}
          </div>}
        </>}
        {aba === 'agendas' && (painel ? <Agendas agendas={agendas} conexoes={painel.conexoes} diretoria={painel.permissoes.diretoria}
          inicial={conexaoInicial && UUID.test(conexaoInicial) ? conexaoInicial : undefined} atualizar={recarregarAgendas} />
          : <p className="secretaria-vazio">As agendas aparecem quando a conexão com o banco estiver pronta.</p>)}
        {aba === 'assistente' && <Assistente habilitado={painel?.assistente === true && Boolean(atual)} financeiro={painel?.permissoes.financeiro === true}
          consultar={!!painel} depoisDeOperar={atualizarAtividade} revisar={abrir} />}
        {aba === 'whatsapp' && <WhatsApp configurado={painel?.whatsapp === true} campanhas={painel?.permissoes.marketing === true}
          eventos={todos.filter(e => e.editavel)} depoisDeOperar={atualizarAtividade} />}
      </section>
      <Atividades atividades={atividades} conectado={conexao} />
    </div>

    <dialog className="secretaria-dialogo" ref={dialogo} onCancel={e => { e.preventDefault(); fechar(); }}
      aria-labelledby="secretaria-titulo-form">
      {detalhe && <div className="secretaria-painel">
        <div className="secretaria-cabecalho"><h2 id="secretaria-titulo-form">{detalhe.titulo}</h2>
          <button type="button" className="secretaria-fechar" onClick={fechar} aria-label="Fechar"><Icone nome="fechar" tamanho={20} /></button>
        </div>
        <p>{agendas.find(a => a.id === detalhe.agendaId)?.nome ?? ORIGENS[detalhe.origem]} · Só leitura</p>
        <p>{detalhe.diaInteiro ? `Dia inteiro · ${detalhe.inicio}` : `${horarioLocal(detalhe.inicio).replace('T',' ')} – ${horarioLocal(detalhe.fim).replace('T',' ')}`}</p>
        {detalhe.local && <p>{detalhe.local}</p>}
      </div>}
      {formulario && <form onSubmit={salvar}>
        <div className="secretaria-cabecalho"><h2 id="secretaria-titulo-form">{formulario.id ? 'Editar compromisso' : 'Novo compromisso'}</h2>
          <button type="button" className="secretaria-fechar" disabled={salvando} onClick={fechar} aria-label="Fechar"><Icone nome="fechar" tamanho={20} /></button>
        </div>
        <label>Agenda<select value={formulario.agendaId} disabled={!!formulario.id}
          onChange={e => setFormulario({ ...formulario, agendaId: e.target.value })}>
          {agendas.filter(a => a.editavel || a.id === formulario.agendaId).map(a => <option value={a.id} key={a.id}>{a.nome}</option>)}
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
