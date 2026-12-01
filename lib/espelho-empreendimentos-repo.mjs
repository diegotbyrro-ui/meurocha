// R93 - Cadastro de empreendimentos do espelho: grava espelho_config e cria as unidades.
// Nunca lançam: retornam { ok: true, ... } ou { ok: false, erro, status }.
//
// Proteção: depois que um empreendimento tem venda, reserva, bloqueio, preço ou contrato, a estrutura dos
// blocos que já existem (andares, aptos por andar, numeração) fica travada. Ainda dá para trocar o nome,
// as tipologias/áreas por final e acrescentar blocos novos. Sem nada disso, pode refazer tudo.
import { montarEstrutura } from './espelho-empreendimentos.mjs';
import { registrarAuditoria } from './portal-permissoes-repo.mjs';

const MENSAGEM_ERRO = 'Não foi possível concluir agora. Tente de novo em instantes.';
const falha = (erro, status = 400) => ({ ok: false, erro, status });
const chave = (u) => `${u.bloco}|${u.andar}|${u.terminacao}|${u.numero}`;

async function lerUnidades(db, emp) {
  const todas = [];
  for (let i = 0; i < 20_000; i += 1000) {
    const { data, error } = await db.from('espelho_unidades').select('id, bloco, andar, terminacao, numero, tipologia, area_privativa, status, preco_tabela')
      .eq('empreendimento_id', emp).order('id', { ascending: true }).range(i, i + 999);
    if (error) return null;
    todas.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return todas;
}

/** Lista simples (id e nome) para os seletores do espelho e do financeiro. */
export async function nomesEmpreendimentos(db) {
  try {
    const { data, error } = await db.from('espelho_config').select('empreendimento_id, nome').order('nome', { ascending: true });
    if (error) return falha(MENSAGEM_ERRO, 500);
    return { ok: true, empreendimentos: (data || []).map((c) => ({ id: c.empreendimento_id, nome: c.nome })) };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/** Empreendimentos com a estrutura e os números (para Configurações > Empreendimentos). */
export async function listarEmpreendimentos(db) {
  try {
    const { data: configs, error } = await db.from('espelho_config').select('empreendimento_id, nome, blocos, atualizado_em').order('nome', { ascending: true });
    if (error) return falha(MENSAGEM_ERRO, 500);
    const lista = [];
    for (const c of configs || []) {
      const us = await lerUnidades(db, c.empreendimento_id);
      if (!us) return falha(MENSAGEM_ERRO, 500);
      const { data: contratos } = await db.from('fin_contratos').select('id, status').eq('empreendimento_id', c.empreendimento_id);
      const cont = { disponivel: 0, reservado: 0, vendido: 0, bloqueado: 0 };
      for (const u of us) cont[u.status] = (cont[u.status] || 0) + 1;
      const travado = us.some((u) => u.status !== 'disponivel' || (u.preco_tabela !== null && u.preco_tabela !== undefined)) || (contratos || []).length > 0;
      // Para editar: completa cada bloco com o que dá para ler das unidades (tipologia e área de cada final).
      const blocos = (Array.isArray(c.blocos) ? c.blocos : []).map((b) => {
        const doBloco = us.filter((u) => u.bloco === b.id);
        const tipologias = { ...(b.tipologias || {}) };
        for (const u of doBloco) if (!tipologias[u.terminacao]) tipologias[u.terminacao] = { tipologia: u.tipologia, area: u.area_privativa === null ? null : Number(u.area_privativa) };
        return { id: b.id, nome: b.nome, andares: b.andares, primeiro_andar: b.primeiro_andar ?? 1, por_andar: b.por_andar ?? b.terminacoes, numeracao: b.numeracao || 'andar', inicio: b.inicio ?? null, fim: b.fim ?? null, tipologias };
      });
      lista.push({ id: c.empreendimento_id, nome: c.nome, blocos, unidades: us.length, contagem: cont, contratos: (contratos || []).filter((x) => x.status !== 'distratado').length, travado, atualizado_em: c.atualizado_em });
    }
    return { ok: true, empreendimentos: lista };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}

/**
 * Cria ou atualiza um empreendimento. `eu.admin` obrigatório.
 * @param {{ id: string, nome?: string, admin: boolean }} eu
 */
export async function salvarEmpreendimento(db, eu, dados) {
  try {
    if (!eu?.admin) return falha('Só a diretoria e o desenvolvedor cadastram empreendimentos.', 403);
    const est = montarEstrutura(dados);
    if (!est.ok) return falha(est.erro);
    const emp = est.config.empreendimento_id;
    const { data: existente, error } = await db.from('espelho_config').select('empreendimento_id, nome, blocos').eq('empreendimento_id', emp).maybeSingle();
    if (error) return falha(MENSAGEM_ERRO, 500);

    if (!existente) {
      if (dados.novo !== true) return falha('Empreendimento não encontrado.', 404);
      const { error: e1 } = await db.from('espelho_config').insert({ ...est.config, atualizado_por: eu.id });
      if (e1) return falha(e1.code === '23505' ? 'Já existe um empreendimento com esse código.' : MENSAGEM_ERRO, e1.code === '23505' ? 409 : 500);
      const linhas = est.unidades.map((u) => ({ ...u, empreendimento_id: emp, status: 'disponivel' }));
      for (let i = 0; i < linhas.length; i += 500) {
        const { error: e2 } = await db.from('espelho_unidades').insert(linhas.slice(i, i + 500));
        if (e2) {
          await db.from('espelho_config').delete().eq('empreendimento_id', emp); // desfaz (unidades caem em cascata)
          return falha(MENSAGEM_ERRO, 500);
        }
      }
      await registrarAuditoria(db, eu, 'empreendimento_criado', emp, {}, { nome: est.config.nome, unidades: linhas.length });
      return { ok: true, criado: true, unidades: linhas.length, empreendimento: { id: emp, nome: est.config.nome } };
    }

    if (dados.novo === true) return falha('Já existe um empreendimento com esse código. Escolha outro ou edite o existente.', 409);
    const atuais = await lerUnidades(db, emp);
    if (!atuais) return falha(MENSAGEM_ERRO, 500);
    const { data: contratos } = await db.from('fin_contratos').select('id').eq('empreendimento_id', emp).limit(1);
    const travado = atuais.some((u) => u.status !== 'disponivel' || (u.preco_tabela !== null && u.preco_tabela !== undefined)) || (contratos || []).length > 0;

    if (!travado) {
      // Nada vendido nem precificado: refaz as unidades do zero.
      const { error: e3 } = await db.from('espelho_unidades').delete().eq('empreendimento_id', emp);
      if (e3) return falha(MENSAGEM_ERRO, 500);
      const linhas = est.unidades.map((u) => ({ ...u, empreendimento_id: emp, status: 'disponivel' }));
      for (let i = 0; i < linhas.length; i += 500) {
        const { error: e4 } = await db.from('espelho_unidades').insert(linhas.slice(i, i + 500));
        if (e4) return falha(MENSAGEM_ERRO, 500);
      }
      const { error: e5 } = await db.from('espelho_config').update({ nome: est.config.nome, blocos: est.config.blocos, atualizado_por: eu.id }).eq('empreendimento_id', emp);
      if (e5) return falha(MENSAGEM_ERRO, 500);
      await registrarAuditoria(db, eu, 'empreendimento_refeito', emp, { nome: existente.nome, unidades: atuais.length }, { nome: est.config.nome, unidades: linhas.length });
      return { ok: true, refeito: true, unidades: linhas.length, empreendimento: { id: emp, nome: est.config.nome } };
    }

    // Travado: blocos que já existem precisam continuar com as mesmas unidades.
    const blocosAntigos = new Set(atuais.map((u) => u.bloco));
    for (const b of est.blocos) {
      if (!blocosAntigos.has(b.id)) continue;
      const novas = new Set(est.unidades.filter((u) => u.bloco === b.id).map(chave));
      const velhas = new Set(atuais.filter((u) => u.bloco === b.id).map(chave));
      const igual = novas.size === velhas.size && [...novas].every((k) => velhas.has(k));
      if (!igual) return falha(`${b.nome} já tem vendas, preços ou contratos: não dá para mudar andares, aptos por andar ou numeração. Dá para trocar nome, tipologias e áreas, ou acrescentar blocos novos.`, 409);
    }
    for (const id of blocosAntigos) {
      if (!est.blocos.some((b) => b.id === id)) return falha(`O bloco ${id} já tem unidades com histórico e não pode ser removido.`, 409);
    }
    // Atualiza tipologia/área por final nos blocos existentes.
    let atualizadas = 0;
    for (const b of est.blocos.filter((x) => blocosAntigos.has(x.id))) {
      for (const [final, t] of Object.entries(b.tipologias)) {
        const alvo = atuais.filter((u) => u.bloco === b.id && u.terminacao === Number(final) && (u.tipologia !== t.tipologia || Number(u.area_privativa ?? NaN) !== Number(t.area ?? NaN)));
        if (alvo.length === 0) continue;
        const { error: e6 } = await db.from('espelho_unidades').update({ tipologia: t.tipologia, area_privativa: t.area }).eq('empreendimento_id', emp).eq('bloco', b.id).eq('terminacao', Number(final));
        if (e6) return falha(MENSAGEM_ERRO, 500);
        atualizadas += alvo.length;
      }
    }
    // Blocos novos.
    const novasLinhas = est.unidades.filter((u) => !blocosAntigos.has(u.bloco)).map((u) => ({ ...u, empreendimento_id: emp, status: 'disponivel' }));
    for (let i = 0; i < novasLinhas.length; i += 500) {
      const { error: e7 } = await db.from('espelho_unidades').insert(novasLinhas.slice(i, i + 500));
      if (e7) return falha(MENSAGEM_ERRO, 500);
    }
    const { error: e8 } = await db.from('espelho_config').update({ nome: est.config.nome, blocos: est.config.blocos, atualizado_por: eu.id }).eq('empreendimento_id', emp);
    if (e8) return falha(MENSAGEM_ERRO, 500);
    await registrarAuditoria(db, eu, 'empreendimento_editado', emp, { nome: existente.nome }, { nome: est.config.nome, tipologias_atualizadas: atualizadas, unidades_novas: novasLinhas.length });
    return { ok: true, editado: true, unidadesNovas: novasLinhas.length, tipologiasAtualizadas: atualizadas, empreendimento: { id: emp, nome: est.config.nome } };
  } catch {
    return falha(MENSAGEM_ERRO, 500);
  }
}
