import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { historicoUnidade } from '@/lib/espelho-vendas-repo.mjs';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R90 - Últimas mudanças de uma unidade (só a equipe).
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const { id } = await params;
  const r: ResultadoRepo = await historicoUnidade(supabaseAdmin(), id);
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ historico: r.historico });
}
