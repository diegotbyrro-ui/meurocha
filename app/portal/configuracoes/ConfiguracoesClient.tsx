'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import Icone from '../ui/Icone';
import CabecalhoPagina from '../ui/CabecalhoPagina';
import { chamar } from '../ui/api';
import PermissoesAba from './PermissoesAba';
import EmpreendimentosAba from './EmpreendimentosAba';
import EncargosAba from './EncargosAba';
import './configuracoes.css';

type Aba = 'permissoes' | 'empreendimentos' | 'encargos' | 'historico';
type Registro = { id: number; acao: string; alvo: string; antes: Record<string, unknown>; depois: Record<string, unknown>; pessoa_nome: string; em: string };

const ABAS: { id: Aba; nome: string; icone: 'escudo' | 'predio' | 'moedas' | 'relogio' }[] = [
  { id: 'permissoes', nome: 'Contas e permissões', icone: 'escudo' },
  { id: 'empreendimentos', nome: 'Empreendimentos', icone: 'predio' },
  { id: 'encargos', nome: 'Multa e juros', icone: 'moedas' },
  { id: 'historico', nome: 'Histórico', icone: 'relogio' },
];
const NOME_ACAO: Record<string, string> = {
  permissoes: 'Permissões alteradas', encargos: 'Multa e juros alterados', empreendimento_criado: 'Empreendimento criado',
  empreendimento_refeito: 'Empreendimento refeito', empreendimento_editado: 'Empreendimento editado',
};

// R93 - Configurações e contas: só diretoria e desenvolvedor abrem (a página e as APIs conferem no servidor).
export default function ConfiguracoesClient({ euId, abaInicial, desenvolvedor }: { euId: string; abaInicial?: string; desenvolvedor: boolean }) {
  const [aba, setAba] = useState<Aba>(ABAS.some((a) => a.id === abaInicial) ? (abaInicial as Aba) : 'permissoes');
  const [toast, setToast] = useState('');
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); }, [toast]);

  return <div className="cfg" data-area="cadastro">
    <CabecalhoPagina area="cadastro" icone="engrenagem" titulo="Configurações e contas"
      descricao="Quem vê e quem mexe em cada área, a estrutura dos empreendimentos e as regras do financeiro. Só a diretoria e o desenvolvedor abrem esta tela." />
    {desenvolvedor && <p><Link className="cfg-link" href="/portal/configuracoes/secretaria-integracoes">Integrações da Secretária</Link></p>}
    <div className="cfg-abas" role="tablist" aria-label="Configurações">
      {ABAS.map((a) => <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} onClick={() => setAba(a.id)}><Icone nome={a.icone} tamanho={18} /> {a.nome}</button>)}
    </div>
    <div role="tabpanel">
      {aba === 'permissoes' ? <PermissoesAba euId={euId} aoMudar={setToast} /> : null}
      {aba === 'empreendimentos' ? <EmpreendimentosAba aoMudar={setToast} /> : null}
      {aba === 'encargos' ? <EncargosAba aoMudar={setToast} /> : null}
      {aba === 'historico' ? <Historico /> : null}
    </div>
    {toast ? <div className="r84-toast" role="status">{toast}</div> : null}
  </div>;
}

function Historico() {
  const [lista, setLista] = useState<Registro[] | null>(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    chamar<{ auditoria: Registro[] }>('/api/portal/configuracoes/auditoria').then((r) => { if (r.ok) setLista(r.dados.auditoria); else setErro(r.erro); });
  }, []);
  if (erro) return <p className="cfg-erro" role="alert">{erro}</p>;
  if (!lista) return <p className="cfg-dica">Carregando…</p>;
  if (lista.length === 0) return <p className="cfg-dica">Nenhuma mudança registrada ainda.</p>;
  return <ol className="cfg-historico">{lista.map((r) => <li key={r.id} className="r84-cartao">
    <strong>{NOME_ACAO[r.acao] || r.acao}</strong>
    <small>{r.pessoa_nome || 'Equipe'} · {Number.isFinite(Date.parse(r.em)) ? new Date(r.em).toLocaleString('pt-BR') : ''}{r.alvo ? ` · ${r.alvo}` : ''}</small>
  </li>)}</ol>;
}
