import { respostaJson } from '@/lib/portal-guard';
import { FUSO_ROCHA, horarioLocal, validarEvento } from '@/lib/secretaria/agenda';
import { acessarSecretaria, corpoSecretaria, erroSecretaria } from '@/lib/secretaria/servidor';

export async function POST(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const corpo = await corpoSecretaria(request);
  if (corpo instanceof Response) return corpo;
  const pedido = typeof corpo.pedido === 'string' ? corpo.pedido.trim() : '';
  if (pedido.length < 8 || pedido.length > 600) return respostaJson({ erro: 'Descreva o compromisso em até 600 caracteres.' }, 400);

  const chave = process.env.ROCHA_SECRETARIA_OPENAI_KEY;
  const modelo = process.env.ROCHA_SECRETARIA_OPENAI_MODEL;
  if (!chave || !modelo) return respostaJson({ erro: 'O assistente de texto ainda precisa ser configurado.' }, 503);

  let proposta: Record<string, unknown>;
  try {
    const r = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(12000),
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelo, store: false, max_output_tokens: 600,
        instructions: `Extraia um único compromisso do pedido. Agora é ${horarioLocal(new Date())} em ${FUSO_ROCHA}.
Responda com título, local e horários locais AAAA-MM-DDTHH:mm. Use local vazio se não informado.
Se faltar data, início ou fim/duração, pergunte o que falta em pergunta. Se o pedido não for um único compromisso, peça que descreva um compromisso de cada vez. Não execute ações.`,
        input: pedido,
        text: { format: { type: 'json_schema', name: 'compromisso', strict: true, schema: {
          type: 'object', additionalProperties: false,
          required: ['titulo', 'inicio', 'fim', 'local', 'pergunta'],
          properties: Object.fromEntries(['titulo', 'inicio', 'fim', 'local', 'pergunta'].map(campo => [campo, { type: 'string' }])),
        } } },
      }),
    });
    if (!r.ok) return respostaJson({ erro: 'O assistente não conseguiu preparar o compromisso agora.' }, 502);
    const json = await r.json() as { output?: { content?: { type: string; text?: string }[] }[] };
    const texto = json.output?.flatMap(item => item.content ?? []).find(item => item.type === 'output_text')?.text;
    if (!texto) return respostaJson({ erro: 'O assistente não retornou um compromisso.' }, 422);
    proposta = JSON.parse(texto);
  } catch {
    return respostaJson({ erro: 'O assistente não respondeu a tempo. Você pode preencher o compromisso na agenda.' }, 502);
  }
  if (typeof proposta.pergunta === 'string' && proposta.pergunta.trim()) return respostaJson({ pergunta: proposta.pergunta.slice(0, 300) });
  const evento = validarEvento(proposta);
  if (!evento) return respostaJson({ erro: 'Informe título, data, início e fim do compromisso.' }, 422);

  const registro = await acesso.db.from('secretaria_atividade').insert({
    origem: 'assistente', acao: 'preparou_evento', estado: 'concluida', ...acesso.ator,
  });
  return registro.error ? erroSecretaria(registro.error, 'Não foi possível registrar a preparação.')
    : respostaJson({ proposta: { titulo: evento.titulo, local: evento.local, inicio: proposta.inicio, fim: proposta.fim } });
}
