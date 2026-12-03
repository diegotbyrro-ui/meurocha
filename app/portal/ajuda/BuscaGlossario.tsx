'use client';

import {useId, useRef, useState} from 'react';
import Icone from '../ui/Icone';

type TermoGlossario = {id: string; termo: string; definicao: string};

function semAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '');
}

function normalizar(texto: string): string {
  return semAcentos(texto).toLowerCase().trim();
}

export default function BuscaGlossario({glossario}: {glossario: readonly TermoGlossario[]}) {
  const [texto, setTexto] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const idBusca = useId();
  const busca = normalizar(texto);
  const termos = busca
    ? glossario.filter((item) => normalizar(`${item.termo} ${item.definicao}`).includes(busca))
    : glossario;

  const grupos = new Map<string, TermoGlossario[]>();
  for (const item of termos) {
    const inicial = semAcentos(item.termo).charAt(0).toUpperCase();
    const letra = /^[A-Z]$/.test(inicial) ? inicial : '#';
    const grupo = grupos.get(letra);
    if (grupo) grupo.push(item);
    else grupos.set(letra, [item]);
  }
  const indice = [...grupos.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'));

  function limparBusca() {
    setTexto('');
    campo.current?.focus();
  }

  const resumo = busca && (termos.length === 0
    ? 'Nenhum termo encontrado.'
    : `${termos.length} ${termos.length === 1 ? 'termo encontrado' : 'termos encontrados'}.`);

  return (
    <div className="r83a-busca-area" data-area="ajuda">
      <div className="r83a-busca">
        <label htmlFor={idBusca} className="r83a-busca-rotulo">Buscar termo</label>
        <div className="r83a-busca-campo">
          <Icone nome="busca" tamanho={20} className="r83a-busca-icone" />
          <input
            id={idBusca}
            ref={campo}
            type="search"
            autoComplete="off"
            placeholder="Ex.: PIX, INCC, entrada"
            value={texto}
            onChange={(ev) => setTexto(ev.target.value)}
          />
          {busca && (
            <button type="button" className="r83a-botao-discreto" onClick={limparBusca}>
              Limpar
            </button>
          )}
        </div>
        <p className="r83a-busca-resumo" role="status">{resumo}</p>
      </div>

      {indice.length > 0 && (
        <nav className="r83a-letras" aria-label="Ir para a letra">
          <ul>
            {indice.map(([letra]) => (
              <li key={letra}>
                <a href={`#glossario-${letra}`}>{letra}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {indice.map(([letra, itens]) => (
        <section key={letra} id={`glossario-${letra}`} className="r83a-letra">
          <h2 className="r83a-letra-titulo">{letra}</h2>
          <dl className="r83a-glossario">
            {itens.map((item) => (
              <div key={item.id} className="r83a-glossario-item">
                <dt className="r83a-glossario-termo">{item.termo}</dt>
                <dd className="r83a-glossario-definicao">{item.definicao}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
