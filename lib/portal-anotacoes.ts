export const ANOTACAO_ID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
export const COLUNAS_ANOTACAO = 'id, numero, pagina, contexto, titulo, ancora, x, y, pagina_x, pagina_y, vista, texto, criado_em';

export type Anotacao = {
  id: string;
  numero: number;
  pagina: string;
  contexto: string;
  titulo: string;
  ancora: string;
  x: number;
  y: number;
  pagina_x: number;
  pagina_y: number;
  vista: VistaAnotacao | null;
  texto: string;
  criado_em: string;
};

const segmento = '(?:#[A-Za-z][A-Za-z0-9_-]{0,79}|[a-z][a-z0-9-]{0,39}:nth-of-type\\([1-9][0-9]{0,3}\\))';
const seletorValido = new RegExp(`^${segmento}( > ${segmento}){0,20}$`);
const rotaValida = /^\/(?:[\w-]+\/)*[\w-]*$/;
const contextoValido = /^[\w:./-]*$/;

export function urlDaAnotacao(pagina: string, id: string): string {
  return rotaValida.test(pagina) && ANOTACAO_ID.test(id) ? `${pagina}#rocha-anotacao-${id}` : '/';
}

type VistaAnotacao = {
  latitude: number;
  longitude: number;
  altitude: number;
  distancia: number;
  giro: number;
  inclinacao: number;
  periodo: string;
};

function validarVista(valor: unknown): VistaAnotacao | null {
  if (!valor || typeof valor !== 'object') return null;
  const {latitude, longitude, altitude, distancia, giro, inclinacao, periodo} = valor as Record<string, unknown>;
  const faixa = (n: unknown, min: number, max: number): n is number =>
    typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
  if (!faixa(latitude, -9.8, -9.3) || !faixa(longitude, -36, -35.4) ||
      !faixa(altitude, -100, 1000) || !faixa(distancia, 84, 220) ||
      !faixa(giro, 0, 360) || !faixa(inclinacao, 30, 77) ||
      typeof periodo !== 'string' || !['manha', 'tarde', 'entardecer', 'noite'].includes(periodo)) return null;
  return {latitude, longitude, altitude, distancia, giro, inclinacao, periodo};
}

const coordenada = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;

export function validarAnotacao(dados: Record<string, unknown>): Omit<Anotacao, 'criado_em'> | null {
  const {id, numero, pagina, contexto, titulo, ancora, x, y, pagina_x, pagina_y, texto} = dados;
  if (
    typeof id !== 'string' || !ANOTACAO_ID.test(id)
    || typeof numero !== 'number' || !Number.isInteger(numero) || numero < 1 || numero > 999999
    || typeof pagina !== 'string' || pagina.length > 420 || !rotaValida.test(pagina)
    || typeof contexto !== 'string' || contexto.length > 240 || !contextoValido.test(contexto)
    || typeof titulo !== 'string' || !titulo.trim() || titulo.length > 140
    || typeof ancora !== 'string' || ancora.length > 700 || (ancora !== '' && !seletorValido.test(ancora))
    || !coordenada(x) || !coordenada(y) || !coordenada(pagina_x) || !coordenada(pagina_y)
    || typeof texto !== 'string' || !texto.trim() || texto.length > 1200
  ) return null;
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(texto + titulo)) return null;
  const vista = contexto === 'plantas:entorno' ? validarVista(dados.vista) : null;
  return {id, numero, pagina, contexto, titulo: titulo.trim(), ancora, x, y, pagina_x, pagina_y, vista, texto: texto.trim()};
}
