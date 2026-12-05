'use client';

import './r84-inicio.css';
import './inicio-equipe.css';
import Link from 'next/link';
import { useEffect, useMemo, useState, type PointerEvent } from 'react';
import { bibliotecaCategorias } from '@/lib/biblioteca.mjs';
import { empreendimentos } from '@/lib/catalog.mjs';
import CartaoEmpreendimento from './CartaoEmpreendimento';
import CabecalhoPagina from './ui/CabecalhoPagina';
import Icone from './ui/Icone';

// R85: dados da equipe vêm das APIs do portal (tarefas e corretores). Este painel não guarda nada no navegador.
type ColunaTarefa = { id: string; nome: string; cor: string; ordem: number; conta_como_concluida: boolean };
type TarefaPortal = {
  id: string;
  titulo: string;
  empreendimento: string | null;
  prazo: string | null;
  coluna_id: string;
  prioridade: 'baixa' | 'media' | 'alta';
  responsavel_id: string | null;
  atualizado_em: string;
};
type MembroEquipe = { id: string; nome: string; setor: string };
type DadosTarefas = { colunas: ColunaTarefa[]; tarefas: TarefaPortal[]; equipe: MembroEquipe[] };
type ResumoCorretores = { total: number; ativos: number; bloqueados: number; novos7dias: number; acessaram7dias: number };
type Carga<T> = { status: 'carregando' } | { status: 'ok'; dados: T } | { status: 'erro' };

const VAZIO_COLUNAS: ColunaTarefa[] = [];
const VAZIO_TAREFAS: TarefaPortal[] = [];
const VAZIO_EQUIPE: MembroEquipe[] = [];
const WEEK_DAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const ATALHOS = [
  { titulo: 'Consultar CNPJ ou PIX', descricao: 'Localize e copie os dados de pagamento.', href: '/portal/central', icone: 'cartao' },
  { titulo: 'Simular entrada', descricao: 'Calcule a entrada e as parcelas da unidade.', href: '/portal/simulador', icone: 'calculadora' },
  { titulo: 'Atualizar dados', descricao: 'Edite CNPJ, PIX, links e postagens.', href: '/portal/atualizar', icone: 'editar' },
] as const;

function inclinarVitrine(evento: PointerEvent<HTMLAnchorElement>) {
  if (evento.pointerType !== 'mouse') return;
  const vitrine = evento.currentTarget;
  const { left, top, width, height } = vitrine.getBoundingClientRect();
  const x = (evento.clientX - left) / width - 0.5;
  const y = (evento.clientY - top) / height - 0.5;
  vitrine.style.setProperty('--foto-inclinacao-x', `${-y * 10}deg`);
  vitrine.style.setProperty('--foto-inclinacao-y', `${x * 14}deg`);
}

function restaurarVitrine(evento: PointerEvent<HTMLAnchorElement>) {
  evento.currentTarget.style.removeProperty('--foto-inclinacao-x');
  evento.currentTarget.style.removeProperty('--foto-inclinacao-y');
}

function hojeLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dataCurta(iso: string): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  if (!ano || !mes || !dia) return 'Sem prazo';
  return new Date(ano, mes - 1, dia).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

async function pedir(url: string): Promise<unknown> {
  const resposta = await fetch(url, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!resposta.ok) throw new Error(`Resposta ${resposta.status}`);
  return resposta.json();
}

function lerTarefas(json: unknown): DadosTarefas | null {
  const o = json as Partial<DadosTarefas & { ok: boolean }> | null;
  if (!o || o.ok === false || !Array.isArray(o.colunas) || !Array.isArray(o.tarefas)) return null;
  return { colunas: o.colunas, tarefas: o.tarefas, equipe: Array.isArray(o.equipe) ? o.equipe : [] };
}

function lerCorretores(json: unknown): ResumoCorretores | null {
  const r = (json as { resumo?: Partial<ResumoCorretores> } | null)?.resumo;
  if (!r || typeof r.total !== 'number' || typeof r.ativos !== 'number') return null;
  return {
    total: r.total,
    ativos: r.ativos,
    bloqueados: r.bloqueados ?? 0,
    novos7dias: r.novos7dias ?? 0,
    acessaram7dias: r.acessaram7dias ?? 0,
  };
}

/** Prazo mais próximo primeiro; sem prazo vai para o fim. */
function porPrazo(a: TarefaPortal, b: TarefaPortal): number {
  return (a.prazo ?? '9999-12-31').localeCompare(b.prazo ?? '9999-12-31') || a.titulo.localeCompare(b.titulo, 'pt-BR');
}

function Calendar({ tarefas }: { tarefas: TarefaPortal[] }) {
  const [offset, setOffset] = useState(0);
  const monthBase = new Date();
  monthBase.setDate(1);
  monthBase.setMonth(monthBase.getMonth() + offset);
  const year = monthBase.getFullYear(), month = monthBase.getMonth();
  const first = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((first + totalDays) / 7) * 7 }, (_, i) => i - first + 1);
  const dateNow = hojeLocal();
  const dueMap = new Map<string, number>();
  for (const t of tarefas) if (t.prazo) dueMap.set(t.prazo, (dueMap.get(t.prazo) || 0) + 1);
  const monthTitle = monthBase.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return <section className="r81-panel r81-calendar" aria-label="Calendário de prazos das tarefas"><div className="r81-panel-heading"><div><span className="r84-icone-bloco" data-area="tarefas" aria-hidden="true"><Icone nome="calendario" tamanho={20} /></span><h2>Calendário de entregas</h2></div><Link href="/portal/tarefas">Ver tarefas</Link></div>
    <div className="r81-month-nav"><strong>{monthTitle}</strong><div><button type="button" aria-label="Mês anterior" onClick={() => setOffset((o) => o - 1)}>‹</button><button type="button" aria-label="Mês atual" onClick={() => setOffset(0)}>Hoje</button><button type="button" aria-label="Próximo mês" onClick={() => setOffset((o) => o + 1)}>›</button></div></div>
    <div className="r81-calendar-grid">{WEEK_DAYS.map((d, i) => <span className="r81-weekday" key={i}>{d}</span>)}{cells.map((day, i) => {
      const valid = day >= 1 && day <= totalDays;
      const date = valid ? `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` : '';
      const due = dueMap.get(date) || 0;
      return <div key={i} className={`r81-cal-day${!valid ? ' is-outside' : ''}${date === dateNow ? ' is-today' : ''}${due ? ' has-events' : ''}`} title={due ? `${due} tarefa(s) com prazo neste dia` : undefined}>{valid ? day : ''}{due > 0 ? <i title={`${due} tarefa(s)`} /> : null}</div>;
    })}</div><p className="r81-calendar-foot">Os pontos marcam os prazos das tarefas em aberto da equipe.</p>
  </section>;
}

export default function DashboardClient({ eu }: { eu: { id: string; nome: string } }) {
  const [tarefas, setTarefas] = useState<Carga<DadosTarefas>>({ status: 'carregando' });
  const [corretores, setCorretores] = useState<Carga<ResumoCorretores>>({ status: 'carregando' });
  const [filter, setFilter] = useState('');
  // R101: saudação pela hora de quem abre (calculada no navegador, para não divergir do servidor).
  const [saudacao, setSaudacao] = useState('Olá');
  useEffect(() => {
    const h = new Date().getHours();
    setSaudacao(h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite');
  }, []);

  useEffect(() => {
    let ativo = true;
    pedir('/api/portal/tarefas')
      .then(lerTarefas)
      .then((dados) => { if (ativo) setTarefas(dados ? { status: 'ok', dados } : { status: 'erro' }); })
      .catch(() => { if (ativo) setTarefas({ status: 'erro' }); });
    pedir('/api/portal/corretores')
      .then(lerCorretores)
      .then((dados) => { if (ativo) setCorretores(dados ? { status: 'ok', dados } : { status: 'erro' }); })
      .catch(() => { if (ativo) setCorretores({ status: 'erro' }); });
    return () => { ativo = false; };
  }, []);

  const hoje = hojeLocal();
  const dados = tarefas.status === 'ok' ? tarefas.dados : null;
  const colunas = dados?.colunas ?? VAZIO_COLUNAS;
  const todas = dados?.tarefas ?? VAZIO_TAREFAS;
  const equipe = dados?.equipe ?? VAZIO_EQUIPE;

  const modelo = useMemo(() => {
    const concluidas = new Set(colunas.filter((c) => c.conta_como_concluida).map((c) => c.id));
    const abertas = todas.filter((t) => !concluidas.has(t.coluna_id));
    return {
      abertas,
      minhas: abertas.filter((t) => t.responsavel_id === eu.id).sort(porPrazo),
      atrasadasOuHoje: abertas.filter((t) => t.prazo !== null && t.prazo <= hoje).length,
      recentes: todas.slice().sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em)).slice(0, 4),
      nomesColuna: new Map(colunas.map((c) => [c.id, c.nome])),
      nomesEquipe: new Map(equipe.map((m) => [m.id, m.nome])),
    };
  }, [colunas, todas, equipe, eu.id, hoje]);

  const numero = (valor: number) => (tarefas.status === 'ok' ? String(valor) : tarefas.status === 'erro' ? '—' : '…');
  const projects = empreendimentos.filter((p) => `${p.nome} ${p.bairro} ${p.cidade}`.toLocaleLowerCase('pt-BR').includes(filter.trim().toLocaleLowerCase('pt-BR')));
  const primeiroNome = eu.nome.trim().split(/\s+/)[0] || eu.nome;

  return <section className="r81-dashboard r84i-inicio" aria-label="Visão geral da operação comercial Rocha">
    <CabecalhoPagina area="inicio" icone="inicio" titulo={`${saudacao}, ${primeiroNome}!`} descricao="Veja o que é seu para hoje, os prazos da equipe e os empreendimentos." />
    <section className="inicio-equipe-acoes" aria-labelledby="inicio-equipe-acoes-titulo">
      <h2 id="inicio-equipe-acoes-titulo">O que você quer fazer?</h2>
      <div className="inicio-equipe-grade">
        <Link href="/portal/central" className="inicio-equipe-vitrine"
          onPointerMove={inclinarVitrine} onPointerLeave={restaurarVitrine}>
          <div className="inicio-equipe-vitrine-texto">
            <h3>Materiais de venda</h3>
            <p>Plantas, book, vídeos e tabelas de preços dos empreendimentos Rocha.</p>
            <span className="inicio-equipe-vitrine-cta">Ver materiais <Icone nome="setaDireita" tamanho={18} /></span>
          </div>
          <div className="inicio-equipe-fachada" aria-hidden="true">
            <span className="inicio-equipe-fachada-foto">Easy Rota do Mar</span>
          </div>
        </Link>

        <ul className="inicio-equipe-atalhos">
          {ATALHOS.map(({ titulo, descricao, href, icone }) => (
            <li key={titulo}>
              <Link href={href}>
                <span className="inicio-equipe-atalho-icone"><Icone nome={icone} tamanho={22} /></span>
                <span className="inicio-equipe-atalho-texto"><strong>{titulo}</strong><small>{descricao}</small></span>
                <Icone nome="setaDireita" tamanho={19} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>

    <dl className="inicio-equipe-indicadores" aria-label="Indicadores do portal">
      <div><dt>Empreendimentos de referência</dt><dd>{empreendimentos.length}</dd></div>
      <div><dt>Categorias da biblioteca</dt><dd>{bibliotecaCategorias.length}</dd></div>
      <div>
        <dt>Tarefas em aberto</dt><dd>{numero(modelo.abertas.length)}</dd>
        {tarefas.status === 'erro' ? <dd className="inicio-equipe-indicador-nota">Não foi possível carregar</dd> : null}
      </div>
      <div><dt>Prazos até hoje</dt><dd>{numero(modelo.atrasadasOuHoje)}</dd></div>
      {corretores.status !== 'erro' ? <div>
        <dt>Corretores ativos</dt><dd>{corretores.status === 'ok' ? corretores.dados.ativos : '…'}</dd>
        {corretores.status === 'ok' ? <dd className="inicio-equipe-indicador-nota">{corretores.dados.total} cadastrados · {corretores.dados.bloqueados} bloqueados</dd> : null}
      </div> : null}
    </dl>

    <div className="r81-content-grid">
      <section className="r81-panel r81-attention" aria-labelledby="r84i-minhas"><div className="r81-panel-heading"><div><span className="r84-icone-bloco" data-area="tarefas" aria-hidden="true"><Icone nome="tarefas" tamanho={20} /></span><h2 id="r84i-minhas">Minhas tarefas</h2></div><Link href="/portal/tarefas">Ver todas <Icone nome="setaDireita" tamanho={16} /></Link></div>
        {tarefas.status === 'carregando' ? <p className="r84i-aviso">Carregando tarefas…</p>
          : tarefas.status === 'erro' ? <div className="r81-empty-state"><strong>Não foi possível carregar as tarefas agora.</strong><p>Atualize a página em alguns instantes.</p></div>
          : modelo.minhas.length ? <div className="r81-task-lines">{modelo.minhas.slice(0, 6).map((t) => {
            const coluna = modelo.nomesColuna.get(t.coluna_id);
            const detalhes = [t.empreendimento, coluna, t.prioridade === 'alta' ? 'Prioridade alta' : null].filter(Boolean).join(' · ');
            return <div key={t.id} className="r81-task-line"><span className="r81-task-check" aria-hidden="true" /><div><strong>{t.titulo}</strong><small>{detalhes || 'Geral'}</small></div><span className={t.prazo && t.prazo < hoje ? 'is-late' : ''}>{t.prazo ? dataCurta(t.prazo) : 'Sem prazo'}</span></div>;
          })}</div>
          : <div className="r81-empty-state"><span className="r84-icone-bloco r84-icone-bloco-lg" data-area="tarefas" aria-hidden="true"><Icone nome="checkCirculo" tamanho={26} /></span><strong>Nenhuma tarefa sua em aberto.</strong><p>Quando alguém da equipe passar uma tarefa para você, ela aparece aqui.</p><Link href="/portal/tarefas">Ver o quadro de tarefas</Link></div>}
      </section>
      <section className="r81-panel r81-activity" aria-labelledby="r84i-atividade"><div className="r81-panel-heading"><div><span className="r84-icone-bloco" data-area="atualizar" aria-hidden="true"><Icone nome="relogio" tamanho={20} /></span><h2 id="r84i-atividade">Atividade recente</h2></div><span>Da equipe</span></div>
        {tarefas.status === 'carregando' ? <p className="r84i-aviso">Carregando atividade…</p>
          : tarefas.status === 'erro' ? <div className="r81-empty-state"><strong>Não foi possível carregar a atividade agora.</strong><p>Atualize a página em alguns instantes.</p></div>
          : modelo.recentes.length ? <div className="r81-activity-list">{modelo.recentes.map((t) => {
            const coluna = modelo.nomesColuna.get(t.coluna_id) || 'Sem coluna';
            const responsavel = t.responsavel_id ? modelo.nomesEquipe.get(t.responsavel_id) || 'Sem responsável' : 'Sem responsável';
            return <div key={t.id} className="r81-activity-line"><span className="r81-activity-mark" /><div><strong>{t.titulo}</strong><small>{coluna} · {responsavel} · {new Date(t.atualizado_em).toLocaleDateString('pt-BR')}</small></div></div>;
          })}</div>
          : <div className="r81-empty-state"><span className="r84-icone-bloco r84-icone-bloco-lg" data-area="atualizar" aria-hidden="true"><Icone nome="relogio" tamanho={26} /></span><strong>Sem movimentações ainda.</strong><p>As tarefas criadas e atualizadas pela equipe aparecerão aqui.</p></div>}
      </section>
    </div>

    <div className="r81-section-heading"><div><h2>Empreendimentos</h2><p>Clique em um empreendimento para ver CNPJ, PIX e materiais.</p></div><Link href="/portal/central">Abrir a Central <Icone nome="setaDireita" tamanho={17} /></Link></div>
    <div className="r81-project-search"><Icone nome="busca" tamanho={18} /><input type="search" aria-label="Buscar empreendimentos" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar empreendimento, bairro ou cidade…" /></div>
    <div className="r81-project-grid">
      {projects.map((p) => <CartaoEmpreendimento key={p.id} empreendimento={p} />)}
      {projects.length === 0 && <div className="r81-empty-project">Nenhum empreendimento encontrado.</div>}
    </div>

    <div className="r81-lower-grid"><Calendar tarefas={modelo.abertas} /><section className="r81-panel r81-shortcuts"><div className="r81-panel-heading"><div><span className="r84-icone-bloco" data-area="simulador" aria-hidden="true"><Icone nome="grafico" tamanho={20} /></span><h2>Ferramentas rápidas</h2></div></div><div className="r81-shortcut-items">
        <Link href="/portal/central" data-area="central"><span className="r84-icone-bloco" aria-hidden="true"><Icone nome="predio" tamanho={20} /></span><div><strong>Central dos empreendimentos</strong><small>CNPJ, PIX, materiais e postagens</small></div><Icone nome="setaDireita" tamanho={17} /></Link>
        <Link href="/portal/biblioteca" data-area="biblioteca"><span className="r84-icone-bloco" aria-hidden="true"><Icone nome="pasta" tamanho={20} /></span><div><strong>Biblioteca digital</strong><small>Pastas e arquivos deste navegador</small></div><Icone nome="setaDireita" tamanho={17} /></Link>
        <Link href="/portal/simulador" data-area="simulador"><span className="r84-icone-bloco" aria-hidden="true"><Icone nome="grafico" tamanho={20} /></span><div><strong>Simulador de entrada</strong><small>Entrada, parcelas, INCC e proposta impressa</small></div><Icone nome="setaDireita" tamanho={17} /></Link>
        <Link href="/portal/gestao" data-area="cadastro"><span className="r84-icone-bloco" aria-hidden="true"><Icone nome="predio" tamanho={20} /></span><div><strong>Cadastro de empreendimentos</strong><small>Rascunhos e fotos nesta máquina</small></div><Icone nome="setaDireita" tamanho={17} /></Link>
        <Link href="/portal/tarefas" data-area="tarefas"><span className="r84-icone-bloco" aria-hidden="true"><Icone nome="tarefas" tamanho={20} /></span><div><strong>Quadro de tarefas</strong><small>Prioridades, prazos e andamento</small></div><Icone nome="setaDireita" tamanho={17} /></Link>
      </div><div className="r81-access-note"><Icone nome="usuarios" tamanho={21} /><p><strong>Acessos:</strong> a equipe Rocha entra com e-mail e senha. Corretores entram só com o CRECI e a UF, sem senha.</p></div></section></div>
  </section>;
}
