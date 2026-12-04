'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import Icone from '@/app/portal/ui/Icone';
import { PLANTAS_ANDAR } from '@/lib/espelho-plantas-andar.mjs';
import type { montarAndar3D } from '@/lib/espelho-andar-3d.mjs';

const base = '/experiencia/easy-rota-do-mar';
const arquivos = `${base}/tour-cinematografico`;
const planta = PLANTAS_ANDAR['easy-rota-do-mar'];
const ambientes = [
  { nome: 'Sala', video: 'sala', foto: 'sala-integrada' },
  { nome: 'Quarto', video: 'quarto', foto: 'quarto-casal' },
] as const;

type Quadro = 'fachada' | 'subida' | 'pavimento' | 'entrada' | 'interior' | 'retorno';
type Visor = ReturnType<typeof montarAndar3D>;
const duracao = { subida: 3150, entrada: 2050, retorno: 1150 };

function Fachada() {
  return <div className="rota-tour-rua" aria-hidden="true">
    <div className="rota-tour-enquadramento">
      <Image className="rota-tour-foto-rua" src={`${arquivos}/rua.webp`} alt="" fill unoptimized />
      <Image className="rota-tour-foto-inteira" src={`${arquivos}/abertura.webp`} alt="" fill unoptimized priority />
      <div className="rota-tour-torre">
        <Image src={`${arquivos}/torre.webp`} alt="" fill unoptimized />
      </div>
      <div className="rota-tour-laje">
        <Image src={`${arquivos}/laje.webp`} alt="" fill unoptimized />
      </div>
    </div>
  </div>;
}

function Ambiente({ item, ativo }: { item: typeof ambientes[number]; ativo: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const arrasto = useRef<{ x: number; tempo: number } | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [pausado, setPausado] = useState(true);

  useEffect(() => {
    const elemento = video.current;
    if (!elemento) return;
    if (!ativo) {
      elemento.pause();
      if (elemento.readyState) elemento.currentTime = 0;
    } else if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      void elemento.play().catch(() => {});
    }
  }, [ativo]);

  function comecar(ev: PointerEvent<HTMLVideoElement>) {
    const elemento = ev.currentTarget;
    if (!elemento.duration || ev.button !== 0) return;
    elemento.pause();
    arrasto.current = { x: ev.clientX, tempo: elemento.currentTime };
    elemento.setPointerCapture(ev.pointerId);
  }

  function mover(ev: PointerEvent<HTMLVideoElement>) {
    if (!arrasto.current) return;
    const elemento = ev.currentTarget;
    const delta = (ev.clientX - arrasto.current.x) / Math.min(540, elemento.clientWidth);
    elemento.currentTime = Math.max(0, Math.min(elemento.duration - 0.02, arrasto.current.tempo + delta * elemento.duration));
  }

  function tocar() {
    const elemento = video.current;
    if (!elemento) return;
    if (!elemento.paused) {
      elemento.pause();
      return;
    }
    if (elemento.ended) elemento.currentTime = 0;
    void elemento.play().catch(() => {});
  }

  return <div className="rota-tour-ambiente" data-ativo={ativo} inert={!ativo}>
    <Image src={`${base}/erm40-decor-${item.foto}.webp`} alt={`${item.nome} do apartamento decorado`} fill unoptimized />
    <video
      ref={video}
      src={`${arquivos}/${item.video}.mp4`}
      poster={`${base}/erm40-decor-${item.foto}.webp`}
      muted
      playsInline
      preload="auto"
      aria-label={`Movimento de câmera na cena ${item.nome}`}
      onError={() => setFalhou(true)}
      onPlay={() => setPausado(false)}
      onPause={() => setPausado(true)}
      onEnded={() => setPausado(true)}
      onPointerDown={comecar}
      onPointerMove={mover}
      onLostPointerCapture={() => { arrasto.current = null; }}
      hidden={falhou}
    />
    {ativo && !falhou && <button className="rota-tour-reproducao" type="button" onClick={tocar} aria-label={pausado ? 'Reproduzir movimento de câmera' : 'Pausar movimento de câmera'}>
      <Icone nome={pausado ? 'play' : 'pause'} tamanho={18} />
    </button>}
  </div>;
}

export default function TourCinematografico() {
  const [quadro, setQuadro] = useState<Quadro>('fachada');
  const [ambiente, setAmbiente] = useState(0);
  const [montar, setMontar] = useState(false);
  const [plantaPronta, setPlantaPronta] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const ponto = useRef<HTMLButtonElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const visor = useRef<Visor | null>(null);
  const quadroAtual = useRef<Quadro>('fachada');
  const temporizador = useRef<number | undefined>(undefined);
  const moverFoco = useRef(false);
  const reducao = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => () => clearTimeout(temporizador.current), []);
  useEffect(() => {
    if (!moverFoco.current) return;
    moverFoco.current = false;
    titulo.current?.focus({ preventScroll: true });
  }, [quadro]);

  useEffect(() => {
    const elemento = host.current;
    if (!montar || !elemento) return;
    let ativo = true;
    import('@/lib/espelho-andar-3d.mjs').then(({ montarAndar3D }) => {
      if (!ativo) return;
      visor.current = montarAndar3D(elemento, {
        planta,
        tour: {
          final: 4,
          aoProjetar: (x, y) => {
            ponto.current?.style.setProperty('--ponto-x', `${x}%`);
            ponto.current?.style.setProperty('--ponto-y', `${y}%`);
          },
        },
        aoPronto: () => {
          if (!ativo) return;
          setPlantaPronta(true);
          if (quadroAtual.current === 'subida' && !reducao()) visor.current?.revelarNoTour(2400);
        },
      });
    }).catch(() => {});
    return () => { ativo = false; visor.current?.destruir(); visor.current = null; };
  }, [montar]);

  function mostrar(proximo: Quadro) {
    moverFoco.current = ['fachada', 'pavimento', 'interior'].includes(proximo);
    quadroAtual.current = proximo;
    setQuadro(proximo);
  }

  function concluir(proximo: Quadro, tempo: number) {
    clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => mostrar(proximo), reducao() ? 0 : tempo);
  }

  function revelar() {
    setMontar(true);
    mostrar('subida');
    if (plantaPronta && !reducao()) visor.current?.revelarNoTour(2400);
    concluir('pavimento', duracao.subida);
  }

  function entrar() {
    setAmbiente(0);
    mostrar('entrada');
    if (!reducao()) visor.current?.aproximarNoTour(duracao.entrada);
    concluir('interior', duracao.entrada);
  }

  function retornar() {
    mostrar('retorno');
    visor.current?.voltarNoTour(reducao() ? 0 : duracao.retorno);
    concluir('pavimento', duracao.retorno);
  }

  const naRua = quadro === 'fachada' || quadro === 'subida';
  const noInterior = quadro === 'interior' || quadro === 'entrada' || quadro === 'retorno';
  const transicao = quadro === 'subida' || quadro === 'entrada' || quadro === 'retorno';
  return (
    <main className="rota-tour" data-quadro={quadro}>
      <header className="rota-tour-header">
        <Link href={base} aria-label="Voltar à experiência Easy Rota do Mar">
          <Image src={`${base}/erm-logo-transparente.png`} alt="Easy Rota do Mar" width={154} height={48} unoptimized priority />
        </Link>
        <Link href={base} className="rota-tour-sair"><Icone nome="setaEsquerda" tamanho={16} /> Voltar à experiência</Link>
      </header>

      <section className="rota-tour-cena" aria-label="Percurso cinematográfico" aria-busy={transicao}>
        {naRua && <Fachada />}
        {montar && <div className="rota-tour-pavimento" data-pronto={plantaPronta} inert={quadro !== 'pavimento'}>
          {!plantaPronta && <Image className="rota-tour-planta-estatica" src={planta.imagem3d} alt="Planta mobiliada do pavimento tipo" fill unoptimized />}
          <div className="rota-tour-pavimento-3d" ref={host} aria-hidden="true" />
          <button ref={ponto} type="button" className="rota-tour-ponto" title="Entrar no decorado" aria-label="Entrar no decorado" onClick={entrar}>
            <Icone nome="setaDireita" tamanho={17} />
          </button>
        </div>}
        {montar && <div className="rota-tour-interior" inert={quadro !== 'interior'}>
          {ambientes.map((item, i) => <Ambiente key={item.video} item={item} ativo={noInterior && ambiente === i} />)}
        </div>}
      </section>

      <div className="rota-tour-titulo" hidden={transicao}>
        <h1 ref={titulo} tabIndex={-1}>{quadro === 'fachada' ? 'Torre Norte' : quadro === 'pavimento' ? 'Pavimento tipo' : ambientes[ambiente].nome}</h1>
      </div>

      <div className="rota-tour-barra" hidden={transicao}>
        {quadro === 'fachada' && <button className="rota-tour-acao" type="button" onClick={revelar}>
          Explorar o pavimento <Icone nome="setaDireita" tamanho={17} />
        </button>}
        {quadro === 'pavimento' && <>
          <button className="rota-tour-secundario rota-tour-voltar" type="button" onClick={() => mostrar('fachada')}>
            <Icone nome="setaEsquerda" tamanho={16} /> Fachada
          </button>
          <button className="rota-tour-acao" type="button" onClick={entrar}>
            Entrar no decorado <Icone nome="setaDireita" tamanho={17} />
          </button>
        </>}
        {quadro === 'interior' && <>
          <button className="rota-tour-secundario rota-tour-voltar" type="button" onClick={retornar}>
            <Icone nome="setaEsquerda" tamanho={16} /> Voltar à planta
          </button>
          <nav aria-label="Ambientes do decorado">
            {ambientes.map((item, i) => <button key={item.video} type="button" aria-pressed={ambiente === i} onClick={() => setAmbiente(i)}>{item.nome}</button>)}
          </nav>
        </>}
      </div>
    </main>
  );
}
