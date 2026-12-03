(() => {
  'use strict';
  const metrosPorGrau = 111320;
  const alcanceInicial = 173;
  const alcanceMinimo = 84;
  const alcanceMaximo = 220;
  const modelos = {
    manha: 'easy-rota-projeto-manha.glb',
    tarde: 'easy-rota-projeto-tarde.glb',
    entardecer: 'easy-rota-projeto-entardecer.glb',
    noite: 'easy-rota-projeto-noite.glb',
  };
  const $ = (id) => document.getElementById(id);
  const alcance = (range) => Math.max(alcanceMinimo, Math.min(alcanceMaximo, range));

  function camera(alvo) {
    const modelo = window.rochaR69Maquete.centro(alvo);
    // Enquadramento do lote inteiro. Altitude da câmera usa nível do mar.
    const centro = {
      lat: modelo.lat - 11 / metrosPorGrau,
      lng: modelo.lng - 10 / (metrosPorGrau * Math.cos(modelo.lat * Math.PI / 180)),
      altitude: alvo.altitude + 19,
    };
    return {center: centro, range: alcanceInicial, tilt: 63, heading: 25};
  }

  function opcoes(alvo) {
    const inicial = camera(alvo);
    const {lat, lng} = inicial.center;
    const norte = 270 / metrosPorGrau;
    const leste = norte / Math.cos(lat * Math.PI / 180);
    return {
      ...inicial, minTilt: 30, maxTilt: 77,
      bounds: {north: lat + norte, south: lat - norte, east: lng + leste, west: lng - leste},
    };
  }

  function iniciar(mapa, alvo, modelo) {
    const giro = $('giroCompleto');
    const controles = $('controlesProjeto');
    const modos = [...controles.querySelectorAll('[data-periodo]')];
    let periodo = 'tarde';
    let animando = false;
    let timer;
    const reduzirMovimento = matchMedia('(prefers-reduced-motion: reduce)');
    const encerrar = () => {
      clearTimeout(timer);
      animando = false;
      giro.setAttribute('aria-pressed', 'false');
      giro.setAttribute('aria-label', 'Girar 360 graus');
      giro.textContent = '360°';
    };
    const parar = () => {
      if (animando) mapa.stopCameraAnimation?.();
      encerrar();
    };
    const girar = (angulo) => {
      parar();
      mapa.heading = ((Number(mapa.heading) || 0) + angulo + 360) % 360;
    };

    mapa.addEventListener('gmp-rangechange', () => {
      const valor = Number(mapa.range);
      if (valor > alcanceMaximo || valor < alcanceMinimo) mapa.range = alcance(valor);
    });
    mapa.addEventListener('gmp-animationend', encerrar);
    $('giroEsquerda').onclick = () => girar(-45);
    $('giroDireita').onclick = () => girar(45);
    $('projetoCentro').onclick = () => {
      parar();
      Object.assign(mapa, camera(alvo));
    };
    const ajustarPreferencia = () => { giro.hidden = reduzirMovimento.matches || typeof mapa.flyCameraAround !== 'function'; };
    ajustarPreferencia();
    reduzirMovimento.addEventListener('change', ajustarPreferencia);
    giro.onclick = () => {
      if (animando) { parar(); return; }
      animando = true;
      giro.textContent = 'Pausar';
      giro.setAttribute('aria-pressed', 'true');
      giro.setAttribute('aria-label', 'Parar o giro');
      const posicao = {
        ...camera(alvo), heading: Number(mapa.heading) || 0, range: alcance(Number(mapa.range) || alcanceInicial),
      };
      mapa.flyCameraAround({camera: posicao, durationMillis: 22000, repeatCount: 1});
      timer = setTimeout(encerrar, 27000);
    };
    $('giroProjeto').hidden = false;

    function mudarPeriodo(escolhido) {
      if (modelo) {
        if (!Object.hasOwn(modelos, escolhido) || periodo === escolhido) return;
        periodo = escolhido;
        modelo.src = new URL(modelos[periodo], document.baseURI).href;
        modos.forEach(opcao => opcao.setAttribute('aria-pressed', String(opcao.dataset.periodo === periodo)));
      }
    }
    if (modelo) {
      modos.forEach(botao => botao.onclick = () => mudarPeriodo(botao.dataset.periodo));
      controles.hidden = false;
    }
    window.rochaEntornoProjeto.capturar = () => {
      parar();
      const c = mapa.center?.toJSON?.() ?? mapa.center;
      if (!c || !Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return null;
      return {
        latitude: c.lat, longitude: c.lng, altitude: c.altitude ?? alvo.altitude,
        distancia: alcance(mapa.range), giro: ((mapa.heading % 360) + 360) % 360,
        inclinacao: Math.max(30, Math.min(77, mapa.tilt)), periodo,
      };
    };
    window.rochaEntornoProjeto.restaurar = (vista) => {
      if (!vista || !Number.isFinite(vista.latitude) || !Number.isFinite(vista.longitude)) return false;
      parar();
      Object.assign(mapa, {
        center: {lat: vista.latitude, lng: vista.longitude, altitude: vista.altitude},
        range: alcance(vista.distancia), heading: vista.giro, tilt: vista.inclinacao,
      });
      mudarPeriodo(vista.periodo);
      return true;
    };
  }

  window.rochaEntornoProjeto = {opcoes, iniciar};
})();
