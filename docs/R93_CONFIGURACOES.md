# R93 — Configurações e contas (permissões, multa e juros, empreendimentos)

Tela: `/portal/configuracoes` (menu "Configurações e contas"). **Só Diretoria e Desenvolvedor** abrem a tela e as APIs.

## Ligar no Supabase (uma vez)
Supabase > SQL Editor > cole `database/configuracoes.sql` > Run (depois de `espelho-vendas.sql` e `financeiro.sql`).
Cria o setor **desenvolvedor**, as tabelas `portal_permissoes`, `fin_config` e `portal_auditoria`.
Para virar desenvolvedor: `update public.portal_equipe set setor = 'desenvolvedor' where email = '...';`

## Contas e permissões
- Uma linha por pessoa, uma chave por área: Espelho (ver / mexer), Financeiro (ver / mexer), Tarefas, Corretores, Atualizar conteúdo, Biblioteca, Gestão da plataforma, Logins da equipe.
- Início, Central, Simulador e Ajuda são livres para toda a equipe. Corretores continuam com as regras de antes.
- **Diretoria e Desenvolvedor sempre têm tudo** (as chaves deles ficam travadas).
- Padrão dos setores: Marketing e Equipe Rocha **não** veem o Financeiro nem os Logins da equipe; Marketing vê o espelho mas não mexe.
- Guarda só o que difere do padrão do setor. "Mexer" sempre exige "ver".
- O bloqueio vale em três lugares: menu (some), página (volta ao início com aviso) e API (`lib/portal-guard.ts` → `areaDaApi`).
- Mudança vale na hora para quem salvou e em até 30 s nas outras instâncias do servidor (cache curto em `lib/portal-permissoes-server.ts`).
- Segurança extra: só Diretoria/Desenvolvedor criam ou promovem alguém a Diretoria/Desenvolvedor na tela Equipe Rocha.
- Se não houver nenhuma pessoa ativa de Diretoria ou Desenvolvedor, todos da equipe valem como administradores (o portal nunca fica trancado).

## Multa e juros
- Multa (%), juros (% ao mês, contados por dia) e carência (dias). Valem para todas as parcelas em atraso do Financeiro.
- **Enquanto não forem cadastrados, nada é cobrado a mais** e o Financeiro mostra um aviso.

## Empreendimentos (estrutura do espelho)
- Para cada bloco: identificação (A, B, T1), nome, andares com apartamento, primeiro andar com apto, aptos por andar e numeração:
  - **Andar + final**: 101, 102 … 1308;
  - **Sequencial de X a Y**: precisa fechar com andares × aptos (o botão "Calcular o Y" faz a conta).
- Tipologia e área por final (opcional), com "copiar para os outros blocos".
- Prévia ao vivo: total de unidades, numeração de cada bloco e contagem por tipologia.
- Sem preços, vendas ou contratos: salvar **refaz** as unidades. Depois que houver: dá para mudar nome, tipologias/áreas e **acrescentar** blocos; andares e numeração dos blocos existentes ficam travados.
- O Espelho de vendas e o Financeiro ganharam a escolha do empreendimento.

## Arquivos
| Arquivo | Para que serve |
|---|---|
| `lib/portal-permissoes.mjs` | Áreas, padrão por setor, qual área cada página/API exige |
| `lib/portal-permissoes-repo.mjs` | Leitura/gravação das permissões e auditoria |
| `lib/portal-permissoes-server.ts` | Perfil de quem está logado (cache) e `exigirArea` para páginas |
| `lib/espelho-empreendimentos.mjs` / `-repo.mjs` | Monta e grava a estrutura de blocos e unidades |
| `app/portal/configuracoes/*` | Telas (Permissões, Empreendimentos, Multa e juros, Histórico) |
| `app/api/portal/configuracoes/*` | APIs (só admin) |
| `tests/empreendimentos-r93.test.mjs` | Testes de estrutura, permissões e encargos |
