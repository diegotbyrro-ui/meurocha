(() => {
  'use strict';
  if (window.top !== window || document.querySelector('rocha-anotacoes')) return;

  const chave = 'rocha-anotacoes-v1';
  const rotaEasy = '/experiencia/easy-rota-do-mar';
  const ancoraId = 'rocha-anotacao-';
  const eventos = 'rocha:anotacoes-';
  const limite = 200;
  const rotaSegura = /^\/(?:[\w-]+\/)*[\w-]*$/;
  const host = document.createElement('rocha-anotacoes');
  host.hidden = true;
  const raiz = host.attachShadow({mode: 'open'});
  const folha = document.createElement('link');
  folha.rel = 'stylesheet';
  folha.href = '/rocha-anotacoes.css';
  folha.addEventListener('load', () => { host.hidden = false; });
  raiz.append(folha);
  document.body.append(host);

  const criar = (tag, classe, texto) => {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto) el.textContent = texto;
    return el;
  };
  const botao = (texto, classe, acao) => {
    const el = criar('button', classe, texto);
    el.type = 'button';
    el.addEventListener('click', acao);
    return el;
  };
  const limitar = (valor, max = 1) => Math.max(0, Math.min(max, valor));
  const rota = () => location.pathname;
  const salvar = () => {
    try { localStorage.setItem(chave, JSON.stringify({notas, proximo})); } catch { /* A sessão ainda permite enviar. */ }
  };
  function recuperar() {
    try {
      const salvo = localStorage.getItem(chave);
      if (salvo) return JSON.parse(salvo);
      const antigas = JSON.parse(localStorage.getItem('meurocha-r88-setas-v1') || '[]');
      const migradas = Array.isArray(antigas) ? antigas.filter(n =>
        n?.destino && Number.isFinite(n.destino.x) && Number.isFinite(n.destino.y) && typeof n.texto === 'string'
      ).slice(-limite).map((n, i) => ({
        id: crypto.randomUUID(), numero: i + 1, pagina: rotaEasy,
        contexto: n.contexto || '', titulo: n.titulo || 'Easy Rota do Mar',
        ancora: '', x: limitar(n.destino.x), y: limitar(n.destino.y),
        pagina_x: limitar(n.destino.x), pagina_y: limitar(n.destino.y), texto: n.texto.slice(0, 1200),
      })) : [];
      const dados = {notas: migradas, proximo: migradas.length + 1};
      localStorage.setItem(chave, JSON.stringify(dados));
      return dados;
    } catch {
      return {notas: [], proximo: 1};
    }
  }

  let {notas, proximo} = recuperar() || {};
  if (!Array.isArray(notas)) notas = [];
  if (!Number.isSafeInteger(proximo) || proximo < 1) proximo = 1;
  let contexto = null;
  let aberto = false;
  let posicionando = false;
  let ativa = null;
  let revisada = null;
  let enviando = false;
  let quadro = 0;
  let paginaAtual = rota();
  let chaveVisivel = '';
  let hashProcessado = '';
  let inicioToque;
  let navegarPara = null;
  let aplicarVistaTimer;

  const camada = criar('div', 'captura');
  const marcadores = criar('div', 'marcadores');
  const barra = criar('section', 'barra');
  barra.setAttribute('aria-label', 'Anotações da tela');
  const dica = criar('p', 'dica');
  dica.setAttribute('role', 'status');
  const lista = criar('details', 'lista');
  lista.append(criar('summary', '', 'Minhas anotações'));
  const itens = criar('div', 'itens');
  lista.append(itens);
  const caixa = criar('section', 'balao');
  caixa.setAttribute('aria-label', 'Comentário da anotação');
  barra.hidden = caixa.hidden = camada.hidden = true;

  const iniciar = () => {
    ativoAnterior();
    navegarPara = null;
    ativa = null;
    aberto = posicionando = true;
    renderizar();
    faixa.focus({preventScroll: true});
  };
  const voltar = () => {
    clearTimeout(aplicarVistaTimer);
    if (ativa && !ativa.criado_em && !ativa.texto.trim()) excluir(ativa);
    ativa = null;
    navegarPara = null;
    dica.textContent = '';
    aberto = posicionando = false;
    renderizar();
  };
  const lancador = botao('Fazer anotação', 'lancador', iniciar);
  lancador.setAttribute('aria-keyshortcuts', 'Alt+Shift+A');
  const linha = criar('div', 'acoes');
  const faixa = botao('Marcar outro ponto', 'principal', () => {
    if (posicionando) marcar(innerWidth / 2, innerHeight / 2);
    else iniciar();
  });
  faixa.addEventListener('keydown', ev => {
    if (posicionando && ev.key === 'Enter') {
      ev.preventDefault();
      marcar(innerWidth / 2, innerHeight / 2);
    }
  });
  linha.append(faixa, botao('Fechar', 'secundario', voltar));
  barra.append(dica, linha, lista);
  raiz.append(camada, marcadores, lancador, barra, caixa);

  const tela = () => contexto?.pagina === rota() ? contexto.id : '';
  const ancoraContexto = () => contexto?.pagina === rota() && contexto.seletor
    ? document.querySelector(contexto.seletor) : null;
  const naTela = (nota) => nota?.pagina === rota() && (!nota.contexto || nota.contexto === tela());
  const acharElemento = (nota) => {
    try { return nota.ancora ? document.querySelector(nota.ancora) : ancoraContexto(); } catch { return null; }
  };
  function ponto(nota) {
    const rect = acharElemento(nota)?.getBoundingClientRect();
    if (rect?.width && rect.height) return {x: rect.left + rect.width * nota.x, y: rect.top + rect.height * nota.y};
    return {
      x: document.documentElement.scrollWidth * nota.pagina_x - scrollX,
      y: document.documentElement.scrollHeight * nota.pagina_y - scrollY,
    };
  }

  function posicionar() {
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(() => {
      const largura = document.documentElement.clientWidth;
      const altura = window.visualViewport?.height || innerHeight;
      for (const marcador of marcadores.children) {
        const nota = marcacao(marcador.dataset.nota);
        if (!nota) continue;
        const {x, y} = ponto(nota);
        marcador.hidden = x < 0 || y < 0 || x > largura || y > altura;
        marcador.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';
      }
      if (caixa.hidden || !ativa) return;
      const {x, y} = ponto(ativa);
      const larguraCaixa = caixa.offsetWidth;
      const alturaCaixa = caixa.offsetHeight;
      const margem = 12;
      const folga = 22;
      const cabemLados = x >= margem && x <= largura - margem && y >= margem && y <= altura - margem;
      let esquerda = x - larguraCaixa / 2;
      let topo = y >= alturaCaixa + folga ? y - alturaCaixa - folga : y + folga;
      if (cabemLados && (x + folga + larguraCaixa <= largura - margem || x >= larguraCaixa + folga + margem)) {
        esquerda = x + folga + larguraCaixa <= largura - margem ? x + folga : x - folga - larguraCaixa;
        topo = y - alturaCaixa / 3;
      }
      caixa.style.left = Math.max(margem, limitar(esquerda, largura - larguraCaixa - margem)) + 'px';
      caixa.style.top = Math.max(margem, limitar(topo, altura - alturaCaixa - margem)) + 'px';
    });
  }

  function seletor(el) {
    const partes = [];
    for (let atual = el; atual && atual !== document.documentElement && partes.length < 21; atual = atual.parentElement) {
      if (/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(atual.id)) {
        partes.unshift('#' + atual.id);
        break;
      }
      const tag = atual.localName;
      if (!/^[a-z][a-z0-9-]{0,39}$/.test(tag)) break;
      let indice = 1;
      for (let irmao = atual.previousElementSibling; irmao; irmao = irmao.previousElementSibling) {
        if (irmao.localName === tag) indice++;
      }
      partes.unshift(tag + ':nth-of-type(' + indice + ')');
      if (atual === document.body) break;
    }
    const caminho = partes.join(' > ');
    return caminho && caminho.length <= 700 && document.querySelector(caminho) === el ? caminho : '';
  }

  function controlesEntorno() {
    try {
      const externo = document.querySelector('#easy-entorno-projeto iframe')?.contentDocument;
      return externo?.querySelector('iframe')?.contentWindow?.rochaEntornoProjeto;
    } catch {
      return null;
    }
  }

  function restaurarVista(nota, tentativa = 0) {
    clearTimeout(aplicarVistaTimer);
    if (!nota.vista || nota.id !== ativa?.id || !naTela(nota)) return;
    if (controlesEntorno()?.restaurar?.(nota.vista)) return;
    if (tentativa < 60) aplicarVistaTimer = setTimeout(() => restaurarVista(nota, tentativa + 1), 350);
  }

  function marcar(clientX, clientY) {
    camada.style.pointerEvents = 'none';
    const alvo = document.elementFromPoint(clientX, clientY);
    camada.style.pointerEvents = '';
    const base = ancoraContexto();
    const caixaBase = base?.getBoundingClientRect();
    const dentro = caixaBase && clientX >= caixaBase.left && clientX <= caixaBase.right
      && clientY >= caixaBase.top && clientY <= caixaBase.bottom;
    const elemento = dentro ? base : alvo?.closest('button, a, input, textarea, img, canvas, video, iframe, svg') || alvo;
    const caminho = elemento ? seletor(elemento) : '';
    const rect = (caminho ? elemento : base)?.getBoundingClientRect();
    const root = document.documentElement;
    const pagina_x = limitar((clientX + scrollX) / root.scrollWidth);
    const pagina_y = limitar((clientY + scrollY) / root.scrollHeight);
    if (ativa && !ativa.criado_em && !ativa.texto.trim()) excluir(ativa);
    const nota = {
      id: crypto.randomUUID(), numero: proximo++, pagina: rota(), contexto: tela(),
      titulo: (contexto?.pagina === rota() ? contexto.titulo : document.title || rota()).trim().slice(0, 140),
      ancora: caminho, x: rect?.width ? limitar((clientX - rect.left) / rect.width) : pagina_x,
      y: rect?.height ? limitar((clientY - rect.top) / rect.height) : pagina_y, pagina_x, pagina_y, texto: '',
      vista: tela() === 'plantas:entorno' && dentro ? controlesEntorno()?.capturar?.() ?? null : null,
    };
    notas = notas.slice(-(limite - 1)).concat(nota);
    salvar();
    editar(nota);
  }

  function excluir(nota) {
    notas = notas.filter(n => n.id !== nota.id);
    salvar();
  }

  function marcacao(id) {
    return revisada?.id === id ? revisada : notas.find(n => n.id === id);
  }

  function trazer(nota) {
    if (!naTela(nota)) return;
    const {y} = ponto(nota);
    if (y < 80 || y > innerHeight - 90) {
      const alvo = acharElemento(nota);
      alvo?.scrollIntoView({block: 'center', inline: 'nearest'});
      scrollBy(0, alvo ? ponto(nota).y - innerHeight / 2 : y - innerHeight / 2);
    }
    posicionar();
  }

  function editar(nota) {
    if (ativa?.id !== nota.id) ativoAnterior();
    ativa = nota;
    aberto = true;
    posicionando = false;
    renderizar(true);
    trazer(nota);
  }

  function ativoAnterior() {
    if (ativa && !ativa.criado_em && !ativa.texto.trim() && !enviando) excluir(ativa);
  }

  function mostrar(nota) {
    if (nota.pagina !== rota()) {
      if (!rotaSegura.test(nota.pagina)) return;
      location.assign(nota.pagina + '#' + ancoraId + nota.id);
      return;
    }
    editar(nota);
    restaurarVista(nota);
    navegarPara = nota.contexto && nota.contexto !== tela() ? nota : null;
    if (navegarPara && contexto?.pagina === rota()) {
      window.dispatchEvent(new CustomEvent(eventos + 'ir', {detail: nota}));
    }
  }

  function renderizar(foco = false) {
    lancador.hidden = aberto;
    barra.hidden = !aberto;
    camada.hidden = !posicionando;
    faixa.textContent = posicionando ? 'Marcar no centro' : 'Marcar outro ponto';
    if (foco || posicionando) dica.textContent = posicionando ? 'Clique ou toque onde quer marcar.' : '';
    dica.hidden = !dica.textContent;
    const atuais = aberto ? notas.filter(naTela) : [];
    if (aberto && naTela(revisada) && !atuais.some(n => n.id === revisada.id)) atuais.push(revisada);
    marcadores.replaceChildren(...atuais.map(nota => {
      const el = botao(String(nota.numero), 'pino', () => mostrar(nota));
      el.setAttribute('aria-label', 'Abrir anotação ' + nota.numero);
      el.setAttribute('aria-pressed', String(ativa?.id === nota.id));
      el.dataset.nota = nota.id;
      return el;
    }));
    itens.replaceChildren(...notas.filter(n => n.texto.trim()).slice().reverse().map(nota =>
      botao(nota.numero + ' · ' + nota.titulo + (nota.criado_em ? '' : ' · Rascunho'),
        'item', () => { lista.open = false; mostrar(nota); })
    ));
    lista.hidden = !itens.childElementCount;
    caixa.hidden = !ativa || posicionando || !naTela(ativa);
    if (!caixa.hidden && (foco || caixa.dataset.nota !== ativa.id)) abrirBalao(ativa, foco);
    posicionar();
  }

  function abrirBalao(nota, foco) {
    caixa.dataset.nota = nota.id;
    const titulo = criar('strong', '', 'Anotação ' + nota.numero);
    const fechar = botao('×', 'fechar', () => {
      ativoAnterior();
      ativa = null;
      navegarPara = null;
      caixa.dataset.nota = '';
      renderizar();
    });
    fechar.setAttribute('aria-label', 'Fechar comentário');
    const cabecalho = criar('div', 'cabecalho');
    cabecalho.append(titulo, fechar);
    caixa.replaceChildren(cabecalho);
    if (nota.criado_em) {
      caixa.append(criar('p', 'enviada', 'Enviada à Rocha'), criar('p', 'mensagem', nota.texto));
      if (foco) fechar.focus({preventScroll: true});
      return;
    }

    const form = criar('form');
    const campo = criar('textarea');
    campo.id = 'rocha-comentario';
    campo.placeholder = 'Ex.: ajustar o contorno desta unidade.';
    campo.maxLength = 1200;
    campo.rows = 3;
    campo.required = true;
    campo.value = nota.texto;
    campo.addEventListener('input', () => {
      nota.texto = campo.value;
      salvar();
    });
    const label = criar('label', '', 'O que você quer alterar?');
    label.htmlFor = campo.id;
    const retorno = criar('p', 'retorno');
    retorno.setAttribute('role', 'status');
    retorno.hidden = true;
    const enviar = criar('button', 'principal', 'Enviar à Rocha');
    enviar.type = 'submit';
    form.append(label, campo, retorno, enviar);
    caixa.append(form);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (enviando) return;
      nota.texto = campo.value.trim();
      if (!nota.texto) { campo.focus(); return; }
      enviando = enviar.disabled = campo.disabled = true;
      enviar.textContent = 'Enviando…';
      try {
        const resposta = await fetch('/api/anotacoes', {
          method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(nota),
        });
        const dados = await resposta.json();
        if (!resposta.ok) throw new Error(dados.erro || 'Não foi possível enviar.');
        nota.criado_em = new Date().toISOString();
        salvar();
        if (ativa?.id === nota.id) renderizar(true);
      } catch (erro) {
        retorno.textContent = erro instanceof Error && erro.message.includes('hora') ? erro.message
          : 'Não foi possível enviar. Seu rascunho pode ser reenviado.';
        retorno.hidden = false;
        posicionar();
      } finally {
        enviando = enviar.disabled = campo.disabled = false;
        enviar.textContent = 'Enviar à Rocha';
      }
    });
    if (foco) campo.focus({preventScroll: true});
  }

  async function abrirPeloLink() {
    if (location.hash === hashProcessado) return;
    hashProcessado = location.hash;
    const id = location.hash.slice(1);
    if (!/^rocha-anotacao-[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) return;
    const notaId = id.slice(ancoraId.length);
    const local = notas.find(n => n.id === notaId);
    if (local?.pagina === rota()) { mostrar(local); return; }
    try {
      const resposta = await fetch('/api/portal/configuracoes/anotacoes?id=' + notaId);
      if (!resposta.ok) throw new Error();
      const {anotacao} = await resposta.json();
      if (location.hash !== '#' + id || anotacao?.pagina !== rota()) return;
      revisada = anotacao;
      mostrar(revisada);
    } catch {
      if (location.hash === '#' + id) {
        aberto = true;
        dica.textContent = 'Entre no Portal Rocha com acesso de gestão para abrir esta anotação.';
        renderizar();
        dica.hidden = false;
      }
    }
  }

  camada.addEventListener('pointerdown', ev => { inicioToque = [ev.clientX, ev.clientY]; });
  camada.addEventListener('pointercancel', () => { inicioToque = null; });
  camada.addEventListener('click', ev => {
    if (inicioToque && Math.hypot(ev.clientX - inicioToque[0], ev.clientY - inicioToque[1]) < 12) marcar(ev.clientX, ev.clientY);
    inicioToque = null;
  });
  window.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && aberto) {
      ev.stopPropagation();
      voltar();
      lancador.focus({preventScroll: true});
    }
    if (ev.altKey && ev.shiftKey && ev.code === 'KeyA') { ev.preventDefault(); iniciar(); }
  }, true);
  window.addEventListener('scroll', posicionar, true);
  window.addEventListener('resize', posicionar);
  window.visualViewport?.addEventListener('resize', posicionar);
  window.addEventListener('hashchange', abrirPeloLink);
  window.addEventListener(eventos + 'contexto', ev => {
    const tinhaContexto = contexto?.pagina === rota();
    contexto = ev.detail;
    if (navegarPara && naTela(navegarPara)) navegarPara = null;
    if (navegarPara && !tinhaContexto) {
      window.dispatchEvent(new CustomEvent(eventos + 'ir', {detail: navegarPara}));
    }
    const contextoNovo = rota() + '|' + tela();
    if (contextoNovo === chaveVisivel) { posicionar(); return; }
    chaveVisivel = contextoNovo;
    renderizar(!!ativa && naTela(ativa));
    if (ativa) { trazer(ativa); restaurarVista(ativa); }
  });
  new MutationObserver(() => {
    if (paginaAtual !== rota()) {
      paginaAtual = rota();
      if (!ativa || ativa.pagina !== rota()) voltar();
      hashProcessado = '';
      abrirPeloLink();
    }
    if (aberto) posicionar();
  }).observe(document.body, {childList: true, subtree: true});
  window.dispatchEvent(new Event(eventos + 'pedir-contexto'));
  abrirPeloLink();
})();
