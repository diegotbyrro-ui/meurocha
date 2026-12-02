import { NextResponse } from 'next/server';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { situacaoSite } from '@/lib/espelho-vendas-repo.mjs';

// R100 - Resposta leve para o site saber se mostra o botão "Disponibilidade".
// Só diz se está publicado; nenhum dado de unidade sai por aqui.
export const dynamic = 'force-dynamic';

const cabecalhos = { 'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=30' };

export async function GET(_request: Request, { params }: { params: Promise<{ emp: string }> }) {
  if (!supabaseConfigurado()) return NextResponse.json({ publicado: false }, { headers: cabecalhos });
  const { emp } = await params;
  const r: { ok: boolean; publicado?: boolean } = await situacaoSite(supabaseAdmin(), emp);
  return NextResponse.json({ publicado: Boolean(r.ok && r.publicado) }, { headers: cabecalhos });
}
