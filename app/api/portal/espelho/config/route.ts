import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { salvarConfig } from '@/lib/espelho-vendas-repo.mjs';
import { perfilDe } from '@/lib/portal-permissoes-server';
import { lerCorpo } from '../corpo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R90 - Regras do espelho: mostrar preços no site e prazo padrão da reserva.
// R100 - "Site e vendas": publicar no site, vendas abertas e preços no site só a diretoria (admin) muda.
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const corpo = await lerCorpo(request, 4 * 1024);
  if (!corpo) return respostaJson({ erro: 'Os dados enviados são grandes demais.' }, 413);
  const emp = new URL(request.url).searchParams.get('emp') ?? '';
  const perfil = await perfilDe(s);
  const r: ResultadoRepo = await salvarConfig(supabaseAdmin(), emp, {
    exibir_precos_site: corpo.exibir_precos_site, reserva_horas_padrao: corpo.reserva_horas_padrao,
    publicado_site: corpo.publicado_site, vendas_abertas_site: corpo.vendas_abertas_site,
  }, { id: s.id, nome: s.nome }, { podeSite: Boolean(perfil?.admin) });
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ config: r.config });
}
