# R91 — Tema "vidro" do portal (identidade Rocha)

Pedido do cliente: visual de painel de vidro fosco sobre foto (vídeo "Glassy Dashboard"), com as cores da logo Rocha.
Substitui, só na tela, o tema claro do R83/R84. A impressão (proposta do simulador) continua em papel branco.

## Peças
- `app/portal/r91-vidro.css` — feito à mão: tokens escuros (`--r-*`, `--a-*`), fundo com a fachada desfocada e véu vinho,
  menu lateral e topo de vidro, cabeçalho, cartões, botões, campos e selos.
- `app/portal/r91-vidro-auto.css` — **gerado**. Converte as cores escritas à mão no CSS das telas
  (fundo claro → vidro; texto escuro → claro mantendo o tom; borda clara → translúcida).
  Não edite: rode `python3 scripts/gerar-tema-vidro.py` depois de mudar qualquer CSS do portal.
- Os dois são importados por último em `app/portal/layout.tsx`.

## Regras para telas novas
- Use os tokens (`var(--r-surface)`, `var(--r-ink)`, `var(--r-line)`, `var(--a)`, `var(--a-soft)`) em vez de cores fixas:
  assim a tela já nasce no tema certo, sem depender do gerador.
- Vidro: `background: var(--r-surface); border: 1px solid var(--r-line); backdrop-filter: blur(18px) saturate(140%); border-radius: 18px`.
- Cores da marca: vinho `#2b0f14` / `#3d1219`, vermelho do logo `#d22630` (botões principais), vermelho escuro `#8a1c1c`.
- Texto branco só sobre fundo escuro ou vermelho; texto secundário `var(--r-ink-3)`.
