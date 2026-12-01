// R93 - Permissões: leitura e gravação no banco (tabela portal_permissoes + portal_equipe).
// Nunca lançam: retornam { ok: true, ... } ou { ok: false, erro, status }.
import { AREAS, IDS_AREAS, areasEfetivas, ehAdmin, limparAjustes, padraoDoSetor } from './portal-permissoes.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MENSAGEM_ERRO = 'Não foi possível concluir agora. Tente de novo em instantes.';
const falha = (erro, status = 400) => ({ ok: false, erro, status });

/**
 * Se ninguém ativo é da diretoria ou desenvolvedor, todos da equipe valem como administradores
 * (assim o portal nunca fica trancado sem ninguém que possa mudar as permissões).
 */
async function existeAdminAtivo(db) {
  const { data, error } = await db.from('portal_equipe').select('id, setor').eq('ativo', true).in('setor', ['diretoria', 'desenvolvedor']);
  if (error) return null;
  return (data || []).length > 0;
}

/** Perfil de acesso de uma pessoa da equipe: setor, áreas valendo e se é administradora. */
export async function perfilDaPessoa(db, pessoaId) {
  try {
    if (typeof pessoaId !== 'string' || !UUID.test(pessoaId)) return falha('Pessoa não encontrada.', 404);
    const { data: p, error } = await db.from('portal_equipe').select('id, nome, setor, ativo').eq('id', pessoaId).maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);
    if (!p) return falha('Pessoa não encontrada.', 404);
    const { data: linha, error: e2 } = await db.from('portal_permissoes').select('ajustes').eq('pessoa_id', pessoaId).maybeSingle();
    if (e2) return falha(MENSAGEM_ERRO, 500);
    const temAdmin = await existeAdminAtivo(db);
    if (temAdmin === null) return falha(MENSAGEM_ERRO, 500);
    const ajustes = limparAjustes(linha?.ajustes);
    const admin = ehAdmin(p.setor) || !temAdmin;
    return { ok: true, perfil: { id: p.id, setor: p.setor, ativo: p.ativo, admin, ajustes, areas: admin ? padraoDoSetor('diretoria') : areasEfetivas(p.setor, ajustes) } };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Todas as pessoas com as áreas de cada uma (tela Contas e permissões). */
export async function listarPermissoes(db) {
  try {
    const { data: pessoas, error } = await db.from('portal_equipe').select('id, nome, email, setor, ativo').order('nome', { ascending: true });
    if (error) return falha(MENSAGEM_ERRO, 500);
    const { data: linhas, error: e2 } = await db.from('portal_permissoes').select('pessoa_id, ajustes, atualizado_em');
    if (e2) return falha(MENSAGEM_ERRO, 500);
    const porPessoa = new Map((linhas || []).map((l) => [l.pessoa_id, l]));
    const temAdmin = (pessoas || []).some((p) => p.ativo && ehAdmin(p.setor));
    return {
      ok: true,
      semAdministrador: !temAdmin,
      areas: AREAS.map(({ id, grupo, nome, descricao }) => ({ id, grupo, nome, descricao })),
      pessoas: (pessoas || []).map((p) => {
        const ajustes = limparAjustes(porPessoa.get(p.id)?.ajustes);
        return { ...p, admin: ehAdmin(p.setor), ajustes, padrao: padraoDoSetor(p.setor), areas: areasEfetivas(p.setor, ajustes), atualizado_em: porPessoa.get(p.id)?.atualizado_em ?? null };
      }),
    };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/**
 * Salva as áreas de uma pessoa. Guarda só o que difere do padrão do setor (assim, se o padrão
 * mudar no futuro, quem não foi ajustado acompanha). `eu` precisa ser administrador.
 * @param {{ id: string, nome?: string, admin: boolean }} eu
 */
export async function salvarAreas(db, eu, pessoaId, areas) {
  try {
    if (!eu?.admin) return falha('Só a diretoria e o desenvolvedor podem mudar permissões.', 403);
    if (typeof pessoaId !== 'string' || !UUID.test(pessoaId)) return falha('Pessoa não encontrada.', 404);
    const { data: p, error } = await db.from('portal_equipe').select('id, nome, setor').eq('id', pessoaId).maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);
    if (!p) return falha('Pessoa não encontrada.', 404);
    if (ehAdmin(p.setor)) return falha('Diretoria e desenvolvedor sempre têm acesso a tudo.', 409);
    const pedidas = limparAjustes(areas);
    const padrao = padraoDoSetor(p.setor);
    const ajustes = Object.fromEntries(IDS_AREAS.filter((id) => id in pedidas && pedidas[id] !== padrao[id]).map((id) => [id, pedidas[id]]));
    const { data: antes } = await db.from('portal_permissoes').select('ajustes').eq('pessoa_id', pessoaId).maybeSingle();
    const { error: e2 } = await db.from('portal_permissoes').upsert({ pessoa_id: pessoaId, ajustes, atualizado_por: UUID.test(String(eu.id)) ? eu.id : null }, { onConflict: 'pessoa_id' });
    if (e2) return falha(MENSAGEM_ERRO, 500);
    await registrarAuditoria(db, eu, 'permissoes', pessoaId, { ajustes: antes?.ajustes ?? {} }, { ajustes });
    return { ok: true, pessoa: { id: p.id, setor: p.setor, ajustes, areas: areasEfetivas(p.setor, ajustes) } };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Registro de quem mudou o quê nas configurações (permissões, encargos, empreendimentos). */
export async function registrarAuditoria(db, eu, acao, alvo, antes, depois) {
  try {
    await db.from('portal_auditoria').insert({
      acao: String(acao).slice(0, 40), alvo: String(alvo ?? '').slice(0, 80), antes: antes ?? {}, depois: depois ?? {},
      pessoa_id: eu && UUID.test(String(eu.id)) ? eu.id : null, pessoa_nome: String(eu?.nome || '').slice(0, 80),
    });
  } catch {
    // auditoria não pode derrubar a ação principal
  }
}

/** Últimas mudanças de configuração (para a tela de Configurações). */
export async function listarAuditoria(db, limite = 30) {
  try {
    const { data, error } = await db.from('portal_auditoria').select('id, acao, alvo, antes, depois, pessoa_nome, em').order('em', { ascending: false }).limit(Math.min(Math.max(Number(limite) || 30, 1), 100));
    if (error) return falha(MENSAGEM_ERRO, 500);
    return { ok: true, auditoria: data || [] };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}
