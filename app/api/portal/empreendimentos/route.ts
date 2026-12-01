import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { nomesEmpreendimentos } from '@/lib/espelho-empreendimentos-repo.mjs';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R93 - Lista simples (id e nome) para escolher o empreendimento no espelho e no financeiro.
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const s = await protegerApi(request, 'qualquer'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const r: ResultadoRepo = await nomesEmpreendimentos(supabaseAdmin());
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ empreendimentos: r.empreendimentos });
}
