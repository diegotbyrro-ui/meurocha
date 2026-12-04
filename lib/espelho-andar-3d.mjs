// R98 - Maquete 3D do pavimento tipo: a planta humanizada no piso, as paredes levantadas a partir dela,
// luz de sol com sombra e cada apartamento colorido pela situação, clicável. Abre em tela cheia pelo
// botão "Ver em 3D" do painel do andar (lib/espelho-app.mjs). Usa o mesmo three.js do prédio (carregado só quando abre).

import { carregarThree } from './espelho-predio-glb.mjs';
import { centroDoPoligono, finalNoPonto, lerParedes } from './espelho-plantas-andar.mjs';

const COR_PADRAO = { disponivel: '#34c27a', reservado: '#f2b33d', vendido: '#e0313b', bloqueado: '#6b7280', indisponivel: '#6b7280', apagada: '#9aa1aa' };
const LARGURA = 10; // largura da maquete em unidades da cena (~ 5 m por unidade)
const ALTURA_PAREDE = 0.17; // meia altura (~0,85 m): mostra o volume sem esconder o interior

/**
 * @param {HTMLElement} raiz
 * @param {{ planta: any, cores?: Record<string, string>, aoClicar?: (terminacao: number) => void, aoPassar?: (terminacao: number | null, x: number, y: number) => void, aoPronto?: () => void, animarEntrada?: boolean, aoFalhar?: (erro: unknown) => void, tour?: {aoProjetar: (final: number, x: number, y: number) => void} }} opcoes
 */
export function montarAndar3D(raiz, opcoes) {
  const COR = { ...COR_PADRAO, ...(opcoes.cores || {}) }; // R104: cores por planta na apresentação
  const planta = opcoes.planta;
  const tour = opcoes.tour;
  const PROF = (LARGURA * planta.altura) / planta.largura;
  const deUV = (u, v) => [(u - 0.5) * LARGURA, (v - 0.5) * PROF];
  const centros = tour && new Map(Object.entries(planta.unidades).map(([final, pontos]) => [Number(final), deUV(...centroDoPoligono(pontos))]));
  const estado = { destruido: false, cores: true, hover: null, dados: null, quadro: 0, ate: 0 };
  let voo = 0;
  /** @type {any} */ let T = null, renderer = null, cena = null, camera = null, controles = null, piso = null, sobre = null, canvas = null, etiquetas = null, ray = null, obs = null;
  const ouvintes = [];
  const ouvir = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); ouvintes.push(() => el.removeEventListener(ev, fn, o)); };

  const aviso = document.createElement('div');
  aviso.className = 'esp-a3d-aviso';
  aviso.textContent = 'Montando a maquete…';
  raiz.append(aviso);

  function pedirQuadro(ms = 0) {
    estado.ate = Math.max(estado.ate, performance.now() + ms);
    if (!estado.quadro && !estado.destruido) estado.quadro = requestAnimationFrame(desenhar);
  }
  function desenhar() {
    estado.quadro = 0;
    if (estado.destruido || !renderer) return;
    const mexeu = controles.update();
    renderizarCena();
    if (mexeu || performance.now() < estado.ate) pedirQuadro();
  }

  function renderizarCena() {
    renderer.render(cena, camera);
    if (centros) {
      const ponto = new T.Vector3();
      for (const [final, [x, z]] of centros) {
        ponto.set(x, ALTURA_PAREDE + 0.14, z).project(camera);
        tour.aoProjetar(final, (ponto.x + 1) * 50, (1 - ponto.y) * 50);
      }
    }
  }

  async function iniciar() {
    T = await carregarThree();
    if (estado.destruido) return;
    const [textura, paredesJson] = await Promise.all([
      new Promise((ok, falha) => new T.TextureLoader().load(planta.imagem3d || planta.imagem, ok, undefined, falha)),
      planta.paredes ? fetch(planta.paredes).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null),
    ]);
    if (estado.destruido) { textura.dispose(); return; }
    const paredes = lerParedes(paredesJson);

    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.domElement.className = 'esp-a3d-canvas';
    raiz.append(renderer.domElement);

    cena = new T.Scene();
    camera = new T.PerspectiveCamera(36, 1, 0.05, 100);
    cena.add(new T.HemisphereLight(0xfff8f0, 0x6d5d55, 1.15));
    const sol = new T.DirectionalLight(0xfff0dc, 1.9);
    sol.position.set(-5, 11, 7);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -6.5, right: 6.5, top: 4.5, bottom: -4.5, near: 1, far: 30 });
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.02;
    sol.shadow.radius = 4;
    cena.add(sol);

    // Chão de fundo (só recebe sombra, sem cor própria) e uma base sob o prédio.
    const chao = new T.Mesh(new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ opacity: 0.22 }));
    chao.rotation.x = -Math.PI / 2;
    chao.position.y = -0.16;
    chao.receiveShadow = true;
    cena.add(chao);

    // Piso: a planta humanizada (fora do prédio fica transparente).
    textura.colorSpace = T.SRGBColorSpace;
    textura.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    piso = new T.Mesh(new T.PlaneGeometry(LARGURA, PROF), new T.MeshStandardMaterial({ map: textura, roughness: 0.92, metalness: 0, alphaTest: 0.5 }));
    piso.rotation.x = -Math.PI / 2;
    piso.receiveShadow = true;
    cena.add(piso);
    // Laje: a mesma planta, escurecida, um pouco abaixo — dá espessura ao pavimento.
    const laje = new T.Mesh(new T.PlaneGeometry(LARGURA, PROF), new T.MeshBasicMaterial({ map: textura, color: 0x3a3236, alphaTest: 0.5 }));
    laje.rotation.x = -Math.PI / 2;
    laje.position.y = -0.15;
    laje.castShadow = true;
    cena.add(laje);
    for (let k = 1; k < 6; k++) {
      const c = laje.clone();
      c.position.y = -0.15 + (k * 0.15) / 6;
      c.castShadow = false;
      cena.add(c);
    }

    // Paredes tiradas da planta: lados claros, topo cinza como no desenho.
    if (paredes.length) {
      const lado = new T.MeshStandardMaterial({ color: 0xf2ede6, roughness: 0.85 });
      const topo = new T.MeshStandardMaterial({ color: 0x5f5955, roughness: 0.9 });
      const malha = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), [lado, lado, topo, lado, lado, lado], paredes.length);
      const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), e = new T.Vector3();
      paredes.forEach(([u0, v0, u1, v1], i) => {
        const [xa, za] = deUV(u0, v0);
        const [xb, zb] = deUV(u1, v1);
        p.set((xa + xb) / 2, ALTURA_PAREDE / 2, (za + zb) / 2);
        e.set(Math.max(xb - xa, 0.012), ALTURA_PAREDE, Math.max(zb - za, 0.012));
        malha.setMatrixAt(i, m4.compose(p, q, e));
      });
      malha.castShadow = true;
      malha.receiveShadow = true;
      malha.raycast = () => {};
      cena.add(malha);
    }

    // Camada colorida dos apartamentos (desenhada num canvas por cima do piso).
    canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = Math.round((2048 * planta.altura) / planta.largura);
    const texCores = new T.CanvasTexture(canvas);
    texCores.colorSpace = T.SRGBColorSpace;
    sobre = new T.Mesh(new T.PlaneGeometry(LARGURA, PROF), new T.MeshBasicMaterial({ map: texCores, transparent: true, depthWrite: false, toneMapped: false }));
    sobre.rotation.x = -Math.PI / 2;
    sobre.position.y = 0.006;
    sobre.renderOrder = 2;
    cena.add(sobre);
    etiquetas = new T.Group();
    cena.add(etiquetas);
    if (!tour) {
      cena.add(placa('FRENTE', 0, PROF / 2 + 0.55, 1.3));
      cena.add(placa('FUNDOS', 0, -PROF / 2 - 0.55, 1.3));
    }

    controles = new T.OrbitControls(camera, renderer.domElement);
    controles.enableDamping = true;
    controles.dampingFactor = 0.08;
    controles.minDistance = 2.2;
    controles.maxDistance = 18;
    controles.maxPolarAngle = Math.PI * 0.46;
    controles.target.set(0, 0, 0);
    controles.enabled = !tour;
    ouvir(controles, 'change', () => pedirQuadro());
    ray = new T.Raycaster();

    ajustarTamanho();
    obs = new ResizeObserver(ajustarTamanho);
    obs.observe(raiz);
    if (!tour) ligarPonteiro();
    desenharCores();
    aviso.remove();
    // Entrada: de cima, desce girando até a vista em perspectiva.
    if (!tour && opcoes.animarEntrada !== false) voar(emPe() ? [0.01, 17, 0] : [0, 15, 0.01], vistaInicial(), 1700);
    else { camera.position.set(...vistaInicial()); controles.update(); renderizarCena(); }
    opcoes.aoPronto?.();
  }

  // Tela em pé (celular): o comprimento do pavimento fica na vertical da tela.
  const emPe = () => camera.aspect < 1;
  const vistaInicial = () => {
    if (tour) return emPe() ? [9.7, 15.5, 1.5] : [0.25, 10.9, 11.8];
    return emPe() ? [8.8, 13.8, 1.9] : [-2.4, 7.6, 6.6];
  };

  function placa(texto, x, z, larg) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.font = '600 52px Poppins, system-ui, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(texto, 256, 50);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(new T.PlaneGeometry(larg, larg * (96 / 512)), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, -0.14, z);
    return m;
  }

  function voar(de, para, ms, alvo = controles.target.toArray()) {
    cancelAnimationFrame(voo);
    const ini = performance.now();
    const a = new T.Vector3(...de), b = new T.Vector3(...para);
    const origemDoAlvo = controles.target.clone(), destinoDoAlvo = new T.Vector3(...alvo);
    camera.position.copy(a);
    const passo = () => {
      if (estado.destruido) return;
      const t = ms ? Math.min(1, (performance.now() - ini) / ms) : 1;
      const e = tour ? t * t * (3 - 2 * t) : 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(a, b, e);
      controles.target.lerpVectors(origemDoAlvo, destinoDoAlvo, e);
      camera.lookAt(controles.target);
      renderizarCena();
      if (t < 1) voo = requestAnimationFrame(passo); else pedirQuadro();
    };
    voo = requestAnimationFrame(passo);
  }

  function ajustarTamanho() {
    if (!renderer) return;
    const w = Math.max(1, raiz.clientWidth), h = Math.max(1, raiz.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Tela em pé (celular): abre o ângulo para caber a maquete inteira.
    camera.fov = camera.aspect < 1 ? 46 : 36;
    if (tour && !controles.target.lengthSq()) camera.position.set(...vistaInicial());
    camera.updateProjectionMatrix();
    pedirQuadro();
  }

  function finalNaTela(x, y) {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObject(sobre, false)[0];
    if (!hit?.uv) return null;
    const t = finalNoPonto(planta, hit.uv.x, 1 - hit.uv.y);
    return t && estado.dados?.porFinal.get(t) ? t : null;
  }

  function ligarPonteiro() {
    const el = renderer.domElement;
    let ini = null;
    ouvir(el, 'pointerdown', (ev) => { ini = { x: ev.clientX, y: ev.clientY }; });
    ouvir(el, 'pointerup', (ev) => {
      if (!ini || Math.hypot(ev.clientX - ini.x, ev.clientY - ini.y) > 6) return;
      const t = estado.cores ? finalNaTela(ev.clientX, ev.clientY) : null;
      if (t) opcoes.aoClicar?.(t);
    });
    ouvir(el, 'pointermove', (ev) => {
      if (ev.buttons) return;
      const t = estado.cores ? finalNaTela(ev.clientX, ev.clientY) : null;
      el.style.cursor = t ? 'pointer' : 'grab';
      if (t !== estado.hover) { estado.hover = t; desenharCores(); }
      opcoes.aoPassar?.(t, ev.clientX, ev.clientY);
    });
    ouvir(el, 'pointerleave', () => { if (estado.hover) { estado.hover = null; desenharCores(); } opcoes.aoPassar?.(null, 0, 0); });
  }

  function desenharCores() {
    if (!canvas || !estado.dados) return;
    const { porFinal, filtro, selecionado } = estado.dados;
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, canvas.width, canvas.height);
    sobre.visible = estado.cores;
    etiquetas.visible = estado.cores;
    for (const sp of etiquetas.children) { sp.material.map?.dispose(); sp.material.dispose(); }
    etiquetas.clear();
    for (const [t, pts] of Object.entries(planta.unidades)) {
      const u = porFinal.get(Number(t));
      if (!u) continue;
      const st = u._status || u.status;
      const ativo = filtro ? filtro(u) : true;
      const cor = ativo ? COR[st] || COR.apagada : COR.apagada;
      const destaque = estado.hover === Number(t) || selecionado === u.id;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x * canvas.width, y * canvas.height) : g.moveTo(x * canvas.width, y * canvas.height)));
      g.closePath();
      g.globalAlpha = destaque ? 0.5 : ativo ? 0.3 : 0.12;
      g.fillStyle = cor;
      g.fill();
      g.globalAlpha = ativo ? 1 : 0.4;
      g.lineWidth = destaque ? 10 : 6;
      g.strokeStyle = destaque ? '#ffffff' : cor;
      g.stroke();
      g.globalAlpha = 1;
      if (!tour) etiquetas.add(etiqueta(String(u.numero), cor, pts));
    }
    sobre.material.map.needsUpdate = true;
    pedirQuadro();
  }

  function etiqueta(texto, cor, pts) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const g = c.getContext('2d');
    g.font = '700 54px Poppins, system-ui, sans-serif';
    const w = Math.min(248, g.measureText(texto).width + 48);
    g.fillStyle = 'rgba(20,10,14,0.85)';
    g.beginPath();
    if (g.roundRect) g.roundRect(128 - w / 2, 14, w, 68, 34); else g.rect(128 - w / 2, 14, w, 68);
    g.fill();
    g.fillStyle = cor;
    g.beginPath(); g.arc(128 - w / 2 + 26, 48, 10, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(texto, 128 + 12, 50);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
    const [cu, cv] = centroDoPoligono(pts);
    const [x, z] = deUV(cu, cv);
    sp.position.set(x, ALTURA_PAREDE + 0.35, z);
    sp.scale.set(0.95, 0.36, 1);
    sp.renderOrder = 5;
    return sp;
  }

  iniciar().catch((erro) => {
    if (estado.destruido) return;
    aviso.textContent = 'Não foi possível montar a maquete 3D neste aparelho.';
    opcoes.aoFalhar?.(erro);
  });

  return {
    revelarNoTour(ms) {
      if (!tour || !controles) return;
      voar(emPe() ? [13, 9.5, 1.65] : [0.25, 3.3, 15.5], vistaInicial(), ms, [0, 0, 0]);
    },
    aproximarNoTour(final, ms) {
      const entrada = centros && centros.get(final);
      if (!entrada || !controles) return;
      const [x, z] = entrada;
      const posicao = emPe() ? [x + 2.7, 3, z + 0.3] : [x + 0.12, 3.1, z + 2.7];
      voar(camera.position.toArray(), posicao, ms, [x, 0, z]);
    },
    voltarNoTour(ms) {
      if (tour && controles) voar(camera.position.toArray(), vistaInicial(), ms, [0, 0, 0]);
    },
    /** @param {Map<number, any>} porFinal @param {(u: any) => boolean} [filtro] @param {string | null} [selecionado] */
    pintar(porFinal, filtro, selecionado = null) { estado.dados = { porFinal, filtro, selecionado }; desenharCores(); },
    alternarCores() { estado.cores = !estado.cores; desenharCores(); return estado.cores; },
    centralizar() { if (controles) { controles.target.set(0, 0, 0); voar(camera.position.toArray(), vistaInicial(), 900); } },
    deCima() { if (controles) { controles.target.set(0, 0, 0); voar(camera.position.toArray(), emPe() ? [0.01, 17.5, 0] : [0, 12.5, 0.01], 900); } },
    destruir() {
      estado.destruido = true;
      cancelAnimationFrame(voo);
      if (estado.quadro) cancelAnimationFrame(estado.quadro);
      for (const tirar of ouvintes) tirar();
      obs?.disconnect();
      controles?.dispose();
      cena?.traverse((o) => {
        o.geometry?.dispose?.();
        for (const m of [].concat(o.material || [])) { m.map?.dispose?.(); m.dispose(); }
      });
      renderer?.dispose();
      renderer?.forceContextLoss?.();
      raiz.replaceChildren();
    },
  };
}
