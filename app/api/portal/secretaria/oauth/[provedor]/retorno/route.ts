import { NextRequest, NextResponse } from 'next/server';
import { respostaJson } from '@/lib/portal-guard';
import { origemPortal } from '@/lib/portal-rocha-auth';
import { provedorValido } from '@/lib/secretaria/agenda';
import { concluirConexao, configuracaoOAuth, verificarEstado } from '@/lib/secretaria/oauth';
import { acessarSecretaria } from '@/lib/secretaria/servidor';

export async function GET(request: NextRequest, { params }: { params: Promise<{ provedor: string }> }) {
  const { provedor } = await params;
  if (!provedorValido(provedor)) return respostaJson({ erro: 'Calendário desconhecido.' }, 404);
  const origem = origemPortal(request);
  const caminho = `/api/portal/secretaria/oauth/${provedor}/retorno`;
  const nomeCookie = `rocha_oauth_${provedor}`;
  function voltar(query: string) {
    const resposta = NextResponse.redirect(new URL(`/portal/secretaria?${query}`, origem), 303);
    resposta.cookies.set(nomeCookie, '', { maxAge: 0, path: caminho });
    resposta.headers.set('Cache-Control', 'no-store');
    resposta.headers.set('Referrer-Policy', 'no-referrer');
    return resposta;
  }

  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return voltar('oauth=sessao');
  const q = request.nextUrl.searchParams;
  const code = q.get('code');
  const state = q.get('state');
  const cookie = request.cookies.get(nomeCookie)?.value;
  const verifier = cookie && state && verificarEstado(acesso.sessao.id, provedor, cookie, state);
  if (!code || !verifier) return voltar(q.has('error') && verifier ? 'oauth=cancelado' : 'oauth=sessao');
  try {
    const aplicativo = await configuracaoOAuth(acesso.db, provedor);
    if (!aplicativo) return voltar('oauth=indisponivel');
    const conexao = await concluirConexao(acesso.db, acesso.sessao.id, provedor, aplicativo, code, verifier,
      new URL(caminho, origem).toString());
    return voltar(new URLSearchParams({ conexao }).toString());
  } catch {
    return voltar('oauth=falhou');
  }
}
