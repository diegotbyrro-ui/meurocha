import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { salvarAreas } from '@/lib/portal-permissoes-repo.mjs';
import { esquecerPerfil, perfilDe } from '@/lib/portal-permissoes-server';
import { lerCorpo } from '../../../espelho/corpo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R93 - Salva as áreas de uma pessoa ({ areas: { financeiro_ver: true, ... } }).
export const dynamic = 'force-dynamic';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const { id } = await params;
  const corpo = await lerCorpo(request, 4 * 1024);
  if (!corpo) return respostaJson({ erro: 'Os dados enviados são grandes demais.' }, 413);
  const perfil = await perfilDe(s);
  const r: ResultadoRepo = await salvarAreas(supabaseAdmin(), { id: s.id, nome: s.nome, admin: Boolean(perfil?.admin) }, id, corpo.areas);
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  esquecerPerfil(id);
  return respostaJson({ pessoa: r.pessoa });
}
