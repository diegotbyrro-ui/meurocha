import { respostaJson } from '@/lib/portal-guard';
import { perfilDe } from '@/lib/portal-permissoes-server';
import { pode } from '@/lib/portal-permissoes.mjs';
import { EXTERNAS, intervalo, type Evento } from '@/lib/secretaria/agenda';
import { lerCalendario } from '@/lib/secretaria/calendarios';
import { acessarSecretaria, erroSecretaria } from '@/lib/secretaria/servidor';
import { acessoDaAgenda, agendaParaCliente, agendasVisiveis, agendaVisivel, type LinhaAgenda } from '@/lib/secretaria/agendas-servidor';
import { configuracaoOAuth } from '@/lib/secretaria/oauth';
import { criptografiaDisponivel } from '@/lib/secretaria/segredos';

export async function GET(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const { db, sessao, setor } = acesso;
  const params = new URL(request.url).searchParams;
  const periodo = intervalo(params.get('de') ?? '', params.get('ate') ?? '');
  if (!periodo) return respostaJson({ erro: 'Informe um período de até 42 dias.' }, 400);

  const [agendas, agenda, perfil, configurados, conexoes] = await Promise.all([
    agendasVisiveis(db, sessao.id),
    db.rpc('secretaria_listar_agendados', { p_pessoa: sessao.id, p_inicio: periodo.inicio, p_fim: periodo.fim }),
    perfilDe(sessao),
    Promise.all(EXTERNAS.map(async o => criptografiaDisponivel() && Boolean(await configuracaoOAuth(db, o).catch(() => null)))),
    db.from('secretaria_conexoes').select('id,provedor,conta_nome').eq('dono_id', sessao.id).order('conta_nome'),
  ]);
  if (agendas.error || agenda.error || conexoes.error) {
    return erroSecretaria(agendas.error ?? agenda.error ?? conexoes.error, 'Não foi possível carregar a Secretaria.');
  }
  const linhas = (agendas.data as LinhaAgenda[]).filter(agendaVisivel);
  const minhasAgendas = linhas.map(a => agendaParaCliente(a, sessao.id, setor));
  const locais = agenda.data as { id: string; agenda_id: string; titulo: string; local: string; inicio: string; fim: string; versao: string }[];
  const agendasPorId = new Map(minhasAgendas.map(a => [a.id,a]));
  const eventos: Evento[] = locais.slice(0, 500).map(({ agenda_id, ...e }) => ({
    ...e, agendaId: agenda_id, origem: 'rocha', diaInteiro: false, editavel: agendasPorId.get(agenda_id)?.editavel ?? false,
  }));

  const externas = linhas.filter(a => a.origem !== 'rocha');
  // Agrupa chamadas externas para não enviar todas ao mesmo tempo em contas com muitas agendas.
  for (let de = 0; de < externas.length; de += 5) {
    await Promise.all(externas.slice(de, de + 5).map(async a => {
      const dados = agendasPorId.get(a.id)!;
      try {
        if (a.origem === 'rocha') return;
        const config = await acessoDaAgenda(db, a, sessao.id);
        if (!config) throw new Error('Agenda externa indisponível.');
        const r = await lerCalendario(a.origem, periodo, config);
        dados.estado = r.estado;
        dados.editavel = r.editavel;
        for (const evento of r.eventos) eventos.push({ ...evento, agendaId: a.id });
      } catch {
        dados.estado = 'falhou';
        dados.editavel = false;
      }
    }));
  }

  const instante = (valor: string) => Date.parse(valor.length === 10 ? `${valor}T00:00:00-03:00` : valor);
  return respostaJson({
    eventos: eventos.sort((a, b) => instante(a.inicio) - instante(b.inicio) || a.titulo.localeCompare(b.titulo)),
    agendas: minhasAgendas, conexoes: conexoes.data,
    locaisParciais: locais.length > 500,
    oauth: { google: configurados[0], outlook: configurados[1] },
    permissoes: { marketing: pode(perfil, 'secretaria_marketing'), financeiro: pode(perfil, 'financeiro_ver'),
      diretoria: setor === 'diretoria', desenvolvedor: setor === 'desenvolvedor' },
    whatsapp: Boolean(process.env.ROCHA_META_APP_SECRET && process.env.ROCHA_META_VERIFY_TOKEN && process.env.ROCHA_META_PHONE_NUMBER_ID),
    assistente: Boolean(process.env.ROCHA_SECRETARIA_OPENAI_KEY && process.env.ROCHA_SECRETARIA_OPENAI_MODEL),
  });
}
