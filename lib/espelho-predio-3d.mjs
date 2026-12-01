// R90 - Prédio 3D do espelho de vendas, feito só com HTML e CSS 3D (sem bibliotecas, roda no celular).
// Cada bloco vira uma torre: fachada da frente com as terminações 1..T/2, fundos com T/2+1..T e
// laterais com as pontas (T e 1 à esquerda, T/2 e T/2+1 à direita), como no pavimento tipo do Easy Rota do Mar.
// Arrastar gira, roda do mouse ou pinça aproxima, clique escolhe a unidade.

const W = 46; // largura de um apartamento na fachada
const F = 28; // altura de um andar
const TERREO = 42; // altura do térreo
const PROF = W * 2; // profundidade da torre (duas fileiras)
const VAO = 120; // distância entre torres

/** @param {string} tag @param {Record<string, any>} [attrs] @param {...any} filhos */
function h(tag, attrs = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.setAttribute('style', v);
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('data-') || k.startsWith('aria-') || k === 'role' || k === 'title') el.setAttribute(k, String(v));
    else el[k] = v;
  }
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) el.append(f instanceof Node ? f : String(f));
  return el;
}

/** Terminações de cada fachada. */
export function faces(terminacoes) {
  const t = Math.max(1, Number(terminacoes) || 1);
  const meio = Math.ceil(t / 2);
  const frente = Array.from({ length: meio }, (_, i) => i + 1);
  const fundos = Array.from({ length: t - meio }, (_, i) => meio + 1 + i);
  return {
    frente,
    fundos,
    esquerda: t > 1 ? [t, 1] : [1],
    direita: t > 1 ? [meio, meio + 1] : [1],
  };
}

/**
 * Monta o prédio dentro de `raiz`.
 * @param {HTMLElement} raiz
 * @param {{ blocos: {id:string,nome:string,andares:number,terminacoes:number}[], aoClicar?: (id:string, ev:{multi:boolean})=>void, aoPassar?: (id:string|null, x:number, y:number)=>void }} opcoes
 */
export function montarPredio3D(raiz, opcoes) {
  const blocos = opcoes.blocos || [];
  const estado = { yaw: -28, tilt: 16, zoom: 1, giro: null };
  const celulasPorId = new Map();
  const chaveCelulas = new Map(); // "A|5|3" -> [el, el]

  const mundo = h('div', { class: 'esp3d-mundo' });
  const cena = h('div', { class: 'esp3d-cena', role: 'img', 'aria-label': 'Prédio em 3D. Arraste para girar. Use a aba Tabela para navegar pelo teclado.' }, mundo);
  raiz.replaceChildren(cena);

  const larguras = blocos.map((b) => Math.ceil(b.terminacoes / 2) * W);
  const totalX = larguras.reduce((s, l) => s + l, 0) + VAO * Math.max(0, blocos.length - 1);
  const maisAlto = Math.max(...blocos.map((b) => TERREO + b.andares * F), 200);

  // Chão e lote
  const lado = Math.max(totalX + 520, 900);
  mundo.append(h('div', { class: 'esp3d-chao', style: `width:${lado}px;height:${lado}px;left:${-lado / 2}px;top:${-lado / 2}px` }));
  mundo.append(h('div', { class: 'esp3d-lote', style: `width:${totalX + 200}px;height:${PROF + 260}px;left:${-(totalX + 200) / 2}px;top:${-(PROF + 260) / 2}px` }));

  let x = -totalX / 2;
  blocos.forEach((b, i) => {
    const largura = larguras[i];
    const cx = x + largura / 2;
    x += largura + VAO;
    const altura = TERREO + b.andares * F;
    const fs = faces(b.terminacoes);
    const torre = h('div', { class: 'esp3d-torre', style: `transform:translate3d(${cx}px,0,0)` });

    const fachada = (nome, terms, larg, transform) => {
      const face = h('div', {
        class: `esp3d-face esp3d-face-${nome}`,
        style: `width:${larg}px;height:${altura}px;left:${-larg / 2}px;top:${-altura}px;transform:${transform}`,
      });
      const grade = h('div', { class: 'esp3d-grade', style: `grid-template-columns:repeat(${terms.length},1fr);grid-auto-rows:${F}px` });
      const base = Number.isInteger(b.primeiro_andar) ? b.primeiro_andar : 1;
      for (let andar = base + b.andares - 1; andar >= base; andar--) {
        for (const t of terms) {
          const cel = h('div', { class: 'esp3d-un', 'data-chave': `${b.id}|${andar}|${t}` }, h('i', { class: 'esp3d-vidro' }), h('b', { class: 'esp3d-sacada' }));
          grade.append(cel);
          const k = `${b.id}|${andar}|${t}`;
          if (!chaveCelulas.has(k)) chaveCelulas.set(k, []);
          chaveCelulas.get(k).push(cel);
        }
      }
      face.append(grade, h('div', { class: 'esp3d-terreo', style: `height:${TERREO}px` }, nome === 'frente' ? h('span', { text: b.nome }) : null));
      return face;
    };
    torre.append(
      fachada('frente', fs.frente, largura, `translateZ(${PROF / 2}px)`),
      fachada('fundos', fs.fundos.length ? fs.fundos : fs.frente, largura, `rotateY(180deg) translateZ(${PROF / 2}px)`),
      fachada('esquerda', fs.esquerda, PROF, `rotateY(-90deg) translateZ(${largura / 2}px)`),
      fachada('direita', fs.direita, PROF, `rotateY(90deg) translateZ(${largura / 2}px)`),
      h('div', { class: 'esp3d-teto', style: `width:${largura}px;height:${PROF}px;left:${-largura / 2}px;top:${-PROF / 2}px;transform:translateY(${-altura}px) rotateX(90deg)` }),
      h('div', { class: 'esp3d-caixa', style: `width:${largura * 0.42}px;height:${PROF * 0.5}px;left:${-largura * 0.21}px;top:${-PROF * 0.25}px;transform:translateY(${-altura - 1}px) rotateX(90deg) translateZ(0)` }),
      h('div', { class: 'esp3d-sombra', style: `width:${largura + 40}px;height:${PROF + 40}px;left:${-(largura + 40) / 2}px;top:${-(PROF + 40) / 2}px` }),
    );
    mundo.append(torre);
  });

  const escalaBase = () => {
    const r = cena.getBoundingClientRect();
    if (!r.width || !r.height) return 1;
    return Math.min(r.width / (totalX + Math.min(360, r.width * 0.22)), r.height / (maisAlto + 220), 1.6);
  };
  const aplicar = () => {
    const s = escalaBase() * estado.zoom;
    mundo.style.transform = `translate3d(0, ${maisAlto * 0.42 * s}px, 0) scale(${s}) rotateX(${-estado.tilt}deg) rotateY(${estado.yaw}deg)`;
  };
  aplicar();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(aplicar) : null;
  ro?.observe(cena);

  // Gestos: arrastar gira, pinça e roda aproximam, toque curto escolhe.
  const ponteiros = new Map();
  let inicio = null;
  let distPinca = 0;
  const alvoChave = (el) => el?.closest?.('.esp3d-un')?.getAttribute('data-chave') || null;
  const idPorChave = new Map();
  const idDaChave = (k) => idPorChave.get(k) || null;
  cena.addEventListener('pointerdown', (ev) => {
    pararGiro();
    ponteiros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (ponteiros.size === 1) inicio = { x: ev.clientX, y: ev.clientY, yaw: estado.yaw, tilt: estado.tilt, chave: alvoChave(ev.target), moveu: false, multi: ev.ctrlKey || ev.metaKey || ev.shiftKey };
    if (ponteiros.size === 2) {
      const [a, b] = [...ponteiros.values()];
      distPinca = Math.hypot(a.x - b.x, a.y - b.y);
      if (inicio) inicio.moveu = true;
    }
    cena.setPointerCapture?.(ev.pointerId);
  });
  cena.addEventListener('pointermove', (ev) => {
    if (ponteiros.has(ev.pointerId)) ponteiros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (ponteiros.size === 2) {
      const [a, b] = [...ponteiros.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (distPinca > 0) { estado.zoom = Math.min(Math.max(estado.zoom * (d / distPinca), 0.5), 3.2); distPinca = d; aplicar(); }
      return;
    }
    if (inicio && ponteiros.size === 1) {
      const dx = ev.clientX - inicio.x, dy = ev.clientY - inicio.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) inicio.moveu = true;
      if (inicio.moveu) {
        estado.yaw = inicio.yaw + dx * 0.35;
        estado.tilt = Math.min(Math.max(inicio.tilt - dy * 0.2, 2), 48);
        aplicar();
      }
      return;
    }
    if (ev.pointerType === 'mouse') {
      const k = alvoChave(document.elementFromPoint(ev.clientX, ev.clientY));
      opcoes.aoPassar?.(k ? idDaChave(k) : null, ev.clientX, ev.clientY);
    }
  });
  const soltar = (ev) => {
    const eraUm = ponteiros.size === 1;
    ponteiros.delete(ev.pointerId);
    if (eraUm && inicio && !inicio.moveu && inicio.chave) {
      const id = idDaChave(inicio.chave);
      if (id) opcoes.aoClicar?.(id, { multi: inicio.multi });
    }
    if (ponteiros.size === 0) inicio = null;
  };
  cena.addEventListener('pointerup', soltar);
  cena.addEventListener('pointercancel', (ev) => { ponteiros.delete(ev.pointerId); inicio = null; });
  cena.addEventListener('pointerleave', () => opcoes.aoPassar?.(null, 0, 0));
  // R95: duplo clique num apartamento abre o andar dele.
  cena.addEventListener('dblclick', (ev) => {
    const k = alvoChave(ev.target);
    const id = k ? idDaChave(k) : null;
    if (id) opcoes.aoDuploClique?.(id);
  });
  // R95: andar aberto (os outros ficam apagados) e andar realçado (passar o mouse na régua).
  const marcas = { foco: null, realce: null };
  function marcarAndares() {
    for (const [k, els] of chaveCelulas) {
      const [b, a] = k.split('|');
      const doAndar = (m) => m && m.bloco === b && String(m.andar) === a;
      for (const el of els) {
        el.classList.toggle('is-fora', Boolean(marcas.foco) && !doAndar(marcas.foco));
        el.classList.toggle('is-realce', doAndar(marcas.realce) || doAndar(marcas.foco));
      }
    }
  }
  cena.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    estado.zoom = Math.min(Math.max(estado.zoom * (ev.deltaY > 0 ? 0.9 : 1.1), 0.5), 3.2);
    aplicar();
  }, { passive: false });

  function pararGiro() {
    if (estado.giro) { cancelAnimationFrame(estado.giro); estado.giro = null; }
  }

  return {
    /** Liga cada unidade às células do prédio e pinta pela situação. */
    pintar(unidades, { selecionadas = new Set(), filtro = () => true } = {}) {
      celulasPorId.clear();
      idPorChave.clear();
      for (const els of chaveCelulas.values()) for (const el of els) { el.className = 'esp3d-un esp3d-vazio'; el.removeAttribute('data-id'); }
      for (const u of unidades) {
        const els = chaveCelulas.get(`${u.bloco}|${u.andar}|${u.terminacao}`);
        if (!els) continue;
        celulasPorId.set(u.id, els);
        idPorChave.set(`${u.bloco}|${u.andar}|${u.terminacao}`, u.id);
        const classes = ['esp3d-un', `esp-st-${u._status || u.status}`];
        if (selecionadas.has(u.id)) classes.push('is-sel');
        if (!filtro(u)) classes.push('is-apagada');
        for (const el of els) { el.className = classes.join(' '); el.setAttribute('data-id', u.id); }
      }
      marcarAndares();
    },
    girar(delta) {
      pararGiro();
      estado.yaw += delta;
      aplicar();
    },
    girarPara(yaw, tilt) {
      pararGiro();
      estado.yaw = yaw; if (tilt !== undefined) estado.tilt = tilt;
      aplicar();
    },
    aproximar(fator) {
      estado.zoom = Math.min(Math.max(estado.zoom * fator, 0.5), 3.2);
      aplicar();
    },
    girarSozinho() {
      if (estado.giro) { pararGiro(); return false; }
      const passo = () => { estado.yaw += 0.25; aplicar(); estado.giro = requestAnimationFrame(passo); };
      estado.giro = requestAnimationFrame(passo);
      return true;
    },
    focarAndar(bloco, andar) { marcas.foco = bloco && Number.isInteger(andar) ? { bloco, andar } : null; marcarAndares(); },
    realcarAndar(bloco, andar) { marcas.realce = bloco && Number.isInteger(andar) ? { bloco, andar } : null; marcarAndares(); },
    centralizar() { pararGiro(); estado.yaw = -28; estado.tilt = 16; estado.zoom = 1; aplicar(); },
    destruir() { pararGiro(); ro?.disconnect(); raiz.replaceChildren(); },
  };
}
