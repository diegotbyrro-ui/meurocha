import Link from 'next/link';
import './r84-inicio.css';
import CartaoEmpreendimento from './CartaoEmpreendimento';
import CabecalhoPagina from './ui/CabecalhoPagina';
import Icone, { type NomeIcone } from './ui/Icone';
import { listarEmpreendimentos } from '@/lib/empreendimentos-central.mjs';

// R85: início do corretor. Só mostra o que ele precisa para vender: Central, materiais e simulador.
// Sem tarefas, sem dados da equipe e sem ferramentas internas.

type AcaoCorretor = { titulo: string; texto: string; href: string; icone: NomeIcone; area: 'central' | 'simulador' };

const ACOES: readonly AcaoCorretor[] = [
  { titulo: 'Copiar PIX ou CNPJ', texto: 'Abra o empreendimento na Central e copie o dado que o cliente pediu.', href: '/portal/central', icone: 'cartao', area: 'central' },
  { titulo: 'Baixar fotos, plantas e vídeos', texto: 'Materiais de venda separados por empreendimento, prontos para enviar.', href: '/portal/central', icone: 'imagens', area: 'central' },
  { titulo: 'Postagens prontas para suas redes', texto: 'Vídeos e textos para publicar nas suas redes sociais, com legenda.', href: '/portal/central', icone: 'megafone', area: 'central' },
  { titulo: 'Simular a entrada do cliente', texto: 'Informe a entrada e as parcelas. O portal faz as contas e imprime a proposta.', href: '/portal/simulador', icone: 'calculadora', area: 'simulador' },
];

export default function InicioCorretor({ nome }: { nome: string }) {
  const primeiroNome = nome.trim().split(/\s+/)[0] || nome;
  const empreendimentos = listarEmpreendimentos();

  return (
    <section className="r81-dashboard r84i-inicio r84c-inicio" aria-label="Início do corretor">
      <CabecalhoPagina
        area="inicio"
        icone="inicio"
        titulo={`Olá, ${primeiroNome}!`}
        descricao="Tudo o que você precisa para vender os empreendimentos Rocha."
      />

      <section className="r84c-secao" aria-labelledby="r84c-acoes-titulo">
        <h2 id="r84c-acoes-titulo">O que você quer fazer?</h2>
        <div className="r84c-acoes">
          {ACOES.map((acao) => (
            <Link key={acao.titulo} href={acao.href} className="r84-cartao r84c-acao" data-area={acao.area}>
              <span className="r84-icone-bloco r84-icone-bloco-cheio r84c-acao-icone" aria-hidden="true">
                <Icone nome={acao.icone} tamanho={28} />
              </span>
              <strong>{acao.titulo}</strong>
              <small>{acao.texto}</small>
              <span className="r84c-acao-cta">
                Abrir <Icone nome="setaDireita" tamanho={18} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="r81-section-heading">
        <div>
          <h2>Empreendimentos</h2>
          <p>Escolha um empreendimento para ver CNPJ, PIX e materiais.</p>
        </div>
        <Link href="/portal/central">Abrir a Central <Icone nome="setaDireita" tamanho={17} /></Link>
      </div>

      {empreendimentos.length === 0 ? (
        <div className="r81-empty-project">Ainda não há empreendimentos na Central.</div>
      ) : (
        <div className="r81-project-grid">
          {empreendimentos.map((emp) => <CartaoEmpreendimento key={emp.id} empreendimento={emp} />)}
        </div>
      )}
    </section>
  );
}
