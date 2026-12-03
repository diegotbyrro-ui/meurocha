'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icone from '../ui/Icone';
import { chamar } from '../ui/api';
import { nomeSetor } from '@/lib/portal-acesso.mjs';

type Area = { id: string; grupo: string; nome: string; descricao: string };
type Pessoa = {
  id: string; nome: string; email: string; setor: string; ativo: boolean; admin: boolean;
  ajustes: Record<string, boolean>; padrao: Record<string, boolean>; areas: Record<string, boolean>;
};
type Dados = { pessoas: Pessoa[]; areas: Area[]; semAdministrador: boolean };

// "Mexer" depende de "ver": ao desligar o ver, desliga o mexer; ao ligar o mexer, liga o ver.
const DEPENDE: Record<string, string> = { espelho_editar: 'espelho_ver', financeiro_editar: 'financeiro_ver', secretaria_marketing: 'secretaria' };

// R93 - Contas e permissões: uma linha por pessoa, uma coluna por área.
export default function PermissoesAba({ euId, aoMudar }: { euId: string; aoMudar: (msg: string) => void }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const [rascunho, setRascunho] = useState<Record<string, Record<string, boolean>>>({});
  const [salvando, setSalvando] = useState('');
  const [mostrarInativos, setMostrarInativos] = useState(false);

  async function carregar() {
    const r = await chamar<Dados>('/api/portal/configuracoes/permissoes');
    if (r.ok) { setDados(r.dados); setErro(''); } else setErro(r.erro);
  }
  useEffect(() => { carregar(); }, []);

  const grupos = useMemo(() => {
    const g: { nome: string; areas: Area[] }[] = [];
    for (const a of dados?.areas || []) {
      const atual = g.find((x) => x.nome === a.grupo);
      if (atual) atual.areas.push(a); else g.push({ nome: a.grupo, areas: [a] });
    }
    return g;
  }, [dados]);

  if (erro) return <p className="cfg-erro" role="alert">{erro}</p>;
  if (!dados) return <p className="cfg-dica">Carregando…</p>;

  const valor = (p: Pessoa, area: string) => (rascunho[p.id] && area in rascunho[p.id] ? rascunho[p.id][area] : p.areas[area]);
  const mudou = (p: Pessoa) => Boolean(rascunho[p.id]) && Object.entries(rascunho[p.id]).some(([k, v]) => p.areas[k] !== v);

  function alternar(p: Pessoa, area: string) {
    const novo = !valor(p, area);
    const r = { ...(rascunho[p.id] || {}), [area]: novo };
    if (!novo) for (const [mexer, ver] of Object.entries(DEPENDE)) if (ver === area) r[mexer] = false;
    if (novo && DEPENDE[area]) r[DEPENDE[area]] = true;
    setRascunho({ ...rascunho, [p.id]: r });
  }
  function padrao(p: Pessoa) {
    setRascunho({ ...rascunho, [p.id]: { ...p.padrao } });
  }
  async function salvar(p: Pessoa) {
    setSalvando(p.id);
    const areas = Object.fromEntries(dados!.areas.map((a) => [a.id, valor(p, a.id)]));
    const r = await chamar(`/api/portal/configuracoes/permissoes/${p.id}`, { method: 'PUT', body: JSON.stringify({ areas }) });
    setSalvando('');
    if (!r.ok) { aoMudar(r.erro); return; }
    const resto = { ...rascunho }; delete resto[p.id]; setRascunho(resto);
    aoMudar(`Permissões de ${p.nome.split(' ')[0]} salvas.`);
    carregar();
  }

  const pessoas = dados.pessoas.filter((p) => mostrarInativos || p.ativo);
  return <div className="cfg-secao">
    <div className="cfg-intro">
      <p>Ligue ou desligue o que cada pessoa pode ver e mexer. <strong>Diretoria e Desenvolvedor sempre têm acesso a tudo</strong> e são os únicos que abrem esta tela. As áreas Início, Central, Simulador e Glossário são livres para toda a equipe.</p>
      <p className="cfg-dica">Para criar logins, trocar senhas ou mudar o setor de alguém, use <Link href="/portal/equipe" className="cfg-link">Equipe Rocha</Link>. A mudança vale em até 30 segundos.</p>
      {dados.semAdministrador ? <p className="cfg-alerta"><Icone nome="alerta" tamanho={18} /> Ninguém ativo é da Diretoria ou Desenvolvedor. Enquanto isso, todos da equipe podem mexer aqui. Defina o setor certo em Equipe Rocha.</p> : null}
    </div>
    <label className="cfg-check"><input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} /> Mostrar pessoas desativadas</label>
    <div className="cfg-rolagem">
      <table className="cfg-matriz">
        <thead>
          <tr><th rowSpan={2} className="cfg-fixa">Pessoa</th>{grupos.map((g) => <th key={g.nome} colSpan={g.areas.length} className="cfg-grupo">{g.nome}</th>)}<th rowSpan={2}><span className="cfg-sr">Ações</span></th></tr>
          <tr>{grupos.map((g) => <Fragment key={g.nome}>{g.areas.map((a) => <th key={a.id} title={a.descricao} className="cfg-area">{a.nome}</th>)}</Fragment>)}</tr>
        </thead>
        <tbody>{pessoas.map((p) => <tr key={p.id} className={`${p.ativo ? '' : 'cfg-inativa'}${mudou(p) ? ' cfg-mudou' : ''}`}>
          <th scope="row" className="cfg-fixa">
            <strong>{p.nome}{p.id === euId ? ' (você)' : ''}</strong>
            <small>{nomeSetor(p.setor)}{p.ativo ? '' : ' · desativada'}</small>
          </th>
          {grupos.map((g) => <Fragment key={g.nome}>{g.areas.map((a) => {
            const ligado = valor(p, a.id);
            const ajustado = !p.admin && ligado !== p.padrao[a.id];
            return <td key={a.id} className="cfg-celula">
              <button type="button" role="switch" aria-checked={ligado} disabled={p.admin}
                aria-label={`${a.nome} para ${p.nome}`} title={p.admin ? 'Acesso total (diretoria/desenvolvedor)' : ajustado ? 'Diferente do padrão do setor' : 'Padrão do setor'}
                className={`cfg-chave${ligado ? ' is-on' : ''}${ajustado ? ' is-ajustada' : ''}`} onClick={() => alternar(p, a.id)}>
                <span aria-hidden="true" />
              </button>
            </td>;
          })}</Fragment>)}
          <td className="cfg-acoes">
            {p.admin ? <span className="cfg-selo">Acesso total</span> : <>
              <button type="button" className="r84-btn" disabled={!mudou(p) || salvando === p.id} onClick={() => salvar(p)}>{salvando === p.id ? 'Salvando…' : 'Salvar'}</button>
              <button type="button" className="cfg-link-btn" onClick={() => padrao(p)}>Padrão do setor</button>
            </>}
          </td>
        </tr>)}</tbody>
      </table>
    </div>
    <ul className="cfg-legenda">
      <li><span className="cfg-chave is-on" aria-hidden="true"><span /></span> Liberado</li>
      <li><span className="cfg-chave" aria-hidden="true"><span /></span> Bloqueado</li>
      <li><span className="cfg-chave is-on is-ajustada" aria-hidden="true"><span /></span> Diferente do padrão do setor</li>
    </ul>
  </div>;
}
