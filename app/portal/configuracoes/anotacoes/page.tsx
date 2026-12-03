import Link from 'next/link';
import {type Anotacao, COLUNAS_ANOTACAO, urlDaAnotacao} from '@/lib/portal-anotacoes';
import {exigirEquipe} from '@/lib/portal-guard';
import {exigirArea} from '@/lib/portal-permissoes-server';
import {supabaseAdmin, supabaseConfigurado} from '@/lib/portal-supabase';
import CabecalhoPagina from '../../ui/CabecalhoPagina';
import './recebidas.css';

export const metadata = {title: 'Anotações recebidas | Portal Rocha'};
export const dynamic = 'force-dynamic';
const POR_PAGINA = 30;
const base = '/portal/configuracoes/anotacoes';
const dataLocal = new Intl.DateTimeFormat('pt-BR', {dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Fortaleza'});

export default async function PaginaAnotacoesRecebidas({searchParams}: {searchParams: Promise<{pagina?: string}>}) {
  await exigirArea(await exigirEquipe(), 'admin');
  const parametro = Number((await searchParams).pagina);
  const pagina = Number.isSafeInteger(parametro) && parametro >= 1 && parametro <= 10000 ? parametro : 1;
  const inicio = (pagina - 1) * POR_PAGINA;
  const resultado = supabaseConfigurado()
    ? await supabaseAdmin().from('portal_anotacoes').select(COLUNAS_ANOTACAO)
      .order('criado_em', {ascending: false}).order('id', {ascending: false}).range(inicio, inicio + POR_PAGINA)
      .returns<Anotacao[]>()
    : {data: null, error: true};
  const notas = resultado.data ?? [];

  return <section className="rocha-anot-recebidas" aria-label="Anotações enviadas à Rocha">
    <CabecalhoPagina area="atualizar" icone="editar" titulo="Anotações recebidas" />
    {resultado.error ? <p role="alert">A caixa de anotações está temporariamente indisponível.</p>
      : notas.length ? <ul>
        {notas.slice(0, POR_PAGINA).map(nota => <li className="r84-cartao" key={nota.id}>
          <span className="rocha-anot-numero">{nota.numero}</span>
          <div>
            <h2>{nota.titulo}</h2>
            <p className="rocha-anot-origem">{nota.pagina} · {dataLocal.format(new Date(nota.criado_em))}</p>
            <p className="rocha-anot-texto">{nota.texto}</p>
            <a href={urlDaAnotacao(nota.pagina, nota.id)} className="r84-btn-sec">Ver no local</a>
          </div>
        </li>)}
      </ul> : <p>Você ainda não recebeu anotações nesta página.</p>}
    {(pagina > 1 || notas.length > POR_PAGINA) && <nav aria-label="Páginas de anotações">
      {pagina > 1 && <Link className="r84-btn-sec" href={`${base}?pagina=${pagina - 1}`}>Anteriores</Link>}
      {notas.length > POR_PAGINA && <Link className="r84-btn-sec" href={`${base}?pagina=${pagina + 1}`}>Próximas</Link>}
    </nav>}
  </section>;
}
