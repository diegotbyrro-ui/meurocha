import Image, { type StaticImageData } from 'next/image';
import Link from 'next/link';
import easyRotaDoMar from '@/public/portal/empreendimentos/easy-rota-do-mar.webp';
import easySerraria from '@/public/portal/empreendimentos/easy-serraria.webp';
import ecoVitta from '@/public/portal/empreendimentos/eco-vitta.webp';
import vistasDoSino from '@/public/portal/empreendimentos/vistas-do-sino.webp';
import Icone from './ui/Icone';

type Empreendimento = { id: string; nome: string; bairro: string; cidade: string; status: string };

const capas: Readonly<Partial<Record<string, StaticImageData>>> = {
  'easy-rota-do-mar': easyRotaDoMar,
  'easy-serraria': easySerraria,
  'vistas-do-sino': vistasDoSino,
  'eco-vitta': ecoVitta,
};

export default function CartaoEmpreendimento({ empreendimento }: { empreendimento: Empreendimento }) {
  const { id, nome, bairro, cidade, status } = empreendimento;
  const capa = capas[id];

  return (
    <Link href={`/portal/central/${id}`} className="r84-cartao r84-cartao-clicavel r81-project r84i-projeto" data-area="central">
      <div className="r81-project-image">
        {capa ? <Image src={capa} fill unoptimized alt="" /> : <Icone nome="predio" tamanho={56} />}
        <span className="r84i-capa-status" data-status={status}>{status}</span>
      </div>
      <div className="r81-project-body">
        <h3>{nome}</h3>
        <p className="r84i-projeto-local"><Icone nome="mapa" tamanho={15} />{bairro} · {cidade}</p>
        <span className="r84i-projeto-cta">
          Abrir na Central
          <span className="r84i-projeto-seta"><Icone nome="setaDireita" tamanho={16} /></span>
        </span>
      </div>
    </Link>
  );
}
