# R90 — Espelho de vendas 3D

Prédio em 3D com todos os apartamentos coloridos pela situação, planta 3D de cada unidade e
as ações do dia a dia da equipe comercial. A mesma tela aparece em três lugares:

| Onde | Quem | O que pode |
|---|---|---|
| `/portal/espelho` | Equipe Rocha | Tudo: preço, reajuste, desconto, condição, reservar, vender, bloquear, liberar, desfazer venda, anotação, histórico, regras do site |
| `/portal/espelho` | Corretor (CRECI) | Ver situação, preço final e condição das disponíveis. Não vê nomes de clientes nem anotações |
| `/experiencia/easy-rota-do-mar/disponibilidade` | Público (site) | Ver situação e planta. O preço só aparece se a equipe ligar "Mostrar preços no site". Bloqueada aparece como "Indisponível" |

O site e o portal do corretor se atualizam sozinhos a cada 30 segundos.

## Ligar no Supabase (uma vez)
1. Supabase > SQL Editor > New query.
2. Cole todo o `database/espelho-vendas.sql` e clique em Run.
3. Ele cria as tabelas e já carrega as 208 unidades do Easy Rota do Mar (2 blocos × 13 andares × 8 finais), **sem preço**.
4. No portal, abra **Espelho de vendas**, clique no número de um andar (aba Tabela) ou em "Selecionar bloco inteiro" e use **Mesmo preço** / **Reajuste %** para preencher a tabela.

Conferir: os nomes dos blocos (A e B) e a numeração (andar + final: 101…1308) foram supostos.
Se forem outros, ajuste no SQL antes de rodar (ou fale com o desenvolvedor para trocar depois).

## Como usar (equipe)
- **Um apartamento:** clique nele (no prédio ou na tabela). O painel da direita mostra planta 3D, valores e as ações.
- **Vários:** segure Ctrl (ou Shift) e clique; ou clique no número do andar; ou "Selecionar bloco inteiro".
- **Ações em lote:** Reajuste %, Mesmo preço, Desconto, Condição, Bloquear todas, Liberar todas.
- **Proteções:** vendida não muda de preço nem de situação; reservada precisa ser liberada antes de bloquear;
  reserva vence sozinha no prazo; se duas pessoas mexerem na mesma unidade ao mesmo tempo, a segunda é avisada.
- **Histórico:** "Ver histórico" mostra quem mudou o quê e quando (antes → depois).

## Onde está cada peça (para quem for mexer no código)
| Arquivo | Para que serve |
|---|---|
| `database/espelho-vendas.sql` | Tabelas `espelho_config`, `espelho_unidades`, `espelho_historico` + carga do Easy Rota do Mar |
| `lib/espelho-vendas.mjs` | Regras puras: preço final, reajuste, reserva, bloqueio, o que o site e o corretor podem ver, plantas por tipologia |
| `lib/espelho-vendas-repo.mjs` | Leitura e gravação no banco (padrão dos repositórios do portal) |
| `lib/espelho-predio-3d.mjs` | O prédio 3D (HTML + CSS 3D, sem bibliotecas; funciona no celular) |
| `lib/espelho-app.mjs` | A tela inteira: números do topo, filtros, prédio/tabela, painel e formulários |
| `app/_espelho/EspelhoMontado.tsx` + `espelho.css` | Liga a tela ao React e o visual vidro com as cores da Rocha |
| `app/portal/espelho/page.tsx` | Página do portal |
| `app/experiencia/easy-rota-do-mar/disponibilidade/` | Página pública |
| `app/api/portal/espelho/*` | APIs do portal (protegidas por sessão; ações só equipe) |
| `app/api/publico/espelho/[emp]` | API pública (só dados liberados; cache de 10 s) |
| `tests/espelho-vendas-r90.test.mjs` | Testes das regras e do banco (`npm test`) |

### Outro empreendimento
1. No SQL, insira uma linha em `espelho_config` (id, nome, blocos) e as unidades em `espelho_unidades`.
2. Em `lib/espelho-vendas.mjs`, adicione as plantas em `PLANTAS` (imagens em `public/`).
3. Crie a página pública copiando `disponibilidade/` e troque o `empreendimentoId`.
   No portal, hoje a página abre o Easy Rota do Mar; o seletor de empreendimento entra quando houver o segundo.

### Cores
Situação: disponível verde, reservado âmbar, vendido vermelho, bloqueado cinza.
Marca: vinho `#2b0f14`/`#3d1219`, vermelho do logo `#d22630`, vermelho escuro `#8a1c1c` (variáveis no topo de `espelho.css`).
