import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { listarAuditoria } from '@/lib/portal-permissoes-repo.mjs';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R93 - Últimas mudanças em permissões, encargos e empreendimentos.
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const r: ResultadoRepo = await listarAuditoria(supabaseAdmin(), 40);
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ auditoria: r.auditoria });
}
