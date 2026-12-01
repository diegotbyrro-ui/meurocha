// R94 - Prédio 3D real (arquivo GLB) no espelho de vendas, com three.js.
// Mesma "conversa" do prédio em CSS (lib/espelho-predio-3d.mjs): pintar, girar, girarPara, aproximar,
// girarSozinho, centralizar, destruir. Cada apartamento é uma caixa colorida (situação) por cima do modelo;
// clicar na caixa escolhe a unidade. O R da Rocha fica no topo da coluna central de cada torre.
// three.js vem de /vendor/three/three-espelho.min.js (carregado só quando o 3D abre, sem entrar no pacote do Next).
import { caixasDasUnidades } from './espelho-modelos.mjs';

const URL_THREE = '/vendor/three/three-espelho.min.js';
const MARCA = '/experiencia/easy-rota-do-mar/rocha-r.png';
const CORES = { disponivel: 0x34c27a, reservado: 0xf2b33d, vendido: 0xe0313b, bloqueado: 0x6b7280, indisponivel: 0x6b7280, apagada: 0x9aa1aa };

let promessaThree = null;
function carregarThree() {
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
 * @param {{ modelo: any, blocos: any[], aoClicar?: (id: string, ev: { multi: boolean }) => void, aoPassar?: (id: string | null, x: number, y: number) => void, aoFalhar?: (erro: unknown) => void }} opcoes
 */
export function montarPredioGLB(raiz, opcoes) {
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
    gltf.scene.traverse((o) => { if (o.isMesh && o.material?.map) o.material.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); });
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
    instancias.visible = estado.mostrarCores;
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
    pedirQuadro();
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
    const alvo = estado.realce || estado.foco;
    const c = alvo ? caixaDoAndar(alvo.bloco, alvo.andar) : null;
    laje.visible = Boolean(c);
    if (c) {
      laje.position.set((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2);
      laje.scale.set(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]);
    }
    pedirQuadro();
  }

  function idNoPonto(x, y) {
    if (!instancias || !instancias.visible) return null;
    const r = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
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
        // Olha pela fachada da frente da torre (lado de fora), um pouco de lado e de cima.
        const base = t.frente === '-z' ? 180 : 0;
        voarPara(base + 24, 30, 1.95, new T.Vector3((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2));
      } else if (tinha) voarPara(26, 16, 2.6, centroModelo);
    },
    /** R95: só o contorno do andar (ao passar o mouse na régua). */
    realcarAndar(bloco, andar) {
      estado.realce = bloco && Number.isInteger(andar) ? { bloco, andar } : null;
      desenharLaje();
    },
    alternarCores() { estado.mostrarCores = !estado.mostrarCores; if (instancias) { instancias.visible = estado.mostrarCores; contornos.visible = estado.mostrarCores; } pedirQuadro(); return estado.mostrarCores; },
    destruir() {
      estado.destruido = true;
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
