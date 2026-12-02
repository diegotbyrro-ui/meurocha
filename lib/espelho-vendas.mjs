// R90 - Espelho de vendas: regras puras (sem banco, sem rede). Testadas em tests/espelho-vendas-r90.test.mjs.
// Situações de uma unidade:
//  - disponivel: pode ser vendida e aparece livre no site;
//  - reservado: segurada para um cliente até uma data (vence sozinha);
//  - vendido: negócio fechado;
//  - bloqueado: fora de venda (reajuste, permuta, decisão da diretoria). No site aparece "Indisponível".

export const STATUS = Object.freeze(['disponivel', 'reservado', 'vendido', 'bloqueado']);

export const STATUS_INFO = Object.freeze({
  disponivel: Object.freeze({ nome: 'Disponível', cor: '#1b7a4a' }),
  reservado: Object.freeze({ nome: 'Reservado', cor: '#c98a0b' }),
  vendido: Object.freeze({ nome: 'Vendido', cor: '#a51c2c' }),
  bloqueado: Object.freeze({ nome: 'Bloqueado', cor: '#5b6472' }),
  indisponivel: Object.freeze({ nome: 'Indisponível', cor: '#5b6472' }),
});

export const ACOES = Object.freeze([
  'preco', 'reajuste', 'desconto', 'condicao', 'observacao',
  'reservar', 'vender', 'bloquear', 'liberar', 'cancelar_venda',
]);

export const LIMITE_UNIDADES_POR_ACAO = 600;

/** Planta 3D e planta baixa por tipologia (Easy Rota do Mar). Spazzio 05 é a planta espelhada da 04. */
const PASTA_ERM = '/experiencia/easy-rota-do-mar/';
export const PLANTAS = Object.freeze({
  'easy-rota-do-mar': Object.freeze({
    Slim: { p3d: `${PASTA_ERM}erm75-slim-planta-3d.webp`, baixa: `${PASTA_ERM}erm32-planta-slim.webp`, quartos: '2 quartos', vagas: '1 vaga' },
    Premium: { p3d: `${PASTA_ERM}erm75-premium-planta-3d.webp`, baixa: `${PASTA_ERM}erm32-planta-premium.webp`, quartos: '2 quartos · 1 suíte', vagas: '1 vaga' },
    Master: { p3d: `${PASTA_ERM}erm75-master-planta-3d.webp`, baixa: `${PASTA_ERM}erm32-planta-master.webp`, quartos: '2 quartos · suíte master', vagas: '1 vaga' },
    Spazzio: { p3d: `${PASTA_ERM}erm74-spazzio-04-planta-3d-oficial.webp`, baixa: `${PASTA_ERM}erm38-spazzio-04-planta-baixa.webp`, quartos: '3 quartos · 2 suítes · varanda', vagas: '2 vagas' },
    'Spazzio-5': { p3d: `${PASTA_ERM}erm74-spazzio-05-planta-3d-oficial.webp`, baixa: `${PASTA_ERM}erm38-spazzio-05-planta-baixa.webp`, quartos: '3 quartos · 2 suítes · varanda', vagas: '2 vagas' },
  }),
});

/**
 * Planta da unidade, quando existir.
 * @param {string} empreendimentoId
 * @param {{ tipologia?: string, terminacao?: number }} u
 */
export function plantaDaUnidade(empreendimentoId, u) {
  const mapa = /** @type {Record<string, any>} */ (PLANTAS)[empreendimentoId];
  if (!mapa || !u) return null;
  if (u.tipologia === 'Spazzio' && Number(u.terminacao) === 5 && mapa['Spazzio-5']) return mapa['Spazzio-5'];
  return mapa[String(u.tipologia)] || null;
}

const centavos = (n) => Math.round(Number(n) * 100) / 100;

/** @param {unknown} v @param {number} max */
function texto(v, max) {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}

/**
 * Converte "R$ 1.234.567,89", "1234567.89" ou número em reais (2 casas). Retorna null quando inválido.
 * @param {unknown} v
 * @returns {number|null}
 */
export function lerValor(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? centavos(v) : null;
  if (typeof v !== 'string') return null;
  let s = v.replace(/[R$\s]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? centavos(n) : null;
}

/** @param {unknown} v @returns {number|null} percentual entre -100 e 100 */
export function lerPercentual(v) {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace('%', '').replace(',', '.').trim()) : NaN;
  if (!Number.isFinite(n) || n < -100 || n > 100) return null;
  return Math.round(n * 100) / 100;
}

/**
 * Preço final: tabela menos o desconto. Nunca negativo. null quando não há preço de tabela.
 * @param {{ preco_tabela?: number|string|null, desconto_tipo?: string, desconto_valor?: number|string|null }} u
 */
export function precoFinal(u) {
  if (!u || u.preco_tabela === null || u.preco_tabela === undefined || u.preco_tabela === '') return null;
  const tabela = Number(u.preco_tabela);
  if (!Number.isFinite(tabela)) return null;
  const d = Number(u.desconto_valor) || 0;
  let final = tabela;
  if (u.desconto_tipo === 'percentual') final = tabela * (1 - Math.min(Math.max(d, 0), 100) / 100);
  else if (u.desconto_tipo === 'valor') final = tabela - Math.min(Math.max(d, 0), tabela);
  return centavos(Math.max(final, 0));
}

/** @param {number|null|undefined} v */
export function formatarReais(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return 'Sob consulta';
  return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Reserva com prazo vencido volta a ficar disponível. */
export function reservaVencida(u, agora = Date.now()) {
  if (!u || u.status !== 'reservado' || !u.reserva_ate) return false;
  const t = Date.parse(u.reserva_ate);
  return Number.isFinite(t) && t <= agora;
}

const LIMPAR_NEGOCIO = Object.freeze({ cliente: '', corretor: '', reserva_ate: null });

/**
 * Valida a ação e devolve uma função que calcula a mudança de cada unidade.
 * @param {string} acao
 * @param {Record<string, unknown>} dados
 * @param {{ agora?: number, reservaHorasPadrao?: number }} [opcoes]
 * @returns {{ ok: true, mudar: (u: any) => ({ ok: true, patch: Record<string, unknown> } | { ok: false, motivo: string }) } | { ok: false, erro: string }}
 */
export function prepararAcao(acao, dados = {}, opcoes = {}) {
  const agora = opcoes.agora ?? Date.now();
  const d = dados && typeof dados === 'object' ? dados : {};
  const ok = (patch) => ({ ok: true, patch });
  const nao = (motivo) => ({ ok: false, motivo });
  switch (acao) {
    case 'preco': {
      const valor = d.preco === null || d.preco === '' ? null : lerValor(d.preco);
      if (valor === null && !(d.preco === null || d.preco === '')) return { ok: false, erro: 'Preço inválido. Use, por exemplo, 389.900,00.' };
      if (valor !== null && valor > 100_000_000) return { ok: false, erro: 'Preço alto demais. Confira o valor.' };
      return { ok: true, mudar: () => ok({ preco_tabela: valor }) };
    }
    case 'reajuste': {
      const p = lerPercentual(d.percentual);
      if (p === null || p === 0) return { ok: false, erro: 'Informe o reajuste em %, entre -100 e 100 (ex.: 3,5).' };
      return {
        ok: true,
        mudar: (u) => {
          if (u.preco_tabela === null || u.preco_tabela === undefined) return nao('sem preço de tabela');
          if (u.status === 'vendido') return nao('já vendida');
          return ok({ preco_tabela: centavos(Number(u.preco_tabela) * (1 + p / 100)) });
        },
      };
    }
    case 'desconto': {
      const tipo = d.tipo;
      if (!['nenhum', 'percentual', 'valor'].includes(String(tipo))) return { ok: false, erro: 'Tipo de desconto inválido.' };
      if (tipo === 'nenhum') return { ok: true, mudar: () => ok({ desconto_tipo: 'nenhum', desconto_valor: 0 }) };
      const valor = tipo === 'percentual' ? lerPercentual(d.valor) : lerValor(d.valor);
      if (valor === null || valor <= 0) return { ok: false, erro: tipo === 'percentual' ? 'Desconto em % deve ficar entre 0 e 100.' : 'Valor de desconto inválido.' };
      return {
        ok: true,
        mudar: (u) => {
          if (u.status === 'vendido') return nao('já vendida');
          if (tipo === 'valor' && u.preco_tabela !== null && u.preco_tabela !== undefined && valor > Number(u.preco_tabela)) return nao('desconto maior que o preço');
          return ok({ desconto_tipo: tipo, desconto_valor: valor });
        },
      };
    }
    case 'condicao': {
      const t = texto(d.texto, 300);
      return { ok: true, mudar: () => ok({ condicao: t }) };
    }
    case 'observacao': {
      const t = texto(d.texto, 500);
      return { ok: true, mudar: () => ok({ observacao: t }) };
    }
    case 'reservar': {
      const cliente = texto(d.cliente, 120);
      const corretor = texto(d.corretor, 120);
      if (cliente.length < 2) return { ok: false, erro: 'Informe o nome do cliente da reserva.' };
      const padrao = opcoes.reservaHorasPadrao ?? 48;
      const horas = d.horas === undefined || d.horas === '' ? padrao : Number(d.horas);
      if (!Number.isInteger(horas) || horas < 1 || horas > 720) return { ok: false, erro: 'Prazo da reserva deve ficar entre 1 e 720 horas.' };
      const ate = new Date(agora + horas * 3600_000).toISOString();
      return {
        ok: true,
        mudar: (u) => {
          const livre = u.status === 'disponivel' || reservaVencida(u, agora);
          if (!livre) return nao(u.status === 'reservado' ? 'já reservada' : u.status === 'vendido' ? 'já vendida' : 'bloqueada');
          return ok({ status: 'reservado', cliente, corretor, reserva_ate: ate });
        },
      };
    }
    case 'vender': {
      const cliente = texto(d.cliente, 120);
      const corretor = texto(d.corretor, 120);
      if (cliente.length < 2) return { ok: false, erro: 'Informe o nome do comprador.' };
      return {
        ok: true,
        mudar: (u) => {
          if (u.status === 'vendido') return nao('já vendida');
          if (u.status === 'bloqueado') return nao('bloqueada');
          return ok({ status: 'vendido', cliente, corretor, reserva_ate: null });
        },
      };
    }
    case 'bloquear': {
      const motivo = texto(d.motivo, 200);
      return {
        ok: true,
        mudar: (u) => {
          if (u.status === 'vendido') return nao('já vendida');
          if (u.status === 'reservado' && !reservaVencida(u, agora) && d.forcar !== true) return nao('reservada (libere a reserva antes)');
          return ok({ status: 'bloqueado', motivo_bloqueio: motivo, ...LIMPAR_NEGOCIO });
        },
      };
    }
    case 'liberar':
      return {
        ok: true,
        mudar: (u) => {
          if (u.status === 'vendido') return nao('vendida (use "Desfazer venda")');
          if (u.status === 'disponivel') return nao('já disponível');
          return ok({ status: 'disponivel', motivo_bloqueio: '', ...LIMPAR_NEGOCIO });
        },
      };
    case 'cancelar_venda':
      return {
        ok: true,
        mudar: (u) => (u.status !== 'vendido' ? nao('não está vendida') : ok({ status: 'disponivel', ...LIMPAR_NEGOCIO })),
      };
    default:
      return { ok: false, erro: 'Ação desconhecida.' };
  }
}

/**
 * Situação exibida (reserva vencida conta como disponível).
 * @param {any} u
 */
export function statusEfetivo(u, agora = Date.now()) {
  return reservaVencida(u, agora) ? 'disponivel' : u.status;
}

/** Números do topo: quantidades por situação e valores (VGV). */
export function resumoEspelho(unidades, agora = Date.now()) {
  const r = { total: 0, disponivel: 0, reservado: 0, vendido: 0, bloqueado: 0, vgvTabela: 0, vgvVendido: 0, vgvDisponivel: 0, semPreco: 0, percentualVendido: 0 };
  for (const u of unidades || []) {
    const st = statusEfetivo(u, agora);
    r.total += 1;
    if (st in r) r[st] += 1;
    const pf = precoFinal(u);
    if (pf === null) r.semPreco += 1;
    else {
      r.vgvTabela += Number(u.preco_tabela);
      if (st === 'vendido') r.vgvVendido += pf;
      if (st === 'disponivel') r.vgvDisponivel += pf;
    }
  }
  r.vgvTabela = centavos(r.vgvTabela);
  r.vgvVendido = centavos(r.vgvVendido);
  r.vgvDisponivel = centavos(r.vgvDisponivel);
  r.percentualVendido = r.total ? Math.round((r.vendido / r.total) * 1000) / 10 : 0;
  return r;
}

const CAMPOS_BASE = ['id', 'bloco', 'andar', 'terminacao', 'numero', 'tipologia', 'area_privativa'];

/**
 * O que o site público pode ver. Nunca sai nome de cliente, corretor, motivo ou observação.
 * Bloqueado vira "indisponivel". Preço só para unidades disponíveis e se a equipe permitir.
 */
export function projecaoPublica(unidades, config, agora = Date.now()) {
  // R100: com as vendas fechadas, o site mostra tudo que não foi vendido como indisponível, sem preço nem condição.
  const vendasAbertas = config?.vendas_abertas_site !== false;
  const exibirPreco = Boolean(config?.exibir_precos_site) && vendasAbertas;
  return (unidades || []).map((u) => {
    const st = statusEfetivo(u, agora);
    const status = st === 'bloqueado' || (!vendasAbertas && st !== 'vendido') ? 'indisponivel' : st;
    const base = Object.fromEntries(CAMPOS_BASE.map((c) => [c, u[c]]));
    return {
      ...base,
      area_privativa: u.area_privativa === null || u.area_privativa === undefined ? null : Number(u.area_privativa),
      status,
      preco: exibirPreco && status === 'disponivel' ? precoFinal(u) : null,
      condicao: status === 'disponivel' ? String(u.condicao || '') : '',
    };
  });
}

/** O que o corretor parceiro vê no portal: preços e condições, sem nomes de clientes nem anotações internas. */
export function projecaoCorretor(unidades, agora = Date.now()) {
  return (unidades || []).map((u) => {
    const st = statusEfetivo(u, agora);
    const base = Object.fromEntries(CAMPOS_BASE.map((c) => [c, u[c]]));
    return {
      ...base,
      area_privativa: u.area_privativa === null || u.area_privativa === undefined ? null : Number(u.area_privativa),
      status: st === 'bloqueado' ? 'indisponivel' : st,
      preco_tabela: st === 'disponivel' ? u.preco_tabela : null,
      desconto_tipo: st === 'disponivel' ? u.desconto_tipo : 'nenhum',
      desconto_valor: st === 'disponivel' ? u.desconto_valor : 0,
      preco: st === 'disponivel' ? precoFinal(u) : null,
      condicao: st === 'disponivel' ? String(u.condicao || '') : '',
      reserva_ate: st === 'reservado' ? u.reserva_ate : null,
    };
  });
}

/**
 * Valida a configuração dos blocos: [{ id, nome, andares, terminacoes }].
 * @param {unknown} blocos
 */
export function normalizarBlocos(blocos) {
  if (!Array.isArray(blocos)) return [];
  return blocos
    .map((b) => ({
      id: typeof b?.id === 'string' ? b.id.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) : '',
      nome: texto(b?.nome, 40),
      andares: Number(b?.andares),
      terminacoes: Number(b?.terminacoes),
      // R93: primeiro andar com apartamento (padrão 1). Os andares vão de primeiro_andar a primeiro_andar + andares - 1.
      primeiro_andar: b?.primeiro_andar === undefined || b?.primeiro_andar === null ? 1 : Number(b.primeiro_andar),
    }))
    .filter((b) => b.id && Number.isInteger(b.andares) && b.andares >= 1 && b.andares <= 80 && Number.isInteger(b.terminacoes) && b.terminacoes >= 1 && b.terminacoes <= 30
      && Number.isInteger(b.primeiro_andar) && b.primeiro_andar >= 0 && b.primeiro_andar + b.andares - 1 <= 80)
    .map((b) => ({ ...b, nome: b.nome || `Bloco ${b.id}` }))
    .slice(0, 12);
}
