import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { carregarEspelho } from '@/lib/espelho-vendas-repo.mjs';

// Os repositórios (.mjs) devolvem { ok, erro, status } ou { ok, ...dados }.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R90 - Espelho de vendas do portal. Equipe recebe tudo; corretor recebe a versão sem nomes e anotações.
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const s = await protegerApi(request, 'qualquer'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const emp = new URL(request.url).searchParams.get('emp') ?? '';
  const r: ResultadoRepo = await carregarEspelho(supabaseAdmin(), emp, { perfil: s.t === 'equipe' ? 'equipe' : 'corretor' });
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ config: r.config, unidades: r.unidades, resumo: r.resumo });
}
