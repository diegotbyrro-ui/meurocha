import { respostaJson } from '@/lib/portal-guard';
import { UUID, validarEvento } from '@/lib/secretaria/agenda';
import { ErroCalendario, calendarioConfigurado, gravarCalendario } from '@/lib/secretaria/calendarios';
import { acessarSecretaria, corpoSecretaria, erroSecretaria } from '@/lib/secretaria/servidor';

export async function POST(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const { db, ator } = acesso;
  const corpo = await corpoSecretaria(request);
  if (corpo instanceof Response) return corpo;
  const { origem, operacao, id, versao } = corpo;
  const dados = validarEvento(corpo);
  if (!dados || typeof operacao !== 'string' || !UUID.test(operacao) ||
      (origem !== 'rocha' && origem !== 'google' && origem !== 'outlook')) {
    return respostaJson({ erro: 'Confira a agenda, o título e os horários do compromisso.' }, 400);
  }
  let existente: { id: string; versao: string } | undefined;
  if (id !== undefined) {
    if (typeof id !== 'string' || id.length > 2048 || !id || id === '.' || id === '..' ||
        typeof versao !== 'string' || !versao || versao.length > 2048 || /[\u0000-\u001f\u007f]/.test(versao) ||
        (origem === 'rocha' && (!UUID.test(id) || !UUID.test(versao)))) {
      return respostaJson({ erro: 'Compromisso inválido. Atualize a agenda.' }, 400);
    }
    existente = { id, versao };
  }
  const anterior = await db.from('secretaria_atividade').select('estado, ator_id')
    .eq('id', operacao).maybeSingle();
  if (anterior.error) return erroSecretaria(anterior.error, 'Não foi possível conferir a operação.');
  if (anterior.data) {
    const feita = anterior.data.ator_id === ator.ator_id && anterior.data.estado === 'concluida';
    return feita ? respostaJson({ ok: true }) : respostaJson({ erro: 'Essa alteração já foi registrada. Confira a agenda e a atividade antes de refazer.' }, 409);
  }
  if (origem === 'rocha') {
    const r = await db.rpc('secretaria_salvar_evento', {
      p_operacao: operacao, p_id: existente?.id ?? null, p_versao: existente?.versao ?? null,
      p_titulo: dados.titulo, p_local: dados.local, p_inicio: dados.inicio, p_fim: dados.fim,
      p_ator_id: ator.ator_id, p_ator: ator.ator,
    });
    return r.error ? erroSecretaria(r.error, 'Não foi possível salvar o compromisso.') : respostaJson({ ok: true });
  }

  if (!calendarioConfigurado(origem)?.editavel) return respostaJson({ erro: 'Esta agenda está disponível só para consulta.' }, 403);
  const registro = await db.from('secretaria_atividade').insert({
    id: operacao, origem, acao: existente ? 'editou_evento' : 'criou_evento', estado: 'pendente', ...ator,
  });
  if (registro.error) return erroSecretaria(registro.error, 'Não foi possível iniciar a alteração.');

  try {
    await gravarCalendario(origem, dados, operacao, existente);
  } catch (erro) {
    const status = erro instanceof ErroCalendario ? erro.status : 502;
    const confirmado = [400, 401, 403, 404, 412, 422, 429].includes(status);
    await db.from('secretaria_atividade').update({ estado: confirmado ? 'falhou' : 'incerta' }).eq('id', operacao);
    if (status === 412) return respostaJson({ erro: 'O compromisso mudou na agenda externa. Atualize antes de editar.' }, 409);
    if (status === 403) return respostaJson({ erro: 'O calendário não permite editar este compromisso pelo portal.' }, 403);
    return respostaJson({
      erro: confirmado ? 'A agenda externa recusou a alteração.' : 'A agenda externa não confirmou a alteração. Confira o compromisso antes de tentar de novo.',
    }, 502);
  }
  const fim = await db.from('secretaria_atividade').update({ estado: 'concluida' }).eq('id', operacao);
  return fim.error
    ? respostaJson({ erro: 'A agenda externa confirmou a alteração. O histórico ainda precisa ser conferido.' }, 502)
    : respostaJson({ ok: true });
}
