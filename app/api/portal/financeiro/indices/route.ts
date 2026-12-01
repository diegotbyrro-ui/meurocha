import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { listarIndices, salvarIndice } from '@/lib/financeiro-repo.mjs';
import { lerCorpo } from '../../espelho/corpo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R92 - Índices mensais (INCC, IPCA, IGP-M) usados para corrigir as parcelas.
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const r: ResultadoRepo = await listarIndices(supabaseAdmin());
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ indices: r.indices });
}

export async function PUT(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const corpo = await lerCorpo(request, 2 * 1024);
  if (!corpo) return respostaJson({ erro: 'Os dados enviados são grandes demais.' }, 413);
  const r: ResultadoRepo = await salvarIndice(supabaseAdmin(), corpo, { id: s.id, nome: s.nome });
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ indice: r.indice ?? null, removido: Boolean(r.removido) });
}
