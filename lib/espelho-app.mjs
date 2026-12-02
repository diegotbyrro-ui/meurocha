// R90 - Tela do espelho de vendas (portal da equipe, portal do corretor e site público).
// Feita sem React de propósito: a mesma tela roda no portal e na página pública, e pode ser
// testada abrindo um HTML simples. Os componentes .tsx só montam e desmontam (ver app/_espelho).
// Nenhum dado vindo do banco é colocado como HTML: tudo entra como texto.
import { STATUS_INFO, formatarReais, lerValor, plantaDaUnidade, precoFinal, resumoEspelho, statusEfetivo } from './espelho-vendas.mjs';
import { montarPredio3D } from './espelho-predio-3d.mjs';
import { montarPredioGLB, temWebGL } from './espelho-predio-glb.mjs';
import { modeloDoEmpreendimento } from './espelho-modelos.mjs';
import { andarVizinho, andaresDoBloco, faixaDoAndar, plantaDoAndar, resumoDoAndar } from './espelho-andares.mjs';
import { centroDoPoligono, plantaDoAndarReal } from './espelho-plantas-andar.mjs';
import { montarAndar3D } from './espelho-andar-3d.mjs';
import { ARREDONDAMENTOS, colagemEmBloco, gerarPrecosPelaRegra, lerColagem, unidadesDoEscopo } from './espelho-precos.mjs';

/** SVG (planta do andar). Só atributos simples; texto entra como texto. */
function svg(tag, attrs = {}, ...filhos) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k === 'class' ? 'class' : k, String(v));
  }
  for (const f of filhos.flat()) if (f) el.append(f);
  return el;
}

/** @param {string} tag @param {Record<string, any>} [attrs] @param {...any} filhos */
function h(tag, attrs = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.setAttribute('style', v);
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k.startsWith('data-') || k.startsWith('aria-') || ['role', 'title', 'for', 'type', 'name', 'placeholder', 'inputmode', 'autocomplete', 'min', 'max', 'step', 'href', 'target', 'rel', 'src', 'alt', 'loading', 'tabindex'].includes(k)) el.setAttribute(k, String(v));
    else el[k] = v;
  }
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) el.append(f instanceof Node ? f : String(f));
  return el;
}

const NOME_ACAO = {
  preco: 'Preço alterado', reajuste: 'Reajuste aplicado', desconto: 'Desconto salvo', condicao: 'Condição salva', observacao: 'Anotação salva',
  reservar: 'Reserva feita', vender: 'Venda registrada', bloquear: 'Bloqueio feito', liberar: 'Unidade liberada', cancelar_venda: 'Venda desfeita',
  reserva_vencida: 'Reserva venceu',
};
const ROTULO_CAMPO = {
  preco_tabela: 'Preço', desconto_tipo: 'Tipo de desconto', desconto_valor: 'Desconto', condicao: 'Condição', status: 'Situação',
  motivo_bloqueio: 'Motivo', cliente: 'Cliente', corretor: 'Corretor', reserva_ate: 'Reserva até', observacao: 'Anotação',
};

const curto = (v) => {
  if (v === null || v === undefined) return '—';
  const n = Number(v);
  if (n >= 1_000_000) return `R$ ${(n / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`;
  if (n >= 1000) return `R$ ${Math.round(n / 1000).toLocaleString('pt-BR')} mil`;
  return formatarReais(n);
};
const dataHora = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
};
const area = (v) => (v === null || v === undefined ? '' : `${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} m²`);
const nomeStatus = (s) => STATUS_INFO[s]?.nome || s;
// "1 disponível", "5 disponíveis", "2 vendidos"
const contarStatus = (s, n) => {
  const nome = nomeStatus(s).toLowerCase();
  return `${n} ${n === 1 ? nome : nome.endsWith('l') ? `${nome.slice(0, -1)}is` : `${nome}s`}`;
};

/**
 * @param {HTMLElement} raiz
 * @param {{
 *   modo: 'equipe' | 'corretor' | 'publico',
 *   empreendimentoId: string,
 *   api: {
 *     carregar: () => Promise<any>,
 *     acao?: (pedido: any) => Promise<any>,
 *     precos?: (lista: { id: string, preco: number | null }[]) => Promise<any>,
 *     config?: (dados: any) => Promise<any>,
 *     historico?: (id: string) => Promise<any>,
 *   },
 *   contatoUrl?: string,
 *   simuladorUrl?: string,
 *   financeiroUrl?: string,
 *   podeSite?: boolean,
 *   atualizarACadaMs?: number,
 * }} opcoes
 */
export function montarEspelho(raiz, opcoes) {
  const modo = opcoes.modo;
  const podeEditar = modo === 'equipe' && typeof opcoes.api.acao === 'function';
  const st = {
    config: null, unidades: [], resumo: null,
    sel: new Set(), visao: 'predio', filtroTipo: '', filtroStatus: '', busca: '',
    carregando: true, erro: '', ocupado: false, plantaVista: '3d', formAberto: '', historico: null,
    usarGLB: true, // R94: prédio real (GLB) quando o empreendimento tem modelo; senão, o prédio desenhado em CSS
    andar: null, // R95: andar aberto { bloco, andar } (isolado no prédio, com a plantinha no painel)
    painelSite: false, // R100: painel "Site e vendas" aberto
    rascunho: new Map(), // R102: preços digitados/colados/gerados ainda não salvos (id -> texto)
    regra: null, // R102: última regra usada para gerar preços
    plantaGrande: false, // R96: planta do andar ampliada na tela ('imagem') ou maquete 3D ('3d', R98)
  };
  let predio = null;
  let elRegua = null;
  let timer = null;
  let toastTimer = null;
  let ativo = true;

  // ---------- Estrutura ----------
  const elResumo = h('div', { class: 'esp-resumo', 'aria-live': 'polite' });
  const elFiltros = h('div', { class: 'esp-filtros' });
  const elPalco = h('div', { class: 'esp-palco' });
  const elPainel = h('aside', { class: 'esp-painel', 'aria-label': 'Detalhes da unidade' });
  const elTip = h('div', { class: 'esp-tip', role: 'tooltip', hidden: true });
  const elToast = h('div', { class: 'esp-toast', role: 'status', hidden: true });
  // R96: planta ampliada fica fora do painel (o vidro do painel prenderia a janela dentro dele).
  const elModal = h('div', { class: 'esp-app esp-modal-planta', hidden: true });
  const app = h('div', { class: `esp-app esp-modo-${modo}` },
    h('div', { class: 'esp-topo' }, elResumo, elFiltros),
    h('div', { class: 'esp-corpo' }, elPalco, elPainel),
    elTip, elToast);
  raiz.replaceChildren(app);

  const toast = (msg, tipo = 'ok') => {
    elToast.textContent = msg;
    elToast.className = `esp-toast esp-toast-${tipo}`;
    elToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { elToast.hidden = true; }, 4200);
  };

  const unidadesComStatus = () => st.unidades.map((u) => ({ ...u, _status: modo === 'equipe' ? statusEfetivo(u) : u.status }));
  const filtroAtivo = (u) => (!st.filtroTipo || u.tipologia === st.filtroTipo) && (!st.filtroStatus || u._status === st.filtroStatus)
    && (!st.busca || String(u.numero).includes(st.busca));
  const porId = (id) => st.unidades.find((u) => u.id === id);
  const precoDe = (u) => (u.preco !== undefined ? u.preco : precoFinal(u));

  // ---------- Resumo ----------
  function desenharResumo() {
    const r = st.resumo;
    if (!r) { elResumo.replaceChildren(); return; }
    const chip = (status, n) => h('button', {
      type: 'button', class: `esp-chip esp-st-${status}`, 'aria-pressed': st.filtroStatus === status ? 'true' : 'false',
      onclick: () => { st.filtroStatus = st.filtroStatus === status ? '' : status; desenhar(); },
    }, h('i', { class: 'esp-bolinha' }), h('strong', { text: String(n) }), h('span', { text: nomeStatus(status) }));
    const chips = [chip('disponivel', r.disponivel), chip('reservado', r.reservado), chip('vendido', r.vendido)];
    if (modo === 'equipe') chips.push(chip('bloqueado', r.bloqueado));
    else if ((r.indisponivel ?? r.bloqueado ?? 0) > 0) chips.push(chip('indisponivel', r.indisponivel ?? r.bloqueado));
    const numeros = [];
    if (modo === 'equipe') {
      numeros.push(h('div', { class: 'esp-numero' }, h('strong', { text: `${r.percentualVendido.toLocaleString('pt-BR')}%` }), h('small', { text: 'vendido' })));
      numeros.push(h('div', { class: 'esp-numero' }, h('strong', { text: curto(r.vgvVendido) }), h('small', { text: 'VGV vendido' })));
      numeros.push(h('div', { class: 'esp-numero' }, h('strong', { text: curto(r.vgvDisponivel) }), h('small', { text: 'VGV disponível' })));
      if (r.semPreco) numeros.push(h('div', { class: 'esp-numero esp-numero-alerta' }, h('strong', { text: String(r.semPreco) }), h('small', { text: 'sem preço' })));
    } else {
      numeros.push(h('div', { class: 'esp-numero' }, h('strong', { text: String(r.total) }), h('small', { text: 'unidades' })));
    }
    elResumo.replaceChildren(h('div', { class: 'esp-chips', role: 'group', 'aria-label': 'Filtrar por situação' }, chips), h('div', { class: 'esp-numeros' }, numeros));
  }

  // ---------- Filtros e visão ----------
  function desenharFiltros() {
    const tipos = [...new Set(st.unidades.map((u) => u.tipologia))];
    const visao = (id, rotulo) => h('button', { type: 'button', class: 'esp-aba', 'aria-pressed': st.visao === id ? 'true' : 'false', onclick: () => { st.visao = id; desenharPalco(); desenharFiltros(); } }, rotulo);
    const sel = h('select', { class: 'esp-select', 'aria-label': 'Tipologia', onchange: (e) => { st.filtroTipo = e.target.value; desenhar(); } },
      h('option', { value: '', text: 'Todas as plantas' }),
      tipos.map((t) => {
        const livres = st.unidades.filter((u) => u.tipologia === t && (modo === 'equipe' ? statusEfetivo(u) : u.status) === 'disponivel').length;
        const o = h('option', { value: t, text: `${t} · ${livres} disponíveis` });
        if (st.filtroTipo === t) o.selected = true;
        return o;
      }));
    const busca = h('input', {
      class: 'esp-busca', type: 'search', inputmode: 'numeric', placeholder: 'Nº do apto', 'aria-label': 'Buscar apartamento pelo número', value: st.busca,
      oninput: (e) => { st.busca = e.target.value.replace(/\D/g, '').slice(0, 5); repintar(); },
    });
    elFiltros.replaceChildren(...[
      h('div', { class: 'esp-abas', role: 'group', 'aria-label': 'Forma de ver' }, visao('predio', 'Prédio 3D'), visao('tabela', 'Tabela'),
        podeEditar && opcoes.api.precos ? visao('precos', 'Preços em massa') : null),
      st.visao === 'precos' ? null : sel, st.visao === 'precos' ? null : busca,
      botaoSite(),
    ].filter(Boolean));
  }

  // ---------- R100: Site e vendas (o que a página pública mostra) ----------
  function situacaoSiteTexto(cfg) {
    if (!cfg.publicado_site) return { classe: 'fora', curto: 'Site: fora do ar', longo: 'O site não mostra a disponibilidade. Só a equipe vê, aqui no portal.' };
    if (cfg.vendas_abertas_site === false) return { classe: 'fechado', curto: 'Site: vendas fechadas', longo: 'O site mostra o prédio com tudo indisponível e o aviso "Vendas temporariamente fechadas".' };
    return { classe: 'no-ar', curto: 'Site: no ar', longo: `O site mostra a disponibilidade${cfg.exibir_precos_site ? ' com os preços das unidades disponíveis' : ', sem preços'}.` };
  }
  function botaoSite() {
    if (modo !== 'equipe' || !st.config) return null;
    const sit = situacaoSiteTexto(st.config);
    return h('button', {
      type: 'button', class: `esp-btn-site esp-site-${sit.classe}`, 'aria-pressed': st.painelSite ? 'true' : 'false', title: sit.longo,
      onclick: () => { abrirPainelSite(!st.painelSite); },
    }, h('i', { class: 'esp-bolinha', 'aria-hidden': 'true' }), sit.curto, h('span', { class: 'esp-btn-site-mais', text: ' · ajustar' }));
  }
  function abrirPainelSite(abrir = true) {
    st.painelSite = abrir;
    if (abrir) { st.sel = new Set(); st.formAberto = ''; }
    desenharFiltros(); repintar(); desenharPainel();
    if (abrir && window.matchMedia?.('(max-width: 900px)').matches) elPainel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- Palco: prédio 3D ou tabela ----------
  function desenharPalco() {
    predio?.destruir();
    predio = null;
    if (st.carregando && !st.config) { elPalco.replaceChildren(h('div', { class: 'esp-carregando', text: 'Carregando o espelho…' })); return; }
    if (st.erro && !st.config) { elPalco.replaceChildren(h('div', { class: 'esp-erro' }, h('strong', { text: 'Não deu para abrir o espelho' }), h('p', { text: st.erro }), h('button', { type: 'button', class: 'esp-btn', onclick: carregar, text: 'Tentar de novo' }))); return; }
    if (!st.config) return;
    if (st.visao === 'predio') {
      const area3d = h('div', { class: 'esp-3d' });
      const modelo = st.usarGLB ? modeloDoEmpreendimento(opcoes.empreendimentoId, st.config.blocos) : null;
      const comGLB = Boolean(modelo) && temWebGL();
      const girar = (delta) => predio?.girar?.(delta);
      const botaoCores = comGLB ? h('button', { type: 'button', title: 'Mostrar ou esconder as cores das unidades', 'aria-pressed': 'true', onclick: (ev) => { const on = predio?.alternarCores?.(); ev.currentTarget.setAttribute('aria-pressed', on ? 'true' : 'false'); ev.currentTarget.textContent = on ? 'Esconder cores' : 'Mostrar cores'; }, text: 'Esconder cores' }) : null;
      const controles = h('div', { class: 'esp-controles', role: 'group', 'aria-label': 'Câmera' },
        h('button', { type: 'button', title: 'Girar para a esquerda', 'aria-label': 'Girar para a esquerda', onclick: () => girar(-45) }, '⟲'),
        h('button', { type: 'button', title: 'Frente', onclick: () => predio?.girarPara(-18, 14), text: 'Frente' }),
        h('button', { type: 'button', title: 'Fundos', onclick: () => predio?.girarPara(162, 14), text: 'Fundos' }),
        h('button', { type: 'button', title: 'Girar para a direita', 'aria-label': 'Girar para a direita', onclick: () => girar(45) }, '⟳'),
        h('button', { type: 'button', title: 'Aproximar', 'aria-label': 'Aproximar', onclick: () => predio?.aproximar(1.2) }, '+'),
        h('button', { type: 'button', title: 'Afastar', 'aria-label': 'Afastar', onclick: () => predio?.aproximar(1 / 1.2) }, '−'),
        h('button', { type: 'button', title: 'Voltar ao início', onclick: () => predio?.centralizar(), text: 'Centralizar' }),
        botaoCores);
      elRegua = h('nav', { class: 'esp-regua', 'aria-label': 'Andares' });
      elPalco.replaceChildren(area3d, controles, h('p', { class: 'esp-dica', text: 'Arraste para girar · role ou use dois dedos para aproximar · toque no apartamento · escolha o andar na régua' }), legenda(), elRegua);
      const comuns = {
        blocos: st.config.blocos, aoClicar: (id, { multi }) => escolher(id, multi && podeEditar), aoPassar: mostrarTip,
        aoDuploClique: (id) => { const u = porId(id); if (u) abrirAndar(u.bloco, u.andar); },
      };
      predio = comGLB
        ? montarPredioGLB(area3d, { ...comuns, modelo, plantaAndar: st.config.blocos.every((b) => plantaDoAndarReal(opcoes.empreendimentoId, b)) ? plantaDoAndarReal(opcoes.empreendimentoId, st.config.blocos[0]) : null, aoFalhar: () => { st.usarGLB = false; desenharPalco(); } })
        : montarPredio3D(area3d, comuns);
      if (st.andar) predio.focarAndar?.(st.andar.bloco, st.andar.andar);
      repintar();
    } else if (st.visao === 'precos' && podeEditar && opcoes.api.precos) {
      elRegua = null;
      elPalco.replaceChildren(desenharPrecos());
    } else {
      elRegua = null;
      elPalco.replaceChildren(desenharTabela());
    }
    app.classList.toggle('esp-com-precos', st.visao === 'precos');
  }

  function legenda() {
    const lista = modo === 'equipe' ? ['disponivel', 'reservado', 'vendido', 'bloqueado'] : ['disponivel', 'reservado', 'vendido', 'indisponivel'];
    return h('ul', { class: 'esp-legenda', 'aria-label': 'Legenda de cores' }, lista.map((s) => h('li', { class: `esp-st-${s}` }, h('i', { class: 'esp-bolinha' }), nomeStatus(s))));
  }

  function desenharTabela() {
    const lista = unidadesComStatus();
    const caixa = h('div', { class: 'esp-tabelas' });
    for (const b of st.config.blocos) {
      const doBloco = lista.filter((u) => u.bloco === b.id);
      const terms = Array.from({ length: b.terminacoes }, (_, i) => i + 1);
      const tipoDaTerm = (t) => doBloco.find((u) => u.terminacao === t)?.tipologia || '';
      const titulo = h('div', { class: 'esp-tabela-titulo' }, h('h3', { text: b.nome }),
        podeEditar ? h('button', { type: 'button', class: 'esp-link', onclick: () => { fecharAndar(); escolherVarias(doBloco.map((u) => u.id)); }, text: 'Selecionar bloco inteiro' }) : null);
      const tabela = h('table', { class: 'esp-tabela', 'aria-label': `Espelho do ${b.nome}` },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Andar' }), terms.map((t) => h('th', { scope: 'col' }, h('span', { text: `Final ${String(t).padStart(2, '0')}` }), h('small', { text: tipoDaTerm(t) }))))),
        h('tbody', {}, Array.from({ length: b.andares }, (_, i) => (Number.isInteger(b.primeiro_andar) ? b.primeiro_andar : 1) + b.andares - 1 - i).map((andar) => h('tr', {},
          h('th', { scope: 'row', class: st.andar && st.andar.bloco === b.id && st.andar.andar === andar ? 'is-andar' : '' },
            h('button', { type: 'button', class: 'esp-andar', 'aria-pressed': st.andar && st.andar.bloco === b.id && st.andar.andar === andar ? 'true' : 'false', title: `Abrir o ${andar}º andar`, onclick: () => alternarAndar(b.id, andar), text: `${andar}º` })),
          terms.map((t) => {
            const u = doBloco.find((x) => x.andar === andar && x.terminacao === t);
            if (!u) return h('td', { class: 'esp-cel-vazia' });
            const classes = ['esp-cel', `esp-st-${u._status}`];
            if (st.sel.has(u.id)) classes.push('is-sel');
            if (!filtroAtivo(u)) classes.push('is-apagada');
            const p = precoDe(u);
            return h('td', {}, h('button', {
              type: 'button', class: classes.join(' '), 'aria-pressed': st.sel.has(u.id) ? 'true' : 'false',
              'aria-label': `Apartamento ${u.numero}, ${u.tipologia}, ${nomeStatus(u._status)}${p !== null && p !== undefined ? `, ${formatarReais(p)}` : ''}`,
              onclick: (ev) => escolher(u.id, podeEditar && (ev.ctrlKey || ev.metaKey || ev.shiftKey)),
            }, h('strong', { text: u.numero }), h('small', { text: u._status === 'disponivel' && p !== null && p !== undefined ? curto(p) : nomeStatus(u._status) })));
          })))),
      );
      caixa.append(h('section', {}, titulo, h('div', { class: 'esp-tabela-rolagem' }, tabela)));
    }
    caixa.append(legenda());
    caixa.append(h('p', { class: 'esp-dica', text: podeEditar ? 'Dica: clique no número do andar para abrir o andar inteiro (com ações para todos os apartamentos dele). Segure Ctrl (ou Shift) para escolher várias unidades soltas.' : 'Dica: clique no número do andar para ver todos os apartamentos dele.' }));
    return caixa;
  }

  function repintar() {
    if (predio) { predio.pintar(unidadesComStatus(), { selecionadas: st.sel, filtro: filtroAtivo }); desenharRegua(); }
    else if (st.visao === 'tabela' && st.config) elPalco.replaceChildren(desenharTabela());
    // R102: não redesenha enquanto alguém digita na tabela de preços (a atualização automática esperaria)
    else if (st.visao === 'precos' && st.config && !elPalco.contains(document.activeElement)) elPalco.replaceChildren(desenharPrecos());
  }

  // ---------- R102: Preços em massa (regra, grade tipo planilha e ações em massa) ----------
  const fmtNum = (n) => (n === null || n === undefined ? '' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  function mudancasDePreco() {
    const lista = [];
    let invalidas = 0;
    for (const [id, txt] of st.rascunho) {
      const u = porId(id);
      if (!u || statusEfetivo(u) === 'vendido') continue;
      const t = String(txt).trim();
      const valor = t === '' ? null : lerValor(t);
      if (t !== '' && valor === null) { invalidas += 1; continue; }
      const atual = u.preco_tabela === null || u.preco_tabela === undefined ? null : Number(u.preco_tabela);
      if (valor !== atual) lista.push({ id, preco: valor });
    }
    return { lista, invalidas };
  }

  function desenharPrecos() {
    const lista = st.unidades;
    const tipos = [...new Set([...lista].sort((a, b) => a.terminacao - b.terminacao).map((u) => u.tipologia))];
    const blocos = st.config.blocos;
    const cont = h('strong', { class: 'esp-precos-contador' });
    const salvar = h('button', { type: 'button', class: 'esp-btn' });
    const desfazer = h('button', { type: 'button', class: 'esp-btn esp-btn-sec', text: 'Desfazer alterações' });
    const atualizarTopo = () => {
      const { lista: m, invalidas } = mudancasDePreco();
      cont.textContent = invalidas ? `${invalidas} ${invalidas === 1 ? 'valor inválido' : 'valores inválidos'} (em vermelho)` : m.length ? `${m.length} ${m.length === 1 ? 'preço alterado' : 'preços alterados'}, ainda não salvos` : 'Nenhuma alteração';
      cont.classList.toggle('is-alerta', invalidas > 0);
      salvar.disabled = m.length === 0 || invalidas > 0;
      salvar.textContent = m.length ? `Salvar ${m.length} ${m.length === 1 ? 'preço' : 'preços'}` : 'Salvar';
      desfazer.disabled = st.rascunho.size === 0;
    };
    salvar.addEventListener('click', async () => {
      const { lista: m } = mudancasDePreco();
      if (!m.length) return;
      const r = await chamar(() => opcoes.api.precos(m), salvar);
      if (!r) return;
      const mapa = new Map((r.alteradas || []).map((u) => [u.id, u]));
      st.unidades = st.unidades.map((u) => (mapa.has(u.id) ? { ...u, ...mapa.get(u.id) } : u));
      st.resumo = resumoEspelho(st.unidades);
      st.rascunho.clear();
      const ign = (r.ignoradas || []).length;
      toast(`${mapa.size} ${mapa.size === 1 ? 'preço salvo' : 'preços salvos'}.${ign ? ` ${ign} ${ign === 1 ? 'ficou' : 'ficaram'} de fora (vendidas ou mudaram enquanto você editava).` : ''}`, mapa.size ? 'ok' : 'aviso');
      desenharResumo(); elPalco.replaceChildren(desenharPrecos());
    });
    desfazer.addEventListener('click', () => { st.rascunho.clear(); elPalco.replaceChildren(desenharPrecos()); toast('Alterações desfeitas. Nada foi salvo.'); });

    const grades = blocos.map((b) => gradePrecos(b, atualizarTopo));
    atualizarTopo();
    return h('div', { class: 'esp-precos' },
      h('div', { class: 'esp-precos-topo' },
        h('div', {}, h('h2', { text: 'Preços em massa' }), h('p', { class: 'esp-dica', text: 'Gere pela regra, digite na tabela ou cole do Excel. Nada muda no portal nem no site até você clicar em Salvar. Vendidas ficam travadas.' })),
        h('div', { class: 'esp-precos-salvar' }, cont, desfazer, salvar)),
      h('div', { class: 'esp-precos-cartoes' }, cartaoRegra(tipos, blocos, atualizarTopo), cartaoMassa(tipos, blocos)),
      grades);
  }

  function cartaoRegra(tipos, blocos, atualizarTopo) {
    const regra = st.regra || {};
    const sugestao = (tipo) => {
      // sugere o menor preço atual da planta (normalmente o do andar mais baixo)
      const ps = st.unidades.filter((u) => u.tipologia === tipo && u.preco_tabela !== null && u.preco_tabela !== undefined).map((u) => Number(u.preco_tabela));
      return ps.length ? fmtNum(Math.min(...ps)) : '';
    };
    const campos = tipos.map((t) => {
      const area = st.unidades.find((u) => u.tipologia === t)?.area_privativa;
      const inp = h('input', { class: 'esp-input', inputmode: 'decimal', placeholder: 'Ex.: 289.900,00', value: regra.base?.[t] ?? sugestao(t), 'aria-label': `Preço base da planta ${t}` });
      return { t, inp, el: h('label', { class: 'esp-campo' }, h('span', { text: `${t}${area ? ` · ${String(Number(area).toLocaleString('pt-BR'))} m²` : ''}` }), inp) };
    });
    const passo = h('input', { class: 'esp-input esp-input-curto', inputmode: 'decimal', placeholder: 'Ex.: 2.000', value: regra.porAndar?.valor ?? '' , 'aria-label': 'Acréscimo por andar' });
    const tipoPasso = h('select', { class: 'esp-select', 'aria-label': 'Acréscimo em reais ou em porcentagem' }, h('option', { value: 'valor', text: 'R$ por andar' }), h('option', { value: 'percentual', text: '% por andar' }));
    if (regra.porAndar?.tipo === 'percentual') tipoPasso.value = 'percentual';
    const deltas = blocos.slice(1).map((b) => {
      const inp = h('input', { class: 'esp-input esp-input-curto', inputmode: 'decimal', placeholder: '0', value: regra.porBloco?.[b.id] ?? '', 'aria-label': `Diferença do ${b.nome}` });
      return { b, inp, el: h('label', { class: 'esp-campo' }, h('span', { text: `Diferença do ${b.nome} (R$, pode ser negativa)` }), inp) };
    });
    const arred = h('select', { class: 'esp-select', 'aria-label': 'Arredondar' }, ARREDONDAMENTOS.map((n) => h('option', { value: String(n), text: n === 1 ? 'Sem arredondar' : `Arredondar para R$ ${n.toLocaleString('pt-BR')}` })));
    arred.value = String(regra.arredondar ?? 100);
    const soVazios = h('input', { type: 'checkbox', id: 'esp-so-vazios' });
    soVazios.checked = Boolean(regra.apenasSemPreco);
    const gerar = h('button', { type: 'button', class: 'esp-btn', text: 'Preencher a tabela' });
    gerar.addEventListener('click', () => {
      const nova = {
        base: Object.fromEntries(campos.map((c) => [c.t, c.inp.value])),
        porAndar: { tipo: tipoPasso.value, valor: passo.value },
        porBloco: Object.fromEntries(deltas.map((d) => [d.b.id, d.inp.value])),
        arredondar: Number(arred.value),
        apenasSemPreco: soVazios.checked,
        primeiroAndar: Object.fromEntries(blocos.map((b) => [b.id, Number.isInteger(b.primeiro_andar) ? b.primeiro_andar : 1])),
      };
      const r = gerarPrecosPelaRegra(st.unidades, nova);
      if (!r.ok) { toast(r.erro, 'erro'); return; }
      st.regra = nova;
      for (const [id, v] of r.precos) st.rascunho.set(id, fmtNum(v));
      elPalco.replaceChildren(desenharPrecos());
      toast(`${r.precos.size} preços preenchidos na tabela${r.semBase.length ? ` (sem preço base: ${r.semBase.join(', ')})` : ''}. Confira e clique em Salvar.`, r.precos.size ? 'ok' : 'aviso');
    });
    return h('section', { class: 'esp-cartao esp-precos-regra' },
      h('h3', { text: '1. Gerar pela regra' }),
      h('p', { class: 'esp-dica', text: 'Preço de cada planta no andar mais baixo + acréscimo por andar. Ex.: Slim 289.900 + 2.000 por andar → 13º andar = 313.900.' }),
      h('div', { class: 'esp-precos-campos' }, campos.map((c) => c.el)),
      h('div', { class: 'esp-precos-campos' },
        h('label', { class: 'esp-campo esp-campo-largo' }, h('span', { text: 'Acréscimo por andar' }), h('div', { class: 'esp-linha-campos' }, passo, tipoPasso)),
        deltas.map((d) => d.el),
        h('label', { class: 'esp-campo' }, h('span', { text: 'Arredondamento' }), arred)),
      h('label', { class: 'esp-check', for: 'esp-so-vazios' }, soVazios, h('span', { text: 'Só preencher apartamentos que ainda não têm preço' })),
      gerar);
  }

  function cartaoMassa(tipos, blocos) {
    const selBloco = h('select', { class: 'esp-select', 'aria-label': 'Bloco' }, h('option', { value: '', text: 'Todos os blocos' }), blocos.map((b) => h('option', { value: b.id, text: b.nome })));
    const selTipo = h('select', { class: 'esp-select', 'aria-label': 'Planta' }, h('option', { value: '', text: 'Todas as plantas' }), tipos.map((t) => h('option', { value: t, text: t })));
    const maxAndar = Math.max(...blocos.map((b) => (Number.isInteger(b.primeiro_andar) ? b.primeiro_andar : 1) + b.andares - 1));
    const minAndar = Math.min(...blocos.map((b) => (Number.isInteger(b.primeiro_andar) ? b.primeiro_andar : 1)));
    const de = h('input', { class: 'esp-input esp-input-curto', type: 'number', min: minAndar, max: maxAndar, value: String(minAndar), 'aria-label': 'Do andar' });
    const ate = h('input', { class: 'esp-input esp-input-curto', type: 'number', min: minAndar, max: maxAndar, value: String(maxAndar), 'aria-label': 'Até o andar' });
    const selSit = h('select', { class: 'esp-select', 'aria-label': 'Situação' }, h('option', { value: 'disponivel', text: 'Só as disponíveis' }), h('option', { value: 'nao_vendidas', text: 'Todas não vendidas' }), h('option', { value: 'bloqueado', text: 'Só as bloqueadas' }));
    const ACOES_MASSA = [
      ['desconto_percentual', 'Dar desconto em %'], ['desconto_valor', 'Dar desconto em R$'], ['desconto_nenhum', 'Tirar o desconto'],
      ['reajuste', 'Reajustar o preço em %'], ['condicao', 'Condição especial (texto)'], ['bloquear', 'Bloquear'], ['liberar', 'Liberar (voltar a disponível)'],
    ];
    const selAcao = h('select', { class: 'esp-select', 'aria-label': 'O que fazer' }, ACOES_MASSA.map(([v, t]) => h('option', { value: v, text: t })));
    const valor = h('input', { class: 'esp-input', 'aria-label': 'Valor' });
    const rotuloValor = h('span');
    const aplicar = h('button', { type: 'button', class: 'esp-btn' });
    const escopo = () => ({ bloco: selBloco.value, tipologia: selTipo.value, andarDe: Number.parseInt(de.value, 10), andarAte: Number.parseInt(ate.value, 10), situacao: selSit.value });
    const atualizar = () => {
      const a = selAcao.value;
      const precisa = !['desconto_nenhum', 'liberar'].includes(a);
      valor.hidden = !precisa; rotuloValor.hidden = !precisa;
      rotuloValor.textContent = { desconto_percentual: 'Desconto (%)', desconto_valor: 'Desconto (R$)', reajuste: 'Reajuste (%), negativo para baixar', condicao: 'Condição (aparece para corretores e no site)', bloquear: 'Motivo (só a equipe vê)' }[a] || '';
      valor.placeholder = { desconto_percentual: 'Ex.: 5', desconto_valor: 'Ex.: 10.000,00', reajuste: 'Ex.: 3,5', condicao: 'Ex.: Entrada em 60x', bloquear: 'Ex.: Aguardando nova tabela' }[a] || '';
      if (a === 'liberar' && selSit.value === 'disponivel') selSit.value = 'bloqueado';
      const n = unidadesDoEscopo(st.unidades, escopo()).length;
      aplicar.textContent = n ? `Aplicar em ${n} ${n === 1 ? 'apartamento' : 'apartamentos'}` : 'Nenhum apartamento nesse filtro';
      aplicar.disabled = n === 0;
    };
    for (const el of [selBloco, selTipo, de, ate, selSit, selAcao]) el.addEventListener('input', atualizar);
    aplicar.addEventListener('click', async () => {
      const ids = unidadesDoEscopo(st.unidades, escopo()).map((u) => u.id);
      if (!ids.length) return;
      const a = selAcao.value;
      const [acao, dados] = a === 'desconto_percentual' ? ['desconto', { tipo: 'percentual', valor: valor.value }]
        : a === 'desconto_valor' ? ['desconto', { tipo: 'valor', valor: valor.value }]
        : a === 'desconto_nenhum' ? ['desconto', { tipo: 'nenhum' }]
        : a === 'reajuste' ? ['reajuste', { percentual: valor.value }]
        : a === 'condicao' ? ['condicao', { texto: valor.value }]
        : a === 'bloquear' ? ['bloquear', { motivo: valor.value }]
        : ['liberar', {}];
      await executar(acao, { ids }, dados, aplicar);
    });
    atualizar();
    return h('section', { class: 'esp-cartao esp-precos-massa' },
      h('h3', { text: '2. Ações em massa' }),
      h('p', { class: 'esp-dica', text: 'Escolha quais apartamentos e o que fazer. Vale na hora (não precisa salvar). Vendidas nunca mudam.' }),
      h('div', { class: 'esp-precos-campos' },
        h('label', { class: 'esp-campo' }, h('span', { text: 'Bloco' }), selBloco),
        h('label', { class: 'esp-campo' }, h('span', { text: 'Planta' }), selTipo),
        h('label', { class: 'esp-campo' }, h('span', { text: 'Andares' }), h('div', { class: 'esp-linha-campos' }, de, h('span', { text: 'até' }), ate)),
        h('label', { class: 'esp-campo' }, h('span', { text: 'Quais' }), selSit)),
      h('div', { class: 'esp-precos-campos' },
        h('label', { class: 'esp-campo' }, h('span', { text: 'O que fazer' }), selAcao),
        h('label', { class: 'esp-campo esp-campo-largo' }, rotuloValor, valor)),
      aplicar);
  }

  function gradePrecos(b, atualizarTopo) {
    const doBloco = st.unidades.filter((u) => u.bloco === b.id);
    const andares = andaresDoBloco(b);
    const finais = Array.from({ length: b.terminacoes }, (_, i) => i + 1);
    const tipoDoFinal = (t) => doBloco.find((u) => u.terminacao === t)?.tipologia || '';
    const celulas = []; // [linha][coluna] -> input
    const marcar = (inp, u) => {
      const t = inp.value.trim();
      const v = t === '' ? null : lerValor(t);
      const atual = u.preco_tabela === null || u.preco_tabela === undefined ? null : Number(u.preco_tabela);
      inp.classList.toggle('is-invalida', t !== '' && v === null);
      inp.classList.toggle('is-alterada', !(t !== '' && v === null) && v !== atual);
    };
    const linhas = andares.map((andar, li) => {
      celulas[li] = [];
      return h('tr', {},
        h('th', { scope: 'row', text: `${andar}º` }),
        finais.map((t, ci) => {
          const u = doBloco.find((x) => x.andar === andar && x.terminacao === t);
          if (!u) { celulas[li][ci] = null; return h('td', { class: 'esp-preco-vazio' }); }
          const s = statusEfetivo(u);
          const vendido = s === 'vendido';
          const inp = h('input', {
            class: `esp-preco-cel esp-st-${s}`, inputmode: 'decimal', 'data-l': li, 'data-c': ci, disabled: vendido,
            value: st.rascunho.has(u.id) ? st.rascunho.get(u.id) : fmtNum(u.preco_tabela),
            placeholder: vendido ? 'vendido' : '—', title: `${b.nome} · Apto ${u.numero} · ${u.tipologia} · ${nomeStatus(s)}${vendido ? ' (preço travado)' : ''}`,
            'aria-label': `Preço do apartamento ${u.numero}`,
          });
          celulas[li][ci] = vendido ? null : inp;
          marcar(inp, u);
          inp.addEventListener('input', () => { st.rascunho.set(u.id, inp.value); marcar(inp, u); atualizarTopo(); });
          inp.addEventListener('blur', () => {
            const v = lerValor(inp.value.trim());
            if (v !== null && inp.value.trim() !== '') { inp.value = fmtNum(v); if (st.rascunho.has(u.id)) st.rascunho.set(u.id, inp.value); }
          });
          inp.addEventListener('keydown', (ev) => {
            const mover = { ArrowDown: [1, 0], Enter: [1, 0], ArrowUp: [-1, 0] }[ev.key];
            if (!mover) return;
            ev.preventDefault();
            for (let l = li + mover[0]; l >= 0 && l < andares.length; l += mover[0]) { const alvo = celulas[l]?.[ci]; if (alvo) { alvo.focus(); alvo.select(); break; } }
          });
          inp.addEventListener('paste', (ev) => {
            const texto = ev.clipboardData?.getData('text') || '';
            if (!colagemEmBloco(texto)) return;
            ev.preventDefault();
            const m = lerColagem(texto);
            let ok = 0, ruins = 0;
            m.forEach((linha, i) => linha.forEach((v, j) => {
              const alvo = celulas[li + i]?.[ci + j];
              if (!alvo || v === null) return;
              if (v === undefined) { ruins += 1; return; }
              const un = doBloco.find((x) => x.andar === andares[li + i] && x.terminacao === finais[ci + j]);
              if (!un) return;
              alvo.value = fmtNum(v);
              st.rascunho.set(un.id, alvo.value);
              marcar(alvo, un);
              ok += 1;
            }));
            atualizarTopo();
            toast(`${ok} ${ok === 1 ? 'preço colado' : 'preços colados'}${ruins ? `; ${ruins} ${ruins === 1 ? 'célula ilegível ficou' : 'células ilegíveis ficaram'} de fora` : ''}. Confira e clique em Salvar.`, ok ? 'ok' : 'aviso');
          });
          return h('td', { class: vendido ? 'is-vendida' : '' }, inp);
        }));
    });
    return h('section', { class: 'esp-cartao esp-precos-grade' },
      h('h3', { text: `3. Tabela — ${b.nome}` }),
      h('p', { class: 'esp-dica', text: 'Digite ou cole (Ctrl+V) um bloco de valores copiado do Excel a partir da célula clicada. Enter desce para o andar de baixo. Amarelo = alterado, ainda não salvo.' }),
      h('div', { class: 'esp-precos-rolagem' },
        h('table', { class: 'esp-precos-tabela' },
          h('thead', {}, h('tr', {}, h('th', { text: 'Andar' }), finais.map((t) => h('th', {}, h('span', { text: `Final ${t}` }), h('small', { text: tipoDoFinal(t) }))))),
          h('tbody', {}, linhas))));
  }

  // ---------- R95: régua de andares (ao lado do prédio) ----------
  function desenharRegua() {
    if (!elRegua || !st.config) return;
    const foco = document.activeElement?.closest?.('.esp-regua') ? document.activeElement.getAttribute('data-k') : null;
    const lista = unidadesComStatus();
    const colunas = st.config.blocos.map((b) => {
      const doBloco = lista.filter((u) => u.bloco === b.id);
      const sigla = String(b.nome || b.id).replace(/^bloco\s+/i, '');
      return h('div', { class: 'esp-regua-bloco' },
        h('span', { class: 'esp-regua-nome', title: b.nome, text: sigla }),
        h('div', { class: 'esp-regua-andares' }, andaresDoBloco(b).map((andar) => {
          const doAndar = doBloco.filter((u) => u.andar === andar);
          const r = resumoDoAndar(doAndar);
          const aberto = st.andar && st.andar.bloco === b.id && st.andar.andar === andar;
          return h('button', {
            type: 'button', class: `esp-regua-andar${aberto ? ' is-aberto' : ''}`, 'data-k': `${b.id}|${andar}`, 'aria-pressed': aberto ? 'true' : 'false',
            title: `${b.nome} · ${andar}º andar: ${r.disponivel} ${r.disponivel === 1 ? 'disponível' : 'disponíveis'} de ${r.total}`,
            onclick: () => alternarAndar(b.id, andar),
            onmouseenter: () => predio?.realcarAndar?.(b.id, andar), onmouseleave: () => predio?.realcarAndar?.(null),
            onfocus: (ev) => { if (ev.currentTarget.matches?.(':focus-visible')) predio?.realcarAndar?.(b.id, andar); }, onblur: () => predio?.realcarAndar?.(null),
          }, h('span', { class: 'esp-regua-num', text: `${andar}º` }),
          h('span', { class: 'esp-regua-faixa', 'aria-hidden': 'true' }, faixaDoAndar(doAndar, b.terminacoes).map((s) => h('i', { class: s ? `esp-st-${s}` : 'esp-regua-vazio' }))));
        })));
    });
    elRegua.replaceChildren(...colunas);
    if (foco) elRegua.querySelector(`[data-k="${foco}"]`)?.focus();
  }

  function abrirAndar(bloco, andar) {
    if (st.painelSite) { st.painelSite = false; desenharFiltros(); }
    st.andar = { bloco, andar };
    st.sel = new Set(); st.formAberto = ''; st.historico = null;
    elTip.hidden = true;
    predio?.focarAndar?.(bloco, andar);
    repintar(); desenharPainel();
  }
  function fecharAndar() {
    if (!st.andar) return;
    predio?.realcarAndar?.(null);
    st.andar = null; st.formAberto = ''; st.plantaGrande = false;
    predio?.focarAndar?.(null);
    repintar(); desenharPainel();
  }
  function alternarAndar(bloco, andar) {
    if (st.andar && st.andar.bloco === bloco && st.andar.andar === andar && st.sel.size === 0) fecharAndar();
    else abrirAndar(bloco, andar);
  }

  function mostrarTip(id, x, y) {
    const u = id ? porId(id) : null;
    if (!u) { elTip.hidden = true; return; }
    const s = modo === 'equipe' ? statusEfetivo(u) : u.status;
    const p = precoDe(u);
    elTip.replaceChildren(
      h('strong', { text: `${blocoNome(u.bloco)} · Apto ${u.numero}` }),
      h('span', { text: `${u.tipologia}${u.area_privativa ? ` · ${area(u.area_privativa)}` : ''}` }),
      h('span', { class: `esp-tip-st esp-st-${s}` }, h('i', { class: 'esp-bolinha' }), nomeStatus(s), s === 'disponivel' && p !== null && p !== undefined ? ` · ${formatarReais(p)}` : ''),
    );
    const r = app.getBoundingClientRect();
    elTip.style.left = `${x - r.left + 14}px`;
    elTip.style.top = `${y - r.top + 14}px`;
    elTip.hidden = false;
  }

  const blocoNome = (id) => st.config?.blocos.find((b) => b.id === id)?.nome || `Bloco ${id}`;

  // ---------- Seleção ----------
  function escolher(id, multi) {
    if (st.painelSite) { st.painelSite = false; desenharFiltros(); }
    const alvo = porId(id);
    if (st.andar && alvo && !multi && (alvo.bloco !== st.andar.bloco || alvo.andar !== st.andar.andar)) { st.andar = null; predio?.focarAndar?.(null); }
    if (multi) { if (st.sel.has(id)) st.sel.delete(id); else st.sel.add(id); }
    else if (st.sel.size === 1 && st.sel.has(id)) st.sel.clear();
    else st.sel = new Set([id]);
    st.formAberto = ''; st.historico = null; st.plantaVista = '3d';
    elTip.hidden = true;
    repintar();
    desenharPainel();
    if (window.matchMedia?.('(max-width: 900px)').matches && st.sel.size) elPainel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function escolherVarias(ids) {
    st.sel = new Set(ids); st.formAberto = ''; st.historico = null;
    repintar(); desenharPainel();
  }

  // ---------- Painel lateral ----------
  function desenharPainel() {
    if (!st.config) { elPainel.replaceChildren(); return; }
    const ids = [...st.sel].filter((id) => porId(id));
    desenharModal();
    if (ids.length === 0 && st.painelSite && modo === 'equipe') elPainel.replaceChildren(...painelSite());
    else if (ids.length === 0 && st.andar) elPainel.replaceChildren(...painelAndar(st.andar.bloco, st.andar.andar));
    else if (ids.length === 0) elPainel.replaceChildren(...painelVazio());
    else if (ids.length === 1) elPainel.replaceChildren(...painelUnidade(porId(ids[0])));
    else elPainel.replaceChildren(...painelVarias(ids.map(porId)));
  }

  function painelVazio() {
    const partes = [h('div', { class: 'esp-painel-vazio' },
      h('span', { class: 'esp-icone-grande', 'aria-hidden': 'true', text: '▦' }),
      h('h2', { text: st.config.nome }),
      h('p', { text: modo === 'publico' ? 'Toque em um apartamento para ver a planta, a situação e os detalhes.' : 'Clique em um apartamento no prédio ou na tabela para ver a planta, o preço e as ações.' }))];
    if (modo === 'equipe') {
      const sit = situacaoSiteTexto(st.config);
      partes.push(h('section', { class: `esp-cartao esp-site-resumo esp-site-${sit.classe}` },
        h('h3', {}, h('i', { class: 'esp-bolinha', 'aria-hidden': 'true' }), sit.curto),
        h('p', { text: sit.longo }),
        h('button', { type: 'button', class: 'esp-btn esp-btn-sec', onclick: () => abrirPainelSite(true), text: opcoes.podeSite ? 'Ajustar site e vendas' : 'Ver regras do site' })));
    }
    if (modo === 'publico' && st.config.vendas_abertas_site === false) {
      partes.push(h('p', { class: 'esp-aviso-vendas', role: 'status', text: 'Vendas temporariamente fechadas. Fale com um corretor para saber quando abrem.' }));
    }
    if (modo === 'publico' && opcoes.contatoUrl) partes.push(h('a', { class: 'esp-btn', href: opcoes.contatoUrl, target: '_blank', rel: 'noopener', text: 'Falar com um corretor' }));
    return partes;
  }

  function painelSite() {
    const cfg = st.config;
    const podeSite = Boolean(opcoes.podeSite) && Boolean(opcoes.api.config);
    const sit = situacaoSiteTexto(cfg);
    const chave = (id, rotulo, ajuda, valor) => {
      const inp = h('input', { type: 'checkbox', id, role: 'switch', disabled: !podeSite });
      inp.checked = Boolean(valor);
      const el = h('label', { class: `esp-chave${podeSite ? '' : ' is-travada'}`, for: id },
        inp, h('span', { class: 'esp-chave-trilho', 'aria-hidden': 'true' }),
        h('span', { class: 'esp-chave-texto' }, h('strong', { text: rotulo }), h('small', { text: ajuda })));
      return { el, inp };
    };
    const pub = chave('esp-site-pub', 'Mostrar a disponibilidade no site', 'Liga o botão "Disponibilidade" na apresentação e a página com o prédio 3D. Desligado: só a equipe vê, aqui no portal.', cfg.publicado_site);
    const vend = chave('esp-site-vendas', 'Vendas abertas', 'Fechadas: no site, tudo que não foi vendido aparece como indisponível, com o aviso "Vendas temporariamente fechadas". Aqui no portal nada muda.', cfg.vendas_abertas_site !== false);
    const prec = chave('esp-site-precos', 'Mostrar preços no site', 'Só das unidades disponíveis, já com desconto. Desligado: o site mostra só a situação de cada apartamento.', cfg.exibir_precos_site);
    const atualizarTravas = () => { vend.inp.disabled = !podeSite || !pub.inp.checked; prec.inp.disabled = !podeSite || !pub.inp.checked || !vend.inp.checked; };
    pub.inp.addEventListener('change', atualizarTravas);
    vend.inp.addEventListener('change', atualizarTravas);
    atualizarTravas();
    const horas = h('input', { type: 'number', id: 'esp-horas', min: 1, max: 720, step: 1, value: String(cfg.reserva_horas_padrao ?? 48), class: 'esp-input esp-input-curto', disabled: !opcoes.api.config });
    const salvar = h('button', { type: 'button', class: 'esp-btn', text: 'Salvar', disabled: !opcoes.api.config });
    salvar.addEventListener('click', async () => {
      const dados = { reserva_horas_padrao: Number(horas.value) };
      if (podeSite) Object.assign(dados, { publicado_site: pub.inp.checked, vendas_abertas_site: vend.inp.checked, exibir_precos_site: prec.inp.checked });
      const r = await chamar(() => opcoes.api.config(dados), salvar);
      if (r) {
        st.config = { ...st.config, ...r.config };
        const novo = situacaoSiteTexto(st.config);
        toast(podeSite ? `Salvo. ${novo.longo}` : 'Prazo da reserva salvo.');
        desenharFiltros(); desenharPainel();
      }
    });
    const verSite = cfg.publicado_site && opcoes.empreendimentoId === 'easy-rota-do-mar'
      ? h('a', { class: 'esp-link', href: '/experiencia/easy-rota-do-mar/disponibilidade', target: '_blank', rel: 'noopener', text: 'Ver como o cliente vê ↗' })
      : null;
    return [
      h('header', { class: 'esp-painel-topo' },
        h('div', {}, h('small', { text: st.config.nome }), h('h2', { text: 'Site e vendas' })),
        h('button', { type: 'button', class: 'esp-fechar', 'aria-label': 'Fechar', onclick: () => abrirPainelSite(false), text: '×' })),
      h('p', { class: `esp-site-agora esp-site-${sit.classe}` }, h('i', { class: 'esp-bolinha', 'aria-hidden': 'true' }), h('span', {}, h('strong', { text: 'Agora: ' }), sit.longo)),
      verSite,
      h('section', { class: 'esp-cartao esp-site-chaves' },
        h('h3', { text: 'O que o site mostra' }),
        pub.el, vend.el, prec.el,
        podeSite ? null : h('p', { class: 'esp-dica', text: 'Só a diretoria muda o que aparece no site. Peça a quem é da diretoria.' })),
      h('section', { class: 'esp-cartao' },
        h('h3', { text: 'Reservas' }),
        h('label', { class: 'esp-campo', for: 'esp-horas' }, h('span', { text: 'Prazo padrão da reserva (horas)' }), horas)),
      opcoes.api.config ? salvar : h('p', { class: 'esp-dica', text: 'Você pode ver estas regras, mas não mudar.' }),
      h('p', { class: 'esp-dica', text: 'Preços, descontos, reservas, vendas e bloqueios de cada apartamento ou andar aparecem no site em segundos (se ele estiver no ar).' }),
    ].filter(Boolean);
  }

  function linha(rotulo, valor, classe) {
    return h('div', { class: `esp-linha ${classe || ''}` }, h('dt', { text: rotulo }), h('dd', {}, valor));
  }

  function painelUnidade(u) {
    const s = modo === 'equipe' ? statusEfetivo(u) : u.status;
    const planta = plantaDaUnidade(opcoes.empreendimentoId, u);
    const p = precoDe(u);
    const partes = [];
    partes.push(h('header', { class: 'esp-painel-topo' },
      h('div', {},
        h('small', { text: `${blocoNome(u.bloco)} · ${u.andar}º andar` }),
        h('h2', { text: `Apto ${u.numero}` })),
      h('span', { class: `esp-selo esp-st-${s}` }, h('i', { class: 'esp-bolinha' }), nomeStatus(s)),
      h('button', { type: 'button', class: 'esp-fechar', 'aria-label': 'Fechar', onclick: () => escolherVarias([]), text: '×' })));

    if (st.andar && st.andar.bloco === u.bloco && st.andar.andar === u.andar) {
      partes.splice(0, 0, h('button', { type: 'button', class: 'esp-link esp-voltar', onclick: () => escolherVarias([]), text: `← Voltar ao ${u.andar}º andar` }));
    }
    if (planta) partes.push(blocoPlanta(planta, u));

    const dl = h('dl', { class: 'esp-dados' },
      linha('Planta', `${u.tipologia}${planta ? ` · ${planta.quartos}` : ''}`),
      u.area_privativa ? linha('Área privativa', area(u.area_privativa)) : null,
      planta ? linha('Vagas', planta.vagas) : null);
    if (modo === 'equipe') {
      dl.append(linha('Preço de tabela', formatarReais(u.preco_tabela)));
      if (u.desconto_tipo !== 'nenhum') dl.append(linha('Desconto', u.desconto_tipo === 'percentual' ? `${Number(u.desconto_valor).toLocaleString('pt-BR')}%` : formatarReais(u.desconto_valor)));
      dl.append(linha('Preço final', h('strong', { class: 'esp-preco', text: formatarReais(p) }), 'esp-linha-destaque'));
    } else if (s === 'disponivel' && p !== null && p !== undefined) {
      if (u.desconto_tipo && u.desconto_tipo !== 'nenhum' && u.preco_tabela) dl.append(linha('De', h('s', { text: formatarReais(u.preco_tabela) })));
      dl.append(linha(u.desconto_tipo && u.desconto_tipo !== 'nenhum' ? 'Por' : 'Valor', h('strong', { class: 'esp-preco', text: formatarReais(p) }), 'esp-linha-destaque'));
    } else if (s === 'disponivel') dl.append(linha('Valor', 'Sob consulta'));
    if (u.condicao) dl.append(linha('Condição', h('span', { class: 'esp-condicao', text: u.condicao })));
    if (s === 'reservado' && u.reserva_ate) dl.append(linha('Reservado até', dataHora(u.reserva_ate)));
    if (modo === 'equipe') {
      if (s === 'reservado' || s === 'vendido') {
        if (u.cliente) dl.append(linha('Cliente', u.cliente));
        if (u.corretor) dl.append(linha('Corretor', u.corretor));
      }
      if (s === 'bloqueado' && u.motivo_bloqueio) dl.append(linha('Motivo do bloqueio', u.motivo_bloqueio));
      if (u.observacao) dl.append(linha('Anotação interna', u.observacao));
    }
    partes.push(dl);

    if (!podeEditar && !(st.andar && st.andar.bloco === u.bloco && st.andar.andar === u.andar)) {
      partes.push(h('button', { type: 'button', class: 'esp-link', onclick: () => abrirAndar(u.bloco, u.andar), text: `Ver os apartamentos do ${u.andar}º andar` }));
    }
    if (podeEditar) partes.push(acoesUnidade(u, s));
    else if (modo === 'corretor' && s === 'disponivel' && opcoes.simuladorUrl) partes.push(h('a', { class: 'esp-btn', href: opcoes.simuladorUrl, text: 'Simular a entrada' }));
    else if (modo === 'publico' && opcoes.contatoUrl) partes.push(h('a', { class: 'esp-btn', href: opcoes.contatoUrl, target: '_blank', rel: 'noopener', text: s === 'disponivel' ? 'Tenho interesse' : 'Ver outras opções com um corretor' }));
    return partes;
  }

  function blocoPlanta(planta, u) {
    const img = h('img', { src: st.plantaVista === '3d' ? planta.p3d : planta.baixa, alt: `Planta ${st.plantaVista === '3d' ? '3D' : 'baixa'} ${u.tipologia}`, loading: 'lazy', draggable: false });
    const mesa = h('div', { class: 'esp-planta-mesa' }, img);
    const caixa = h('div', { class: 'esp-planta', 'data-vista': st.plantaVista }, mesa);
    // Arrastar gira a maquete da planta 3D; na planta baixa fica parada.
    if (st.plantaVista === '3d') {
      let giro = 0, incl = 38, ini = null;
      const aplicar = () => { mesa.style.transform = `rotateX(${incl}deg) rotateZ(${giro}deg)`; };
      aplicar();
      caixa.addEventListener('pointerdown', (ev) => { ini = { x: ev.clientX, y: ev.clientY, giro, incl }; caixa.setPointerCapture?.(ev.pointerId); });
      caixa.addEventListener('pointermove', (ev) => {
        if (!ini) return;
        giro = ini.giro + (ev.clientX - ini.x) * 0.4;
        incl = Math.min(Math.max(ini.incl + (ev.clientY - ini.y) * 0.2, 0), 60);
        aplicar();
      });
      const fim = () => { ini = null; };
      caixa.addEventListener('pointerup', fim);
      caixa.addEventListener('pointercancel', fim);
    }
    const aba = (id, rotulo) => h('button', { type: 'button', class: 'esp-aba', 'aria-pressed': st.plantaVista === id ? 'true' : 'false', onclick: () => { st.plantaVista = id; desenharPainel(); }, text: rotulo });
    return h('section', { class: 'esp-planta-bloco' },
      h('div', { class: 'esp-abas esp-abas-planta', role: 'group', 'aria-label': 'Planta' }, aba('3d', 'Planta 3D'), aba('baixa', 'Planta baixa'),
        h('a', { class: 'esp-link', href: st.plantaVista === '3d' ? planta.p3d : planta.baixa, target: '_blank', rel: 'noopener', text: 'Ampliar' })),
      caixa,
      st.plantaVista === '3d' ? h('small', { class: 'esp-dica', text: 'Arraste a planta para girar. Imagem ilustrativa.' }) : h('small', { class: 'esp-dica', text: 'Planta ilustrativa. Medidas no memorial descritivo.' }));
  }

  // ---------- Ações da equipe ----------
  function botaoAcao(id, rotulo, classe = 'esp-btn-sec') {
    return h('button', { type: 'button', class: `esp-btn ${classe}`, 'aria-expanded': st.formAberto === id ? 'true' : 'false', onclick: () => { st.formAberto = st.formAberto === id ? '' : id; desenharPainel(); }, text: rotulo });
  }

  function acoesUnidade(u, s) {
    const alvo = { ids: [u.id] };
    const botoes = [];
    if (s === 'disponivel') botoes.push(botaoAcao('reservar', 'Reservar', 'esp-btn-res'), botaoAcao('vender', 'Registrar venda', 'esp-btn-ven'), botaoAcao('bloquear', 'Bloquear'));
    if (s === 'reservado') botoes.push(botaoAcao('vender', 'Converter em venda', 'esp-btn-ven'), botaoAcao('liberar', 'Cancelar reserva'));
    if (s === 'bloqueado') botoes.push(botaoAcao('liberar', 'Liberar para venda', 'esp-btn-disp'));
    if (s === 'vendido') botoes.push(botaoAcao('cancelar_venda', 'Desfazer venda (distrato)'));
    botoes.push(botaoAcao('preco', 'Preço'), botaoAcao('desconto', 'Desconto'), botaoAcao('condicao', 'Condição'), botaoAcao('observacao', 'Anotação'));
    const secao = h('section', { class: 'esp-acoes' }, h('h3', { text: 'Ações' }), h('div', { class: 'esp-botoes' }, botoes));
    if (st.formAberto) secao.append(formulario(st.formAberto, alvo, u));
    secao.append(h('div', { class: 'esp-atalhos' },
      st.andar && st.andar.bloco === u.bloco && st.andar.andar === u.andar ? null
        : h('button', { type: 'button', class: 'esp-link', onclick: () => abrirAndar(u.bloco, u.andar), text: `Abrir o ${u.andar}º andar inteiro` }),
      opcoes.api.historico ? h('button', { type: 'button', class: 'esp-link', onclick: () => abrirHistorico(u.id), text: 'Ver histórico' }) : null,
      opcoes.financeiroUrl && s !== 'bloqueado' ? h('a', { class: 'esp-link', href: `${opcoes.financeiroUrl}?emp=${encodeURIComponent(opcoes.empreendimentoId)}&unidade=${encodeURIComponent(u.id)}`, text: s === 'vendido' ? 'Contrato no financeiro' : 'Fazer contrato' }) : null));
    if (st.historico && st.historico.id === u.id) secao.append(listaHistorico(st.historico.itens));
    return secao;
  }

  function painelVarias(lista) {
    const cont = { disponivel: 0, reservado: 0, vendido: 0, bloqueado: 0 };
    for (const u of lista) cont[statusEfetivo(u)] += 1;
    const andares = [...new Set(lista.map((u) => `${blocoNome(u.bloco)} · ${u.andar}º`))];
    const secao = acoesLote(lista, 'Ações em lote');
    return [
      h('header', { class: 'esp-painel-topo' },
        h('div', {}, h('small', { text: andares.length <= 3 ? andares.join(', ') : `${andares.length} andares` }), h('h2', { text: `${lista.length} unidades` })),
        h('button', { type: 'button', class: 'esp-fechar', 'aria-label': 'Limpar seleção', onclick: () => escolherVarias([]), text: '×' })),
      h('ul', { class: 'esp-contagem' }, Object.entries(cont).filter(([, n]) => n).map(([k, n]) => h('li', { class: `esp-st-${k}` }, h('i', { class: 'esp-bolinha' }), contarStatus(k, n)))),
      h('p', { class: 'esp-dica', text: 'Vendidas não mudam de preço nem de situação. Reservadas precisam ser liberadas antes de bloquear.' }),
      secao,
    ];
  }

  function acoesLote(lista, titulo, rotulos = {}) {
    const alvo = { ids: lista.map((u) => u.id) };
    const botoes = h('div', { class: 'esp-botoes' },
      botaoAcao('reajuste', 'Reajuste %', 'esp-btn-pri'), botaoAcao('preco', 'Mesmo preço'), botaoAcao('desconto', 'Desconto'), botaoAcao('condicao', 'Condição'),
      botaoAcao('bloquear', rotulos.bloquear || 'Bloquear todas'), botaoAcao('liberar', rotulos.liberar || 'Liberar todas', 'esp-btn-disp'));
    const secao = h('section', { class: 'esp-acoes' }, h('h3', { text: titulo }), botoes);
    if (st.formAberto) secao.append(formulario(st.formAberto, alvo, null));
    return secao;
  }

  // ---------- R95: painel do andar ----------
  function painelAndar(blocoId, andar) {
    const b = st.config.blocos.find((x) => x.id === blocoId);
    if (!b) return painelVazio();
    const lista = unidadesComStatus().filter((u) => u.bloco === blocoId && u.andar === andar);
    const r = resumoDoAndar(lista, precoDe);
    const porFinal = new Map(lista.map((u) => [u.terminacao, u]));
    const acima = andarVizinho(b, andar, 1), abaixo = andarVizinho(b, andar, -1);
    const outro = st.config.blocos.length > 1 ? st.config.blocos.find((x) => x.id !== blocoId && andaresDoBloco(x).includes(andar)) : null;

    const celula = (t) => {
      const u = porFinal.get(t);
      if (!u) return h('div', { class: 'esp-andar-un esp-andar-un-vazia' });
      const p = precoDe(u);
      const classes = ['esp-andar-un', `esp-st-${u._status}`];
      if (!filtroAtivo(u)) classes.push('is-apagada');
      const mostraPreco = u._status === 'disponivel' && p !== null && p !== undefined;
      return h('button', {
        type: 'button', class: classes.join(' '),
        'aria-label': `Apartamento ${u.numero}, ${u.tipologia}, ${nomeStatus(u._status)}${mostraPreco ? `, ${formatarReais(p)}` : ''}`,
        onclick: () => escolher(u.id, false),
      }, h('strong', { text: u.numero }), h('small', { text: u.tipologia }),
      h('span', { class: 'esp-andar-un-st' }, h('i', { class: 'esp-bolinha' }), mostraPreco ? curto(p) : nomeStatus(u._status)));
    };
    const { fundos, frente } = plantaDoAndar(b.terminacoes);
    const linhaPlanta = (finais) => h('div', { class: 'esp-andar-linha', style: `grid-template-columns:repeat(${Math.max(finais.length, 1)},minmax(0,1fr))` }, finais.map(celula));
    const real = plantaDoAndarReal(opcoes.empreendimentoId, b);

    const partes = [
      h('header', { class: 'esp-painel-topo' },
        h('div', {}, h('small', { text: b.nome }), h('h2', { text: `${andar}º andar` })),
        h('div', { class: 'esp-andar-nav', role: 'group', 'aria-label': 'Trocar de andar' },
          h('button', { type: 'button', class: 'esp-btn esp-btn-sec', title: 'Andar de cima', 'aria-label': 'Andar de cima', disabled: acima === null, onclick: () => abrirAndar(blocoId, acima), text: '▲' }),
          h('button', { type: 'button', class: 'esp-btn esp-btn-sec', title: 'Andar de baixo', 'aria-label': 'Andar de baixo', disabled: abaixo === null, onclick: () => abrirAndar(blocoId, abaixo), text: '▼' })),
        h('button', { type: 'button', class: 'esp-fechar', 'aria-label': 'Ver o prédio inteiro', title: 'Ver o prédio inteiro', onclick: fecharAndar, text: '×' })),
      h('ul', { class: 'esp-contagem' }, ['disponivel', 'reservado', 'vendido', 'bloqueado', 'indisponivel'].filter((k) => r[k]).map((k) => h('li', { class: `esp-st-${k}` }, h('i', { class: 'esp-bolinha' }), contarStatus(k, r[k])))),
    ];
    if (r.menorPreco !== null) partes.push(h('p', { class: 'esp-andar-apartir' }, 'Disponíveis a partir de ', h('strong', { text: formatarReais(r.menorPreco) })));
    if (real) partes.push(plantaRealDoAndar(real, porFinal, andar));
    partes.push(h('section', { class: `esp-andar-planta${real ? ' esp-andar-planta-lista' : ''}`, 'aria-label': `Apartamentos do ${andar}º andar` },
      fundos.length && !real ? h('small', { class: 'esp-andar-lado', text: 'Fundos' }) : null,
      fundos.length ? linhaPlanta(fundos) : null,
      real ? null : h('div', { class: 'esp-andar-hall', text: 'Hall · elevadores · escada' }),
      linhaPlanta(frente),
      real ? null : h('small', { class: 'esp-andar-lado', text: 'Frente' })));
    partes.push(h('p', { class: 'esp-dica', text: 'Toque num apartamento (na planta ou na lista) para ver a planta dele, o preço e as ações.' }));
    if (outro) partes.push(h('button', { type: 'button', class: 'esp-link', onclick: () => abrirAndar(outro.id, andar), text: `Ver o ${andar}º andar do ${outro.nome}` }));
    if (podeEditar) {
      partes.push(acoesLote(lista, `Ações no ${andar}º andar inteiro`, { bloquear: 'Bloquear o andar', liberar: 'Liberar o andar' }));
      partes.push(h('p', { class: 'esp-dica', text: 'Vendidas não mudam de preço nem de situação. Reservadas precisam ser liberadas antes de bloquear.' }));
    } else if (modo === 'publico' && opcoes.contatoUrl && r.disponivel) {
      partes.push(h('a', { class: 'esp-btn', href: opcoes.contatoUrl, target: '_blank', rel: 'noopener', text: 'Falar com um corretor' }));
    }
    return partes;
  }

  // R96: planta real do pavimento, com cada apartamento colorido pela situação e clicável.
  function plantaRealDoAndar(real, porFinal, andar, grande = false) {
    const W = real.largura, H = real.altura;
    const camada = svg('svg', { class: 'esp-andar-real-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'group', 'aria-label': `Planta do ${andar}º andar` });
    for (const [t, pts] of Object.entries(real.unidades)) {
      const u = porFinal.get(Number(t));
      if (!u) continue;
      const p = precoDe(u);
      const mostraPreco = u._status === 'disponivel' && p !== null && p !== undefined;
      const rotulo = `Apartamento ${u.numero}, ${u.tipologia}, ${nomeStatus(u._status)}${mostraPreco ? `, ${formatarReais(p)}` : ''}`;
      const [cx, cy] = centroDoPoligono(pts);
      const abrir = () => { st.plantaGrande = false; escolher(u.id, false); };
      const classes = ['esp-andar-real-un', `esp-st-${u._status}`];
      if (!filtroAtivo(u)) classes.push('is-apagada');
      camada.append(svg('g', {
        class: classes.join(' '), tabindex: 0, role: 'button', 'aria-label': rotulo,
        onclick: abrir, onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(); } },
        onmouseenter: (ev) => mostrarTip(u.id, ev.clientX, ev.clientY), onmousemove: (ev) => mostrarTip(u.id, ev.clientX, ev.clientY), onmouseleave: () => mostrarTip(null, 0, 0),
      },
      svg('title', { text: rotulo }),
      svg('polygon', { points: pts.map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`).join(' ') }),
      svg('text', { x: (cx * W).toFixed(1), y: (cy * H).toFixed(1), 'text-anchor': 'middle', 'dominant-baseline': 'central', text: u.numero })));
    }
    const figura = h('figure', { class: `esp-andar-real${grande ? ' is-grande' : ''}` },
      h('small', { class: 'esp-andar-lado', text: 'Fundos' }),
      h('div', { class: 'esp-andar-real-img', style: `aspect-ratio:${W}/${H}` },
        h('img', { src: real.imagem, alt: `Planta do pavimento tipo, ${andar}º andar`, draggable: false, loading: 'lazy' }), camada),
      h('small', { class: 'esp-andar-lado', text: 'Frente' }),
      h('figcaption', {},
        h('span', { text: 'Planta ilustrativa do pavimento tipo.' }),
        h('span', { class: 'esp-andar-real-botoes' },
          !grande && real.paredes && temWebGL() ? h('button', { type: 'button', class: 'esp-btn esp-btn-pri esp-btn-3d', onclick: () => { st.plantaGrande = '3d'; desenharPainel(); }, text: 'Ver em 3D' }) : null,
          h('button', { type: 'button', class: 'esp-link', onclick: () => { st.plantaGrande = grande ? false : 'imagem'; desenharPainel(); }, text: grande ? 'Fechar' : 'Ampliar planta' }))));
    if (!grande) return figura;
    return h('div', { class: 'esp-andar-real-fundo', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Planta do ${andar}º andar`, onclick: (ev) => { if (ev.target === ev.currentTarget) { st.plantaGrande = false; desenharPainel(); } } }, figura);
  }

  function desenharModal() {
    const b = st.andar && st.sel.size === 0 && st.plantaGrande ? st.config?.blocos.find((x) => x.id === st.andar.bloco) : null;
    const real = b ? plantaDoAndarReal(opcoes.empreendimentoId, b) : null;
    if (!real || st.plantaGrande !== '3d') fecharMaquete();
    if (!real) { elModal.hidden = true; elModal.replaceChildren(); return; }
    const lista = unidadesComStatus().filter((u) => u.bloco === b.id && u.andar === st.andar.andar);
    if (st.plantaGrande === '3d') { desenharMaquete(b, real, lista); return; }
    elModal.replaceChildren(plantaRealDoAndar(real, new Map(lista.map((u) => [u.terminacao, u])), st.andar.andar, true));
    elModal.hidden = false;
    if (!elModal.isConnected) document.body.append(elModal);
    elModal.querySelector('.esp-link')?.focus({ preventScroll: true });
    const fig = elModal.querySelector('.esp-andar-real');
    if (fig) fig.scrollLeft = 0;
  }

  // ---------- R98: maquete 3D do pavimento (tela cheia) ----------
  let maquete = null; // { chave, viewer, raiz, titulo, card, sel, cores }
  function fecharMaquete() {
    if (!maquete) return;
    maquete.viewer.destruir();
    maquete = null;
    elModal.replaceChildren();
  }
  function sairDaMaquete(paraImagem = false) {
    st.plantaGrande = paraImagem ? 'imagem' : false;
    desenharPainel();
  }
  function desenharMaquete(b, real, lista) {
    const porFinal = new Map(lista.map((u) => [u.terminacao, u]));
    const andar = st.andar.andar;
    if (!maquete || maquete.chave !== b.id) {
      fecharMaquete();
      const palco = h('div', { class: 'esp-a3d-palco' });
      const titulo = h('h2', {});
      const card = h('div', { class: 'esp-a3d-card', hidden: true, role: 'status' });
      const botaoCores = h('button', { type: 'button', class: 'esp-btn esp-btn-sec', 'aria-pressed': 'true', text: 'Esconder cores' });
      const acima = h('button', { type: 'button', class: 'esp-btn esp-btn-sec', title: 'Andar de cima', 'aria-label': 'Andar de cima', text: '▲' });
      const abaixo = h('button', { type: 'button', class: 'esp-btn esp-btn-sec', title: 'Andar de baixo', 'aria-label': 'Andar de baixo', text: '▼' });
      const caixa = h('div', { class: 'esp-a3d' },
        h('header', { class: 'esp-a3d-topo' },
          h('div', { class: 'esp-a3d-titulo' }, h('small', { text: 'Maquete 3D do pavimento tipo' }), titulo),
          h('div', { class: 'esp-a3d-acoes' },
            h('span', { class: 'esp-andar-nav', role: 'group', 'aria-label': 'Trocar de andar' }, acima, abaixo),
            h('button', { type: 'button', class: 'esp-btn esp-btn-sec', onclick: () => maquete?.viewer.deCima(), text: 'Vista de cima' }),
            h('button', { type: 'button', class: 'esp-btn esp-btn-sec', onclick: () => maquete?.viewer.centralizar(), text: 'Centralizar' }),
            botaoCores,
            h('button', { type: 'button', class: 'esp-btn esp-btn-sec', onclick: () => sairDaMaquete(true), text: 'Planta 2D' }),
            h('button', { type: 'button', class: 'esp-fechar', 'aria-label': 'Fechar a maquete', title: 'Fechar', onclick: () => sairDaMaquete(false), text: '×' }))),
        palco,
        h('ul', { class: 'esp-a3d-legenda' }, ['disponivel', 'reservado', 'vendido', modo === 'equipe' ? 'bloqueado' : 'indisponivel'].map((k) => h('li', { class: `esp-st-${k}` }, h('i', { class: 'esp-bolinha' }), nomeStatus(k)))),
        h('p', { class: 'esp-a3d-dica', text: 'Arraste para girar · role ou use dois dedos para aproximar · toque num apartamento' }),
        card);
      const fundo = h('div', { class: 'esp-andar-real-fundo esp-a3d-fundo', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Maquete 3D do andar' }, caixa);
      elModal.replaceChildren(fundo);
      elModal.hidden = false;
      if (!elModal.isConnected) document.body.append(elModal);
      const viewer = montarAndar3D(palco, {
        planta: real,
        aoClicar: (t) => { const u = maquete?.porFinal.get(t); if (u) { maquete.sel = u.id; desenharCartao(); repintarMaquete(); } },
        aoFalhar: () => {},
      });
      maquete = { chave: b.id, viewer, titulo, card, sel: null, porFinal, acima, abaixo, botaoCores };
      botaoCores.onclick = () => {
        const ligado = viewer.alternarCores();
        botaoCores.textContent = ligado ? 'Esconder cores' : 'Mostrar cores';
        botaoCores.setAttribute('aria-pressed', String(ligado));
        if (!ligado) { maquete.sel = null; desenharCartao(); }
      };
      botaoCores.focus({ preventScroll: true });
    }
    maquete.porFinal = porFinal;
    if (maquete.sel && !lista.some((u) => u.id === maquete.sel)) maquete.sel = null;
    maquete.titulo.textContent = `${b.nome} · ${andar}º andar`;
    const sobe = andarVizinho(b, andar, 1), desce = andarVizinho(b, andar, -1);
    maquete.acima.disabled = sobe === null; maquete.acima.onclick = () => { if (sobe !== null) abrirAndar(b.id, sobe); };
    maquete.abaixo.disabled = desce === null; maquete.abaixo.onclick = () => { if (desce !== null) abrirAndar(b.id, desce); };
    desenharCartao();
    repintarMaquete();
  }
  function repintarMaquete() {
    if (maquete) maquete.viewer.pintar(maquete.porFinal, filtroAtivo, maquete.sel);
  }
  function desenharCartao() {
    const u = maquete?.sel ? porId(maquete.sel) : null;
    if (!u) { maquete.card.hidden = true; return; }
    const s = modo === 'equipe' ? statusEfetivo(u) : u.status;
    const p = precoDe(u);
    maquete.card.replaceChildren(
      h('div', {},
        h('strong', { text: `Apto ${u.numero}` }),
        h('span', { text: `${u.tipologia}${u.area_privativa ? ` · ${area(u.area_privativa)}` : ''}` }),
        h('span', { class: `esp-tip-st esp-st-${s}` }, h('i', { class: 'esp-bolinha' }), nomeStatus(s), s === 'disponivel' && p !== null && p !== undefined ? ` · ${formatarReais(p)}` : '')),
      h('button', { type: 'button', class: 'esp-btn', onclick: () => { st.plantaGrande = false; escolher(u.id, false); }, text: podeEditar ? 'Abrir e editar' : 'Ver detalhes' }),
      h('button', { type: 'button', class: 'esp-fechar', 'aria-label': 'Fechar', onclick: () => { maquete.sel = null; desenharCartao(); repintarMaquete(); }, text: '×' }));
    maquete.card.hidden = false;
  }

  function campo(rotulo, input) {
    return h('label', { class: 'esp-campo' }, h('span', { text: rotulo }), input);
  }

  function formulario(tipo, alvo, u) {
    const form = h('form', { class: 'esp-form', novalidate: true });
    const enviar = h('button', { type: 'submit', class: 'esp-btn' });
    let ler = () => ({});
    if (tipo === 'preco') {
      const inp = h('input', { class: 'esp-input', inputmode: 'decimal', placeholder: 'Ex.: 389.900,00', value: u && u.preco_tabela !== null ? Number(u.preco_tabela).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '' });
      form.append(campo('Preço de tabela (R$)', inp));
      enviar.textContent = 'Salvar preço';
      ler = () => ({ preco: inp.value.trim() === '' ? null : inp.value });
    } else if (tipo === 'reajuste') {
      const inp = h('input', { class: 'esp-input', inputmode: 'decimal', placeholder: 'Ex.: 3,5 ou -2' });
      form.append(campo('Reajuste sobre o preço de tabela (%)', inp), h('small', { class: 'esp-dica', text: 'Use número negativo para baixar. Unidades sem preço ou vendidas ficam como estão.' }));
      enviar.textContent = 'Aplicar reajuste';
      ler = () => ({ percentual: inp.value });
    } else if (tipo === 'desconto') {
      const tipoSel = h('select', { class: 'esp-select' },
        h('option', { value: 'percentual', text: 'Percentual (%)' }), h('option', { value: 'valor', text: 'Valor (R$)' }), h('option', { value: 'nenhum', text: 'Sem desconto' }));
      if (u && u.desconto_tipo) tipoSel.value = u.desconto_tipo === 'nenhum' ? 'percentual' : u.desconto_tipo;
      const inp = h('input', { class: 'esp-input', inputmode: 'decimal', placeholder: 'Ex.: 5 ou 10.000,00', value: u && u.desconto_tipo !== 'nenhum' ? String(u.desconto_valor).replace('.', ',') : '' });
      form.append(campo('Tipo', tipoSel), campo('Desconto', inp));
      enviar.textContent = 'Salvar desconto';
      ler = () => ({ tipo: tipoSel.value, valor: inp.value });
    } else if (tipo === 'condicao' || tipo === 'observacao') {
      const max = tipo === 'condicao' ? 300 : 500;
      const ta = h('textarea', { class: 'esp-input', rows: 3, maxLength: max, placeholder: tipo === 'condicao' ? 'Ex.: Entrada em 60x sem juros até 31/12' : 'Só a equipe vê' });
      ta.value = u ? (tipo === 'condicao' ? u.condicao : u.observacao) || '' : '';
      form.append(campo(tipo === 'condicao' ? 'Condição especial (aparece para corretores e no site)' : 'Anotação interna', ta));
      enviar.textContent = 'Salvar';
      ler = () => ({ texto: ta.value });
    } else if (tipo === 'reservar' || tipo === 'vender') {
      const cli = h('input', { class: 'esp-input', autocomplete: 'off', value: u?.cliente || '' });
      const cor = h('input', { class: 'esp-input', autocomplete: 'off', value: u?.corretor || '' });
      form.append(campo(tipo === 'reservar' ? 'Cliente' : 'Comprador', cli), campo('Corretor / imobiliária', cor));
      let horas = null;
      if (tipo === 'reservar') {
        horas = h('input', { class: 'esp-input esp-input-curto', type: 'number', min: 1, max: 720, step: 1, value: String(st.config.reserva_horas_padrao ?? 48) });
        form.append(campo('Segurar por quantas horas?', horas));
      }
      enviar.textContent = tipo === 'reservar' ? 'Confirmar reserva' : 'Confirmar venda';
      ler = () => ({ cliente: cli.value, corretor: cor.value, ...(horas ? { horas: Number(horas.value) } : {}) });
    } else if (tipo === 'bloquear') {
      const mot = h('input', { class: 'esp-input', maxLength: 200, placeholder: 'Ex.: Aguardando reajuste de tabela' });
      form.append(campo('Motivo (só a equipe vê)', mot));
      enviar.textContent = 'Bloquear';
      ler = () => ({ motivo: mot.value });
    } else if (tipo === 'liberar' || tipo === 'cancelar_venda') {
      form.append(h('p', { text: tipo === 'liberar' ? 'A unidade volta a aparecer como disponível no portal e no site.' : 'A venda será desfeita e a unidade volta a ficar disponível. Isso fica no histórico.' }));
      enviar.textContent = tipo === 'liberar' ? 'Confirmar' : 'Desfazer venda';
    }
    form.append(h('div', { class: 'esp-form-acoes' }, enviar, h('button', { type: 'button', class: 'esp-btn esp-btn-sec', onclick: () => { st.formAberto = ''; desenharPainel(); }, text: 'Cancelar' })));
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      await executar(tipo, alvo, ler(), enviar);
    });
    queueMicrotask(() => form.querySelector('input, textarea, select')?.focus());
    return form;
  }

  async function chamar(fn, botao) {
    if (st.ocupado) return null;
    st.ocupado = true;
    const texto = botao?.textContent;
    if (botao) { botao.disabled = true; botao.textContent = 'Salvando…'; }
    try {
      const r = await fn();
      if (!r || r.erro) { toast(r?.erro || 'Não foi possível salvar.', 'erro'); return null; }
      return r;
    } catch {
      toast('Sem conexão. Confira a internet e tente de novo.', 'erro');
      return null;
    } finally {
      st.ocupado = false;
      if (botao && botao.isConnected) { botao.disabled = false; botao.textContent = texto; }
    }
  }

  async function executar(acao, alvo, dados, botao) {
    const r = await chamar(() => opcoes.api.acao({ empreendimento: opcoes.empreendimentoId, alvo, acao, dados }), botao);
    if (!r) return;
    const mapa = new Map((r.alteradas || []).map((u) => [u.id, u]));
    st.unidades = st.unidades.map((u) => (mapa.has(u.id) ? { ...u, ...mapa.get(u.id) } : u));
    st.resumo = r.resumo || (modo === 'equipe' ? resumoEspelho(st.unidades) : st.resumo);
    const n = mapa.size, ign = (r.ignoradas || []).length;
    let msg = `${NOME_ACAO[acao] || 'Salvo'}${n > 1 ? ` em ${n} unidades` : ''}.`;
    if (n === 0) msg = 'Nada mudou.';
    if (ign) msg += ` ${ign} ${ign === 1 ? 'ficou' : 'ficaram'} de fora (${r.ignoradas.slice(0, 3).map((x) => `${x.numero}: ${x.motivo}`).join('; ')}${ign > 3 ? '…' : ''}).`;
    toast(msg, n === 0 ? 'aviso' : 'ok');
    st.formAberto = '';
    if (st.historico) st.historico = null;
    desenhar();
    if (st.visao === 'precos') elPalco.replaceChildren(desenharPrecos()); // R102: a grade mostra o resultado na hora
  }

  async function abrirHistorico(id) {
    const r = await chamar(() => opcoes.api.historico(id), null);
    if (!r) return;
    st.historico = { id, itens: r.historico || [] };
    desenharPainel();
  }

  function listaHistorico(itens) {
    if (!itens.length) return h('p', { class: 'esp-dica', text: 'Ainda não há mudanças registradas.' });
    const valor = (k, v) => {
      if (v === null || v === undefined || v === '') return '—';
      if (k === 'preco_tabela' || (k === 'desconto_valor')) return typeof v === 'number' ? v.toLocaleString('pt-BR') : String(v);
      if (k === 'status') return nomeStatus(v);
      if (k === 'reserva_ate') return dataHora(v);
      return String(v);
    };
    return h('ol', { class: 'esp-historico' }, itens.map((it) => h('li', {},
      h('div', {}, h('strong', { text: NOME_ACAO[it.acao] || it.acao }), h('small', { text: ` · ${it.pessoa_nome || 'Equipe'} · ${dataHora(it.em)}` })),
      h('ul', {}, Object.keys(it.depois || {}).map((k) => h('li', { text: `${ROTULO_CAMPO[k] || k}: ${valor(k, it.antes?.[k])} → ${valor(k, it.depois[k])}` }))))));
  }

  // ---------- Dados ----------
  function desenhar() {
    desenharResumo();
    desenharFiltros();
    if (!predio && st.visao === 'predio') desenharPalco();
    else repintar();
    desenharPainel();
  }

  async function carregar() {
    st.carregando = true;
    if (!st.config) desenharPalco();
    try {
      const r = await opcoes.api.carregar();
      if (!ativo) return;
      if (!r || r.erro) throw new Error(r?.erro || 'Não foi possível carregar.');
      const primeira = !st.config;
      st.config = r.config; st.unidades = r.unidades || []; st.resumo = r.resumo; st.erro = '';
      st.sel = new Set([...st.sel].filter((id) => porId(id)));
      st.carregando = false;
      if (primeira) { desenharPalco(); desenharResumo(); desenharFiltros(); desenharPainel(); }
      else { desenharResumo(); repintar(); if (!st.formAberto) desenharPainel(); }
    } catch (e) {
      if (!ativo) return;
      st.carregando = false;
      st.erro = e instanceof Error ? e.message : 'Não foi possível carregar.';
      if (!st.config) desenharPalco();
    }
  }

  // R95: Esc fecha a unidade aberta; de novo, fecha o andar.
  const aoTeclar = (ev) => {
    if (ev.key !== 'Escape' || !app.isConnected) return;
    const alvo = ev.target;
    if (alvo instanceof HTMLElement && alvo.closest('form, input, textarea, select')) return;
    if (st.plantaGrande === '3d' && maquete?.sel) { maquete.sel = null; desenharCartao(); repintarMaquete(); }
    else if (st.plantaGrande) { st.plantaGrande = false; desenharPainel(); }
    else if (st.sel.size) escolherVarias([]);
    else if (st.andar) fecharAndar();
  };
  document.addEventListener('keydown', aoTeclar);

  carregar();
  const intervalo = opcoes.atualizarACadaMs ?? 30000;
  if (intervalo > 0) {
    timer = setInterval(() => {
      if (document.visibilityState === 'visible' && !st.ocupado && !st.formAberto) carregar();
    }, intervalo);
  }

  return {
    recarregar: carregar,
    destruir() {
      ativo = false;
      document.removeEventListener('keydown', aoTeclar);
      fecharMaquete();
      elModal.remove();
      clearInterval(timer);
      clearTimeout(toastTimer);
      predio?.destruir();
      raiz.replaceChildren();
    },
  };
}
