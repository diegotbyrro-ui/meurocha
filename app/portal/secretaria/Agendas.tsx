'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AGENDA_ROCHA, CORES_AGENDA, ORIGENS, type Agenda, type CalendarioExterno, type Conexao } from '@/lib/secretaria/agenda';
import { chamar } from '../ui/api';

const API = '/api/portal/secretaria';
type Pessoa = { id: string; nome: string; setor: string };

export default function Agendas({ agendas, conexoes, diretoria, inicial, atualizar }: {
  agendas: Agenda[]; conexoes: Conexao[]; diretoria: boolean; inicial?: string; atualizar: () => Promise<void>;
}) {
  const [conexao, setConexao] = useState(inicial ?? '');
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [externas, setExternas] = useState<CalendarioExterno[]>([]);
  const [editando, setEditando] = useState<Agenda>();
  const [formAberto, setFormAberto] = useState(false);
  const [equipe, setEquipe] = useState<Pessoa[]>([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [lendo, setLendo] = useState(false);

  useEffect(() => {
    if (!diretoria) return;
    const cancelar = new AbortController();
    void chamar<{ equipe: Pessoa[] }>(`${API}/agendas`, { signal: cancelar.signal }).then(r => {
      if (!cancelar.signal.aborted && r.ok) setEquipe(r.dados.equipe);
    });
    return () => cancelar.abort();
  }, [diretoria]);

  useEffect(() => {
    if (!conexao) return;
    const cancelar = new AbortController();
    setLendo(true);
    setExternas([]);
    setSelecionados([]);
    setErro('');
    void chamar<{ calendarios: CalendarioExterno[] }>(`${API}/conexoes?id=${encodeURIComponent(conexao)}`, { signal: cancelar.signal }).then(r => {
      if (cancelar.signal.aborted) return;
      setLendo(false);
      if (r.ok) setExternas(r.dados.calendarios);
      else setErro(r.erro);
    });
    return () => cancelar.abort();
  }, [conexao]);

  async function salvarAgenda(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    setOcupado(true);
    setErro('');
    setAviso('');
    const r = await chamar(`${API}/agendas`, { method: 'POST', body: JSON.stringify({
      id: editando?.id, nome: dados.get('nome'), cor: dados.get('cor'),
      visibilidade: editando?.id === AGENDA_ROCHA ? 'equipe' : dados.get('visibilidade'),
      donoId: dados.get('dono') || undefined,
    }) });
    setOcupado(false);
    if (!r.ok) { setErro(r.erro); return; }
    setFormAberto(false);
    setAviso(editando ? 'Agenda atualizada.' : 'Agenda criada.');
    await atualizar();
  }

  async function importar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true);
    setErro('');
    setAviso('');
    const r = await chamar(`${API}/conexoes`, { method: 'POST', body: JSON.stringify({ conexaoId: conexao, calendarios: selecionados }) });
    setOcupado(false);
    if (!r.ok) { setErro(r.erro); return; }
    setExternas(lista => lista.map(c => selecionados.includes(c.id) ? { ...c, importado: true } : c));
    setSelecionados([]);
    setAviso('Calendários adicionados à sua agenda.');
    await atualizar();
  }

  async function desconectar(c: Conexao) {
    if (!window.confirm(`Desconectar ${c.conta_nome} do Portal Rocha? Os calendários dessa conta sairão do Portal.`)) return;
    setOcupado(true);
    setErro('');
    setAviso('');
    const r = await chamar(`${API}/conexoes?id=${encodeURIComponent(c.id)}`, { method: 'DELETE' });
    setOcupado(false);
    if (!r.ok) { setErro(r.erro); return; }
    if (conexao === c.id) { setConexao(''); setLendo(false); }
    setAviso('Conta desconectada.');
    await atualizar();
  }

  return <div className="secretaria-painel">
    <div className="secretaria-cabecalho">
      <h2>Agendas</h2>
      <button type="button" className="r84-btn r84-btn--primario" onClick={() => { setEditando(undefined); setFormAberto(true); }}>Criar agenda</button>
    </div>
    {erro && <p className="secretaria-erro" role="alert">{erro}</p>}
    {aviso && <p className="secretaria-aviso" role="status">{aviso}</p>}
    {formAberto && <form onSubmit={salvarAgenda} key={editando?.id ?? 'nova'} className="secretaria-divisor">
      <h3>{editando ? 'Configurar agenda' : 'Nova agenda'}</h3>
      <label>Nome<input name="nome" minLength={2} maxLength={100} defaultValue={editando?.nome} required /></label>
      <label>Cor<select name="cor" defaultValue={editando?.cor ?? 'azul'}>
        {Object.entries(CORES_AGENDA).map(([id, cor]) => <option key={id} value={id}>{cor}</option>)}
      </select></label>
      <label>Visibilidade<select name="visibilidade" defaultValue={editando?.visibilidade ?? 'privada'} disabled={editando?.id === AGENDA_ROCHA}>
        <option value="privada">Privada · titular e Diretoria</option><option value="equipe">Compartilhada · equipe Rocha</option>
      </select></label>
      {diretoria && !editando && <label>Titular<select name="dono">
        <option value="">Minha conta</option>
        {equipe.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select></label>}
      <div className="secretaria-botoes">
        <button className="r84-btn r84-btn--primario" disabled={ocupado}>Salvar agenda</button>
        <button type="button" className="secretaria-acao" onClick={() => setFormAberto(false)}>Cancelar</button>
      </div>
    </form>}
    <ul className="secretaria-eventos">{agendas.map(a => <li key={a.id} data-cor={a.cor}>
      <div><strong>{a.nome}</strong><span>{ORIGENS[a.origem]} · {a.visibilidade === 'equipe' ? 'Compartilhada' : 'Privada'}</span></div>
      {a.gerenciavel && <button type="button" className="secretaria-acao" onClick={() => { setEditando(a); setFormAberto(true); }}>
        Configurar<span className="secretaria-sr"> {a.nome}</span>
      </button>}
    </li>)}</ul>

    <div className="secretaria-divisor">
      <h3>Contas conectadas</h3>
      {!conexoes.length && <p>Use os botões Google ou Microsoft para conectar sua conta.</p>}
      <ul className="secretaria-eventos">{conexoes.map(c => <li key={c.id}>
        <div><strong>{c.conta_nome}</strong><span>{ORIGENS[c.provedor]}</span></div>
        <div className="secretaria-botoes">
          <button type="button" className="secretaria-acao" aria-pressed={conexao === c.id} onClick={() => setConexao(c.id)}>Escolher calendários</button>
          <button type="button" className="secretaria-acao" disabled={ocupado} onClick={() => desconectar(c)}>Desconectar</button>
        </div>
      </li>)}</ul>
      {lendo && <p role="status">Carregando calendários da conta…</p>}
      {conexao && !lendo && externas.length > 0 && <form onSubmit={importar}>
        <fieldset className="secretaria-importar">
          <legend>Quais calendários deseja espelhar?</legend>
          {externas.map(c => <label key={c.id}>
            <input type="checkbox" checked={c.importado || selecionados.includes(c.id)} disabled={c.importado}
              onChange={e => setSelecionados(lista => e.target.checked ? [...lista,c.id] : lista.filter(i => i !== c.id))} />
            <span>{c.nome}{c.importado ? ' · já adicionado' : c.editavel ? '' : ' · só leitura'}</span>
          </label>)}
        </fieldset>
        <button className="r84-btn r84-btn--primario" disabled={ocupado || !selecionados.length}>Adicionar à agenda</button>
      </form>}
    </div>
  </div>;
}
