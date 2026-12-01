import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { desfazerPagamento, registrarPagamento } from '@/lib/financeiro-repo.mjs';
import { lerCorpo } from '../../../espelho/corpo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R92 - Baixa de parcela ({ acao: 'pagar', pago_em, valor_pago, forma }) ou estorno ({ acao: 'estornar' }).
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const { id } = await params;
  const corpo = await lerCorpo(request, 4 * 1024);
  if (!corpo) return respostaJson({ erro: 'Os dados enviados são grandes demais.' }, 413);
  const pessoa = { id: s.id, nome: s.nome };
  const r: ResultadoRepo = corpo.acao === 'estornar'
    ? await desfazerPagamento(supabaseAdmin(), id, pessoa)
    : await registrarPagamento(supabaseAdmin(), id, corpo, pessoa);
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ parcela: r.parcela, statusContrato: r.statusContrato });
}
