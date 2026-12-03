import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CalendarioExterno, OrigemExterna } from './agenda';
import { apiCalendario, ErroCalendario } from './calendarios';
import { cifrar, decifrar } from './segredos';

export type Aplicativo = { id: string; segredo: string; tenant?: string };
export type ConexaoServidor = { id: string; dono_id: string; provedor: OrigemExterna; conta_id: string; conta_nome: string; token_cifrado: string };
type Tokens = { access_token: string; refresh_token?: string; expires_in?: number };
const segContexto = (provedor: OrigemExterna) => `aplicativo:${provedor}`;
const tokenContexto = (dono: string, provedor: OrigemExterna, conta: string) => `conexao:${dono}:${provedor}:${conta}`;

export function tenantValido(tenant: string) {
  return ['common','organizations','consumers'].includes(tenant) ||
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(tenant) ||
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(tenant);
}

function endpoint(provedor: OrigemExterna, app: Aplicativo, tipo: 'autorizar' | 'token') {
  return provedor === 'google' ? PROVIDERS.google[tipo] :
    PROVIDERS.outlook[tipo].replace('/common/', `/${encodeURIComponent(app.tenant ?? 'common')}/`);
}

const PROVIDERS = {
  google: { autorizar: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token',
    escopo: 'openid email https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events' },
  outlook: { autorizar: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    escopo: 'offline_access User.Read Calendars.ReadWrite' },
} as const;

export async function configuracaoOAuth(db: SupabaseClient, provedor: OrigemExterna): Promise<Aplicativo | null> {
  const { data, error } = await db.from('secretaria_oauth_aplicativos').select('cliente_id,segredo_cifrado,tenant').eq('provedor', provedor).maybeSingle();
  if (error) throw new Error('Integrações indisponíveis.');
  if (data) return { id: data.cliente_id, segredo: decifrar(data.segredo_cifrado, segContexto(provedor)), tenant: data.tenant ?? undefined };
  const prefixo = provedor === 'google' ? 'ROCHA_GOOGLE_CALENDAR' : 'ROCHA_OUTLOOK_CALENDAR';
  const id = process.env[`${prefixo}_CLIENT_ID`];
  const segredo = process.env[`${prefixo}_CLIENT_SECRET`];
  const tenant = process.env.ROCHA_OUTLOOK_CALENDAR_TENANT?.trim();
  return id && segredo ? { id, segredo, tenant: provedor === 'outlook' && tenant && tenantValido(tenant) ? tenant : undefined } : null;
}

export async function salvarAplicativo(db: SupabaseClient, provedor: OrigemExterna, id: string, segredo: string, tenant?: string) {
  return db.from('secretaria_oauth_aplicativos').upsert({
    provedor, cliente_id: id, segredo_cifrado: cifrar(segredo, segContexto(provedor)), tenant: tenant ?? null, alterado_em: new Date().toISOString(),
  }, { onConflict: 'provedor' });
}

export function criarEstado(actor: string, provedor: OrigemExterna) {
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const cookie = cifrar(JSON.stringify({ state, verifier, exp: Date.now() + 600000 }), `oauth:${actor}:${provedor}`);
  return { state, verifier, cookie };
}

export function verificarEstado(actor: string, provedor: OrigemExterna, cookie: string, state: string) {
  try {
    const estado = JSON.parse(decifrar(cookie, `oauth:${actor}:${provedor}`));
    if (estado.state === state && estado.exp > Date.now() && typeof estado.verifier === 'string') return estado.verifier as string;
  } catch { /* Cookie inválido, expirado ou de outra sessão. */ }
  return null;
}

export function urlOAuth(provedor: OrigemExterna, app: Aplicativo, retorno: string, state: string, verifier: string) {
  const url = new URL(endpoint(provedor, app, 'autorizar'));
  url.search = new URLSearchParams({
    client_id: app.id, redirect_uri: retorno, response_type: 'code', scope: PROVIDERS[provedor].escopo, state,
    code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    ...(provedor === 'google' ? { access_type: 'offline', prompt: 'consent select_account' } : { prompt: 'select_account' }),
  }).toString();
  return url;
}

async function trocarToken(provedor: OrigemExterna, app: Aplicativo, campos: Record<string,string>): Promise<Tokens> {
  const resposta = await fetch(endpoint(provedor, app, 'token'), {
    method: 'POST', body: new URLSearchParams({ client_id: app.id, client_secret: app.segredo, ...campos }),
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  if (!resposta.ok) throw new ErroCalendario(provedor, resposta.status);
  const dados = await resposta.json() as Tokens;
  if (!dados.access_token) throw new ErroCalendario(provedor, 502);
  return dados;
}

export async function concluirConexao(db: SupabaseClient, dono: string, provedor: OrigemExterna, app: Aplicativo,
  code: string, verifier: string, retorno: string) {
  const tokens = await trocarToken(provedor, app, { grant_type: 'authorization_code', code, redirect_uri: retorno, code_verifier: verifier });
  const perfilUrl = new URL(provedor === 'google' ? 'https://www.googleapis.com/oauth2/v3/userinfo' : 'https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userPrincipalName');
  const conta = await apiCalendario(provedor, perfilUrl, tokens.access_token) as {
    id?: string; sub?: string; email?: string; mail?: string; userPrincipalName?: string; displayName?: string;
  };
  const contaId = provedor === 'google' ? conta.sub : conta.id;
  if (typeof contaId !== 'string' || !contaId || !tokens.refresh_token) throw new ErroCalendario(provedor, 403);
  const nome = (conta.email || conta.mail || conta.userPrincipalName || conta.displayName || 'Calendário conectado').slice(0, 150);
  const { data, error } = await db.from('secretaria_conexoes').upsert({
    dono_id: dono, provedor, conta_id: contaId, conta_nome: nome,
    token_cifrado: cifrar(tokens.refresh_token, tokenContexto(dono, provedor, contaId)),
  }, { onConflict: 'dono_id,provedor,conta_id' }).select('id').single();
  if (error) throw new Error('Não foi possível registrar a conta.');
  return data.id as string;
}

const emCurso = new Map<string, Promise<string>>();
const acessos = new Map<string, { versao: string; acesso: string; exp: number }>();

export async function acessoDaConexao(db: SupabaseClient, conta: ConexaoServidor) {
  const chave = `${conta.id}:${conta.token_cifrado}`;
  const atual = acessos.get(conta.id);
  if (atual?.versao === conta.token_cifrado && atual.exp > Date.now()) return atual.acesso;
  const pedido = emCurso.get(chave);
  if (pedido) return pedido;

  const carregar = async () => {
    const app = await configuracaoOAuth(db, conta.provedor);
    if (!app) throw new ErroCalendario(conta.provedor, 503);
    const contexto = tokenContexto(conta.dono_id, conta.provedor, conta.conta_id);
    const refresh = decifrar(conta.token_cifrado, contexto);
    const tokens = await trocarToken(conta.provedor, app, { grant_type: 'refresh_token', refresh_token: refresh });
    let versao = conta.token_cifrado;
    if (tokens.refresh_token && tokens.refresh_token !== refresh) {
      const novo = cifrar(tokens.refresh_token, contexto);
      const salvo = await db.from('secretaria_conexoes').update({ token_cifrado: novo })
        .eq('id', conta.id).eq('token_cifrado', versao).select('id').maybeSingle();
      if (salvo.error) throw new Error('Não foi possível renovar a conexão.');
      if (salvo.data) versao = novo;
    }
    if (acessos.size >= 200) acessos.clear();
    acessos.set(conta.id, { versao, acesso: tokens.access_token,
      exp: Date.now() + Math.max(0, (tokens.expires_in ?? 0) - 60) * 1000 });
    return tokens.access_token;
  };
  const tentativa = carregar().finally(() => emCurso.delete(chave));
  emCurso.set(chave, tentativa);
  return tentativa;
}

export async function descobrirCalendarios(provedor: OrigemExterna, acesso: string) {
  const items: Omit<CalendarioExterno, 'importado'>[] = [];
  let url = new URL(provedor === 'google'
    ? 'https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250'
    : 'https://graph.microsoft.com/v1.0/me/calendars?$select=id,name,canEdit&$top=100');
  for (let i = 0; i < 10; i++) {
    if (provedor === 'google') {
      const r = await apiCalendario(provedor, url, acesso) as {
        items?: { id?: string; summary?: string; summaryOverride?: string; accessRole?: string }[]; nextPageToken?: string;
      };
      for (const c of r.items ?? []) if (c.id && c.accessRole !== 'freeBusyReader') items.push({
        id: c.id, nome: c.summaryOverride || c.summary || 'Google Calendar', editavel: ['owner','writer'].includes(c.accessRole ?? ''),
      });
      if (!r.nextPageToken) return items;
      url.searchParams.set('pageToken', r.nextPageToken);
    } else {
      const r = await apiCalendario(provedor, url, acesso) as {
        value?: { id?: string; name?: string; canEdit?: boolean }[]; '@odata.nextLink'?: string;
      };
      for (const c of r.value ?? []) if (c.id) items.push({ id: c.id, nome: c.name || 'Outlook', editavel: c.canEdit === true });
      if (!r['@odata.nextLink']) return items;
      url = new URL(r['@odata.nextLink']);
    }
  }
  return items;
}
