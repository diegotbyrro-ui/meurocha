// R104 - Prédio 3D na apresentação (seção Plantas), no estilo do 5ª Avenida:
// gira o prédio, escolhe a torre e o andar, o prédio é cortado no andar mostrando a planta real,
// cada apartamento aparece com o número; tocar abre o cartão com a planta e (se liberado) a situação.
//
// A situação só aparece quando a diretoria publica no portal (Espelho → "Site e vendas"), ou como
// "prévia" para quem está logado no portal com acesso ao espelho. Sem isso, as cores são das plantas
// (Slim, Premium, Master, Spazzio), como no resto da apresentação.
//
// Reaproveita o prédio GLB e a maquete do andar do espelho (lib/espelho-predio-glb.mjs e lib/espelho-andar-3d.mjs).

import { montarPredioGLB, temWebGL } from './espelho-predio-glb.mjs';
import { montarAndar3D } from './espelho-andar-3d.mjs';
import { modeloDoEmpreendimento } from './espelho-modelos.mjs';
import { plantaDoAndarReal } from './espelho-plantas-andar.mjs';

/** Cores das plantas, iguais às da apresentação. */
export const CORES_PLANTA = Object.freeze({ slim: '#25c6e0', premium: '#22c99b', master: '#d9a23a', spazzio: '#8b6cf0' });
export const CORES_SITUACAO = Object.freeze({ disponivel: '#34c27a', reservado: '#f2b33d', vendido: '#e0313b', indisponivel: '#8a93a0' });
export const NOME_SITUACAO = Object.freeze({ disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido', indisponivel: 'Indisponível' });

/** "Slim", "SLIM 39,19" -> "slim" (ou '' se não for uma das quatro plantas). */
export function chavePlanta(tipologia) {
  const t = String(tipologia || '').toLowerCase();
  return ['slim', 'premium', 'master', 'spazzio'].find((k) => t.includes(k)) || '';
}

/** A apresentação tem situação para mostrar? */
export function temSituacao(modo) {
  return modo === 'publico' || modo === 'previa';
}

/** Andares de uma torre, de cima para baixo, com a contagem de cada situação. */
export function andaresComResumo(unidades, bloco) {
  const porAndar = new Map();
  for (const u of unidades || []) {
    if (u.bloco !== bloco) continue;
    const a = porAndar.get(u.andar) || { andar: u.andar, total: 0, disponivel: 0, reservado: 0, vendido: 0, indisponivel: 0, unidades: [] };
    a.total += 1;
    if (u.status && a[u.status] !== undefined) a[u.status] += 1;
    a.unidades.push(u);
    porAndar.set(u.andar, a);
  }
  return [...porAndar.values()].sort((x, y) => y.andar - x.andar).map((a) => ({ ...a, unidades: a.unidades.sort((p, q) => p.terminacao - q.terminacao) }));
}

/** Texto curto do andar na lista: "3 disponíveis", "Esgotado", "8 apartamentos". */
export function textoDoAndar(a, modo) {
  if (!temSituacao(modo)) return `${a.total} ${a.total === 1 ? 'apartamento' : 'apartamentos'}`;
  if (a.disponivel > 0) return `${a.disponivel} ${a.disponivel === 1 ? 'disponível' : 'disponíveis'}`;
  if (a.vendido === a.total) return 'Esgotado';
  return 'Sem unidades livres';
}

const reais = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const m2 = (n) => (n === null || n === undefined ? '' : `${Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`);
const rotuloAndar = (andar) => andar === 0 ? 'Térreo' : `${andar}º andar`;
const hexNum = (s) => Number.parseInt(s.slice(1), 16);

function h(tag, attrs = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style') el.setAttribute('style', v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const f of filhos.flat(Infinity)) if (f !== null && f !== undefined && f !== false) el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return el;
}

/**
 * @param {HTMLElement} raiz
 * @param {{ empreendimentoId: string, carregar: () => Promise<any>, aoVerPlanta?: (planta: string, terminacao: number) => void, nomesPlanta?: Record<string, string>, atualizarACadaMs?: number }} opcoes
 */
export function montarExplorador(raiz, opcoes) {
  const st = { dados: null, erro: '', bloco: null, andar: null, sel: null, somenteFachada: false, destruido: false };
  let predio = null, maquete = null, timer = null, modal = null;
  const nomePlanta = (u) => opcoes.nomesPlanta?.[chavePlanta(u.tipologia)] || u.tipologia || '';

  const elPalco = h('div', { class: 'ermx-palco' });
  const elTip = h('div', { class: 'ermx-tip', role: 'status', 'aria-live': 'polite' });
  const elTrilha = h('div', { class: 'ermx-trilha' });
  const elLado = h('aside', { class: 'ermx-lado', 'aria-label': 'Andares e apartamentos' });
  const botaoFachada = h('button', {
    type: 'button', class: 'ermx-fachada-toggle', 'aria-pressed': 'false',
    onclick: () => {
      st.somenteFachada = !st.somenteFachada;
      botaoFachada.setAttribute('aria-pressed', String(st.somenteFachada));
      predio?.exibirSomenteFachada?.(st.somenteFachada);
    },
  }, 'Só fachada');
  const elControles = h('div', { class: 'ermx-controles', role: 'group', 'aria-label': 'Girar e aproximar o prédio' },
    h('button', { type: 'button', title: 'Girar para a esquerda', 'aria-label': 'Girar para a esquerda', onclick: () => predio?.girar?.(-45) }, '⟲'),
    h('button', { type: 'button', title: 'Girar para a direita', 'aria-label': 'Girar para a direita', onclick: () => predio?.girar?.(45) }, '⟳'),
    h('button', { type: 'button', title: 'Aproximar', 'aria-label': 'Aproximar', onclick: () => predio?.aproximar?.(1.2) }, '+'),
    h('button', { type: 'button', title: 'Afastar', 'aria-label': 'Afastar', onclick: () => predio?.aproximar?.(1 / 1.2) }, '−'),
    h('button', { type: 'button', class: 'ermx-texto', onclick: () => voltarAoPredio(), text: 'Prédio inteiro' }));
  const app = h('div', { class: 'ermx' }, h('div', { class: 'ermx-cena' }, elPalco, elTrilha, botaoFachada, elControles, elTip), elLado);
  raiz.replaceChildren(app);

  const modo = () => st.dados?.modo || 'estrutura';
  const unidades = () => st.dados?.unidades || [];
  const porId = (id) => unidades().find((u) => u.id === id) || null;
  const blocos = () => st.dados?.config?.blocos || [];
  const nomeBloco = (id) => blocos().find((b) => b.id === id)?.nome || `Bloco ${id}`;
  const corDe = (u) => (temSituacao(modo()) ? CORES_SITUACAO[u.status] || CORES_SITUACAO.indisponivel : CORES_PLANTA[chavePlanta(u.tipologia)] || '#9aa1aa');
  const chaveCor = (u) => (temSituacao(modo()) ? u.status : chavePlanta(u.tipologia) || 'apagada');
  const paraPintar = () => unidades().map((u) => ({ ...u, _status: chaveCor(u) }));
  const coresGLB = () => Object.fromEntries(Object.entries(temSituacao(modo()) ? CORES_SITUACAO : CORES_PLANTA).map(([k, v]) => [k, hexNum(v)]));

  async function carregar() {
    try {
      const r = await opcoes.carregar();
      if (st.destruido) return;
      if (!r || r.erro || !Array.isArray(r.unidades)) { st.erro = r?.erro || 'Não foi possível abrir o prédio agora.'; if (!st.dados) desenharTudo(); return; }
      const mudouModo = st.dados && st.dados.modo !== r.modo;
      const primeira = !st.dados;
      st.dados = r; st.erro = '';
      if (!st.bloco || !blocos().some((b) => b.id === st.bloco)) st.bloco = blocos()[0]?.id || null;
      if (primeira || mudouModo) desenharTudo(); else { pintar(); desenharLado(); }
    } catch {
      if (!st.dados && !st.destruido) { st.erro = 'Não foi possível abrir o prédio agora.'; desenharTudo(); }
    }
  }

  function desenharTudo() {
    predio?.destruir(); predio = null;
    if (!st.dados) {
      elPalco.replaceChildren(h('div', { class: 'ermx-aviso' }, st.erro ? h('span', {}, st.erro, ' ', h('button', { type: 'button', onclick: carregar, text: 'Tentar de novo' })) : 'Carregando o prédio 3D…'));
      elLado.replaceChildren();
      return;
    }
    const modelo = modeloDoEmpreendimento(opcoes.empreendimentoId, blocos());
    if (!modelo || !temWebGL()) {
      elPalco.replaceChildren(h('div', { class: 'ermx-aviso', text: 'Este aparelho não mostra o prédio em 3D. Escolha o andar na lista ao lado.' }));
      elControles.hidden = true;
    } else {
      elControles.hidden = false;
      const area = h('div', { class: 'ermx-3d' });
      elPalco.replaceChildren(area);
      const plantaAndar = blocos().every((b) => plantaDoAndarReal(opcoes.empreendimentoId, b)) ? plantaDoAndarReal(opcoes.empreendimentoId, blocos()[0]) : null;
      predio = montarPredioGLB(area, {
        modelo, blocos: blocos(), plantaAndar, cores: coresGLB(),
        visualFachada: true, somenteFachada: st.somenteFachada,
        aoClicar: (id) => {
          const u = porId(id);
          if (!u) return;
          if (st.andar !== null && st.bloco === u.bloco && st.andar === u.andar) selecionar(id);
          else abrirAndar(u.bloco, u.andar, id);
        },
        aoPassar: mostrarTip,
        aoFalhar: () => { elPalco.replaceChildren(h('div', { class: 'ermx-aviso', text: 'Não foi possível abrir o prédio 3D. Escolha o andar na lista ao lado.' })); elControles.hidden = true; predio = null; },
      });
      if (st.andar !== null) predio.focarAndar?.(st.bloco, st.andar);
    }
    pintar();
    desenharLado();
  }

  function pintar() {
    if (!predio) return;
    const sel = new Set(st.sel ? [st.sel] : []);
    // R104: a outra torre fica apagada, para destacar a escolhida.
    predio.pintar(paraPintar(), { selecionadas: sel, filtro: (u) => !st.bloco || u.bloco === st.bloco });
  }

  function mostrarTip(id, x, y) {
    const u = id ? porId(id) : null;
    if (!u) { elTip.classList.remove('is-on'); return; }
    const r = app.getBoundingClientRect();
    elTip.replaceChildren(
      h('strong', { text: `Apto ${u.numero}` }),
      h('span', { text: `${rotuloAndar(u.andar)} · ${nomePlanta(u)}${u.area_privativa ? ` · ${m2(u.area_privativa)}` : ''}` }),
      temSituacao(modo()) ? h('em', { style: `color:${corDe(u)}`, text: NOME_SITUACAO[u.status] || '' }) : null,
      h('small', { text: st.andar === u.andar && st.bloco === u.bloco ? 'Toque para ver a planta' : 'Toque para abrir este andar' }));
    elTip.style.left = `${Math.min(x - r.left + 14, r.width - 230)}px`;
    elTip.style.top = `${Math.max(8, y - r.top - 70)}px`;
    elTip.classList.add('is-on');
  }

  function abrirAndar(bloco, andar, selecionada = null, daLista = false) {
    st.bloco = bloco; st.andar = andar; st.sel = selecionada;
    predio?.realcarAndar?.(null, null);
    predio?.focarAndar?.(bloco, andar);
    pintar(); desenharLado();
    // No celular a lista fica embaixo do prédio: sobe a tela para mostrar o andar aberto.
    if (daLista && window.matchMedia?.('(max-width: 1020px)').matches) app.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function voltarAoPredio() {
    st.andar = null; st.sel = null;
    predio?.focarAndar?.(null, null);
    predio?.olharBloco?.(st.bloco); // volta olhando a fachada da torre escolhida
    pintar(); desenharLado();
  }
  function selecionar(id) {
    st.sel = st.sel === id ? null : id;
    pintar(); desenharLado();
  }

  function trilha() {
    const partes = [h('button', { type: 'button', onclick: voltarAoPredio, text: 'Prédio' })];
    if (blocos().length > 1 || st.andar !== null) partes.push(h('span', { text: '›' }), h('button', { type: 'button', onclick: voltarAoPredio, text: nomeBloco(st.bloco) }));
    if (st.andar !== null) partes.push(h('span', { text: '›' }), h('strong', { text: rotuloAndar(st.andar) }));
    const u = st.sel ? porId(st.sel) : null;
    if (u) partes.push(h('span', { text: '›' }), h('strong', { text: `Apto ${u.numero}` }));
    elTrilha.replaceChildren(...partes);
  }

  function legenda() {
    const itens = temSituacao(modo())
      ? ['disponivel', 'reservado', 'vendido', 'indisponivel'].map((k) => [CORES_SITUACAO[k], NOME_SITUACAO[k]])
      : Object.keys(CORES_PLANTA).map((k) => [CORES_PLANTA[k], opcoes.nomesPlanta?.[k] || k]);
    return h('ul', { class: 'ermx-legenda', 'aria-label': 'Legenda de cores' }, itens.map(([cor, nome]) => h('li', {}, h('i', { style: `background:${cor}` }), nome)));
  }

  function desenharLado() {
    trilha();
    botaoFachada.hidden = st.andar !== null;
    if (!st.dados) return;
    const topo = h('header', { class: 'ermx-lado-topo' },
      h('span', { class: 'ermx-eyebrow', text: st.andar !== null ? `${nomeBloco(st.bloco)} · ${rotuloAndar(st.andar)}` : 'Prédio 3D' }),
      h('h3', { text: st.andar !== null ? 'Escolha o apartamento' : 'Escolha o andar' }),
      modo() === 'previa' ? h('p', { class: 'ermx-previa', text: 'Prévia da equipe: só quem está logado no portal vê a situação. O público vê as cores das plantas até a diretoria publicar.' }) : null);
    const torres = blocos().length > 1 && st.andar === null
      ? h('div', { class: 'ermx-torres', role: 'group', 'aria-label': 'Torre' }, blocos().map((b) => h('button', {
        type: 'button', 'aria-pressed': st.bloco === b.id ? 'true' : 'false',
        onclick: () => { st.bloco = b.id; predio?.olharBloco?.(b.id); pintar(); desenharLado(); }, text: b.nome,
      })))
      : null;
    const corpo = st.andar !== null ? listaDoAndar() : listaDeAndares();
    const rodape = h('footer', { class: 'ermx-lado-rodape' }, legenda(),
      h('p', { class: 'ermx-nota', text: temSituacao(modo()) ? 'Situação atualizada pela Rocha. Valores e disponibilidade sujeitos a alteração; confirme com um corretor.' : 'As cores indicam as plantas. Disponibilidade e valores: consulte um corretor.' }));
    elLado.replaceChildren(...[topo, torres, corpo, rodape].filter(Boolean));
  }

  function listaDeAndares() {
    const andares = andaresComResumo(unidades(), st.bloco);
    return h('div', { class: 'ermx-andares', role: 'list' }, andares.map((a) => h('button', {
      type: 'button', role: 'listitem', class: 'ermx-andar',
      onclick: () => abrirAndar(st.bloco, a.andar, null, true),
      onmouseenter: () => predio?.realcarAndar?.(st.bloco, a.andar), onmouseleave: () => predio?.realcarAndar?.(null, null),
      onfocus: () => predio?.realcarAndar?.(st.bloco, a.andar), onblur: () => predio?.realcarAndar?.(null, null),
      'aria-label': `${rotuloAndar(a.andar)}, ${textoDoAndar(a, modo())}`,
    },
    h('b', { text: a.andar === 0 ? 'Térreo' : `${a.andar}º` }),
    h('span', { class: 'ermx-pontos', 'aria-hidden': 'true' }, a.unidades.map((u) => h('i', { style: `background:${corDe(u)}` }))),
    h('small', { class: temSituacao(modo()) && a.disponivel === 0 ? 'is-zero' : '', text: textoDoAndar(a, modo()) }))));
  }

  function listaDoAndar() {
    const a = andaresComResumo(unidades(), st.bloco).find((x) => x.andar === st.andar);
    const lista = a ? a.unidades : [];
    const u = st.sel ? porId(st.sel) : null;
    const navegar = (passo) => {
      const todos = andaresComResumo(unidades(), st.bloco).map((x) => x.andar).sort((p, q) => p - q);
      const i = todos.indexOf(st.andar);
      const prox = todos[i + passo];
      if (prox !== undefined) abrirAndar(st.bloco, prox);
    };
    return h('div', { class: 'ermx-andar-aberto' },
      h('div', { class: 'ermx-nav-andar' },
        h('button', { type: 'button', onclick: voltarAoPredio, text: '‹ Todos os andares' }),
        h('span', {},
          h('button', { type: 'button', 'aria-label': 'Andar de baixo', title: 'Andar de baixo', onclick: () => navegar(-1) }, '▼'),
          h('button', { type: 'button', 'aria-label': 'Andar de cima', title: 'Andar de cima', onclick: () => navegar(1) }, '▲'))),
      h('div', { class: 'ermx-aptos' }, lista.map((x) => h('button', {
        type: 'button', class: `ermx-apto${st.sel === x.id ? ' is-sel' : ''}`, 'aria-pressed': st.sel === x.id ? 'true' : 'false',
        style: `--cor:${corDe(x)}`, onclick: () => selecionar(x.id),
        'aria-label': `Apartamento ${x.numero}, ${nomePlanta(x)}${temSituacao(modo()) ? `, ${NOME_SITUACAO[x.status] || ''}` : ''}`,
      }, h('strong', { text: x.numero }), h('small', { text: temSituacao(modo()) ? NOME_SITUACAO[x.status] || '' : nomePlanta(x) })))),
      u ? cartao(u) : h('p', { class: 'ermx-dica', text: 'Toque em um apartamento no prédio ou na lista para ver a planta.' }),
      plantaDoAndarReal(opcoes.empreendimentoId, blocos().find((b) => b.id === st.bloco)) && temWebGL()
        ? h('button', { type: 'button', class: 'ermx-btn-sec', onclick: abrirMaquete, text: 'Ver o andar em 3D' }) : null);
  }

  function cartao(u) {
    const k = chavePlanta(u.tipologia);
    return h('div', { class: 'ermx-cartao', style: `--cor:${corDe(u)}` },
      h('div', { class: 'ermx-cartao-topo' },
        h('strong', { text: `Apartamento ${u.numero}` }),
        temSituacao(modo()) ? h('span', { class: 'ermx-selo', text: NOME_SITUACAO[u.status] || '' }) : null),
      h('p', { text: `${nomePlanta(u)}${u.area_privativa ? ` · ${m2(u.area_privativa)}` : ''} · final ${String(u.terminacao).padStart(2, '0')}` }),
      u.preco ? h('p', { class: 'ermx-preco' }, h('small', { text: 'a partir de ' }), reais(u.preco)) : null,
      u.condicao ? h('p', { class: 'ermx-condicao', text: u.condicao }) : null,
      k && opcoes.aoVerPlanta ? h('button', { type: 'button', class: 'ermx-btn', onclick: () => opcoes.aoVerPlanta(k, u.terminacao), text: 'Ver a planta' }) : null);
  }

  function abrirMaquete() {
    fecharMaquete();
    const b = blocos().find((x) => x.id === st.bloco);
    const planta = plantaDoAndarReal(opcoes.empreendimentoId, b);
    if (!planta) return;
    const caixa = h('div', { class: 'ermx-maquete' });
    const fechar = h('button', { type: 'button', class: 'ermx-fechar', onclick: fecharMaquete, text: '✕ Fechar' });
    modal = h('div', { class: 'ermx-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${rotuloAndar(st.andar)} em 3D` },
      h('div', { class: 'ermx-modal-topo' }, h('strong', { text: `${nomeBloco(st.bloco)} · ${rotuloAndar(st.andar)}` }), fechar),
      caixa, legenda());
    document.body.append(modal);
    const porFinal = new Map(paraPintar().filter((x) => x.bloco === st.bloco && x.andar === st.andar).map((x) => [x.terminacao, x]));
    const cores = Object.fromEntries(Object.entries(temSituacao(modo()) ? CORES_SITUACAO : CORES_PLANTA));
    maquete = montarAndar3D(caixa, {
      planta, cores,
      aoClicar: (t) => { const x = porFinal.get(t); if (x) { st.sel = x.id; fecharMaquete(); pintar(); desenharLado(); } },
    });
    maquete.pintar(porFinal, null, st.sel);
    fechar.focus();
    document.addEventListener('keydown', escFecha);
  }
  function escFecha(ev) { if (ev.key === 'Escape') fecharMaquete(); }
  function fecharMaquete() {
    document.removeEventListener('keydown', escFecha);
    maquete?.destruir(); maquete = null;
    modal?.remove(); modal = null;
  }

  desenharTudo();
  carregar();
  if (opcoes.atualizarACadaMs) timer = setInterval(() => { if (!document.hidden && temSituacao(modo())) carregar(); }, opcoes.atualizarACadaMs);

  return {
    destruir() {
      st.destruido = true;
      if (timer) clearInterval(timer);
      fecharMaquete();
      predio?.destruir();
      raiz.replaceChildren();
    },
  };
}
