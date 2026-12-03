import { respostaJson } from '@/lib/portal-guard';
import { origemPortal } from '@/lib/portal-rocha-auth';
import { EXTERNAS, provedorValido } from '@/lib/secretaria/agenda';
import { configuracaoOAuth, salvarAplicativo, tenantValido } from '@/lib/secretaria/oauth';
import { criptografiaDisponivel } from '@/lib/secretaria/segredos';
import { acessarSecretaria, corpoSecretaria, erroSecretaria } from '@/lib/secretaria/servidor';

export async function GET(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  if (acesso.setor !== 'desenvolvedor') return respostaJson({ erro: 'Configuração exclusiva de desenvolvedores.' }, 403);
  try {
    const aplicativos = await Promise.all(EXTERNAS.map(async provedor => ({
      provedor, configurado: Boolean(criptografiaDisponivel() && await configuracaoOAuth(acesso.db, provedor)),
      callback: new URL(`/api/portal/secretaria/oauth/${provedor}/retorno`, origemPortal(request)).toString(),
    })));
    return respostaJson({ aplicativos, criptografia: criptografiaDisponivel() });
  } catch {
    return respostaJson({ erro: 'Não foi possível ler as integrações. Confira a migração e a chave do servidor.' }, 503);
  }
}

export async function POST(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  if (acesso.setor !== 'desenvolvedor') return respostaJson({ erro: 'Configuração exclusiva de desenvolvedores.' }, 403);
  if (!criptografiaDisponivel()) return respostaJson({ erro: 'A chave de criptografia do servidor ainda precisa ser configurada.' }, 503);
  const dados = await corpoSecretaria(request);
  if (dados instanceof Response) return dados;
  const { provedor } = dados;
  const id = typeof dados.clienteId === 'string' ? dados.clienteId.trim() : '';
  const chave = typeof dados.segredo === 'string' ? dados.segredo.trim() : '';
  const tenant = provedor === 'outlook' && typeof dados.tenant === 'string' ? dados.tenant.trim() : '';
  if (!provedorValido(provedor) || !/^[\x21-\x7e]{4,250}$/.test(id) || !/^[\x21-\x7e]{6,2000}$/.test(chave) || (tenant && !tenantValido(tenant))) {
    return respostaJson({ erro: 'Confira o provedor, o ID do aplicativo e o segredo.' }, 400);
  }
  const r = await salvarAplicativo(acesso.db, provedor, id, chave, tenant || undefined);
  return r.error ? erroSecretaria(r.error, 'Não foi possível guardar a configuração.') : respostaJson({ ok: true });
}
