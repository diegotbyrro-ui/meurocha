import { protegerApi, respostaJson } from '@/lib/portal-guard';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { carregarContrato, distratarContrato, editarContrato } from '@/lib/financeiro-repo.mjs';
import { csvParcelas } from '@/lib/financeiro.mjs';
import { lerCorpo } from '../../../espelho/corpo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R92 - Um contrato: ver (JSON ou planilha CSV com ?formato=csv), corrigir cadastro, distratar.
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const { id } = await params;
  const r: ResultadoRepo = await carregarContrato(supabaseAdmin(), id);
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  if (new URL(request.url).searchParams.get('formato') === 'csv') {
    const csv = csvParcelas(r.contrato, r.parcelas, r.indices, r.hoje, r.encargos);
    return new Response(csv, { headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="parcelas-${String(r.contrato.numero).replace(/[^A-Za-z0-9-]/g, '')}.csv"`,
      'Cache-Control': 'no-store',
    } });
  }
  return respostaJson({ hoje: r.hoje, contrato: r.contrato, unidade: r.unidade, parcelas: r.parcelas, resumo: r.resumo, historico: r.historico, encargos: r.encargos });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await protegerApi(request, 'equipe'); if (s instanceof Response) return s;
  if (!supabaseConfigurado()) return respostaJson({ erro: 'O banco de dados do portal ainda não está conectado.' }, 503);
  const { id } = await params;
  const corpo = await lerCorpo(request, 8 * 1024);
  if (!corpo) return respostaJson({ erro: 'Os dados enviados são grandes demais.' }, 413);
  const pessoa = { id: s.id, nome: s.nome };
  const r: ResultadoRepo = corpo.acao === 'distratar'
    ? await distratarContrato(supabaseAdmin(), id, { motivo: corpo.motivo }, pessoa)
    : await editarContrato(supabaseAdmin(), id, corpo, pessoa);
  if (!r.ok) return respostaJson({ erro: r.erro }, r.status);
  return respostaJson({ contrato: r.contrato, aviso: r.aviso ?? '' });
}
