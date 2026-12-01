import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { listarPermissoes } from '@/lib/portal-permissoes-repo.mjs';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R93 - Contas e permissões: quem vê e quem mexe em cada área. Só diretoria e desenvolvedor
// (o porteiro em lib/portal-guard.ts barra os outros pelo caminho /api/portal/configuracoes).
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const r: ResultadoRepo = await listarPermissoes(supabaseAdmin());
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ pessoas: r.pessoas, areas: r.areas, semAdministrador: r.semAdministrador });
}
