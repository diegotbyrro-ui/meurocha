import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { criarContrato } from '@/lib/financeiro-repo.mjs';
import { lerCorpo } from '../../espelho/corpo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R92 - Novo contrato com plano de pagamento. Marca a unidade como vendida no espelho.
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const corpo = await lerCorpo(request, 60 * 1024);
  if (!corpo) return respostaJson({ erro: 'Os dados enviados são grandes demais.' }, 413);
  const emp = typeof corpo.empreendimento === 'string' ? corpo.empreendimento : '';
  const r: ResultadoRepo = await criarContrato(supabaseAdmin(), emp, corpo, { id: s.id, nome: s.nome });
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ contrato: r.contrato, parcelas: r.parcelas, aviso: r.aviso }, 201);
}
