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

## R94 — Prédio real (GLB) no lugar do prédio desenhado
- O Easy Rota do Mar usa o modelo 3D do prédio (`public/experiencia/easy-rota-do-mar/predio-3d.glb`, 4,3 MB, reduzido do arquivo original de 58 MB) com o R da Rocha no topo da coluna central de cada torre.
- Cada apartamento é uma caixa colorida pela situação por cima do modelo; clicar escolhe a unidade. O botão **Esconder cores** mostra só a fachada.
- three.js fica em `public/vendor/three/` (carregado só quando o 3D abre). Peças: `lib/espelho-modelos.mjs` (onde fica cada apartamento no modelo) e `lib/espelho-predio-glb.mjs` (visualizador).
- Se o navegador não tiver WebGL, o empreendimento não tiver modelo ou o arquivo falhar, a tela volta sozinha para o prédio desenhado em CSS.
- Para um prédio novo: `scripts/modelo-3d/LEIA-ME.md`.
- Conferir com a planta real: a posição dos finais 1–4 (frente) e 5–8 (fundos) e qual torre é o Bloco A estão em `lib/espelho-modelos.mjs`.

## R95 - Andares (navegar pelo prédio andar por andar)

- **Régua de andares** ao lado do prédio 3D (uma coluna por bloco). Cada andar mostra uma barrinha com a cor de cada final.
  Passar o mouse realça o andar no prédio; clicar abre o andar. No celular a régua vira uma faixa embaixo do prédio.
- **Andar aberto:** só as unidades daquele andar ficam coloridas (em "raio X", vê frente e fundos), com contorno branco,
  e a câmera vai até ele. Também abre com duplo clique num apartamento, pelo número do andar na Tabela ou pelo link
  "Abrir o Xº andar inteiro" no painel da unidade.
- **Painel do andar:** contagem por situação, menor preço disponível, plantinha do andar (fundos 8 7 6 5 · hall · frente 1 2 3 4,
  igual às caixas do 3D), ▲▼ para subir/descer, atalho para o mesmo andar do outro bloco.
  Equipe: ações no andar inteiro (reajuste %, mesmo preço, desconto, condição, bloquear/liberar o andar).
  Site e corretor: só consulta (e "Falar com um corretor" no site).
- Clicar num apartamento da plantinha abre a unidade; "← Voltar ao Xº andar" ou Esc volta. Esc de novo volta ao prédio inteiro.
- Código: `lib/espelho-andares.mjs` (regras puras, testes em `tests/espelho-andares-r95.test.mjs`),
  `focarAndar`/`realcarAndar` em `lib/espelho-predio-glb.mjs` e `lib/espelho-predio-3d.mjs`, painel em `lib/espelho-app.mjs`.

## R96 - Planta real do pavimento tipo (imersão)

- Arquivo: `public/experiencia/easy-rota-do-mar/planta-andar.webp` (planta enviada pela Rocha, recortada no contorno do prédio,
  fundo transparente, 2400 px, ~230 KB). Polígonos de cada final em `lib/espelho-plantas-andar.mjs`.
- **No prédio 3D:** ao abrir um andar, o prédio é cortado logo acima do piso dele e a planta aparece lá dentro, nas duas torres
  (é o mesmo pavimento tipo). Na torre do andar aberto cada apartamento fica colorido pela situação, com o número; passar o mouse
  mostra o resumo e clicar abre o apartamento. Fechar o andar (×, Esc ou clicar de novo na régua) volta o prédio inteiro.
  Se a imagem não carregar, fica o modo "raio X" do R95.
- **No painel do andar:** planta real clicável (cores por situação) + a lista de cartões. "Ampliar planta" abre em tela cheia.
- As caixas coloridas do prédio inteiro agora usam a largura real de cada apartamento (campo `colunas` em `lib/espelho-modelos.mjs`).
- Convenção (a mesma de tudo): na imagem, FRENTE embaixo (finais 1 2 3 4 da esquerda para a direita) e FUNDOS em cima (8 7 6 5).
  Se a frente real for o outro lado, basta trocar os números dos polígonos em `lib/espelho-plantas-andar.mjs`.

## R97 - Andar aberto como maquete

- Paredes brancas levantadas sobre a planta, no contorno de cada apartamento (divisas, corredor e fachada),
  geradas dos mesmos polígonos de `lib/espelho-plantas-andar.mjs` (`paredesDaPlanta`). O clique atravessa a parede.
- Número de cada apartamento flutua acima das paredes, com a bolinha da situação.
- Avaliado e descartado: o GLB do Tripo do pavimento (`tripo_convert_4d07…glb`). Veio sem cor (só relevo), com os
  apartamentos separados por vãos, proporção diferente da planta e um apartamento deformado; não encaixaria nas áreas clicáveis.

## R98 - Maquete 3D do pavimento ("Ver em 3D")

- Botão **Ver em 3D** no painel do andar (ao lado de "Ampliar planta"): abre em tela cheia a maquete do pavimento tipo —
  a planta humanizada no piso (`planta-andar-3d.webp`, 4096 px), as paredes levantadas a meia altura a partir da própria planta
  (`paredes-andar.json`, ~830 retângulos, 18 KB), luz de sol com sombra e espessura de laje.
- Apartamentos coloridos pela situação, com número; passar o mouse realça; tocar mostra um cartão (planta, área, situação, preço)
  com "Abrir e editar" (equipe) ou "Ver detalhes". ▲▼ troca de andar sem fechar; "Vista de cima", "Centralizar",
  "Esconder cores" (só a maquete realista) e "Planta 2D". No celular a maquete fica em pé (comprimento na vertical).
- As mesmas paredes aparecem no corte do prédio 3D (andar aberto) no lugar das paredes só do contorno (R97).
- Código: `lib/espelho-andar-3d.mjs`; paredes geradas por `scripts/modelo-3d/paredes_da_planta.py`.

## R100 - Site e vendas (a diretoria decide o que o site mostra)

- Botão **"Site: …"** no topo do Espelho de vendas do portal (mostra a situação: fora do ar, no ar, vendas fechadas) abre o painel
  **Site e vendas**, com três chaves que só a diretoria (e o desenvolvedor) muda:
  - **Mostrar a disponibilidade no site** (`publicado_site`, começa desligada): liga o botão "Disponibilidade" na apresentação do
    Easy Rota do Mar e a página `/experiencia/easy-rota-do-mar/disponibilidade`. Desligada: página e APIs públicas respondem 404.
  - **Vendas abertas** (`vendas_abertas_site`): fechadas = no site tudo que não foi vendido aparece indisponível, sem preço, com o aviso
    "Vendas temporariamente fechadas". No portal nada muda.
  - **Mostrar preços no site** (`exibir_precos_site`, já existia).
- Preços, descontos, reservas, vendas e bloqueios por apartamento/andar continuam no espelho e chegam ao site em segundos.
- Banco: `database/espelho-site.sql` (duas colunas novas). Antes de rodar, o portal funciona normalmente, o site fica fora do ar
  e salvar as chaves mostra o aviso para rodar o SQL.
- Substitui a chave fixa do R99 (`lib/espelho-publico.mjs`, removida).

## R102 — Preços em massa

Aba **"Preços em massa"** no Espelho (só para quem pode mexer no espelho). Três formas de pôr preço sem abrir apartamento por apartamento:

1. **Gerar pela regra** — preço de cada planta no andar mais baixo + acréscimo por andar (R$ ou %), diferença por bloco e arredondamento. Pode preencher só quem ainda não tem preço. Preenche a tabela; nada é gravado até "Salvar".
2. **Ações em massa** — escolhe bloco, planta, faixa de andares e situação (disponíveis / não vendidas / bloqueadas) e aplica desconto (% ou R$), tira desconto, reajuste %, condição especial, bloquear ou liberar. Vale na hora.
3. **Tabela (planilha)** — uma grade por bloco (andar × final). Digita, ou cola um bloco do Excel (Ctrl+V) a partir da célula clicada; Enter desce um andar. Amarelo = alterado, vermelho = valor ilegível. "Salvar N preços" grava tudo de uma vez.

Regras: vendidas nunca mudam; no máximo 600 preços por gravação; cada mudança vai para o histórico (`acao = 'preco'`); se alguém mudou a situação do apartamento enquanto se editava, aquele preço fica de fora e é avisado.

Arquivos: `lib/espelho-precos.mjs` (regra, colagem, escopo, validação), `aplicarPrecos` em `lib/espelho-vendas-repo.mjs`, rota `POST /api/portal/espelho/precos` (área `espelho_editar`). Testes: `tests/espelho-precos-r102.test.mjs`. Não precisa de SQL novo.

## R104 — Prédio 3D na apresentação (seção Plantas)

Na apresentação do Easy Rota do Mar, a seção **Plantas** abre com **"Prédio 3D · Andares"** (o "Pavimento tipo" continua no botão ao lado), no estilo do 5ª Avenida:
gira o prédio, escolhe a torre e o andar (lista ao lado ou tocando no prédio), o prédio é cortado no andar com a planta real e o número de cada apartamento; tocar no apartamento abre o cartão com "Ver a planta" (leva à planta da terminação) e "Ver o andar em 3D".

O que aparece depende da publicação (Espelho → "Site e vendas"):
- **Não publicado** (hoje): cores das plantas (Slim, Premium, Master, Spazzio), sem situação nem preço.
- **Prévia**: quem está logado no portal (equipe com acesso ao espelho) já vê a situação de cada apartamento, com o aviso "Prévia da equipe".
- **Publicado**: todos veem disponível / reservado / vendido / indisponível (bloqueado aparece como indisponível) e o preço só se "mostrar preços" estiver ligado. Atualiza a cada 30 s.

Arquivos: `lib/erm-predio-explorar.mjs`, `app/experiencia/easy-rota-do-mar/PredioExplorar.tsx`, rota `GET /api/publico/espelho/[emp]/apresentacao` (`espelhoApresentacao` em `lib/espelho-vendas-repo.mjs`, sem cache), CSS `.ermx-*` em `easy-rota.css`. O prédio e a maquete do andar aceitam `cores` (pintar por planta). Testes: `tests/erm-predio-r104.test.mjs`.
