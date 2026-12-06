import Image, { type StaticImageData } from 'next/image';
import Link from 'next/link';
import easySerraria from '@/public/portal/empreendimentos/easy-serraria.webp';
import ecoVitta from '@/public/portal/empreendimentos/eco-vitta.webp';
import vistasDoSino from '@/public/portal/empreendimentos/vistas-do-sino.webp';
import Icone from './ui/Icone';
import easyRotaDoMar from '@/public/portal/empreendimentos/easy-rota-do-mar.webp';
import MiniaturaEmpreendimento from './MiniaturaEmpreendimento';

type Empreendimento = { id: string; nome: string; bairro: string; cidade: string; status: string };

const capas: Readonly<Partial<Record<string, StaticImageData>>> = {};

const miniaturas = {
  'easy-rota-do-mar': { capa: easyRotaDoMar, alt: 'Fachada do Easy Rota do Mar', descricao: 'Apartamentos de 2 e 3 quartos.' },
  'vistas-do-sino': { capa: vistasDoSino, alt: 'Vista do conjunto Vistas do Sino', descricao: 'Maquete ilustrativa de uma Casa Garden.' },
  'easy-serraria': { capa: easySerraria, alt: 'Fachada do Easy Serraria', descricao: 'Maquete ilustrativa das duas torres.' },
  'eco-vitta': { capa: ecoVitta, alt: 'Fachada do Eco Vittá', descricao: 'Maquete ilustrativa de um bloco.' },
};

export default function CartaoEmpreendimento({ empreendimento }: { empreendimento: Empreendimento }) {
  const { id, nome, bairro, cidade, status } = empreendimento;
  const capa = capas[id];
  const modelo = id as keyof typeof miniaturas;
  const miniatura = Object.prototype.hasOwnProperty.call(miniaturas, id) ? { modelo, ...miniaturas[modelo] } : null;
  const link = `/portal/central/${id}`;
  const classe = 'r84-cartao r84-cartao-clicavel r81-project r84i-projeto';
  const chamada = <>
    Abrir na Central
    <span className="r84i-projeto-seta"><Icone nome="setaDireita" tamanho={16} /></span>
  </>;

  const conteudo = (
    <>
      <div className="r81-project-image">
        {miniatura ? <MiniaturaEmpreendimento modelo={miniatura.modelo} capa={miniatura.capa} alt={miniatura.alt} /> : capa ? <Image src={capa} fill unoptimized alt="" /> : <Icone nome="predio" tamanho={56} />}
        <span className="r84i-capa-status" data-status={status}>{status}</span>
      </div>
      <div className="r81-project-body">
        <h3>{nome}</h3>
        <p className="r84i-projeto-local"><Icone nome="mapa" tamanho={15} />{bairro} · {cidade}</p>
        {miniatura ? <>
          <p className="r84i-projeto-descricao">{miniatura.descricao}</p>
          <Link href={link} className="r84i-projeto-cta" aria-label={`Abrir ${nome} na Central`}>{chamada}</Link>
        </> : <span className="r84i-projeto-cta">{chamada}</span>}
      </div>
    </>
  );

  return miniatura
    ? <article className={`${classe} r84i-projeto-3d`} data-area="central">{conteudo}</article>
    : <Link href={link} className={classe} data-area="central">{conteudo}</Link>;
}
