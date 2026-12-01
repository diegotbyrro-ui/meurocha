import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { unidadesParaContrato } from '@/lib/financeiro-repo.mjs';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R92 - Unidades que podem receber contrato (sem contrato ativo e não bloqueadas).
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const emp = new URL(request.url).searchParams.get('emp') ?? '';
  const r: ResultadoRepo = await unidadesParaContrato(supabaseAdmin(), emp);
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ unidades: r.unidades, contratoPorUnidade: r.contratoPorUnidade });
}
