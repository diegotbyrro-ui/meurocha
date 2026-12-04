'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Icone from '@/app/portal/ui/Icone';
import { PLANTAS_ANDAR } from '@/lib/espelho-plantas-andar.mjs';
import posterTorre from '@/public/portal/empreendimentos/torre-norte-3d.webp';

const base = '/experiencia/easy-rota-do-mar';
const planta = PLANTAS_ANDAR['easy-rota-do-mar'];
const etapas = ['Fachada', 'Pavimento', 'Decorado'] as const;
type Etapa = 0 | 1 | 2;
const ambientes = [
  { nome: 'Sala', foto: 'sala-integrada', alt: 'Sala de estar e jantar integradas do apartamento decorado' },
  { nome: 'Cozinha', foto: 'cozinha', alt: 'Cozinha do apartamento decorado' },
  { nome: 'Quarto do casal', foto: 'quarto-casal', alt: 'Quarto do casal no apartamento decorado' },
  { nome: 'Segundo quarto', foto: 'segundo-quarto', alt: 'Segundo quarto do apartamento decorado' },
];

function Torre() {
  const host = useRef<HTMLDivElement>(null);
  const [pronta, setPronta] = useState(false);
  useEffect(() => {
    const elemento = host.current;
    if (!elemento) return;
    const controlador = new AbortController();
    const { signal } = controlador;
    const usarPoster = () => { if (!signal.aborted) setPronta(false); };
    import('@/lib/miniatura-torre-norte.mjs')
      .then(({ montarMiniaturaTorreNorte }) => montarMiniaturaTorreNorte(elemento, {
        sinal: signal, aoFalhar: usarPoster, movimentoAutomatico: false,
      }))
      .then(() => { if (!signal.aborted) setPronta(true); })
      .catch(usarPoster);
    return () => controlador.abort();
  }, []);

  return <>
    {!pronta && <Image className="rota-tour-poster-torre" src={posterTorre} alt="Maquete da Torre Norte do Easy Rota do Mar" fill unoptimized />}
    <div className="rota-tour-tres-d" ref={host} />
  </>;
}

function Pavimento() {
  const host = useRef<HTMLDivElement>(null);
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    const elemento = host.current;
    if (!elemento) return;
    let ativo = true;
    let visor: { destruir(): void } | undefined;
    import('@/lib/espelho-andar-3d.mjs').then(({ montarAndar3D }) => {
      if (!ativo) return;
      visor = montarAndar3D(elemento, {
        planta,
        animarEntrada: !matchMedia('(prefers-reduced-motion: reduce)').matches,
        aoPronto: () => { if (ativo) setPronto(true); },
        aoFalhar: () => { if (ativo) setPronto(false); },
      });
    }).catch(() => { if (ativo) setPronto(false); });
    return () => { ativo = false; visor?.destruir(); };
  }, []);

  return <>
    {!pronto && <Image className="rota-tour-poster-andar" src={planta.imagem3d} alt="Planta mobiliada do pavimento tipo com oito unidades" fill unoptimized />}
    <div className="rota-tour-tres-d" ref={host} data-pronto={pronto} aria-hidden="true" />
  </>;
}

export default function TourCinematografico() {
  const [etapa, setEtapa] = useState<Etapa>(0);
  const [ambiente, setAmbiente] = useState(0);
  const titulo = useRef<HTMLHeadingElement>(null);
  const mudarFoco = useRef(false);
  const atual = ambientes[ambiente];

  useEffect(() => {
    if (!mudarFoco.current) return;
    mudarFoco.current = false;
    titulo.current?.focus({ preventScroll: true });
  }, [etapa]);

  function navegar(destino: Etapa) {
    if (destino === etapa) return;
    mudarFoco.current = true;
    if (destino === 2) setAmbiente(0);
    setEtapa(destino);
  }

  function proximoAmbiente() {
    setAmbiente((indice) => (indice + 1) % ambientes.length);
  }

  return (
    <main className="rota-tour">
      <header className="rota-tour-header">
        <Link href={base} aria-label="Voltar à experiência Easy Rota do Mar">
          <Image src={`${base}/erm-logo-transparente.png`} alt="Easy Rota do Mar" width={172} height={52} unoptimized priority />
        </Link>
        <Link href={base} className="rota-tour-voltar"><Icone nome="setaEsquerda" tamanho={17} /> Voltar à experiência</Link>
      </header>

      <section className="rota-tour-palco" data-etapa={etapa} aria-labelledby="rota-tour-titulo">
        <div className="rota-tour-fundo" aria-hidden="true" />

        {etapa !== 2 && <div className="rota-tour-camada-torre" inert={etapa !== 0}>
          <div className="rota-tour-modelo rota-tour-modelo-torre"><Torre /></div>
        </div>}
        {etapa === 1 && <div className="rota-tour-camada-andar">
          <div className="rota-tour-modelo rota-tour-modelo-andar"><Pavimento /></div>
        </div>}
        {etapa === 2 && <div className="rota-tour-interior" key={atual.foto}>
          <Image src={`${base}/erm40-decor-${atual.foto}.webp`} alt={atual.alt} fill unoptimized priority />
        </div>}

        <div className="rota-tour-rodape">
          <div className="rota-tour-texto">
            <p className="rota-tour-legenda">{etapa === 2 ? 'Fotos do decorado' : 'Tour 3D · Easy Rota do Mar'}</p>
            <h1 id="rota-tour-titulo" ref={titulo} tabIndex={-1}>
              {etapa === 0 ? 'Torre Norte' : etapa === 1 ? 'Pavimento tipo' : atual.nome}
            </h1>
            {etapa === 1 && <p>Planta mobiliada · 8 unidades por pavimento</p>}
          </div>
          {etapa === 0 && <button className="rota-tour-primario" onClick={() => navegar(1)} type="button">
            Revelar pavimento <Icone nome="setaDireita" tamanho={19} />
          </button>}
          {etapa === 1 && <button className="rota-tour-primario" onClick={() => navegar(2)} type="button">
            Entrar no decorado <Icone nome="setaDireita" tamanho={19} />
          </button>}
          {etapa === 2 && <div className="rota-tour-acoes-decorado">
            <button className="rota-tour-secundario" type="button" onClick={() => navegar(1)}><Icone nome="setaEsquerda" tamanho={17} /> Voltar à planta</button>
            <button className="rota-tour-primario" type="button" onClick={proximoAmbiente}>Próximo ambiente <Icone nome="setaDireita" tamanho={18} /></button>
          </div>}
        </div>

        {etapa === 2 && <div className="rota-tour-ambientes" role="group" aria-label="Ambientes do decorado">
          {ambientes.map((item, i) => <button key={item.foto} type="button" aria-pressed={ambiente === i} onClick={() => setAmbiente(i)}>{item.nome}</button>)}
        </div>}
      </section>

      <nav className="rota-tour-etapas" aria-label="Etapas do tour">
        {etapas.map((nome, i) => <button key={nome} type="button" aria-current={etapa === i ? 'step' : undefined} onClick={() => navegar(i as Etapa)}>{nome}</button>)}
      </nav>
    </main>
  );
}
