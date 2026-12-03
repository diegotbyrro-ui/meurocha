'use client';

import {useEffect, useRef} from 'react';

export type ContextoR88 = {id: string; titulo: string; seletor: string};
export type MarcacaoR88 = {contexto: string};

export default function AnotacoesIntegradas({contexto, onNavegar}: {
  contexto: ContextoR88;
  onNavegar: (nota: MarcacaoR88) => void;
}) {
  const navegar = useRef(onNavegar);
  useEffect(() => { navegar.current = onNavegar; }, [onNavegar]);

  const {id, titulo, seletor} = contexto;
  useEffect(() => {
    const anunciar = () => window.dispatchEvent(new CustomEvent('rocha:anotacoes-contexto', {
      detail: {id, titulo, seletor, pagina: location.pathname},
    }));
    const ir = (evento: Event) => navegar.current((evento as CustomEvent<MarcacaoR88>).detail);
    window.addEventListener('rocha:anotacoes-ir', ir);
    window.addEventListener('rocha:anotacoes-pedir-contexto', anunciar);
    anunciar();
    return () => {
      window.removeEventListener('rocha:anotacoes-pedir-contexto', anunciar);
      window.removeEventListener('rocha:anotacoes-ir', ir);
    };
  }, [id, titulo, seletor]);

  return null;
}
