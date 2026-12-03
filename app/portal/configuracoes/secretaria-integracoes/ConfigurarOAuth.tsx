'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ORIGENS, type OrigemExterna } from '@/lib/secretaria/agenda';
import { chamar } from '../../ui/api';
import CabecalhoPagina from '../../ui/CabecalhoPagina';

const API = '/api/portal/configuracoes/secretaria-integracoes';
type Info = { criptografia: boolean; aplicativos: { provedor: OrigemExterna; configurado: boolean; callback: string }[] };

export default function ConfigurarOAuth() {
  const [info, setInfo] = useState<Info>();
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function carregar() {
    const r = await chamar<Info>(API);
    if (r.ok) setInfo(r.dados);
    else setErro(r.erro);
  }
  useEffect(() => { void carregar(); }, []);

  async function salvar(e: FormEvent<HTMLFormElement>, provedor: OrigemExterna) {
    e.preventDefault();
    const form = e.currentTarget;
    const dados = new FormData(form);
    setSalvando(true);
    setAviso('');
    setErro('');
    const r = await chamar(API, { method: 'POST', body: JSON.stringify({
      provedor, clienteId: dados.get('clienteId'), segredo: dados.get('segredo'), tenant: dados.get('tenant'),
    }) });
    setSalvando(false);
    if (!r.ok) { setErro(r.erro); return; }
    form.reset();
    setAviso('Aplicativo salvo. Os usuários já podem conectar suas contas.');
    await carregar();
  }

  return <>
    <CabecalhoPagina area="cadastro" icone="engrenagem" titulo="Integrações da Secretária" />
    {erro && <p className="secretaria-erro" role="alert">{erro}</p>}
    {aviso && <p className="secretaria-aviso" role="status">{aviso}</p>}
    {info && !info.criptografia && <p className="secretaria-erro">Configure a variável ROCHA_SECRETARIA_ENCRYPTION_KEY no servidor.</p>}
    <div className="secretaria-colunas">
      {info?.aplicativos.map(app => <section key={app.provedor} className="secretaria-cartao secretaria-painel">
        <div className="secretaria-cabecalho"><h2>{ORIGENS[app.provedor]}</h2>
          <small>{app.configurado ? 'Configurado' : 'A configurar'}</small></div>
        <p>Cadastre este URI de redirecionamento no aplicativo OAuth.</p>
        <code className="secretaria-callback">{app.callback}</code>
        <form autoComplete="off" onSubmit={e => salvar(e, app.provedor)}>
          <label>ID do aplicativo<input name="clienteId" required maxLength={250} disabled={!info.criptografia} /></label>
          <label>Segredo do aplicativo<input name="segredo" type="password" autoComplete="new-password" required maxLength={2000} disabled={!info.criptografia} /></label>
          {app.provedor === 'outlook' && <label>Tenant <span>(opcional)</span>
            <input name="tenant" placeholder="common" maxLength={250} disabled={!info.criptografia} />
          </label>}
          <button className="r84-btn r84-btn--primario" disabled={!info.criptografia || salvando}>Salvar credenciais</button>
        </form>
      </section>)}
    </div>
  </>;
}
