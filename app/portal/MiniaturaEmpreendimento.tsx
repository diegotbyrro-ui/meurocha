'use client';

import Image, { type StaticImageData } from 'next/image';
import { useEffect, useRef, useState } from 'react';

type Props = {
  modelo: 'easy-rota-do-mar' | 'easy-serraria' | 'vistas-do-sino' | 'eco-vitta';
  capa: StaticImageData;
  alt: string;
};

export default function MiniaturaEmpreendimento({ modelo, capa, alt }: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<'capa' | 'carregando' | 'pronta' | 'imagem'>('capa');

  useEffect(() => {
    const host = viewport.current;
    if (!host) return;
    const controlador = new AbortController();
    const { signal: sinal } = controlador;
    const aoFalhar = () => {
      if (!sinal.aborted) setEstado('imagem');
    };

    function carregar(elemento: HTMLDivElement) {
      if (sinal.aborted) return;
      setEstado('carregando');
      import('@/lib/miniatura-empreendimento.mjs')
        .then(({ montarMiniaturaEmpreendimento }) => montarMiniaturaEmpreendimento(elemento, { modelo, sinal, aoFalhar }))
        .then(() => { if (!sinal.aborted) setEstado('pronta'); })
        .catch(aoFalhar);
    }

    const observador = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([entrada], observadorAtivo) => {
      if (!entrada.isIntersecting) return;
      observadorAtivo.disconnect();
      carregar(host);
    }, { rootMargin: '100px 0px' }) : null;
    if (observador) observador.observe(host);
    else carregar(host);
    return () => {
      observador?.disconnect();
      controlador.abort();
    };
  }, [modelo]);

  return (
    <div className="r84i-miniatura">
      {estado !== 'pronta' && <Image src={capa} fill unoptimized alt={alt} />}
      <div ref={viewport} className="r84i-miniatura-vista" aria-busy={estado === 'carregando'} />
      {estado === 'pronta' && <span className="r84i-miniatura-dica">Arraste para girar</span>}
    </div>
  );
}
