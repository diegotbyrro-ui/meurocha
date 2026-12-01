# R92 — Financeiro de vendas (estilo Sienge, ligado ao espelho)

Só quem tem a permissão "Ver o financeiro" (e "Mexer no financeiro" para alterar) — ver `docs/R93_CONFIGURACOES.md`. Corretor e site não acessam.

## Ligar no Supabase (uma vez)
Supabase > SQL Editor > cole `database/financeiro.sql` > Run. (Depois de `portal-supabase.sql` e `espelho-vendas.sql`.)

## Telas
| Rota | Para que serve |
|---|---|
| `/portal/financeiro` | Painel: a receber, recebido no mês, vence em 30 dias, em atraso, inadimplência, fluxo mês a mês, listas de atrasadas/vencendo e todos os contratos |
| `/portal/financeiro/novo` | Novo contrato: unidade (preço vem do espelho), cliente, venda e plano de pagamento (modelo 10% + 36 mensais + 3 anuais + chaves, editável). A soma tem que fechar com o valor |
| `/portal/financeiro/[id]` | Contrato: resumo, parcelas com **Receber** (sugere valor com multa e juros) e **Estornar**, cadastro do cliente, distrato, planilha CSV e histórico |
| `/portal/financeiro/indices` | INCC, IPCA e IGP-M mês a mês (a equipe lança; fonte FGV/IBGE) |

## Regras (em `lib/financeiro.mjs`, testadas em `tests/financeiro-r92.test.mjs`)
- **Plano em séries:** tipo (ato, mensal, intermediária, chaves, financiamento, outra), quantidade, valor de cada, 1º vencimento e intervalo em meses. Até 600 parcelas.
- **Correção:** valor × índice acumulado do mês seguinte ao mês-base (mês da venda) até o mês do vencimento — ou até hoje, ou até o último índice lançado. Financiamento bancário não corrige.
- **Atraso:** multa, juros ao mês (pro rata dia) e carência **cadastrados pela diretoria** em Configurações > Multa e juros (R93). Sem cadastro, nada é cobrado a mais.
- **Inadimplência:** valor em atraso ÷ tudo o que já venceu (pago ou não).
- **Quitação:** quando não sobra parcela em aberto, o contrato vira "quitado" sozinho (e volta a "ativo" se um pagamento for estornado).
- **Distrato:** cancela as parcelas em aberto, mantém os recebimentos e devolve a unidade para "disponível" no espelho.
- **Ligação com o espelho:** criar contrato marca a unidade como vendida. No painel da unidade (Espelho de vendas) há o atalho "Fazer contrato" / "Contrato no financeiro".
- Toda ação grava em `fin_historico` (quem, quando, antes e depois). Duas pessoas mexendo na mesma parcela: a segunda é avisada.

## Próximos passos sugeridos
Boletos/PIX automáticos (integração bancária), régua de cobrança por WhatsApp, renegociação de parcelas, contas a pagar da obra e importação dos contratos que hoje estão no CV CRM/Sienge (planilha).
