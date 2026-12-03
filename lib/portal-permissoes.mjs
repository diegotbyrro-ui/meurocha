// R93 - Permissões do portal por pessoa (funções puras, sem banco). Testadas em tests/permissoes-r93.test.mjs.
// Cada pessoa da equipe tem áreas ligadas ou desligadas. O padrão vem do setor e pode ser ajustado
// pessoa a pessoa em Configurações > Contas e permissões. Só diretoria e desenvolvedor mudam permissões,
// e eles sempre têm acesso a tudo (ninguém consegue tirar o acesso deles).
// Corretores não usam esta tabela: continuam com as regras de lib/portal-acesso.mjs.

export const SETORES_ADMIN = Object.freeze(['diretoria', 'desenvolvedor']);

/** Áreas que podem ser liberadas ou bloqueadas. `rotas` = páginas; o resto do portal é livre para a equipe. */
export const AREAS = Object.freeze([
  { id: 'espelho_ver', grupo: 'Vendas', nome: 'Espelho de vendas', descricao: 'Ver o prédio, preços e situação das unidades', rotas: ['/portal/espelho'] },
  { id: 'espelho_editar', grupo: 'Vendas', nome: 'Mexer no espelho', descricao: 'Mudar preços, reservar, vender, bloquear e liberar unidades', rotas: [] },
  { id: 'financeiro_ver', grupo: 'Financeiro', nome: 'Ver o financeiro', descricao: 'Contratos, parcelas, recebíveis e inadimplência', rotas: ['/portal/financeiro'] },
  { id: 'financeiro_editar', grupo: 'Financeiro', nome: 'Mexer no financeiro', descricao: 'Criar contratos, receber e estornar parcelas, distrato e índices', rotas: ['/portal/financeiro/novo'] },
  { id: 'secretaria', grupo: 'Dia a dia', nome: 'Secretaria Rocha', descricao: 'Agenda compartilhada e atividade da secretária', rotas: ['/portal/secretaria'] },
  { id: 'secretaria_marketing', grupo: 'Conteúdo', nome: 'Campanhas da Secretaria', descricao: 'Criar rascunhos de campanhas no WhatsApp', rotas: [] },
  { id: 'tarefas', grupo: 'Dia a dia', nome: 'Tarefas da equipe', descricao: 'Quadro de tarefas', rotas: ['/portal/tarefas'] },
  { id: 'corretores', grupo: 'Dia a dia', nome: 'Corretores', descricao: 'Ver, liberar e bloquear corretores cadastrados', rotas: ['/portal/corretores'] },
  { id: 'atualizar', grupo: 'Conteúdo', nome: 'Atualizar conteúdo', descricao: 'CNPJ, PIX, links e postagens dos empreendimentos', rotas: ['/portal/atualizar'] },
  { id: 'biblioteca', grupo: 'Conteúdo', nome: 'Biblioteca de arquivos', descricao: 'Materiais e arquivos', rotas: ['/portal/biblioteca'] },
  { id: 'gestao', grupo: 'Conteúdo', nome: 'Gestão da plataforma', descricao: 'Painel de gestão da apresentação', rotas: ['/portal/gestao'] },
  { id: 'equipe', grupo: 'Contas', nome: 'Logins da equipe', descricao: 'Criar logins, trocar senhas e desativar pessoas', rotas: ['/portal/equipe'] },
]);
export const IDS_AREAS = Object.freeze(AREAS.map((a) => a.id));

// Padrão de cada setor. Diretoria e desenvolvedor: tudo (fixo).
const PADRAO = Object.freeze({
  marketing: Object.freeze({ espelho_ver: true, espelho_editar: false, financeiro_ver: false, financeiro_editar: false, secretaria: false, secretaria_marketing: false, tarefas: true, corretores: true, atualizar: true, biblioteca: true, gestao: true, equipe: false }),
  equipe: Object.freeze({ espelho_ver: true, espelho_editar: true, financeiro_ver: false, financeiro_editar: false, secretaria: false, secretaria_marketing: false, tarefas: true, corretores: true, atualizar: true, biblioteca: true, gestao: true, equipe: false }),
});

/** @param {unknown} setor */
export function ehAdmin(setor) {
  return SETORES_ADMIN.includes(String(setor));
}

/** Áreas que o setor recebe sem ajuste. */
export function padraoDoSetor(setor) {
  if (ehAdmin(setor)) return Object.fromEntries(IDS_AREAS.map((id) => [id, true]));
  const p = PADRAO[String(setor)] || PADRAO.equipe;
  return { ...p };
}

/** Só aceita áreas conhecidas com true/false. */
export function limparAjustes(ajustes) {
  if (!ajustes || typeof ajustes !== 'object' || Array.isArray(ajustes)) return {};
  return Object.fromEntries(Object.entries(ajustes).filter(([k, v]) => IDS_AREAS.includes(k) && typeof v === 'boolean'));
}

/**
 * Áreas valendo para a pessoa: padrão do setor + ajustes. Regras que não mudam:
 *  - diretoria e desenvolvedor: tudo;
 *  - "mexer" exige "ver" (sem ver o financeiro, não mexe nele).
 */
export function areasEfetivas(setor, ajustes = {}) {
  if (ehAdmin(setor)) return padraoDoSetor(setor);
  const a = { ...padraoDoSetor(setor), ...limparAjustes(ajustes) };
  if (!a.secretaria) a.secretaria_marketing = false;
  if (!a.espelho_ver) a.espelho_editar = false;
  if (!a.financeiro_ver) a.financeiro_editar = false;
  return a;
}

const limpo = (caminho) => (typeof caminho === 'string' ? caminho.split('?')[0].replace(/\/+$/, '') : '');
const comeca = (c, r) => c === r || c.startsWith(`${r}/`);

/** Qual área uma página exige ('admin' para Configurações; null = livre para a equipe). Rota mais específica vence. */
export function areaDaRota(caminho) {
  const c = limpo(caminho);
  if (comeca(c, '/portal/configuracoes')) return 'admin';
  let melhor = null, tam = -1;
  for (const a of AREAS) for (const r of a.rotas) if (comeca(c, r) && r.length > tam) { melhor = a.id; tam = r.length; }
  return melhor;
}

/** Qual área uma chamada de API exige. Leitura pede "ver"; gravação pede "mexer". */
export function areaDaApi(caminho, metodo = 'GET') {
  const c = limpo(caminho);
  const leitura = metodo === 'GET' || metodo === 'HEAD';
  if (comeca(c, '/api/portal/configuracoes')) return 'admin';
  if (comeca(c, '/api/portal/espelho')) {
    if (comeca(c, '/api/portal/espelho/acoes') || comeca(c, '/api/portal/espelho/config') || comeca(c, '/api/portal/espelho/precos')) return 'espelho_editar';
    return 'espelho_ver';
  }
  if (comeca(c, '/api/portal/financeiro')) {
    if (comeca(c, '/api/portal/financeiro/unidades')) return 'financeiro_editar';
    return leitura ? 'financeiro_ver' : 'financeiro_editar';
  }
  if (comeca(c, '/api/portal/secretaria/campanhas')) return 'secretaria_marketing';
  if (comeca(c, '/api/portal/secretaria')) return 'secretaria';
  if (comeca(c, '/api/portal/tarefas')) return 'tarefas';
  if (comeca(c, '/api/portal/corretores')) return 'corretores';
  if (comeca(c, '/api/portal/conteudo')) return 'atualizar';
  if (comeca(c, '/api/portal/equipe')) return 'equipe';
  return null;
}

/**
 * A pessoa pode? `area` = id da área, 'admin' ou null (livre).
 * @param {{ setor?: string, areas?: Record<string, boolean>, admin?: boolean } | null | undefined} perfil
 * @param {string | null} area
 */
export function pode(perfil, area) {
  if (!area) return true;
  if (!perfil) return false;
  if (perfil.admin || ehAdmin(perfil.setor)) return true;
  if (area === 'admin') return false;
  return Boolean(perfil.areas?.[area]);
}
