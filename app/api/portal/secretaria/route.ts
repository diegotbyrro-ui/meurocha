import { respostaJson } from '@/lib/portal-guard';
import { perfilDe } from '@/lib/portal-permissoes-server';
import { pode } from '@/lib/portal-permissoes.mjs';
import { intervalo, type Evento } from '@/lib/secretaria/agenda';
import { EXTERNAS, lerCalendario } from '@/lib/secretaria/calendarios';
import { acessarSecretaria, atividadeRecente, erroSecretaria } from '@/lib/secretaria/servidor';

export async function GET(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const { db, sessao } = acesso;
  const params = new URL(request.url).searchParams;
  const periodo = intervalo(params.get('de') ?? '', params.get('ate') ?? '');
  if (!periodo) return respostaJson({ erro: 'Informe um período de até 31 dias.' }, 400);

  const [agenda, atividade, perfil] = await Promise.all([
    db.rpc('secretaria_listar_eventos', { p_inicio: periodo.inicio, p_fim: periodo.fim }),
    atividadeRecente(db),
    perfilDe(sessao),
  ]);
  if (agenda.error || atividade.error) return erroSecretaria(agenda.error ?? atividade.error, 'Não foi possível carregar a Secretaria.');

  const externos = await Promise.all(EXTERNAS.map((origem) => lerCalendario(origem, periodo)));
  const locais: Omit<Evento, 'diaInteiro' | 'origem' | 'editavel'>[] = agenda.data ?? [];
  const eventos: Evento[] = locais.slice(0, 500).map(e => ({ ...e, origem: 'rocha', diaInteiro: false, editavel: true }));
  for (const externo of externos) eventos.push(...externo.eventos);
  const instante = (valor: string) => Date.parse(valor.length === 10 ? `${valor}T00:00:00-03:00` : valor);

  return respostaJson({
    eventos: eventos.sort((a, b) => instante(a.inicio) - instante(b.inicio) || a.titulo.localeCompare(b.titulo)),
    atividades: atividade.data ?? [],
    origens: {
      rocha: { estado: locais.length > 500 ? 'parcial' : 'ok', editavel: true },
      ...Object.fromEntries(EXTERNAS.map((origem, i) => [origem, { estado: externos[i].estado, editavel: externos[i].editavel }])),
    },
    permissoes: { marketing: pode(perfil, 'secretaria_marketing'), financeiro: pode(perfil, 'financeiro_ver') },
    whatsapp: Boolean(process.env.ROCHA_META_APP_SECRET && process.env.ROCHA_META_VERIFY_TOKEN && process.env.ROCHA_META_PHONE_NUMBER_ID),
    assistente: Boolean(process.env.ROCHA_SECRETARIA_OPENAI_KEY && process.env.ROCHA_SECRETARIA_OPENAI_MODEL),
  });
}
