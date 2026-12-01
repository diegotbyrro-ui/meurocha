import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { aplicarAcao } from '@/lib/espelho-vendas-repo.mjs';
import { lerCorpo } from '../corpo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R90 - Ações da equipe no espelho: preço, reajuste, desconto, condição, reserva, venda, bloqueio.
// Corpo: { empreendimento, alvo: { ids } | { bloco, andar? }, acao, dados }. Até 600 unidades por vez.
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const corpo = await lerCorpo(request);
  if (!corpo) return respostaJson({ erro: 'Os dados enviados são grandes demais.' }, 413);
  const dados = corpo.dados && typeof corpo.dados === 'object' && !Array.isArray(corpo.dados) ? corpo.dados as Record<string, unknown> : {};
  const r: ResultadoRepo = await aplicarAcao(
    supabaseAdmin(),
    typeof corpo.empreendimento === 'string' ? corpo.empreendimento : '',
    { alvo: corpo.alvo, acao: typeof corpo.acao === 'string' ? corpo.acao : '', dados },
    { id: s.id, nome: s.nome },
  );
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ alteradas: r.alteradas, ignoradas: r.ignoradas });
}
