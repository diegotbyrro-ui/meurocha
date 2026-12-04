import { NextResponse } from 'next/server';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { espelhoApresentacao } from '@/lib/espelho-vendas-repo.mjs';
import { lerSessao } from '@/lib/portal-rocha-auth';
import { pessoaAtiva } from '@/lib/portal-corretor-status';
import { perfilDe } from '@/lib/portal-permissoes-server';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultadoRepo = { ok: boolean; erro?: string; status?: number; [campo: string]: any };

// R104 - Dados do prédio 3D da apresentação (seção Plantas).
// Sem publicação da diretoria: só a estrutura (torres, andares, plantas), nunca situação nem preço.
// Exceção: quem está logado no portal como equipe com acesso ao espelho vê a situação como "prévia",
// para conferir antes de a diretoria publicar. Sempre sem cache (a resposta depende de quem pede).
export const dynamic = 'force-dynamic';

const semCache = { 'Cache-Control': 'private, no-store' };

async function podeVerPrevia(request: Request): Promise<boolean> {
  const sessao = lerSessao(request.headers.get('cookie'));
  if (!sessao || sessao.t !== 'equipe') return false;
  if (!(await pessoaAtiva('equipe', sessao.id))) return false;
  const perfil = await perfilDe(sessao);
  return Boolean(perfil && (perfil.admin || perfil.areas?.espelho_ver));
}

export async function GET(request: Request, { params }: { params: Promise<{ emp: string }> }) {
  if (!supabaseConfigurado()) return NextResponse.json({ erro: 'Indisponível no momento.' }, { status: 503, headers: semCache });
  const { emp } = await params;
  const r: ResultadoRepo = await espelhoApresentacao(supabaseAdmin(), emp, {
    previa: await podeVerPrevia(request),
    visaoComercial: new URL(request.url).searchParams.get('visao') === 'comercial',
  });
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: r.status ?? 500, headers: semCache });
  return NextResponse.json({ modo: r.modo, config: r.config, unidades: r.unidades }, { headers: semCache });
}
