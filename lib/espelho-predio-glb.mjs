// R94 - Prédio 3D real (arquivo GLB) no espelho de vendas, com three.js.
// Mesma "conversa" do prédio em CSS (lib/espelho-predio-3d.mjs): pintar, girar, girarPara, aproximar,
// girarSozinho, centralizar, destruir. Cada apartamento é uma caixa colorida (situação) por cima do modelo;
// clicar na caixa escolhe a unidade. O R da Rocha fica no topo da coluna central de cada torre.
// three.js vem de /vendor/three/three-espelho.min.js (carregado só quando o 3D abre, sem entrar no pacote do Next).
import { caixasDasUnidades } from './espelho-modelos.mjs';
import { centroDoPoligono, finalNoPonto, lerParedes, paredesDaPlanta, posicaoDaPlantaNaTorre } from './espelho-plantas-andar.mjs';

const URL_THREE = '/vendor/three/three-espelho.min.js';
const MARCA = '/experiencia/easy-rota-do-mar/rocha-r.png';
const CORES_PADRAO = { disponivel: 0x34c27a, reservado: 0xf2b33d, vendido: 0xe0313b, bloqueado: 0x6b7280, indisponivel: 0x6b7280, apagada: 0x9aa1aa };

let promessaThree = null;
export function carregarThree() {
  if (!promessaThree) promessaThree = import(/* webpackIgnore: true */ URL_THREE);
  return promessaThree;
}

/** O navegador consegue desenhar WebGL? */
export function temWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * @param {HTMLElement} raiz
 * @param {{ modelo: any, blocos: any[], plantaAndar?: any, cores?: Record<string, number>, aoClicar?: (id: string, ev: { multi: boolean }) => void, aoPassar?: (id: string | null, x: number, y: number) => void, aoDuploClique?: (id: string) => void, aoFalhar?: (erro: unknown) => void }} opcoes
 */
export function montarPredioGLB(raiz, opcoes) {
  // R104: a apresentação pode pintar por planta (slim, premium...) em vez de por situação.
  const CORES = { ...CORES_PADRAO, ...(opcoes.cores || {}) };
  const HEX_STATUS = Object.fromEntries(Object.entries(CORES).map(([k, v]) => [k, `#${v.toString(16).padStart(6, '0')}`]));
  const aviso = document.createElement('div');
  aviso.className = 'esp-glb-aviso';
  aviso.textContent = 'Carregando o prédio 3D…';
  const tela = document.createElement('div');
  tela.className = 'esp-glb';
  raiz.replaceChildren(tela, aviso);

  const caixas = caixasDasUnidades(opcoes.modelo, opcoes.blocos) || [];
  const estado = { pronto: false, destruido: false, pendente: null, mostrarCores: true, auto: false, foco: null, realce: null };
  // R95: limites de cada andar (para isolar o andar e desenhar o contorno dele).
  const andares = new Map();
  for (const c of caixas) {
    const k = `${c.bloco}|${c.andar}`;
    const a = andares.get(k) || { y0: Infinity, y1: -Infinity };
    a.y0 = Math.min(a.y0, c.min[1]); a.y1 = Math.max(a.y1, c.max[1]);
    andares.set(k, a);
  }
  // R96: corte do prédio com a planta real do andar aberto.
  const corte = { textura: null, carregando: null, falhou: false, ativo: null, grupo: null, overlay: null, canvas: null, plano: null };
  const materiaisCortaveis = [];
  const idPorChave = new Map();
  let ultimaPintura = null;
  /** @type {any} */ let T = null;
  /** @type {any} */ let renderer = null, cena = null, camera = null, controles = null, instancias = null, contornos = null, raycaster = null, laje = null, centroModelo = null;
  const matrizes = []; // posição/tamanho original de cada caixa
  const idPorIndice = []; // índice da caixa -> id da unidade
  let quadroAgendado = false, animacao = null, ro = null;
  const ouvintes = [];
  const ouvir = (alvo, ev, fn, o) => { alvo.addEventListener(ev, fn, o); ouvintes.push(() => alvo.removeEventListener(ev, fn, o)); };

  function pedirQuadro() {
    if (quadroAgendado || estado.destruido || !renderer) return;
    quadroAgendado = true;
    requestAnimationFrame(quadro);
  }
  function quadro() {
    quadroAgendado = false;
    if (estado.destruido) return;
    const mudou = controles.update();
    if (animacao) animacao();
    renderer.render(cena, camera);
    if (mudou || controles.autoRotate || animacao) pedirQuadro();
  }

  function tamanho() {
    const r = tela.getBoundingClientRect();
    const w = Math.max(r.width, 10), h = Math.max(r.height, 10);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Tela em pé (celular): abre o ângulo para o prédio inteiro caber na largura.
    camera.fov = camera.aspect >= 1 ? 32 : Math.min((2 * Math.atan(Math.tan((16 * Math.PI) / 180) / camera.aspect) * 180) / Math.PI, 70);
    camera.updateProjectionMatrix();
    pedirQuadro();
  }

  async function iniciar() {
    T = await carregarThree();
    if (estado.destruido) return;
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'esp-glb-canvas';
    renderer.domElement.setAttribute('aria-label', 'Prédio em 3D. Arraste para girar. Use a aba Tabela para navegar pelo teclado.');
    renderer.domElement.setAttribute('role', 'img');
    tela.appendChild(renderer.domElement);

    cena = new T.Scene();
    cena.add(new T.HemisphereLight(0xdfe9ff, 0x3a2a25, 2.1));
    const sol = new T.DirectionalLight(0xffe2c2, 2.2);
    sol.position.set(1.6, 2.4, 2.2);
    cena.add(sol);
    const contraluz = new T.DirectionalLight(0x9fb7ff, 0.7);
    contraluz.position.set(-2, 1.2, -1.5);
    cena.add(contraluz);

    const centro = new T.Vector3(...(opcoes.modelo.centro || [0, 0.45, 0]));
    centroModelo = centro.clone();
    camera = new T.PerspectiveCamera(32, 1, 0.01, 50);
    camera.position.set(centro.x + 1.1, centro.y + 0.5, centro.z + 2.3);

    controles = new T.OrbitControls(camera, renderer.domElement);
    controles.target.copy(centro);
    controles.enableDamping = true;
    controles.dampingFactor = 0.08;
    controles.minDistance = 0.55;
    controles.maxDistance = 4.5;
    controles.maxPolarAngle = Math.PI * 0.49; // não deixa a câmera ir para baixo do chão
    controles.enablePan = false;
    controles.autoRotateSpeed = 0.8;
    controles.addEventListener('change', pedirQuadro);
    controles.update();

    // Chão: disco escuro com sombra suave embaixo do prédio.
    const tex = document.createElement('canvas');
    tex.width = tex.height = 256;
    const g = tex.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    grad.addColorStop(0, 'rgba(0,0,0,0.55)');
    grad.addColorStop(0.45, 'rgba(0,0,0,0.25)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const sombra = new T.Mesh(new T.PlaneGeometry(2.6, 2.6), new T.MeshBasicMaterial({ map: new T.CanvasTexture(tex), transparent: true, depthWrite: false }));
    sombra.rotation.x = -Math.PI / 2;
    sombra.position.y = 0.001;
    cena.add(sombra);

    ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(tamanho) : null;
    ro?.observe(tela);
    tamanho();

    // Modelo
    const gltf = await new Promise((ok, erro) => new T.GLTFLoader().load(opcoes.modelo.url, ok, (ev) => {
      if (ev.total) aviso.textContent = `Carregando o prédio 3D… ${Math.round((ev.loaded / ev.total) * 100)}%`;
    }, erro));
    if (estado.destruido) return;
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material?.map) o.material.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) materiaisCortaveis.push(m);
    });
    cena.add(gltf.scene);

    // R da Rocha no topo
    const marca = await new Promise((ok) => new T.TextureLoader().load(MARCA, ok, undefined, () => ok(null)));
    if (marca) {
      marca.colorSpace = T.SRGBColorSpace;
      const proporcao = marca.image.height / marca.image.width;
      for (const m of opcoes.modelo.marcas || []) {
        const placa = new T.Mesh(new T.PlaneGeometry(m.largura, m.largura * proporcao), new T.MeshBasicMaterial({ map: marca, transparent: true, toneMapped: false }));
        placa.position.set(m.centro[0], m.centro[1], m.z + (m.lado === '-z' ? -0.0015 : 0.0015));
        if (m.lado === '-z') placa.rotation.y = Math.PI;
        materiaisCortaveis.push(placa.material);
        cena.add(placa);
      }
    }

    // Apartamentos: uma caixa por unidade (uma malha só, com cor por caixa).
    const geo = new T.BoxGeometry(1, 1, 1);
    const mat = new T.MeshBasicMaterial({ transparent: true, opacity: 0.46, depthWrite: false, toneMapped: false });
    instancias = new T.InstancedMesh(geo, mat, Math.max(caixas.length, 1));
    instancias.count = caixas.length;
    const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3();
    caixas.forEach((c, i) => {
      p.set((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2);
      s.set(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]);
      matrizes[i] = m4.compose(p, q, s).clone();
      instancias.setMatrixAt(i, matrizes[i]);
      instancias.setColorAt(i, new T.Color(CORES.apagada));
    });
    instancias.renderOrder = 2;
    cena.add(instancias);
    contornos = new T.Group();
    contornos.renderOrder = 3;
    cena.add(contornos);
    raycaster = new T.Raycaster();

    // R95: contorno do andar (aparece ao passar o mouse na régua e quando o andar está aberto).
    laje = new T.Group();
    laje.add(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false })));
    laje.add(new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false })));
    laje.renderOrder = 4;
    laje.visible = false;
    cena.add(laje);

    estado.pronto = true;
    aviso.remove();
    if (estado.pendente) aplicarPintura(...estado.pendente);
    if (estado.foco) api.focarAndar(estado.foco.bloco, estado.foco.andar, true);
    instalarGestos();
    pedirQuadro();
  }

  function aplicarPintura(unidades, sel, filtro) {
    if (!instancias) return;
    const porChave = new Map(unidades.map((u) => [`${u.bloco}|${u.andar}|${u.terminacao}`, u]));
    ultimaPintura = { porChave, sel, filtro };
    idPorChave.clear();
    for (const [k, u] of porChave) idPorChave.set(k, u.id);
    const cor = new T.Color();
    idPorIndice.length = 0;
    caixas.forEach((c, i) => {
      const u = porChave.get(c.chave);
      idPorIndice[i] = u ? u.id : null;
      const st = u ? (u._status || u.status) : 'apagada';
      cor.setHex(!u || !filtro(u) ? CORES.apagada : CORES[st] ?? CORES.apagada);
      if (u && !filtro(u)) cor.multiplyScalar(0.55);
      instancias.setColorAt(i, cor);
    });
    instancias.instanceColor.needsUpdate = true;
    aplicarFoco();
    instancias.visible = estado.mostrarCores && !corte.ativo;
    // contorno branco nas selecionadas
    for (const filho of [...contornos.children]) { filho.geometry.dispose(); contornos.remove(filho); }
    const arestas = new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1));
    caixas.forEach((c, i) => {
      if (!idPorIndice[i] || !sel.has(idPorIndice[i])) return;
      const l = new T.LineSegments(arestas.clone(), new T.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
      l.userData.chave = c.chave;
      if (estado.foco && !c.chave.startsWith(`${estado.foco.bloco}|${estado.foco.andar}|`)) l.visible = false;
      l.position.set((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2);
      l.scale.set((c.max[0] - c.min[0]) * 1.04, (c.max[1] - c.min[1]) * 1.08, (c.max[2] - c.min[2]) * 1.04);
      contornos.add(l);
    });
    arestas.dispose();
    desenharOverlay();
    pedirQuadro();
  }

  // ---------- R96: corte com a planta do andar ----------
  function carregarPlanta() {
    if (!opcoes.plantaAndar || corte.falhou) return Promise.resolve(null);
    if (!corte.carregando) {
      const pa = opcoes.plantaAndar;
      const paredes = pa.paredes
        ? fetch(pa.paredes).then((r) => (r.ok ? r.json() : null)).then((j) => { corte.paredes = lerParedes(j); }).catch(() => {})
        : Promise.resolve();
      const carregar = (url, reserva) => new Promise((ok) => new T.TextureLoader().load(url, ok, undefined, () => (reserva ? carregar(reserva).then(ok) : ok(null))));
      const imagem = carregar(pa.imagem3d || pa.imagem, pa.imagem3d ? pa.imagem : null).then((tex) => {
        if (!tex) { corte.falhou = true; return null; }
        tex.colorSpace = T.SRGBColorSpace;
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        corte.textura = tex;
        return tex;
      });
      corte.carregando = Promise.all([imagem, paredes]).then(([tex]) => tex);
    }
    return corte.carregando;
  }

  function pisoDoAndar(bloco, andar) {
    const a = andares.get(`${bloco}|${andar}`);
    if (!a) return null;
    const h = (a.y1 - a.y0) / 0.88; // as caixas deixam 6% de folga em cima e embaixo
    return { piso: a.y0 - h * 0.06, altura: h };
  }

  function tirarCorte() {
    if (!corte.ativo) return;
    corte.ativo = null;
    for (const m of materiaisCortaveis) { m.clippingPlanes = null; m.needsUpdate = true; }
    if (corte.grupo) {
      corte.grupo.traverse((o) => {
        if (!o.isSprite) o.geometry?.dispose?.();
        for (const m of [].concat(o.material || [])) { if (m.map && m.map !== corte.textura) m.map.dispose(); m.dispose(); }
      });
      cena.remove(corte.grupo);
    }
    corte.grupo = null; corte.overlay = null; corte.canvas = null; corte.etiquetas = null;
    if (instancias) instancias.visible = estado.mostrarCores;
    if (contornos) contornos.visible = estado.mostrarCores;
    pedirQuadro();
  }

  function montarCorte(bloco, andar) {
    tirarCorte();
    const p = pisoDoAndar(bloco, andar);
    if (!p || !corte.textura) return false;
    corte.ativo = { bloco, andar };
    renderer.localClippingEnabled = true;
    corte.plano = new T.Plane(new T.Vector3(0, -1, 0), p.piso + p.altura * 0.42);
    for (const m of materiaisCortaveis) { m.clippingPlanes = [corte.plano]; m.needsUpdate = true; }
    const grupo = new T.Group();
    for (const b of opcoes.blocos) {
      const torre = opcoes.modelo.blocos[b.id];
      const pos = posicaoDaPlantaNaTorre(opcoes.plantaAndar, torre);
      const pt = pisoDoAndar(b.id, andar) || p;
      if (!pos) continue;
      // Laje escura (tampa o oco do modelo) + a planta por cima.
      const tampa = new T.Mesh(new T.PlaneGeometry(torre.x[1] - torre.x[0], torre.z[1] - torre.z[0]), new T.MeshBasicMaterial({ color: 0x1f1a1c, toneMapped: false }));
      tampa.rotation.x = -Math.PI / 2;
      tampa.position.set((torre.x[0] + torre.x[1]) / 2, pt.piso + 0.001, (torre.z[0] + torre.z[1]) / 2);
      grupo.add(tampa);
      const suporte = new T.Group();
      suporte.position.set(pos.centro[0], pt.piso + 0.003, pos.centro[1]);
      suporte.rotation.y = pos.giro;
      const geo = new T.PlaneGeometry(pos.largura, pos.profundidade);
      const planta = new T.Mesh(geo, new T.MeshBasicMaterial({ map: corte.textura, transparent: true, alphaTest: 0.04, toneMapped: false }));
      planta.rotation.x = -Math.PI / 2;
      suporte.add(planta);
      if (b.id === bloco) {
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = Math.round((1600 * opcoes.plantaAndar.altura) / opcoes.plantaAndar.largura);
        const tex = new T.CanvasTexture(canvas);
        tex.colorSpace = T.SRGBColorSpace;
        const over = new T.Mesh(geo.clone(), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
        over.rotation.x = -Math.PI / 2;
        over.position.y = 0.002;
        over.renderOrder = 5;
        suporte.add(over);
        corte.overlay = over; corte.canvas = canvas;
      }
      grupo.add(suporte);
      grupo.add(paredesDaTorre(pos, pt));
    }
    corte.etiquetas = new T.Group();
    grupo.add(corte.etiquetas);
    corte.grupo = grupo;
    cena.add(grupo);
    if (instancias) instancias.visible = false;
    if (contornos) contornos.visible = false;
    desenharLaje();
    desenharOverlay();
    return true;
  }

  // R97: paredes do contorno dos apartamentos, brancas como maquete, levantadas sobre a planta.
  let segmentosParede = null;
  function paredesDaTorre(pos, pt) {
    if (corte.paredes?.length) return paredesReais(pos, pt);
    segmentosParede = segmentosParede || paredesDaPlanta(opcoes.plantaAndar);
    const altura = pt.altura * 0.3;
    const espessura = 0.0032;
    const geo = new T.BoxGeometry(1, 1, 1);
    const mat = new T.MeshLambertMaterial({ color: 0xf4f0ea });
    const malha = new T.InstancedMesh(geo, mat, segmentosParede.length);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), esc = new T.Vector3();
    segmentosParede.forEach(([[u0, v0], [u1, v1]], i) => {
      const [x0, z0] = pos.deUV(u0, v0);
      const [x1, z1] = pos.deUV(u1, v1);
      const dx = x1 - x0, dz = z1 - z0;
      p.set((x0 + x1) / 2, pt.piso + altura / 2 + 0.003, (z0 + z1) / 2);
      // segmentos são retos (só em x ou só em z): a caixa estica no eixo do segmento
      esc.set(Math.abs(dx) + espessura, altura, Math.abs(dz) + espessura);
      malha.setMatrixAt(i, m4.compose(p, q, esc));
    });
    malha.instanceMatrix.needsUpdate = true;
    malha.raycast = () => {}; // clicar atravessa a parede e cai no apartamento
    return malha;
  }

  // R98: paredes tiradas da planta (todas, por dentro dos apartamentos também): topo cinza como na planta, lados claros.
  function paredesReais(pos, pt) {
    const altura = pt.altura * 0.36;
    const lado = new T.MeshLambertMaterial({ color: 0xf1ece5 });
    const topo = new T.MeshLambertMaterial({ color: 0x6f6a66 });
    const malha = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), [lado, lado, topo, lado, lado, lado], corte.paredes.length);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), esc = new T.Vector3();
    corte.paredes.forEach(([u0, v0, u1, v1], i) => {
      const [xa, za] = pos.deUV(u0, v0);
      const [xb, zb] = pos.deUV(u1, v1);
      p.set((xa + xb) / 2, pt.piso + 0.003 + altura / 2, (za + zb) / 2);
      esc.set(Math.abs(xb - xa), altura, Math.abs(zb - za));
      malha.setMatrixAt(i, m4.compose(p, q, esc));
    });
    malha.instanceMatrix.needsUpdate = true;
    malha.raycast = () => {};
    return malha;
  }

  function desenharOverlay() {
    if (!corte.ativo || !corte.canvas || !ultimaPintura) return;
    const { bloco, andar } = corte.ativo;
    const c = corte.canvas, g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    corte.overlay.visible = estado.mostrarCores;
    const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
    for (const [t, pts] of Object.entries(opcoes.plantaAndar.unidades)) {
      const u = ultimaPintura.porChave.get(`${bloco}|${andar}|${t}`);
      if (!u) continue;
      const st = u._status || u.status;
      const ativo = ultimaPintura.filtro(u);
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x * c.width, y * c.height) : g.moveTo(x * c.width, y * c.height)));
      g.closePath();
      g.globalAlpha = ativo ? 0.34 : 0.14;
      g.fillStyle = hex(ativo ? CORES[st] ?? CORES.apagada : CORES.apagada);
      g.fill();
      g.globalAlpha = 1;
      const sel = ultimaPintura.sel.has(u.id);
      g.lineWidth = sel ? 9 : 3;
      g.strokeStyle = sel ? '#ffffff' : 'rgba(255,255,255,0.75)';
      g.stroke();
    }
    corte.overlay.material.map.needsUpdate = true;
    desenharEtiquetas();
    pedirQuadro();
  }

  // Números dos apartamentos flutuando acima das paredes (sempre visíveis).
  function desenharEtiquetas() {
    if (!corte.ativo || !corte.etiquetas || !ultimaPintura) return;
    const { bloco, andar } = corte.ativo;
    for (const sp of corte.etiquetas.children) { sp.material.map?.dispose(); sp.material.dispose(); }
    corte.etiquetas.clear();
    corte.etiquetas.visible = estado.mostrarCores;
    const torre = opcoes.modelo.blocos[bloco];
    const pos = posicaoDaPlantaNaTorre(opcoes.plantaAndar, torre);
    const pt = pisoDoAndar(bloco, andar);
    if (!pos || !pt) return;
    for (const [t, pts] of Object.entries(opcoes.plantaAndar.unidades)) {
      const u = ultimaPintura.porChave.get(`${bloco}|${andar}|${t}`);
      if (!u) continue;
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 96;
      const g = cv.getContext('2d');
      const texto = String(u.numero);
      g.font = '700 54px Poppins, system-ui, sans-serif';
      const w = Math.min(248, g.measureText(texto).width + 44);
      g.fillStyle = 'rgba(20,10,14,0.82)';
      g.beginPath();
      if (g.roundRect) g.roundRect(128 - w / 2, 14, w, 68, 34); else g.rect(128 - w / 2, 14, w, 68);
      g.fill();
      g.fillStyle = HEX_STATUS[u._status || u.status] || '#ffffff';
      g.beginPath(); g.arc(128 - w / 2 + 24, 48, 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(texto, 128 + 10, 50);
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
      const [cu, cvv] = centroDoPoligono(pts);
      const [x, z] = pos.deUV(cu, cvv);
      sp.position.set(x, pt.piso + pt.altura * 0.42, z);
      sp.scale.set(0.12, 0.045, 1);
      sp.renderOrder = 8;
      corte.etiquetas.add(sp);
    }
  }

  /** R95: com um andar aberto, só as caixas dele aparecem, por cima do prédio (raio X). */
  function aplicarFoco() {
    if (!instancias) return;
    const f = estado.foco;
    const zero = new T.Matrix4().makeScale(0, 0, 0);
    caixas.forEach((c, i) => instancias.setMatrixAt(i, !f || (c.bloco === f.bloco && c.andar === f.andar) ? matrizes[i] : zero));
    instancias.instanceMatrix.needsUpdate = true;
    instancias.boundingSphere = null;
    instancias.boundingBox = null;
    instancias.material.depthTest = !f;
    instancias.material.opacity = f ? 0.72 : 0.46;
    instancias.material.needsUpdate = true;
    for (const l of contornos.children) l.visible = !f || l.userData.chave?.startsWith(`${f.bloco}|${f.andar}|`);
    desenharLaje();
  }

  function caixaDoAndar(bloco, andar) {
    const t = opcoes.modelo.blocos[bloco];
    const a = andares.get(`${bloco}|${andar}`);
    if (!t || !a) return null;
    const folga = 0.012;
    return { min: [t.x[0] - folga, a.y0 - 0.002, t.z[0] - folga], max: [t.x[1] + folga, a.y1 + 0.002, t.z[1] + folga] };
  }

  function desenharLaje() {
    if (!laje) return;
    let alvo = estado.realce || (corte.ativo ? null : estado.foco);
    if (alvo && corte.ativo && alvo.bloco === corte.ativo.bloco && alvo.andar === corte.ativo.andar) alvo = null;
    const c = alvo ? caixaDoAndar(alvo.bloco, alvo.andar) : null;
    laje.visible = Boolean(c);
    if (c) {
      laje.position.set((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2);
      laje.scale.set(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]);
    }
    pedirQuadro();
  }

  function idNoPonto(x, y) {
    if (!renderer) return null;
    const r = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    if (corte.ativo && corte.overlay) {
      if (!corte.overlay.visible) return null;
      const hitP = raycaster.intersectObject(corte.overlay, false)[0];
      if (!hitP?.uv) return null;
      const t = finalNoPonto(opcoes.plantaAndar, hitP.uv.x, 1 - hitP.uv.y);
      return t ? idPorChave.get(`${corte.ativo.bloco}|${corte.ativo.andar}|${t}`) || null : null;
    }
    if (!instancias || !instancias.visible) return null;
    const hit = raycaster.intersectObject(instancias, false)[0];
    return hit && hit.instanceId !== undefined ? idPorIndice[hit.instanceId] || null : null;
  }

  function instalarGestos() {
    const el = renderer.domElement;
    let inicio = null;
    ouvir(el, 'pointerdown', (ev) => {
      inicio = { x: ev.clientX, y: ev.clientY, multi: ev.ctrlKey || ev.metaKey || ev.shiftKey };
      if (controles.autoRotate) { controles.autoRotate = false; estado.auto = false; }
      animacao = null;
    });
    ouvir(el, 'pointerup', (ev) => {
      if (!inicio) return;
      const andou = Math.abs(ev.clientX - inicio.x) + Math.abs(ev.clientY - inicio.y);
      const multi = inicio.multi;
      inicio = null;
      if (andou > 6) return;
      const id = idNoPonto(ev.clientX, ev.clientY);
      if (id) opcoes.aoClicar?.(id, { multi });
    });
    let ultimo = 0;
    ouvir(el, 'pointermove', (ev) => {
      if (ev.pointerType !== 'mouse' || inicio) return;
      const agora = performance.now();
      if (agora - ultimo < 50) return;
      ultimo = agora;
      const id = idNoPonto(ev.clientX, ev.clientY);
      el.style.cursor = id ? 'pointer' : 'grab';
      opcoes.aoPassar?.(id, ev.clientX, ev.clientY);
    });
    ouvir(el, 'pointerleave', () => opcoes.aoPassar?.(null, 0, 0));
    // R95: duplo clique num apartamento abre o andar dele.
    ouvir(el, 'dblclick', (ev) => {
      const id = idNoPonto(ev.clientX, ev.clientY);
      if (id) opcoes.aoDuploClique?.(id);
    });
  }

  /** Leva a câmera suavemente até um ângulo (graus): yaw em volta do prédio, tilt para cima. */
  /** Zera o "embalo" do arraste (amortecimento), para não continuar girando depois de um botão. */
  function pararEmbalo() {
    controles.enableDamping = false;
    controles.update();
    controles.enableDamping = true;
  }

  function voarPara(azimute, elevacao, distancia, novoAlvo) {
    if (!controles) return;
    pararEmbalo();
    const alvo = controles.target;
    const alvoIni = alvo.clone();
    const alvoFim = novoAlvo ? novoAlvo.clone() : alvo.clone();
    const atual = camera.position.clone().sub(alvo);
    const esf = new T.Spherical().setFromVector3(atual);
    const fim = new T.Spherical(distancia ?? esf.radius, Math.PI / 2 - (elevacao * Math.PI) / 180, (azimute * Math.PI) / 180);
    let d = fim.theta - esf.theta;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const ini = { r: esf.radius, phi: esf.phi, theta: esf.theta };
    const t0 = performance.now(), dur = 550;
    animacao = () => {
      const k = Math.min((performance.now() - t0) / dur, 1);
      const e = 1 - Math.pow(1 - k, 3);
      const s = new T.Spherical(ini.r + (fim.radius - ini.r) * e, ini.phi + (fim.phi - ini.phi) * e, ini.theta + d * e);
      alvo.lerpVectors(alvoIni, alvoFim, e);
      camera.position.copy(alvo).add(new T.Vector3().setFromSpherical(s));
      camera.lookAt(alvo);
      if (k >= 1) animacao = null;
    };
    pedirQuadro();
  }
  function anguloAtual() {
    const esf = new T.Spherical().setFromVector3(camera.position.clone().sub(controles.target));
    return { azimute: (esf.theta * 180) / Math.PI, elevacao: 90 - (esf.phi * 180) / Math.PI, raio: esf.radius };
  }

  iniciar().catch((e) => {
    if (estado.destruido) return;
    aviso.textContent = 'Não foi possível abrir o prédio 3D.';
    opcoes.aoFalhar?.(e);
  });

  const api = {
    tipo: 'glb',
    pintar(unidades, { selecionadas = new Set(), filtro = () => true } = {}) {
      if (!estado.pronto) { estado.pendente = [unidades, selecionadas, filtro]; return; }
      aplicarPintura(unidades, selecionadas, filtro);
    },
    /** yaw em graus como no prédio em CSS: 0 = de frente, 180 = fundos. */
    girarPara(yaw, tilt = 14) { if (controles) voarPara(-yaw, tilt + 6); },
    girar(delta) { if (!controles) return; const a = anguloAtual(); voarPara(a.azimute - delta, a.elevacao, a.raio); },
    aproximar(fator) { if (!controles) return; const a = anguloAtual(); voarPara(a.azimute, a.elevacao, Math.min(Math.max(a.raio / fator, controles.minDistance), controles.maxDistance)); },
    girarSozinho() { if (!controles) return false; controles.autoRotate = !controles.autoRotate; estado.auto = controles.autoRotate; pedirQuadro(); return controles.autoRotate; },
    centralizar() { if (controles) voarPara(26, 16, 2.6, centroModelo); },
    /** R104: vira o prédio para a fachada da frente da torre escolhida. */
    olharBloco(bloco) {
      const t = opcoes.modelo.blocos[bloco];
      if (!controles || !t) return;
      voarPara((t.frente === '-z' ? 180 : 0) + 26, 16, 2.6, centroModelo);
    },
    /** R95: abre um andar (só as unidades dele aparecem e a câmera vai até lá). null volta ao prédio inteiro. */
    focarAndar(bloco, andar, forcar = false) {
      const novo = bloco && Number.isInteger(andar) && andares.has(`${bloco}|${andar}`) ? { bloco, andar } : null;
      const tinha = estado.foco;
      if (!forcar && tinha && novo && tinha.bloco === novo.bloco && tinha.andar === novo.andar) return;
      if (!forcar && !tinha && !novo) return;
      estado.foco = novo;
      if (!estado.pronto) return;
      aplicarFoco();
      if (novo) {
        const c = caixaDoAndar(bloco, andar);
        const t = opcoes.modelo.blocos[bloco];
        const alvo = new T.Vector3((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2);
        // Olha pela fachada da frente da torre (lado de fora), um pouco de lado e de cima.
        const base = t.frente === '-z' ? 180 : 0;
        if (opcoes.plantaAndar && !corte.falhou) {
          // R96: corta o prédio no andar e mostra a planta real; enquanto a imagem carrega, fica o raio X.
          if (corte.textura) montarCorte(bloco, andar);
          else {
            tirarCorte();
            carregarPlanta().then(() => { if (estado.foco && estado.foco.bloco === bloco && estado.foco.andar === andar && !estado.destruido) montarCorte(bloco, andar); });
          }
          const p = pisoDoAndar(bloco, andar);
          alvo.y = p ? p.piso : alvo.y;
          voarPara(base + 18, 52, camera.aspect < 1 ? 2.1 : 1.55, alvo); // celular em pé: um pouco mais longe
        } else voarPara(base + 24, 30, 1.95, alvo);
      } else {
        tirarCorte();
        if (tinha) voarPara(26, 16, 2.6, centroModelo);
      }
    },
    /** R95: só o contorno do andar (ao passar o mouse na régua). */
    realcarAndar(bloco, andar) {
      estado.realce = bloco && Number.isInteger(andar) ? { bloco, andar } : null;
      desenharLaje();
    },
    alternarCores() {
      estado.mostrarCores = !estado.mostrarCores;
      if (corte.ativo) { if (corte.overlay) corte.overlay.visible = estado.mostrarCores; if (corte.etiquetas) corte.etiquetas.visible = estado.mostrarCores; }
      else if (instancias) { instancias.visible = estado.mostrarCores; contornos.visible = estado.mostrarCores; }
      pedirQuadro();
      return estado.mostrarCores;
    },
    destruir() {
      estado.destruido = true;
      tirarCorte();
      corte.textura?.dispose?.();
      for (const tirar of ouvintes) tirar();
      ro?.disconnect();
      controles?.dispose();
      if (cena) cena.traverse((o) => { o.geometry?.dispose?.(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { m.map?.dispose?.(); m.dispose?.(); } });
      renderer?.dispose();
      renderer?.forceContextLoss?.();
      raiz.replaceChildren();
    },
  };
  return api;
}
