'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import capa from '@/public/portal/empreendimentos/torre-norte-3d.webp';

export default function MiniaturaTorreNorte() {
  const viewport = useRef<HTMLDivElement>(null);
  const girar = useRef<(() => void) | undefined>(undefined);
  const girarAoCarregar = useRef(false);
  const [carregar, setCarregar] = useState(false);
  const [pronta, setPronta] = useState(false);
  const [girando, setGirando] = useState(false);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    if (carregar || !viewport.current || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver(([entrada]) => {
      if (entrada.isIntersecting) setCarregar(true);
    }, { rootMargin: '100px 0px' });
    observador.observe(viewport.current);
    return () => observador.disconnect();
  }, [carregar]);

  useEffect(() => {
    if (!carregar || !viewport.current) return;
    const host = viewport.current;
    const controlador = new AbortController();
    const aoFalhar = () => {
      if (controlador.signal.aborted) return;
      girar.current = undefined;
      setFalhou(true);
      setPronta(false);
      setGirando(false);
    };

    import('@/lib/miniatura-torre-norte.mjs')
      .then(({ montarMiniaturaTorreNorte }) => montarMiniaturaTorreNorte(host, {
        sinal: controlador.signal, aoGirar: setGirando, aoFalhar,
      }))
      .then(({ alternarGiro }) => {
        if (controlador.signal.aborted) return;
        girar.current = alternarGiro;
        setPronta(true);
        if (girarAoCarregar.current) alternarGiro();
      })
      .catch(aoFalhar);

    return () => {
      controlador.abort();
      girar.current = undefined;
    };
  }, [carregar]);

  function acionarGiro() {
    if (girar.current) girar.current();
    else {
      girarAoCarregar.current = true;
      setCarregar(true);
    }
  }

  return (
    <div className="r84i-miniatura">
      {!pronta && <Image src={capa} fill unoptimized alt="Vista frontal da Torre Norte" />}
      <div ref={viewport} className="r84i-miniatura-vista" aria-busy={carregar && !pronta && !falhou} />
      {pronta && <span className="r84i-miniatura-dica">Arraste para girar</span>}
      {!falhou && <button type="button" className="r84i-miniatura-giro" onClick={acionarGiro}>
        {girando ? 'Pausar giro' : 'Girar 360°'}
      </button>}
    </div>
  );
}
