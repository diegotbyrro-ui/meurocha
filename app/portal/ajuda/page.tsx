import './ajuda.css';
import BuscaGlossario from './BuscaGlossario';
import CabecalhoPagina from '../ui/CabecalhoPagina';
import {GLOSSARIO} from '@/lib/portal-glossario.mjs';

export const dynamic = 'force-dynamic';
export const metadata = {title: 'Glossário | Portal Comercial Rocha'};

const glossarioOrdenado = Object.entries(GLOSSARIO)
  .map(([id, entrada]) => ({id, termo: entrada.termo, definicao: entrada.definicao}))
  .sort((a, b) => a.termo.localeCompare(b.termo, 'pt-BR'));

export default function GlossarioPagina() {
  return (
    <div className="r83a-pagina">
      <CabecalhoPagina area="ajuda" icone="livro" titulo="Glossário" />
      <BuscaGlossario glossario={glossarioOrdenado} />
    </div>
  );
}
