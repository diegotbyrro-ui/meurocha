import { NextResponse } from 'next/server';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { espelhoPublico } from '@/lib/espelho-vendas-repo.mjs';
import { DISPONIBILIDADE_PUBLICA } from '@/lib/espelho-publico.mjs';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R90 - Espelho para o site (sem login). Só sai situação, tipologia, área e, se a equipe
// permitir, o preço das disponíveis. Nunca nomes de clientes, corretores ou anotações.
// Cache curto: uma mudança no portal aparece no site em segundos sem sobrecarregar o banco.
export const dynamic = 'force-dynamic';

const cabecalhos = { 'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=30' };

export async function GET(_request: Request, { params }: { params: Promise<{ emp: string }> }) {
  // R99: fechada ao público por enquanto (nenhum dado do espelho sai sem login).
  if (!DISPONIBILIDADE_PUBLICA) return NextResponse.json({ erro: 'Não encontrado.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  if (!supabaseConfigurado()) return NextResponse.json({ erro: 'Disponibilidade indisponível no momento.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const { emp } = await params;
  const r: ResultadoRepo = await espelhoPublico(supabaseAdmin(), emp);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: r.status ?? 500, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json({ config: r.config, unidades: r.unidades, resumo: r.resumo }, { headers: cabecalhos });
}
