import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { listarEmpreendimentos, salvarEmpreendimento } from '@/lib/espelho-empreendimentos-repo.mjs';
import { perfilDe } from '@/lib/portal-permissoes-server';
import { lerCorpo } from '../../espelho/corpo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R93 - Empreendimentos do espelho: blocos, andares, aptos por andar e numeração.
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const r: ResultadoRepo = await listarEmpreendimentos(supabaseAdmin());
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ empreendimentos: r.empreendimentos });
}

export async function POST(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const corpo = await lerCorpo(request, 60 * 1024);
  if (!corpo) return respostaJson({ erro: 'Os dados enviados são grandes demais.' }, 413);
  const perfil = await perfilDe(s);
  const r: ResultadoRepo = await salvarEmpreendimento(supabaseAdmin(), { id: s.id, nome: s.nome, admin: Boolean(perfil?.admin) }, corpo);
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({
    empreendimento: r.empreendimento, criado: Boolean(r.criado), refeito: Boolean(r.refeito), editado: Boolean(r.editado),
    unidades: r.unidades ?? null, unidadesNovas: r.unidadesNovas ?? 0, tipologiasAtualizadas: r.tipologiasAtualizadas ?? 0,
  }, r.criado ? 201 : 200);
}
