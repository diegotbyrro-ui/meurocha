import { carregarThree } from './espelho-predio-glb.mjs';

const MODELO = '/portal/empreendimentos/torre-norte.glb';
const MARCA = '/experiencia/easy-rota-do-mar/rocha-r.png';
const VOLTA = Math.PI * 2;
const FRENTE = -0.26;

/**
 * Exibe a Torre Norte isolada do GLB do espelho, com a mesma orientação da prévia.
 * @param {HTMLElement} host
 * @param {{ sinal: AbortSignal, aoGirar: (girando: boolean) => void, aoFalhar: () => void }} opcoes
 */
export async function montarMiniaturaTorreNorte(host, { sinal, aoGirar, aoFalhar }) {
  const T = await carregarThree();
  sinal.throwIfAborted();

  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Miniatura da Torre Norte. Use as setas esquerda e direita para girar.');

  const cena = new T.Scene();
  const camera = new T.PerspectiveCamera(31, 1, 0.05, 20);
  const interacao = new AbortController();
  let observador;
  let angulo = FRENTE;
  let arrasto = null;
  let giro = null;
  let quadro = 0;
  let destruido = false;

  function renderizar() {
    const distancia = Math.max(2.25, 2 / camera.aspect);
    camera.position.set(Math.sin(angulo) * distancia, 0.782, Math.cos(angulo) * distancia);
    camera.lookAt(0, 0.492, 0);
    renderer.render(cena, camera);
  }

  function pausar() {
    if (!giro) return;
    giro = null;
    cancelAnimationFrame(quadro);
    aoGirar(false);
  }

  function animar(agora) {
    if (!giro) return;
    const passo = giro.anterior === null ? 0 : Math.min(45, agora - giro.anterior);
    angulo = Math.min(giro.final, angulo + passo * Math.PI / 4000);
    giro.anterior = agora;
    renderizar();
    if (angulo >= giro.final) pausar();
    else quadro = requestAnimationFrame(animar);
  }

  function alternarGiro() {
    if (giro) return pausar();
    giro = { anterior: null, final: angulo + VOLTA };
    aoGirar(true);
    quadro = requestAnimationFrame(animar);
  }

  function liberarCena() {
    cena.traverse(objeto => {
      if (!objeto.isMesh) return;
      objeto.geometry.dispose();
      for (const material of Array.isArray(objeto.material) ? objeto.material : [objeto.material]) {
        material.map?.dispose();
        material.dispose();
      }
    });
    cena.clear();
  }

  function destruir() {
    if (destruido) return;
    destruido = true;
    cancelAnimationFrame(quadro);
    giro = null;
    observador?.disconnect();
    interacao.abort();
    liberarCena();
    canvas.remove();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  sinal.addEventListener('abort', destruir, { once: true });

  try {
    const resposta = await fetch(MODELO, { signal: sinal });
    if (!resposta.ok) throw new Error('A miniatura da Torre Norte está indisponível.');
    const arquivo = await resposta.arrayBuffer();
    const { scene: torre } = await new T.GLTFLoader().parseAsync(arquivo, '');
    cena.add(torre);
    if (sinal.aborted) {
      liberarCena();
      sinal.throwIfAborted();
    }

    const limites = new T.Box3().setFromObject(torre);
    const centro = limites.getCenter(new T.Vector3());
    torre.position.set(-centro.x, 0.017 - limites.min.y, -centro.z);
    torre.traverse(objeto => {
      if (objeto.material?.map) objeto.material.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    });

    const marca = await new T.TextureLoader().loadAsync(MARCA).catch(() => null);
    if (sinal.aborted) {
      marca?.dispose();
      sinal.throwIfAborted();
    }
    if (marca) {
      marca.colorSpace = T.SRGBColorSpace;
      const placa = new T.Mesh(new T.PlaneGeometry(0.05, 0.05 * marca.image.height / marca.image.width),
        new T.MeshBasicMaterial({ map: marca, transparent: true, toneMapped: false }));
      placa.position.set(0.002 - centro.x, 0.944 + torre.position.y, 0.3715 - centro.z);
      cena.add(placa);
    }

    cena.add(new T.HemisphereLight(0xe1ecff, 0x777079, 2.35));
    const luz = new T.DirectionalLight(0xffebd1, 1.9);
    luz.position.set(1.3, 2.3, 2.5);
    cena.add(luz);
    const preenchimento = new T.DirectionalLight(0xc6e7ff, 1.35);
    preenchimento.position.set(-1.5, 1.7, -2);
    cena.add(preenchimento);

    function redimensionar() {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderizar();
    }

    const escuta = { signal: interacao.signal };
    canvas.addEventListener('pointerdown', evento => {
      if (!evento.isPrimary || evento.button !== 0) return;
      pausar();
      arrasto = { x: evento.clientX, id: evento.pointerId };
      canvas.setPointerCapture(evento.pointerId);
    }, escuta);
    canvas.addEventListener('pointermove', evento => {
      if (arrasto?.id !== evento.pointerId) return;
      angulo -= (evento.clientX - arrasto.x) * 0.012;
      arrasto.x = evento.clientX;
      renderizar();
    }, escuta);
    canvas.addEventListener('lostpointercapture', () => { arrasto = null; }, escuta);
    canvas.addEventListener('keydown', evento => {
      if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(evento.key)) return;
      evento.preventDefault();
      pausar();
      angulo = evento.key === 'Home' ? FRENTE : angulo + (evento.key === 'ArrowRight' ? 1 : -1) * Math.PI / 12;
      renderizar();
    }, escuta);
    canvas.addEventListener('webglcontextlost', () => {
      destruir();
      aoFalhar();
    }, escuta);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); }, escuta);

    host.append(canvas);
    observador = new ResizeObserver(redimensionar);
    observador.observe(host);
    redimensionar();
    return { alternarGiro };
  } catch (erro) {
    destruir();
    throw erro;
  }
}
