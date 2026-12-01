import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { painelFinanceiro } from '@/lib/financeiro-repo.mjs';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R92 - Painel de recebíveis e lista de contratos (só a equipe Rocha).
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const emp = new URL(request.url).searchParams.get('emp') ?? '';
  const r: ResultadoRepo = await painelFinanceiro(supabaseAdmin(), emp || null);
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ hoje: r.hoje, painel: r.painel, contratos: r.contratos, indicesDesatualizados: r.indicesDesatualizados, encargos: r.encargos });
}
