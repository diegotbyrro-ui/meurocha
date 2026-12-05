import { carregarThree } from './espelho-predio-glb.mjs';
import { MODELOS_3D } from './espelho-modelos.mjs';

const VOLTA = Math.PI * 2;
const MARCA = '/experiencia/easy-rota-do-mar/rocha-r.png';
const rotaDoMar = MODELOS_3D['easy-rota-do-mar'];
const MODELOS = {
  'eco-vitta': {
    arquivo: '/portal/empreendimentos/eco-vitta.glb',
    nome: 'Eco Vittá',
    frente: -0.38,
    camera: { distancia: 2.62, altura: 1.02, alvo: 0.3 },
    sombra: [2.05, 1.1],
    sombraDaMaquete: true,
  },
  'vistas-do-sino': {
    arquivo: '/portal/empreendimentos/vistas-do-sino.glb',
    nome: 'Vistas do Sino',
    frente: 2.78,
    camera: { distancia: 2.59, altura: 1.11, alvo: 0.40 },
    sombra: [1.55, 1.78],
    sombraDaMaquete: true,
  },
  'easy-rota-do-mar': {
    arquivo: rotaDoMar.url,
    nome: 'Easy Rota do Mar',
    frente: -0.9,
    camera: { distancia: 2.9, altura: 1.12, alvo: 0.65 },
    sombra: [1.4, 1.14],
    larguraMarca: rotaDoMar.marcas[0].largura,
    marcas: rotaDoMar.marcas.map(({ centro: [x, y], lado, z }) => {
      const fundos = lado === '-z';
      return { x, y, z: z + (fundos ? -0.0015 : 0.0015), giro: fundos ? Math.PI : 0 };
    }),
  },
  'easy-serraria': {
    arquivo: '/portal/empreendimentos/easy-serraria.glb',
    nome: 'Easy Serraria',
    frente: 0.56,
    camera: { distancia: 3.08, altura: 1.26, alvo: 0.71 },
    sombra: [1.65, 1.2],
    larguraMarca: 0.066,
    corMarca: [63, 133, 183],
    // Centros das placas geradas em scripts/modelo-3d/easy_serraria.py, com folga da superfície.
    marcas: [
      { x: 0, y: 1.1, z: 0.397, giro: 0 },
      { x: 0, y: 1.1, z: -0.075, giro: 0 },
      { x: 0, y: 1.1, z: 0.075, giro: Math.PI },
      { x: 0, y: 1.1, z: -0.397, giro: Math.PI },
    ],
  },
};

// A marca azul da fachada usa a mesma silhueta e as mesmas dobras da original.
function colorirMarca(T, textura, cor) {
  const tela = document.createElement('canvas');
  tela.width = textura.image.width;
  tela.height = textura.image.height;
  const pincel = tela.getContext('2d');
  if (!pincel) return textura;
  pincel.drawImage(textura.image, 0, 0);
  const imagem = pincel.getImageData(0, 0, tela.width, tela.height);
  const pixels = imagem.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const luz = 0.42 + pixels[i] / 255 * 0.7;
    pixels[i] = cor[0] * luz;
    pixels[i + 1] = cor[1] * luz;
    pixels[i + 2] = cor[2] * luz;
  }
  pincel.putImageData(imagem, 0, 0);
  textura.dispose();
  return new T.CanvasTexture(tela);
}

function reflexosDaCasa(T, renderer) {
  const imagem = document.createElement('canvas');
  imagem.width = 256;
  imagem.height = 128;
  const pincel = imagem.getContext('2d');
  if (!pincel) return null;
  const horizonte = pincel.createLinearGradient(0, 0, 0, imagem.height);
  for (const [altura, cor] of [[0, '#38658a'], [.28, '#94b3ca'], [.48, '#e4d8bc'], [.53, '#737e66'], [1, '#343b2d']]) {
    horizonte.addColorStop(altura, cor);
  }
  pincel.fillStyle = horizonte;
  pincel.fillRect(0, 0, imagem.width, imagem.height);
  const claridade = pincel.createRadialGradient(50, 40, 2, 50, 40, 33);
  claridade.addColorStop(0, '#fff1d4');
  claridade.addColorStop(1, '#fff1d400');
  pincel.fillStyle = claridade;
  pincel.fillRect(0, 0, imagem.width, imagem.height);
  const textura = new T.CanvasTexture(imagem);
  textura.colorSpace = T.SRGBColorSpace;
  const pmrem = new T.PMREMGenerator(renderer);
  const ambiente = pmrem.fromEquirectangular(textura);
  textura.dispose();
  pmrem.dispose();
  return ambiente;
}

/**
 * Exibe o modelo 3D de um empreendimento com rotação automática e manual.
 * @param {HTMLElement} host
 * @param {{ modelo: keyof typeof MODELOS, sinal: AbortSignal, aoFalhar: () => void, movimentoAutomatico?: boolean }} opcoes
 */
export async function montarMiniaturaEmpreendimento(host, { modelo, sinal, aoFalhar, movimentoAutomatico = true }) {
  const config = MODELOS[modelo];
  const T = await carregarThree();
  sinal.throwIfAborted();

  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  if (config.sombraDaMaquete) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
  }
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'button');
  canvas.setAttribute('aria-label', `Movimento da miniatura: ${config.nome}`);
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
  let ambiente;
  let angulo = config.frente;
  let fase = 0;
  let arrasto = null;
  let movimento = movimentoAutomatico && !preferencia.matches;
  let visivel = typeof IntersectionObserver === 'undefined';
  let anterior = null;
  let quadro = 0;
  let destruido = false;

  function renderizar() {
    corpo.position.y = 0.135 + Math.sin(fase) * 0.037;
    const distancia = Math.max(config.camera.distancia, 2 / camera.aspect);
    camera.position.set(Math.sin(angulo) * distancia, config.camera.altura, Math.cos(angulo) * distancia);
    camera.lookAt(0, config.camera.alvo, 0);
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
      if (objeto.isLight) objeto.shadow?.dispose();
      if (!objeto.isMesh) return;
      objeto.geometry.dispose();
      for (const material of Array.isArray(objeto.material) ? objeto.material : [objeto.material]) {
        material.map?.dispose();
        material.normalMap?.dispose();
        material.dispose();
      }
      if (objeto.isInstancedMesh) objeto.dispose();
    });
    ambiente?.dispose();
    cena.environment = null;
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
    const resposta = await fetch(config.arquivo, { signal: sinal });
    if (!resposta.ok) throw new Error(`A miniatura de ${config.nome} está indisponível.`);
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
      if (config.sombraDaMaquete && objeto.isMesh) {
        objeto.castShadow = !objeto.material.transparent;
        objeto.receiveShadow = true;
      }
    });

    let marca = config.marcas?.length ? await new T.TextureLoader().loadAsync(MARCA).catch(() => null) : null;
    if (sinal.aborted) {
      marca?.dispose();
      sinal.throwIfAborted();
    }
    if (marca && config.marcas?.length) {
      if (config.corMarca) marca = colorirMarca(T, marca, config.corMarca);
      marca.colorSpace = T.SRGBColorSpace;
      const largura = config.larguraMarca;
      const geometria = new T.PlaneGeometry(largura, largura * marca.image.height / marca.image.width);
      const material = new T.MeshBasicMaterial({ map: marca, transparent: true, toneMapped: false });
      const placas = new T.InstancedMesh(geometria, material, config.marcas.length);
      const pose = new T.Object3D();
      config.marcas.forEach(({ x, y, z, giro }, indice) => {
        pose.position.set(x, y, z);
        pose.rotation.y = giro;
        pose.updateMatrix();
        placas.setMatrixAt(indice, pose.matrix);
      });
      torre.add(placas);
    }

    const sombras = config.sombraDaMaquete;
    cena.add(new T.HemisphereLight(0xe1ecff, 0x777079, sombras ? 1.35 : 2.35));
    const luz = new T.DirectionalLight(sombras ? 0xffe1b9 : 0xffebd1, sombras ? 2.65 : 1.9);
    luz.position.set(sombras ? -1.85 : 1.3, 2.3, sombras ? -2.2 : 2.5);
    if (sombras) {
      ambiente = reflexosDaCasa(T, renderer);
      if (ambiente) {
        cena.environment = ambiente.texture;
        cena.environmentIntensity = .65;
      }
      luz.castShadow = true;
      Object.assign(luz.shadow.camera, { left: -1.4, right: 1.4, top: 1.65, bottom: -1.4, near: 0.2, far: 6 });
      luz.shadow.mapSize.set(1024, 1024);
      luz.shadow.normalBias = 0.009;
      luz.shadow.bias = -0.00045;
    }
    cena.add(luz);
    const preenchimento = new T.DirectionalLight(0xc6e7ff, sombras ? 0.64 : 1.35);
    preenchimento.position.set(-1.5, 1.7, sombras ? 2 : -2);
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
      const sombra = new T.Mesh(new T.PlaneGeometry(...config.sombra), new T.MeshBasicMaterial({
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
        angulo = evento.key === 'Home' ? config.frente : angulo + (evento.key === 'ArrowRight' ? 1 : -1) * Math.PI / 12;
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
