import { carregarThree } from './espelho-predio-glb.mjs';

const MODELO = '/portal/empreendimentos/torre-norte.glb';
const MARCA = '/experiencia/easy-rota-do-mar/rocha-r.png';
const VOLTA = Math.PI * 2;
const FRENTE = -0.26;

/**
 * Exibe a Torre Norte isolada do GLB do espelho, com a mesma orientação da prévia.
 * @param {HTMLElement} host
 * @param {{ sinal: AbortSignal, aoFalhar: () => void, movimentoAutomatico?: boolean }} opcoes
 */
export async function montarMiniaturaTorreNorte(host, { sinal, aoFalhar, movimentoAutomatico = true }) {
  const T = await carregarThree();
  sinal.throwIfAborted();

  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'button');
  canvas.setAttribute('aria-label', 'Movimento da miniatura da Torre Norte');
  canvas.setAttribute('aria-description', 'Clique ou pressione Espaço para pausar ou retomar. Use as setas esquerda e direita para girar.');
  canvas.title = 'Clique ou toque para pausar ou retomar';

  const cena = new T.Scene();
  const corpo = new T.Group();
  cena.add(corpo);
  const camera = new T.PerspectiveCamera(31, 1, 0.05, 20);
  const interacao = new AbortController();
  const preferencia = window.matchMedia('(prefers-reduced-motion: reduce)');
  let observador;
  let observadorVisibilidade;
  let angulo = FRENTE;
  let fase = 0;
  let arrasto = null;
  let movimento = movimentoAutomatico && !preferencia.matches;
  let visivel = typeof IntersectionObserver === 'undefined';
  let anterior = null;
  let quadro = 0;
  let destruido = false;

  function renderizar() {
    corpo.position.y = 0.135 + Math.sin(fase) * 0.037;
    const distancia = Math.max(2.42, 2 / camera.aspect);
    camera.position.set(Math.sin(angulo) * distancia, 0.915, Math.cos(angulo) * distancia);
    camera.lookAt(0, 0.652, 0);
    renderer.render(cena, camera);
  }

  function animar(agora) {
    const passo = anterior === null ? 0 : Math.min(45, agora - anterior);
    angulo = (angulo + passo * VOLTA / 29000) % VOLTA;
    fase = (fase + passo * VOLTA / 3300) % VOLTA;
    anterior = agora;
    renderizar();
    quadro = requestAnimationFrame(animar);
  }

  function sincronizarMovimento() {
    canvas.setAttribute('aria-pressed', String(movimento));
    if (!destruido && movimento && visivel && !document.hidden && !arrasto) {
      if (!quadro) quadro = requestAnimationFrame(animar);
    } else {
      cancelAnimationFrame(quadro);
      quadro = 0;
      anterior = null;
    }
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
    observador?.disconnect();
    observadorVisibilidade?.disconnect();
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
    if (sinal.aborted) {
      cena.add(torre);
      liberarCena();
      sinal.throwIfAborted();
    }
    corpo.add(torre);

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
      corpo.add(placa);
    }

    cena.add(new T.HemisphereLight(0xe1ecff, 0x777079, 2.35));
    const luz = new T.DirectionalLight(0xffebd1, 1.9);
    luz.position.set(1.3, 2.3, 2.5);
    cena.add(luz);
    const preenchimento = new T.DirectionalLight(0xc6e7ff, 1.35);
    preenchimento.position.set(-1.5, 1.7, -2);
    cena.add(preenchimento);

    // A sombra fica abaixo da torre e preserva a leitura da distância durante o movimento.
    const texturaSombra = document.createElement('canvas');
    texturaSombra.width = texturaSombra.height = 96;
    const pincel = texturaSombra.getContext('2d');
    if (pincel) {
      const gradiente = pincel.createRadialGradient(48, 48, 3, 48, 48, 46);
      gradiente.addColorStop(0, '#040a17bb');
      gradiente.addColorStop(1, '#040a1700');
      pincel.fillStyle = gradiente;
      pincel.fillRect(0, 0, 96, 96);
      const sombra = new T.Mesh(new T.PlaneGeometry(1.3, 0.8), new T.MeshBasicMaterial({
        map: new T.CanvasTexture(texturaSombra), transparent: true, depthWrite: false, toneMapped: false,
      }));
      sombra.rotation.x = -Math.PI / 2;
      cena.add(sombra);
    }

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
      arrasto = { x: evento.clientX, inicio: evento.clientX, y: evento.clientY, id: evento.pointerId, moveu: false };
      sincronizarMovimento();
      canvas.setPointerCapture(evento.pointerId);
    }, escuta);
    canvas.addEventListener('pointermove', evento => {
      if (arrasto?.id !== evento.pointerId) return;
      if (!arrasto.moveu && Math.abs(evento.clientX - arrasto.inicio) < 5) return;
      arrasto.moveu = true;
      movimento = false;
      angulo -= (evento.clientX - arrasto.x) * 0.012;
      arrasto.x = evento.clientX;
      renderizar();
    }, escuta);
    canvas.addEventListener('pointerup', evento => {
      if (arrasto?.id !== evento.pointerId) return;
      if (!arrasto.moveu && Math.abs(evento.clientY - arrasto.y) < 5) movimento = !movimento;
      arrasto = null;
      sincronizarMovimento();
    }, escuta);
    canvas.addEventListener('lostpointercapture', () => {
      arrasto = null;
      sincronizarMovimento();
    }, escuta);
    canvas.addEventListener('keydown', evento => {
      if (![' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'Home'].includes(evento.key)) return;
      evento.preventDefault();
      if (evento.key === ' ' || evento.key === 'Enter') {
        if (!evento.repeat) movimento = !movimento;
      } else {
        movimento = false;
        angulo = evento.key === 'Home' ? FRENTE : angulo + (evento.key === 'ArrowRight' ? 1 : -1) * Math.PI / 12;
        renderizar();
      }
      sincronizarMovimento();
    }, escuta);
    canvas.addEventListener('webglcontextlost', () => {
      destruir();
      aoFalhar();
    }, escuta);
    document.addEventListener('visibilitychange', sincronizarMovimento, escuta);
    preferencia.addEventListener('change', () => {
      movimento = movimentoAutomatico && !preferencia.matches;
      sincronizarMovimento();
    }, escuta);

    host.append(canvas);
    observador = new ResizeObserver(redimensionar);
    observador.observe(host);
    if (typeof IntersectionObserver !== 'undefined') {
      observadorVisibilidade = new IntersectionObserver(([entrada]) => {
        visivel = entrada.isIntersecting;
        sincronizarMovimento();
      });
      observadorVisibilidade.observe(host);
    }
    redimensionar();
    sincronizarMovimento();
  } catch (erro) {
    destruir();
    throw erro;
  }
}
