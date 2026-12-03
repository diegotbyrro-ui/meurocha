import {createHmac} from 'node:crypto';
import {validarAnotacao} from '@/lib/portal-anotacoes';
import {respostaJson} from '@/lib/portal-guard';
import {ipDaRequisicao, originAllowed} from '@/lib/portal-rocha-auth';
import {supabaseAdmin, supabaseConfigurado} from '@/lib/portal-supabase';

const LIMITE_CORPO = 12 * 1024;

async function lerNota(request: Request) {
  if (!request.body || Number(request.headers.get('content-length')) > LIMITE_CORPO) return null;
  const leitor = request.body.getReader();
  const decoder = new TextDecoder();
  let texto = '';
  let tamanho = 0;
  try {
    for (;;) {
      const {value, done} = await leitor.read();
      if (done) break;
      tamanho += value.byteLength;
      if (tamanho > LIMITE_CORPO) {
        await leitor.cancel();
        return null;
      }
      texto += decoder.decode(value, {stream: true});
    }
    const corpo: unknown = JSON.parse(texto + decoder.decode());
    return corpo && typeof corpo === 'object' && !Array.isArray(corpo)
      ? validarAnotacao(corpo as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    leitor.releaseLock();
  }
}

export async function POST(request: Request) {
  if (!originAllowed(request)) return respostaJson({erro: 'Origem inválida.'}, 403);
  const tipo = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (tipo !== 'application/json') return respostaJson({erro: 'Formato inválido.'}, 415);
  const nota = await lerNota(request);
  if (!nota) return respostaJson({erro: 'Confira o ponto e o texto da anotação.'}, 400);
  const segredo = process.env.ROCHA_PORTAL_COOKIE_SECRET?.trim();
  const erroEnvio = 'Envio temporariamente indisponível. O rascunho pode ser reenviado.';
  if (!supabaseConfigurado() || !segredo || segredo.length < 32) return respostaJson({erro: erroEnvio}, 503);

  const origem = createHmac('sha256', segredo).update(`anotacoes\0${ipDaRequisicao(request)}`).digest('hex');
  try {
    const {data, error} = await supabaseAdmin().rpc('portal_enviar_anotacao', {p_nota: nota, p_origem: origem});
    if (!error && data === 'limite') return respostaJson({erro: 'Muitos envios nesta hora. Tente novamente mais tarde.'}, 429);
    if (error || data !== 'ok') return respostaJson({erro: erroEnvio}, 503);
    return respostaJson({id: nota.id}, 201);
  } catch {
    return respostaJson({erro: erroEnvio}, 503);
  }
}
