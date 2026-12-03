import { NextResponse } from 'next/server';
import { respostaJson } from '@/lib/portal-guard';
import { origemPortal } from '@/lib/portal-rocha-auth';
import { provedorValido } from '@/lib/secretaria/agenda';
import { configuracaoOAuth, criarEstado, urlOAuth } from '@/lib/secretaria/oauth';
import { criptografiaDisponivel } from '@/lib/secretaria/segredos';
import { acessarSecretaria } from '@/lib/secretaria/servidor';

export async function POST(request: Request, { params }: { params: Promise<{ provedor: string }> }) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const { provedor } = await params;
  if (!provedorValido(provedor)) return respostaJson({ erro: 'Calendário desconhecido.' }, 404);
  try {
    const aplicativo = criptografiaDisponivel() ? await configuracaoOAuth(acesso.db, provedor) : null;
    if (!aplicativo) return NextResponse.redirect(new URL('/portal/secretaria?oauth=indisponivel', origemPortal(request)), 303);
    const retorno = new URL(`/api/portal/secretaria/oauth/${provedor}/retorno`, origemPortal(request)).toString();
    const estado = criarEstado(acesso.sessao.id, provedor);
    const resposta = NextResponse.redirect(urlOAuth(provedor, aplicativo, retorno, estado.state, estado.verifier), 303);
    resposta.cookies.set(`rocha_oauth_${provedor}`, estado.cookie, {
      httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 600,
      path: `/api/portal/secretaria/oauth/${provedor}/retorno`,
    });
    resposta.headers.set('Cache-Control', 'no-store');
    return resposta;
  } catch {
    return NextResponse.redirect(new URL('/portal/secretaria?oauth=indisponivel', origemPortal(request)), 303);
  }
}
