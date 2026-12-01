import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { lerEncargos, salvarEncargos } from '@/lib/financeiro-repo.mjs';
import { perfilDe } from '@/lib/portal-permissoes-server';
import { lerCorpo } from '../../espelho/corpo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R93 - Multa, juros ao mês e carência de atraso, cadastrados pela diretoria.
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const r: ResultadoRepo = await lerEncargos(supabaseAdmin());
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ encargos: r.encargos });
}

export async function PUT(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const corpo = await lerCorpo(request, 2 * 1024);
  if (!corpo) return respostaJson({ erro: 'Os dados enviados são grandes demais.' }, 413);
  const perfil = await perfilDe(s);
  const r: ResultadoRepo = await salvarEncargos(supabaseAdmin(), { id: s.id, nome: s.nome, admin: Boolean(perfil?.admin) }, corpo);
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ encargos: r.encargos });
}
