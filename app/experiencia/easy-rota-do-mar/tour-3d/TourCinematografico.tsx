'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Icone from '@/app/portal/ui/Icone';
import { PLANTAS_ANDAR, centroDoPoligono } from '@/lib/espelho-plantas-andar.mjs';
import { CORES_SITUACAO, NOME_SITUACAO, andaresComResumo, textoDoAndar } from '@/lib/erm-predio-explorar.mjs';
import { formatarReais, plantaDaUnidade } from '@/lib/espelho-vendas.mjs';
import type { montarAndar3D } from '@/lib/espelho-andar-3d.mjs';
import OrientacaoSolar from './OrientacaoSolar';

const empreendimentoId = 'easy-rota-do-mar';
const base = `/experiencia/${empreendimentoId}`;
const arquivos = `${base}/tour-cinematografico`;
const planta = PLANTAS_ANDAR[empreendimentoId];
const centros: Partial<Record<number, Ponto>> = Object.fromEntries(
  Object.entries(planta.unidades).map(([final, poligono]) => [final, centroDoPoligono(poligono)]),
);
const duracao = { subida: 3150, aproximacao: 1350, retorno: 900 };
const reduzMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const nomeAndar = (andar: number) => andar === 0 ? 'Térreo' : `${andar}º andar`;

type Quadro = 'abertura' | 'fachada' | 'subida' | 'pavimento' | 'aproximacao' | 'unidade' | 'retorno';
type Situacao = keyof typeof NOME_SITUACAO;
type Unidade = {
  id: string;
  bloco: string;
  andar: number;
  terminacao: number;
  numero: string;
  tipologia: string;
  area_privativa: number | null;
  status?: Situacao;
  preco?: number | null;
};
type Dados = {
  modo: 'publico' | 'previa' | 'previa_comercial' | 'estrutura';
  config: { blocos: { id: string; nome: string }[]; exibir_precos_site: boolean };
  unidades: Unidade[];
};

const nomeSituacao = (u: Unidade) => u.status ? NOME_SITUACAO[u.status] : 'Situação sob consulta';
type Ponto = [number, number];
const posicao = ([x, y]: Ponto) => ({ '--ponto-x': `${x}%`, '--ponto-y': `${y}%` }) as CSSProperties;

function Fachada({ tocar, congelar, concluir }: { tocar: boolean; congelar: boolean; concluir: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [reproduzindo, setReproduzindo] = useState(false);
  const concluirRef = useRef(concluir);
  useEffect(() => { concluirRef.current = concluir; }, [concluir]);

  useEffect(() => {
    const elemento = video.current;
    if (!tocar || !elemento) return;
    if (reduzMovimento()) {
      concluirRef.current();
      return;
    }
    // O seletor continua acessível se o navegador bloquear a reprodução ou a rede demorar.
    const limite = window.setTimeout(() => concluirRef.current(), 8500);
    void elemento.play().catch(() => concluirRef.current());
    return () => {
      clearTimeout(limite);
      elemento.pause();
    };
  }, [tocar]);

  return <div className="rota-tour-rua" aria-hidden="true">
    <div className="rota-tour-enquadramento">
      <Image className="rota-tour-foto-rua" src={`${arquivos}/rua-original.webp`} alt="" fill unoptimized />
      <Image className="rota-tour-foto-inteira" src={`${arquivos}/fachada-original.webp`} alt="" fill unoptimized priority />
      <video className="rota-tour-video-rua" data-visivel={reproduzindo && (tocar || congelar)} ref={video}
        src={`${arquivos}/fachada-transito.mp4`} preload="none" muted playsInline
        onPlaying={() => setReproduzindo(true)}
        onEnded={() => concluirRef.current()}
        onError={() => concluirRef.current()} />
      <div className="rota-tour-torre">
        <Image src={`${arquivos}/torre.webp`} alt="" fill unoptimized />
      </div>
      <div className="rota-tour-laje">
        <Image src={`${arquivos}/laje.webp`} alt="" fill unoptimized />
      </div>
    </div>
  </div>;
}

function PainelUnidade({ unidade, torre, publicaPreco, fechar, verPlanta }: {
  unidade: Unidade;
  torre: string;
  publicaPreco: boolean;
  fechar?: () => void;
  verPlanta?: () => void;
}) {
  const desenho = plantaDaUnidade(empreendimentoId, unidade);
  const preco = unidade.status === 'disponivel' && publicaPreco ? unidade.preco : null;
  const area = unidade.area_privativa === null ? null
    : `${unidade.area_privativa.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
  return <aside className={`rota-tour-painel rota-tour-ficha${fechar ? ' rota-tour-ficha-selecao' : ''}`} aria-label="Detalhes do apartamento">
    <div className="rota-tour-ficha-conteudo">
      <p className="rota-tour-contexto">{torre} · {nomeAndar(unidade.andar)}</p>
      {fechar ? <>
        <div className="rota-tour-painel-topo">
          <h2>Apartamento {unidade.numero}</h2>
          <button type="button" aria-label="Fechar detalhes" onClick={fechar}><Icone nome="fechar" tamanho={18} /></button>
        </div>
        <p className="rota-tour-tipologia">{unidade.tipologia} · Final {String(unidade.terminacao).padStart(2, '0')}</p>
      </> : <h2>{unidade.tipologia}</h2>}
      <p className="rota-tour-situacao" style={{ '--marcador': unidade.status && CORES_SITUACAO[unidade.status] } as CSSProperties}>
        <i />{nomeSituacao(unidade)}
      </p>
      <dl className="rota-tour-descricao">
        {area && <div><dt>Área privativa</dt><dd>{area}</dd></div>}
        {desenho && <><div><dt>Configuração</dt><dd>{desenho.quartos}</dd></div><div><dt>Garagem</dt><dd>{desenho.vagas}</dd></div></>}
      </dl>
      <div className="rota-tour-preco">
        <span>Preço</span>
        <strong>{unidade.status && unidade.status !== 'disponivel' ? 'Fora de oferta' : formatarReais(preco)}</strong>
      </div>
    </div>
    {verPlanta && desenho && <button type="button" className="rota-tour-ver-planta" onClick={verPlanta}>Ver a planta <Icone nome="setaDireita" tamanho={16} /></button>}
  </aside>;
}

export default function TourCinematografico() {
  const [quadro, setQuadro] = useState<Quadro>('abertura');
  const [solar, setSolar] = useState(false);
  const [dados, setDados] = useState<Dados | null>(null);
  const [falha, setFalha] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [bloco, setBloco] = useState('');
  const [andar, setAndar] = useState(0);
  const [unidadeId, setUnidadeId] = useState('');
  const [montar, setMontar] = useState(false);
  const [plantaPronta, setPlantaPronta] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const marcadores = useRef(new Map<number, HTMLButtonElement>());
  const projecoes = useRef(new Map<number, Ponto>());
  const titulo = useRef<HTMLHeadingElement>(null);
  const visor = useRef<ReturnType<typeof montarAndar3D> | null>(null);
  const quadroAtual = useRef<Quadro>('abertura');
  const temporizador = useRef<number | undefined>(undefined);
  const moverFoco = useRef(false);

  const torres = dados?.config.blocos ?? [];
  const torre = torres.find(t => t.id === bloco) ?? torres[0];
  const andares = torre ? andaresComResumo(dados?.unidades, torre.id) : [];
  const pavimento = andares.find(a => a.andar === andar);
  const unidades: Unidade[] = pavimento?.unidades ?? [];
  const unidade = unidades.find(u => u.id === unidadeId);
  const desenho = unidade && plantaDaUnidade(empreendimentoId, unidade);
  const centroDaUnidade = unidade && centros[unidade.terminacao];
  const estrutura = !dados || dados.modo === 'estrutura';
  const modoAndar = dados?.modo === 'previa_comercial' ? 'previa' : dados?.modo;
  const naRua = ['abertura', 'fachada', 'subida'].includes(quadro);
  const emTransicao = ['subida', 'aproximacao', 'retorno'].includes(quadro);
  const detalheVisivel = unidade && ['aproximacao', 'unidade', 'retorno'].includes(quadro);
  const unidadeNoPavimento = quadro === 'pavimento' ? unidade : undefined;

  useEffect(() => {
    let ativo = true;
    const controle = new AbortController();
    let intervalo: number;
    async function carregar() {
      try {
        const r = await fetch(`/api/publico/espelho/${empreendimentoId}/apresentacao?visao=comercial`, {
          cache: 'no-store', credentials: 'same-origin', signal: controle.signal,
        });
        if (!r.ok) throw new Error();
        const resposta: Dados = await r.json();
        if (!Array.isArray(resposta.unidades) || !Array.isArray(resposta.config?.blocos)) throw new Error();
        if (!ativo) return;
        setDados(resposta);
        setFalha(false);
      } catch {
        if (ativo) setFalha(true);
      } finally {
        if (ativo) intervalo = window.setTimeout(carregar, 30000);
      }
    }
    void carregar();
    return () => { ativo = false; controle.abort(); clearTimeout(intervalo); };
  }, [tentativa]);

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
          aoProjetar: (final, x, y) => {
            projecoes.current.set(final, [x, y]);
            const botao = marcadores.current.get(final);
            botao?.style.setProperty('--ponto-x', `${x}%`);
            botao?.style.setProperty('--ponto-y', `${y}%`);
          },
        },
        aoPronto: () => {
          if (!ativo) return;
          setPlantaPronta(true);
          if (quadroAtual.current === 'subida' && !reduzMovimento()) visor.current?.revelarNoTour(2400);
        },
      });
    }).catch(() => {});
    return () => { ativo = false; visor.current?.destruir(); visor.current = null; };
  }, [montar]);

  useEffect(() => {
    if (!plantaPronta) return;
    const selecionadas = new Map(unidade ? [[unidade.terminacao, unidade]] : []);
    visor.current?.pintar(selecionadas, undefined, unidade?.id);
  }, [plantaPronta, unidade]);

  function mostrar(proximo: Quadro, focar = true) {
    moverFoco.current = focar && ['fachada', 'pavimento', 'unidade'].includes(proximo);
    quadroAtual.current = proximo;
    setQuadro(proximo);
  }

  function concluir(proximo: Quadro, tempo: number) {
    clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => mostrar(proximo), reduzMovimento() ? 0 : tempo);
  }

  function encerrarAbertura() {
    if (quadroAtual.current === 'abertura') mostrar('fachada', false);
  }

  function revelar(nivel: number) {
    if (!torre) return;
    setSolar(false);
    setBloco(torre.id);
    setAndar(nivel);
    setUnidadeId('');
    setMontar(true);
    mostrar('subida');
    if (plantaPronta && !reduzMovimento()) visor.current?.revelarNoTour(2400);
    concluir('pavimento', duracao.subida);
  }

  function abrirPlanta() {
    if (!unidade) return;
    mostrar('aproximacao');
    if (!reduzMovimento()) visor.current?.aproximarNoTour(unidade.terminacao, duracao.aproximacao);
    concluir('unidade', duracao.aproximacao);
  }

  function retornar() {
    mostrar('retorno');
    visor.current?.voltarNoTour(reduzMovimento() ? 0 : duracao.retorno);
    concluir('pavimento', duracao.retorno);
  }

  function pontos(projetados: boolean) {
    if (quadro !== 'pavimento') return null;
    return unidades.map(u => {
      const centro = centros[u.terminacao];
      if (!centro) return null;
      const [x, y] = centro;
      const posicaoNoPiso: Ponto = [x * 100, y * 100];
      const coordenadas = (projetados && projecoes.current.get(u.terminacao)) || posicaoNoPiso;
      return <button key={u.id} ref={el => {
        if (!projetados) return;
        if (el) marcadores.current.set(u.terminacao, el);
        else marcadores.current.delete(u.terminacao);
      }}
        className="rota-tour-ponto"
        style={{ ...posicao(coordenadas), '--marcador': u.status && CORES_SITUACAO[u.status] } as CSSProperties}
        type="button"
        aria-pressed={u.id === unidadeId}
        title={`Apartamento ${u.numero} · ${nomeSituacao(u)}`}
        aria-label={`Apartamento ${u.numero}, ${nomeSituacao(u)}`}
        onClick={() => setUnidadeId(atual => atual === u.id ? '' : u.id)}>
        <i aria-hidden="true" /><span>{u.numero}</span>
      </button>;
    });
  }

  return <main className="rota-tour" data-quadro={quadro} data-solar={solar} data-unidade-selecionada={Boolean(unidade)}>
    <header className="rota-tour-header">
      <Link href={base} aria-label="Voltar à experiência Easy Rota do Mar">
        <Image src={`${base}/erm-logo-transparente.png`} alt="Easy Rota do Mar" width={154} height={48} unoptimized priority />
      </Link>
      <Link href={base} className="rota-tour-sair"><Icone nome="setaEsquerda" tamanho={16} /> Voltar à experiência</Link>
    </header>

    <section className="rota-tour-cena" aria-label="Percurso do empreendimento" aria-busy={emTransicao}>
      {naRua && <Fachada tocar={quadro === 'abertura'} congelar={quadro === 'fachada'} concluir={encerrarAbertura} />}
      {montar && <div className="rota-tour-pavimento" data-pronto={plantaPronta} inert={quadro !== 'pavimento'}>
        {!plantaPronta && <div className="rota-tour-fallback" style={centroDaUnidade ? posicao([centroDaUnidade[0] * 100, centroDaUnidade[1] * 100]) : undefined}>
          <Image src={planta.imagem3d} alt="Planta mobiliada do pavimento" fill unoptimized />
          {pontos(false)}
        </div>}
        <div className="rota-tour-pavimento-3d" ref={host} aria-hidden="true" />
        {plantaPronta && pontos(true)}
      </div>}
      {unidadeNoPavimento && <PainelUnidade unidade={unidadeNoPavimento} torre={torre?.nome ?? ''}
        publicaPreco={dados?.config.exibir_precos_site === true} fechar={() => setUnidadeId('')} verPlanta={abrirPlanta} />}
      {detalheVisivel && <div className="rota-tour-detalhe" inert={quadro !== 'unidade'}>
        <div className="rota-tour-imagem-unidade">
          {desenho ? <Image src={desenho.p3d} alt={`Planta 3D do apartamento ${unidade.numero}, tipologia ${unidade.tipologia}`} fill unoptimized />
            : <p>Planta 3D da unidade sob consulta.</p>}
        </div>
        <PainelUnidade unidade={unidade} torre={torre?.nome ?? ''} publicaPreco={dados?.config.exibir_precos_site === true} />
      </div>}
    </section>

    <div className="rota-tour-titulo" hidden={emTransicao}>
      <h1 ref={titulo} tabIndex={-1}>{naRua ? 'Easy Rota do Mar' : quadro === 'unidade' && unidade ? `Apartamento ${unidade.numero}` : nomeAndar(andar)}</h1>
      {quadro === 'pavimento' && <p>{torre?.nome}</p>}
    </div>

    {quadro === 'fachada' && <aside className={`rota-tour-painel rota-tour-escolha${solar ? ' solar' : ''}`} aria-label={solar ? 'Orientação solar' : 'Escolha do andar'}>
      {solar ? <>
        <div className="rota-tour-painel-topo"><h2>Orientação solar</h2><button type="button" aria-label="Fechar orientação solar" onClick={() => setSolar(false)}><Icone nome="fechar" tamanho={18} /></button></div>
        <OrientacaoSolar />
      </> : <>
        <h2>Escolha o andar</h2>
        {torres.length > 0 && <div className="rota-tour-torres" role="group" aria-label="Torres">
          {torres.map(t => <button key={t.id} type="button" aria-pressed={torre?.id === t.id} onClick={() => setBloco(t.id)}>{t.nome}</button>)}
        </div>}
        {andares.length > 0 ? <div className="rota-tour-andares" aria-label="Andares da torre">
          {andares.map(a => <button key={a.andar} type="button" title={textoDoAndar(a, modoAndar)} aria-label={`${nomeAndar(a.andar)} de ${torre?.nome}`} onClick={() => revelar(a.andar)}>
            {a.andar === 0 ? 'Térreo' : `${a.andar}º`}
            {!estrutura && <small>{a.disponivel} livres</small>}
          </button>)}
        </div> : falha ? <p role="status">Andares indisponíveis agora. <button type="button" className="rota-tour-novamente" onClick={() => { setFalha(false); setTentativa(n => n + 1); }}>Tentar novamente</button></p>
          : dados ? <p>Nenhum andar cadastrado.</p> : <p role="status">Carregando andares…</p>}
        {dados?.modo === 'previa_comercial' && <p className="rota-tour-nota">Visão da equipe</p>}
      </>}
    </aside>}

    <div className="rota-tour-barra" hidden={emTransicao}>
      {quadro === 'abertura' && <button type="button" className="rota-tour-secundario" onClick={encerrarAbertura}>Pular abertura <Icone nome="setaDireita" tamanho={16} /></button>}
      {quadro === 'fachada' && <button type="button" className="rota-tour-secundario" aria-pressed={solar} onClick={() => setSolar(aberto => !aberto)}>
        <span aria-hidden="true">☀</span> {solar ? 'Escolher andar' : 'Orientação solar'}
      </button>}
      {quadro === 'pavimento' && <>
        <button type="button" className="rota-tour-secundario" onClick={() => mostrar('fachada')}><Icone nome="setaEsquerda" tamanho={16} /> Escolher andar</button>
        <div className="rota-tour-legenda" aria-label="Situação dos apartamentos">
          {estrutura ? <span><i /> Situação sob consulta</span> : Object.entries(NOME_SITUACAO).map(([status, nome]) =>
            <span key={status} style={{ '--marcador': CORES_SITUACAO[status as Situacao] } as CSSProperties}><i /> {nome}</span>)}
        </div>
      </>}
      {quadro === 'unidade' && <button type="button" className="rota-tour-secundario" onClick={retornar}><Icone nome="setaEsquerda" tamanho={16} /> Voltar ao pavimento</button>}
    </div>
  </main>;
}
