export const FUSO_ROCHA = 'America/Fortaleza';
export const ORIGENS = { rocha: 'Agenda Rocha', google: 'Google Calendar', outlook: 'Outlook / Microsoft 365' } as const;
export type Origem = keyof typeof ORIGENS;
export type OrigemExterna = Exclude<Origem, 'rocha'>;
export const EXTERNAS = ['google', 'outlook'] as const;
export const AGENDA_ROCHA = '00000000-0000-4000-8000-000000000001';
export const CORES_AGENDA = { azul: 'Azul', verde: 'Verde', violeta: 'Roxo', rosa: 'Rosa', laranja: 'Laranja', cinza: 'Cinza' } as const;
export type CorAgenda = keyof typeof CORES_AGENDA;
export type Agenda = {
  id: string; nome: string; origem: Origem; cor: CorAgenda; visibilidade: 'privada' | 'equipe';
  editavel: boolean; gerenciavel: boolean; estado: 'ok' | 'falhou' | 'parcial';
};
export type Conexao = { id: string; provedor: OrigemExterna; conta_nome: string };
export type CalendarioExterno = { id: string; nome: string; editavel: boolean; importado: boolean };
export type Visao = 'dia' | 'semana' | 'mes';
export const nomeVisao: Record<Visao, string> = { dia: 'Dia', semana: 'Semana', mes: 'Mês' };

export function provedorValido(valor: unknown): valor is OrigemExterna {
  return valor === 'google' || valor === 'outlook';
}
export type Evento = {
  id: string;
  agendaId: string;
  origem: Origem;
  titulo: string;
  inicio: string;
  fim: string;
  local: string;
  diaInteiro: boolean;
  editavel: boolean;
  versao: string;
};
export type Atividade = {
  id: string;
  acao: string;
  origem: string;
  estado: 'pendente' | 'concluida' | 'falhou' | 'incerta';
  ator: string | null;
  criado_em: string;
};
export type Lembrete = { evento_id: string; minutos_antes: number; modelo: string };
export type Campanha = { id: string; nome: string; publico: string; modelo: string; criado_em: string };

const formatoData = new Intl.DateTimeFormat('sv-SE', {
  timeZone: FUSO_ROCHA, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function horarioLocal(valor: string | Date) {
  return formatoData.format(new Date(valor)).replace(' ', 'T');
}

export function instanteLocal(valor: unknown) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return null;
  const data = new Date(`${valor}:00-03:00`);
  if (!Number.isFinite(+data) || horarioLocal(data) !== valor) return null;
  return data.toISOString();
}

export function somarDias(dia: string, dias: number) {
  const data = new Date(`${dia}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

export function intervalo(de: string, ate: string) {
  const inicio = instanteLocal(`${de}T00:00`);
  const fim = instanteLocal(`${ate}T00:00`);
  return inicio && fim && fim > inicio && Date.parse(fim) - Date.parse(inicio) <= 42 * 86400000
    ? { inicio, fim }
    : null;
}

export function validarEvento(dados: Record<string, unknown>) {
  const titulo = typeof dados.titulo === 'string' ? dados.titulo.trim() : '';
  const local = typeof dados.local === 'string' ? dados.local.trim() : '';
  const inicio = instanteLocal(dados.inicio);
  const fim = instanteLocal(dados.fim);
  if (titulo.length < 2 || titulo.length > 160 || local.length > 200) return null;
  if (!inicio || !fim || fim <= inicio) return null;
  return { titulo, local, inicio, fim };
}

export const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function janelaCalendario(dia: string, visao: Visao) {
  if (visao === 'dia') return { de: dia, ate: somarDias(dia, 1) };
  const ancora = new Date(`${dia}T12:00:00Z`);
  const diaDaSemana = (data: Date) => (data.getUTCDay() + 6) % 7; // Segunda a domingo.
  if (visao === 'semana') {
    const de = somarDias(dia, -diaDaSemana(ancora));
    return { de, ate: somarDias(de, 7) };
  }
  ancora.setUTCDate(1);
  const primeiro = ancora.toISOString().slice(0, 10);
  const de = somarDias(primeiro, -diaDaSemana(ancora));
  ancora.setUTCMonth(ancora.getUTCMonth() + 1);
  const proximo = ancora.toISOString().slice(0, 10);
  return { de, ate: somarDias(proximo, (7 - diaDaSemana(ancora)) % 7) };
}

export function navegarCalendario(dia: string, visao: Visao, direcao: -1 | 1) {
  if (visao !== 'mes') return somarDias(dia, direcao * (visao === 'dia' ? 1 : 7));
  const data = new Date(`${dia.slice(0, 7)}-01T12:00:00Z`);
  data.setUTCMonth(data.getUTCMonth() + direcao);
  return data.toISOString().slice(0, 10);
}
