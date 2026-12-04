import Image from 'next/image';
import Link from 'next/link';
import Icone from './ui/Icone';

type Empreendimento = { id: string; nome: string; bairro: string; cidade: string; status: string };

const capas: Readonly<Partial<Record<string, string>>> = {
  'easy-rota-do-mar': '/portal/empreendimentos/easy-rota-do-mar.webp',
  'easy-serraria': '/portal/empreendimentos/easy-serraria.webp',
  'vistas-do-sino': '/portal/empreendimentos/vistas-do-sino.webp',
  'eco-vitta': '/portal/empreendimentos/eco-vitta.webp',
};

export default function CartaoEmpreendimento({ empreendimento }: { empreendimento: Empreendimento }) {
  const { id, nome, bairro, cidade, status } = empreendimento;
  const capa = capas[id];

  return (
    <Link href={`/portal/central/${id}`} className="r84-cartao r84-cartao-clicavel r81-project r84i-projeto" data-area="central">
      <div className="r81-project-image">
        {capa ? <Image src={capa} fill unoptimized alt="" /> : <Icone nome="predio" tamanho={56} />}
        <span className="r84i-capa-status">{status}</span>
      </div>
      <div className="r81-project-body">
        <h3>{nome}</h3>
        <p>{bairro} · {cidade}</p>
        <span className="r84i-projeto-cta">Abrir na Central <Icone nome="setaDireita" tamanho={16} /></span>
      </div>
    </Link>
  );
}
