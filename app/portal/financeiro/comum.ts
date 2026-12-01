// R92 - Peças comuns das telas do financeiro: tipos, chamada às APIs e formatação.

export type Situacao = 'paga' | 'cancelada' | 'atrasada' | 'a_vencer';
export type StatusContrato = 'ativo' | 'quitado' | 'distratado';

export type Unidade = { id: string; bloco: string; andar: number; numero: string; tipologia: string; area_privativa: number | null };

export type ResumoContrato = {
  total: number; pago: number; aberto: number; atrasado: number; parcelasAtrasadas: number; maiorAtraso: number;
  quantidade: number; pagas: number; proxima: { id: string; vencimento: string; valor: number; descricao: string } | null;
};

export type Contrato = {
  id: string; numero: string; empreendimento_id: string; unidade_id: string;
  cliente_nome: string; cliente_documento: string; cliente_email: string; cliente_telefone: string; corretor: string;
  data_venda: string; valor_contrato: number; indice: 'INCC' | 'IPCA' | 'IGPM' | 'nenhum'; mes_base: string;
  status: StatusContrato; motivo_distrato: string; observacao: string;
};

export type ContratoLista = Contrato & { unidade: Unidade | null; resumo: ResumoContrato };

export type Parcela = {
  id: string; contrato_id: string; ordem: number; tipo: string; descricao: string; vencimento: string; valor: number;
  status: 'aberta' | 'paga' | 'cancelada'; pago_em: string | null; valor_pago: number | null; forma: string; observacao: string;
  situacao: Situacao; diasAtraso: number; valorAtualizado: number; multa: number; juros: number; total: number;
};

export type ParcelaPainel = Parcela & { contrato_numero: string; cliente_nome: string };

export type Painel = {
  contratosAtivos: number; carteira: number; recebido: number; aReceber: number; recebidoNoMes: number; venceEm30: number;
  emAtraso: number; parcelasAtrasadas: number; contratosInadimplentes: number; inadimplenciaPct: number;
  fluxo: { mes: string; previsto: number; recebido: number; atual: boolean }[];
  atrasadas: ParcelaPainel[]; vencendo: ParcelaPainel[];
};

export type Historico = { id: number; parcela_id: string | null; acao: string; antes: Record<string, unknown>; depois: Record<string, unknown>; pessoa_nome: string; em: string };

export type Resposta<T> = { ok: true; dados: T } | { ok: false; erro: string };

/** Chama uma API do portal e devolve { ok, dados } ou { ok: false, erro } em português. */
export async function chamar<T>(url: string, init?: RequestInit): Promise<Resposta<T>> {
  try {
    const r = await fetch(url, {
      credentials: 'same-origin', cache: 'no-store', ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    });
    let corpo: unknown = null;
    try { corpo = await r.json(); } catch { corpo = null; }
    const obj = (corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>;
    if (!r.ok) return { ok: false, erro: typeof obj.erro === 'string' ? obj.erro : 'Não foi possível concluir agora.' };
    return { ok: true, dados: obj as T };
  } catch {
    return { ok: false, erro: 'Sem conexão. Confira a internet e tente de novo.' };
  }
}

export const reais = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
export const reaisCurto = (v: number) => {
  const n = Number(v) || 0;
  if (Math.abs(n) >= 1_000_000) return `R$ ${(n / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`;
  if (Math.abs(n) >= 10_000) return `R$ ${Math.round(n / 1000).toLocaleString('pt-BR')} mil`;
  return reais(n);
};
export const data = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—');
export const mesAno = (m: string) => {
  const nomes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  return `${nomes[Number(m.slice(5, 7)) - 1] || ''}/${m.slice(2, 4)}`;
};
export const documento = (d: string) => {
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  return d;
};
export const telefone = (t: string) => (t.length >= 10 ? `(${t.slice(0, 2)}) ${t.slice(2, t.length - 4)}-${t.slice(-4)}` : t);
export const valorParaCampo = (v: number) => (Number.isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');

export const NOME_SITUACAO: Record<Situacao, string> = { paga: 'Paga', cancelada: 'Cancelada', atrasada: 'Em atraso', a_vencer: 'A vencer' };
export const NOME_STATUS: Record<StatusContrato, string> = { ativo: 'Ativo', quitado: 'Quitado', distratado: 'Distratado' };
export const NOME_TIPO: Record<string, string> = { ato: 'Ato / sinal', mensal: 'Mensal', intermediaria: 'Intermediária', chaves: 'Chaves', financiamento: 'Financiamento', outra: 'Outra' };
export const NOME_ACAO: Record<string, string> = {
  contrato_criado: 'Contrato criado', pagamento: 'Pagamento recebido', pagamento_estornado: 'Pagamento estornado',
  distrato: 'Distrato', cadastro_editado: 'Cadastro corrigido',
};

/** Situação do contrato para a lista: quitado, distratado, em atraso ou em dia. */
export function situacaoContrato(c: { status: StatusContrato; resumo: ResumoContrato }): { rotulo: string; classe: string } {
  if (c.status === 'distratado') return { rotulo: 'Distratado', classe: 'fin-selo-cinza' };
  if (c.status === 'quitado') return { rotulo: 'Quitado', classe: 'fin-selo-azul' };
  if (c.resumo.parcelasAtrasadas > 0) return { rotulo: `${c.resumo.parcelasAtrasadas} em atraso`, classe: 'fin-selo-vermelho' };
  return { rotulo: 'Em dia', classe: 'fin-selo-verde' };
}

export const EMPREENDIMENTO_PADRAO = 'easy-rota-do-mar';
