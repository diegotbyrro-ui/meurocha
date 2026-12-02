import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { aplicarPrecos } from '@/lib/espelho-vendas-repo.mjs';
import { lerCorpo } from '../corpo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R102 - Tabela de preços: grava muitos preços de uma vez (um valor por unidade).
// Corpo: { empreendimento, precos: [{ id, preco }] }. Até 600 por vez. Exige "Mexer no espelho".
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const corpo = await lerCorpo(request, 96 * 1024);
  if (!corpo) return respostaJson({ erro: 'Os dados enviados são grandes demais.' }, 413);
  const r: ResultadoRepo = await aplicarPrecos(
    supabaseAdmin(),
    typeof corpo.empreendimento === 'string' ? corpo.empreendimento : '',
    corpo.precos,
    { id: s.id, nome: s.nome },
  );
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ alteradas: r.alteradas, ignoradas: r.ignoradas });
}
