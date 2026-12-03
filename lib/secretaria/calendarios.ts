import { ORIGENS, type Evento, type OrigemExterna } from './agenda';

const GRAPH = 'https://graph.microsoft.com';
const GOOGLE = 'https://www.googleapis.com';
type EventoProvedor = Omit<Evento, 'agendaId'>;
export type AcessoCalendario = { id: string; acesso: string; escrita: boolean };

type Intervalo = { inicio: string; fim: string };
type DadosEvento = Intervalo & { titulo: string; local: string };
type DataGoogle = { date?: string; dateTime?: string };
type EventoGoogle = {
  id: string; summary?: string; location?: string; status?: string; etag?: string;
  start: DataGoogle; end: DataGoogle; attendees?: unknown[]; recurringEventId?: string;
  recurrence?: string[]; organizer?: { self?: boolean }; eventType?: string; locked?: boolean;
};
type EventoGraph = {
  id: string; subject?: string; location?: { displayName?: string }; isCancelled?: boolean;
  start: { dateTime: string }; end: { dateTime: string }; isAllDay?: boolean;
  isOrganizer?: boolean; type?: string; attendees?: unknown[]; '@odata.etag'?: string;
};

export class ErroCalendario extends Error {
  constructor(public origem: OrigemExterna, public status: number) {
    super(ORIGENS[origem]);
  }
}

export function configLegada(origem: OrigemExterna) {
  const prefixo = origem === 'google' ? 'ROCHA_GOOGLE_CALENDAR' : 'ROCHA_OUTLOOK_CALENDAR';
  const id = process.env[`${prefixo}_ID`] || (origem === 'google' ? 'primary' : '');
  const client = process.env[`${prefixo}_CLIENT_ID`];
  const secret = process.env[`${prefixo}_CLIENT_SECRET`];
  const refresh = process.env[`${prefixo}_REFRESH_TOKEN`];
  const tenant = process.env.ROCHA_OUTLOOK_CALENDAR_TENANT || 'organizations';
  if (!client || !secret || !refresh) return null;
  return { id, client, secret, refresh, tenant, escrita: process.env[`${prefixo}_WRITE`] === 'true' };
}

export function calendarioConfigurado(origem: OrigemExterna) {
  const c = configLegada(origem);
  return c && { editavel: c.escrita };
}

const tokens = new Map<OrigemExterna, { valor: string; ate: number }>();

async function token(origem: OrigemExterna, c: NonNullable<ReturnType<typeof configLegada>>) {
  const salvo = tokens.get(origem);
  if (salvo && salvo.ate > Date.now()) return salvo.valor;
  const url = origem === 'google' ? 'https://oauth2.googleapis.com/token'
    : `https://login.microsoftonline.com/${encodeURIComponent(c.tenant)}/oauth2/v2.0/token`;
  const resposta = await fetch(url, {
    method: 'POST', body: new URLSearchParams({
      grant_type: 'refresh_token', client_id: c.client, client_secret: c.secret, refresh_token: c.refresh,
    }), cache: 'no-store', signal: AbortSignal.timeout(5000),
  });
  if (!resposta.ok) throw new ErroCalendario(origem, 503);
  const dados = await resposta.json() as { access_token?: string; expires_in?: number };
  if (!dados.access_token) throw new ErroCalendario(origem, 503);
  tokens.set(origem, { valor: dados.access_token, ate: Date.now() + Math.max(0, (dados.expires_in ?? 0) - 60) * 1000 });
  return dados.access_token;
}

export async function acessoLegado(origem: OrigemExterna): Promise<AcessoCalendario | null> {
  const c = configLegada(origem);
  return c && { id: c.id, escrita: c.escrita, acesso: await token(origem, c) };
}

function base(origem: OrigemExterna, id: string) {
  if (origem === 'google') return `${GOOGLE}/calendar/v3/calendars/${encodeURIComponent(id)}`;
  return id ? `${GRAPH}/v1.0/me/calendars/${encodeURIComponent(id)}` : `${GRAPH}/v1.0/me/calendar`;
}

export async function apiCalendario(origem: OrigemExterna, url: URL, acesso: string, init?: RequestInit) {
  if (url.origin !== (origem === 'google' ? GOOGLE : GRAPH)) throw new ErroCalendario(origem, 502);
  const resposta = await fetch(url, {
    ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: {
      Authorization: `Bearer ${acesso}`, 'Content-Type': 'application/json',
      ...(origem === 'outlook' ? { Prefer: 'outlook.timezone="UTC", IdType="ImmutableId"' } : {}),
      ...init?.headers,
    },
  });
  if (resposta.status === 401) tokens.delete(origem);
  if (!resposta.ok) throw new ErroCalendario(origem, resposta.status);
  return resposta.json();
}

function normalizarGoogle(e: EventoGoogle, escrita: boolean): EventoProvedor | null {
  const inicio = e.start?.dateTime ?? e.start?.date;
  const fim = e.end?.dateTime ?? e.end?.date;
  if (e.status === 'cancelled' || !inicio || !fim) return null;
  const diaInteiro = Boolean(e.start.date);
  return {
    id: e.id, origem: 'google', titulo: e.summary || 'Sem título', inicio, fim, local: e.location ?? '', diaInteiro,
    versao: e.etag ?? '',
    editavel: Boolean(escrita && e.etag && e.organizer?.self && !e.locked && !diaInteiro &&
      !e.recurringEventId && !e.recurrence?.length && !e.attendees?.length && (!e.eventType || e.eventType === 'default')),
  };
}

function normalizarGraph(e: EventoGraph, escrita: boolean): EventoProvedor | null {
  if (e.isCancelled || !e.start?.dateTime || !e.end?.dateTime) return null;
  // Graph responde em UTC sem sufixo com o cabeçalho Prefer usado acima.
  const utc = (valor: string) => new Date(/(?:Z|[+-]\d\d:\d\d)$/i.test(valor) ? valor : `${valor}Z`).toISOString();
  const diaInteiro = Boolean(e.isAllDay);
  return {
    id: e.id, origem: 'outlook', titulo: e.subject || 'Sem título',
    inicio: diaInteiro ? e.start.dateTime.slice(0, 10) : utc(e.start.dateTime),
    fim: diaInteiro ? e.end.dateTime.slice(0, 10) : utc(e.end.dateTime), local: e.location?.displayName ?? '', diaInteiro,
    versao: e['@odata.etag'] ?? '',
    editavel: Boolean(escrita && e['@odata.etag'] && e.isOrganizer && !diaInteiro && e.type === 'singleInstance' && !e.attendees?.length),
  };
}

export async function lerCalendario(origem: OrigemExterna, periodo: Intervalo, c: AcessoCalendario) {
  try {
    const { acesso } = c;
    const eventos: EventoProvedor[] = [];
    const raiz = base(origem, c.id);
    if (origem === 'google') {
      const url = new URL(`${raiz}/events`);
      url.search = new URLSearchParams({ timeMin: periodo.inicio, timeMax: periodo.fim, singleEvents: 'true', orderBy: 'startTime', maxResults: '100' }).toString();
      for (let pagina = 0; pagina < 5; pagina++) {
        const r = await apiCalendario(origem, url, acesso) as { items?: EventoGoogle[]; nextPageToken?: string };
        for (const item of r.items ?? []) {
          const evento = normalizarGoogle(item, c.escrita);
          if (evento) eventos.push(evento);
        }
        if (!r.nextPageToken) return { eventos, estado: 'ok', editavel: c.escrita } as const;
        url.searchParams.set('pageToken', r.nextPageToken);
      }
    } else {
      let url = new URL(`${raiz}/calendarView`);
      url.search = new URLSearchParams({ startDateTime: periodo.inicio, endDateTime: periodo.fim, $top: '100' }).toString();
      for (let pagina = 0; pagina < 5; pagina++) {
        const r = await apiCalendario(origem, url, acesso) as { value?: EventoGraph[]; '@odata.nextLink'?: string };
        for (const item of r.value ?? []) {
          const evento = normalizarGraph(item, c.escrita);
          if (evento) eventos.push(evento);
        }
        if (!r['@odata.nextLink']) return { eventos, estado: 'ok', editavel: c.escrita } as const;
        url = new URL(r['@odata.nextLink']);
      }
    }
    return { eventos, estado: 'parcial', editavel: c.escrita } as const;
  } catch {
    return { eventos: [], estado: 'falhou', editavel: false } as const;
  }
}

export async function gravarCalendario(
  origem: OrigemExterna, c: AcessoCalendario, dados: DadosEvento, operacao: string, existente?: { id: string; versao: string },
) {
  if (!c.escrita) throw new ErroCalendario(origem, 403);
  const { acesso } = c;
  const url = new URL(`${base(origem, c.id)}/events${existente ? `/${encodeURIComponent(existente.id)}` : ''}`);
  if (existente) {
    const atual = await apiCalendario(origem, url, acesso);
    const evento = origem === 'google' ? normalizarGoogle(atual, true) : normalizarGraph(atual, true);
    if (!evento?.editavel) throw new ErroCalendario(origem, 403);
    if (evento.versao !== existente.versao) throw new ErroCalendario(origem, 412);
  }
  if (origem === 'google') url.searchParams.set('sendUpdates', 'none');
  const payload = origem === 'google'
    ? { summary: dados.titulo, location: dados.local, start: { dateTime: dados.inicio }, end: { dateTime: dados.fim },
      ...(existente ? {} : { id: operacao.replace(/-/g, '').toLowerCase() }) }
    : { subject: dados.titulo, location: { displayName: dados.local },
      start: { dateTime: dados.inicio.slice(0, -1), timeZone: 'UTC' },
      end: { dateTime: dados.fim.slice(0, -1), timeZone: 'UTC' },
      ...(existente ? {} : { transactionId: operacao }) };
  const resposta = await apiCalendario(origem, url, acesso, {
    method: existente ? 'PATCH' : 'POST', body: JSON.stringify(payload),
    headers: existente ? { 'If-Match': existente.versao } : {},
  });
  const evento = origem === 'google' ? normalizarGoogle(resposta, true) : normalizarGraph(resposta, true);
  if (!evento) throw new ErroCalendario(origem, 502);
  return evento;
}
