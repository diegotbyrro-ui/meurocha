import { respostaJson } from '@/lib/portal-guard';
import { ORIGENS, UUID } from '@/lib/secretaria/agenda';
import { CAMPOS_CONEXAO } from '@/lib/secretaria/agendas-servidor';
import { acessoDaConexao, descobrirCalendarios, type ConexaoServidor } from '@/lib/secretaria/oauth';
import { acessarSecretaria, corpoSecretaria, erroSecretaria } from '@/lib/secretaria/servidor';

async function lerConta(acesso: Exclude<Awaited<ReturnType<typeof acessarSecretaria>>, Response>, id: unknown) {
  if (typeof id !== 'string' || !UUID.test(id)) return respostaJson({ erro: 'Escolha uma conexão válida.' }, 400);
  const r = await acesso.db.from('secretaria_conexoes').select(CAMPOS_CONEXAO)
    .eq('id', id).eq('dono_id', acesso.sessao.id).maybeSingle();
  if (r.error) return erroSecretaria(r.error, 'Não foi possível localizar a conexão.');
  if (!r.data) return respostaJson({ erro: 'Conexão não encontrada.' }, 404);
  return r.data as ConexaoServidor;
}

export async function GET(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const conta = await lerConta(acesso, new URL(request.url).searchParams.get('id'));
  if (conta instanceof Response) return conta;
  try {
    const [calendarios, jaImportados] = await Promise.all([
      acessoDaConexao(acesso.db, conta).then(token => descobrirCalendarios(conta.provedor, token)),
      acesso.db.from('secretaria_agendas').select('externo_id').eq('conexao_id', conta.id),
    ]);
    if (jaImportados.error) return erroSecretaria(jaImportados.error, 'Não foi possível consultar as agendas.');
    const ids = new Set(jaImportados.data?.map(a => a.externo_id));
    return respostaJson({ calendarios: calendarios.map(a => ({ ...a, importado: ids.has(a.id) })) });
  } catch {
    return respostaJson({ erro: 'Não foi possível ler os calendários. Tente conectar a conta novamente.' }, 502);
  }
}

export async function POST(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const dados = await corpoSecretaria(request);
  if (dados instanceof Response) return dados;
  const conta = await lerConta(acesso, dados.conexaoId);
  if (conta instanceof Response) return conta;
  const ids = dados.calendarios;
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 ||
      ids.some(id => typeof id !== 'string' || !id || id.length > 1024 || id === '.' || id === '..')) {
    return respostaJson({ erro: 'Selecione até 100 calendários por vez.' }, 400);
  }

  try {
    const candidatos = await descobrirCalendarios(conta.provedor, await acessoDaConexao(acesso.db, conta));
    const desejados = [...new Set<string>(ids)];
    const escolhidos = candidatos.filter(a => desejados.includes(a.id));
    if (escolhidos.length !== desejados.length) return respostaJson({ erro: 'Um dos calendários não está mais disponível nesta conta.' }, 400);
    const r = await acesso.db.from('secretaria_agendas').upsert(escolhidos.map(c => ({
      nome: c.nome.trim().slice(0,100) || ORIGENS[conta.provedor], origem: conta.provedor, dono_id: conta.dono_id,
      conexao_id: conta.id, externo_id: c.id, cor: conta.provedor === 'google' ? 'verde' : 'violeta',
      visibilidade: 'privada', pode_gravar: c.editavel,
    })), { onConflict: 'conexao_id,externo_id', ignoreDuplicates: true });
    return r.error ? erroSecretaria(r.error, 'Não foi possível adicionar os calendários.') : respostaJson({ ok: true });
  } catch {
    return respostaJson({ erro: 'Os calendários externos não responderam agora.' }, 502);
  }
}

export async function DELETE(request: Request) {
  const acesso = await acessarSecretaria(request);
  if (acesso instanceof Response) return acesso;
  const conta = await lerConta(acesso, new URL(request.url).searchParams.get('id'));
  if (conta instanceof Response) return conta;
  const r = await acesso.db.from('secretaria_conexoes').delete().eq('id', conta.id).eq('dono_id', acesso.sessao.id);
  return r.error ? erroSecretaria(r.error, 'Não foi possível desconectar a conta.') : respostaJson({ ok: true });
}
