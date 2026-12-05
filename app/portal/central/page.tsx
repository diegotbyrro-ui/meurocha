import Image, { type StaticImageData } from 'next/image';
import Link from 'next/link';
import fotoRota from '@/public/portal/empreendimentos/easy-rota-do-mar.webp';
import fotoSerraria from '@/public/portal/empreendimentos/easy-serraria.webp';
import fotoVistas from '@/public/portal/empreendimentos/vistas-do-sino.webp';
import fotoEco from '@/public/portal/empreendimentos/eco-vitta.webp';
import marcaRota from '@/public/experiencia/easy-rota-do-mar/erm-logo-transparente.png';
import marcaSerraria from '@/public/portal/empreendimentos/marca-easy-serraria.webp';
import marcaVistas from '@/public/portal/empreendimentos/marca-vistas-do-sino.webp';
import marcaEco from '@/public/portal/empreendimentos/marca-eco-vitta.webp';
import CabecalhoPagina from '../ui/CabecalhoPagina';
import Icone from '../ui/Icone';
import { listarEmpreendimentos, statusDados } from '@/lib/empreendimentos-central.mjs';
import { dadosCentral, ultimaAtualizacao } from '@/lib/central-dados-servidor';
import { obterSessao } from '@/lib/portal-guard';
import './central.css';

export const dynamic = 'force-dynamic';

const CAPAS: Partial<Record<string, { foto: StaticImageData; marca: StaticImageData }>> = {
  'easy-rota-do-mar': { foto: fotoRota, marca: marcaRota },
  'easy-serraria': { foto: fotoSerraria, marca: marcaSerraria },
  'vistas-do-sino': { foto: fotoVistas, marca: marcaVistas },
  'eco-vitta': { foto: fotoEco, marca: marcaEco },
};

/** Pilula de situacao: sempre com texto, a cor so reforca. */
function Selo({ ok, textoOk, textoFalta }: { ok: boolean; textoOk: string; textoFalta: string }) {
  return (
    <span className={ok ? 'r84-selo r84-selo-ok' : 'r84-selo r84-selo-falta'}>
      <Icone nome={ok ? 'check' : 'alerta'} tamanho={16} />
      <span>{ok ? textoOk : textoFalta}</span>
    </span>
  );
}

/** Data curta em pt-BR (dd/mm/aaaa), no fuso de Brasília. */
function dataCurta(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(data);
}

export default async function CentralEmpreendimentosPage() {
  const [dados, ultima, sessao] = await Promise.all([dadosCentral(), ultimaAtualizacao(), obterSessao()]);
  const equipe = sessao?.t === 'equipe';
  const empreendimentos = listarEmpreendimentos(dados);
  const quando = ultima ? dataCurta(ultima.em) : '';

  return (
    <section className="r82-central">
      <CabecalhoPagina
        area="central"
        icone="predio"
        titulo="Central dos empreendimentos"
        descricao="Aqui ficam o CNPJ, o PIX, os materiais de venda e as postagens de cada empreendimento."
      />

      {quando !== '' && (
        <p className="r82-muted-line">
          Atualizado em {quando}{equipe && ultima?.nome ? ` por ${ultima.nome}` : ''}
        </p>
      )}

      {empreendimentos.length === 0 ? (
        <div className="r82-vazio">
          <span className="r84-icone-bloco r84-icone-bloco-lg r82-vazio-bloco" aria-hidden="true">
            <Icone nome="predio" tamanho={40} />
          </span>
          <p>Ainda não há empreendimentos nesta central.</p>
          <p className="r82-muted-line">Cadastre os dados de um empreendimento para ele aparecer aqui.</p>
          {equipe ? <Link href="/portal/atualizar" className="r84-btn">
            <span>Cadastrar dados</span>
            <Icone nome="setaDireita" tamanho={18} />
          </Link> : null}
        </div>
      ) : (
        <div className="r82-grid">
          {empreendimentos.map((emp) => {
            const situacao = statusDados(emp);
            const capa = CAPAS[emp.id];
            return (
              <article key={emp.id} className="r82-emp-card" aria-labelledby={`r82-emp-${emp.id}`}>
                <div className="r82-capa" data-empreendimento={emp.id}>
                  {capa ? <>
                    <Image className="r82-capa-foto" src={capa.foto} fill unoptimized alt="" />
                    <Image className="r82-capa-marca" src={capa.marca} unoptimized alt="" />
                  </> : <Icone nome="predio" tamanho={36} />}
                  <span className="r82-capa-status" data-status={emp.status}>{emp.status}</span>
                </div>

                <div className="r82-emp-corpo">
                  <div className="r82-emp-head">
                    <h2 id={`r82-emp-${emp.id}`}>{emp.nome}</h2>
                    <p className="r82-muted-line">{emp.bairro} · {emp.cidade}</p>
                  </div>

                  <ul className="r82-checklist" aria-label={`Situação dos dados de ${emp.nome}`}>
                    <li>
                      <Selo ok={situacao.cnpj} textoOk="CNPJ cadastrado" textoFalta="CNPJ: falta cadastrar" />
                    </li>
                    <li>
                      <Selo ok={situacao.pix} textoOk="PIX cadastrado" textoFalta="PIX: falta cadastrar" />
                    </li>
                    <li>
                      <Selo
                        ok={situacao.materiais > 0}
                        textoOk={`${situacao.materiais} ${situacao.materiais === 1 ? 'material' : 'materiais'}`}
                        textoFalta="Materiais: falta cadastrar"
                      />
                    </li>
                    <li>
                      <Selo
                        ok={situacao.postagens > 0}
                        textoOk={`${situacao.postagens} ${situacao.postagens === 1 ? 'postagem' : 'postagens'}`}
                        textoFalta="Postagens: falta cadastrar"
                      />
                    </li>
                  </ul>

                  <div className="r82-actions">
                    <Link href={`/portal/central/${emp.id}`} className="r84-btn" aria-label={`Abrir ${emp.nome}`}>
                      <span>Abrir</span>
                      <Icone nome="setaDireita" tamanho={18} />
                    </Link>
                    {equipe ? <Link href={`/portal/atualizar?emp=${emp.id}`} className="r84-btn-sec" aria-label={`Atualizar dados de ${emp.nome}`}>
                      <Icone nome="editar" tamanho={18} />
                      <span>Atualizar dados</span>
                    </Link> : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
