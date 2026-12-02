# Auditoria de dependências

Gerado em 2026-12-02 14:34 UTC pelo workflow .github/workflows/dependencias.yml (commit a540f79).

## npm audit (tudo)
```
found 0 vulnerabilities
exit: 0
```

## npm audit --omit=dev (só o que vai para produção)
```
found 0 vulnerabilities
```

## Versões resolvidas
```
plataforma-rocha@0.1.0 /home/runner/work/meurocha/meurocha
├─┬ @eslint/eslintrc@3.3.7
│ └── minimatch@3.1.5
├─┬ eslint-config-next@15.5.29
│ ├─┬ @typescript-eslint/eslint-plugin@8.72.2
│ │ ├─┬ @typescript-eslint/type-utils@8.72.2
│ │ │ └── eslint@9.39.5 deduped
│ │ ├─┬ @typescript-eslint/utils@8.72.2
│ │ │ └── eslint@9.39.5 deduped
│ │ └── eslint@9.39.5 deduped
│ ├─┬ @typescript-eslint/parser@8.72.2
│ │ ├─┬ @typescript-eslint/typescript-estree@8.72.2 overridden
│ │ │ └── minimatch@11.0.10 overridden
│ │ └── eslint@9.39.5 deduped
│ ├─┬ eslint-import-resolver-typescript@3.10.1
│ │ └── eslint@9.39.5 deduped
│ ├─┬ eslint-plugin-import@2.32.0
│ │ ├── eslint@9.39.5 deduped
│ │ └── minimatch@3.1.5 deduped
│ ├─┬ eslint-plugin-jsx-a11y@6.10.2
│ │ ├── eslint@9.39.5 deduped
│ │ └── minimatch@3.1.5 deduped
│ ├─┬ eslint-plugin-react-hooks@5.2.0
│ │ └── eslint@9.39.5 deduped
│ ├─┬ eslint-plugin-react@7.37.5
│ │ ├── eslint@9.39.5 deduped
│ │ └── minimatch@3.1.5 deduped
│ └── eslint@9.39.5 deduped
├─┬ eslint@9.39.5
│ ├─┬ @eslint-community/eslint-utils@4.10.1
│ │ └── eslint@9.39.5 deduped
│ ├─┬ @eslint/config-array@0.21.2
│ │ └── minimatch@3.1.5 deduped
│ ├── cross-spawn@7.1.2 overridden
│ ├─┬ file-entry-cache@8.0.0
│ │ └─┬ flat-cache@4.0.1
│ │   └── flatted@3.5.1 overridden
│ └── minimatch@3.1.5 deduped
└─┬ next@15.5.29
  └── postcss@8.5.34 overridden

```

## Checagens

| Checagem | Resultado |
| --- | --- |
| Tipos (tsc) | ok |
| Testes | FALHOU (1) |
| ESLint | ok |
| next build | ok |

### Saída: tc
```

> plataforma-rocha@0.1.0 typecheck
> tsc --noEmit

```

### Saída: ts
```
  ...
# Subtest: R6 mantem referencias a fontes reais desativadas ate conexao
ok 452 - R6 mantem referencias a fontes reais desativadas ate conexao
  ---
  duration_ms: 0.227479
  type: 'test'
  ...
# Subtest: R86: todas as páginas do site têm o botão Portal do Corretor (topo e menu do celular)
ok 453 - R86: todas as páginas do site têm o botão Portal do Corretor (topo e menu do celular)
  ---
  duration_ms: 82.286319
  type: 'test'
  ...
# Subtest: R86: Easy Rota do Mar no site abre a página-experiência
ok 454 - R86: Easy Rota do Mar no site abre a página-experiência
  ---
  duration_ms: 0.96071
  type: 'test'
  ...
# Subtest: R91 tema vidro: carregado por último no layout do portal
ok 455 - R91 tema vidro: carregado por último no layout do portal
  ---
  duration_ms: 0.839129
  type: 'test'
  ...
# Subtest: R91 tema vidro: só na tela (impressão da proposta continua clara)
ok 456 - R91 tema vidro: só na tela (impressão da proposta continua clara)
  ---
  duration_ms: 0.623307
  type: 'test'
  ...
1..456
# tests 491
# suites 10
# pass 490
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1704.974112
```

### Saída: lt
```

/home/runner/work/meurocha/meurocha/public/experiencia/easy-rota-do-mar/entorno3d/rocha-r63-poi.js
  322:62  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  498:53  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  582:14  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  591:14  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars

/home/runner/work/meurocha/meurocha/public/experiencia/easy-rota-do-mar/entorno3d/rocha-r64-intro.js
  216:98   warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  219:85   warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  243:95   warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  330:109  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  356:148  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  382:14   warning  '_' is defined but never used  @typescript-eslint/no-unused-vars

/home/runner/work/meurocha/meurocha/public/experiencia/easy-rota-do-mar/entorno3d/rocha-r65-trajeto.js
  126:45  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  140:82  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars

/home/runner/work/meurocha/meurocha/public/experiencia/easy-rota-do-mar/entorno3d/rocha-r67-bussola.js
  83:49  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars

/home/runner/work/meurocha/meurocha/public/experiencia/easy-rota-do-mar/entorno3d/rocha-r69-maquete.js
   45:14  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
   66:14  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
   71:80  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  191:16  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars
  221:67  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars

/home/runner/work/meurocha/meurocha/tests/easy-rota-r19.test.mjs
  552:9  warning  'names' is assigned a value but never used  @typescript-eslint/no-unused-vars

/home/runner/work/meurocha/meurocha/tests/financeiro-r92.test.mjs
  8:3  warning  'resumoContrato' is defined but never used  @typescript-eslint/no-unused-vars

/home/runner/work/meurocha/meurocha/tests/portal-tarefas-repo-r85.test.mjs
  46:7  warning  'idsColunas' is assigned a value but never used  @typescript-eslint/no-unused-vars

✖ 66 problems (0 errors, 66 warnings)

```

### Saída: bd
```
├ ƒ /api/status                                      229 B         103 kB
├ ○ /corretor                                        177 B         112 kB
├ ○ /experiencia/easy-rota-do-mar                    23 kB         126 kB
├ ƒ /experiencia/easy-rota-do-mar/anotacoes         4.9 kB         111 kB
├ ○ /experiencia/easy-rota-do-mar/disponibilidade    196 B         132 kB
├ ƒ /experiencia/easy-rota-do-mar/entorno-3d       1.49 kB         108 kB
├ ○ /home                                            229 B         103 kB
├ ƒ /plataforma                                      171 B         106 kB
├ ƒ /plataforma/biblioteca                           229 B         103 kB
├ ƒ /plataforma/convites                             171 B         106 kB
├ ƒ /plataforma/empreendimentos                      171 B         106 kB
├ ƒ /plataforma/gestao                               127 B         112 kB
├ ƒ /plataforma/simulador                            161 B         109 kB
├ ƒ /portal                                        9.09 kB         115 kB
├ ƒ /portal/ajuda                                   5.2 kB         112 kB
├ ƒ /portal/atualizar                              8.68 kB         118 kB
├ ƒ /portal/biblioteca                             7.26 kB         110 kB
├ ƒ /portal/central                                4.15 kB         110 kB
├ ƒ /portal/central/[id]                           5.21 kB         118 kB
├ ƒ /portal/configuracoes                          12.6 kB         119 kB
├ ƒ /portal/corretores                             9.18 kB         112 kB
├ ƒ /portal/equipe                                 8.74 kB         112 kB
├ ƒ /portal/espelho                                  530 B         133 kB
├ ƒ /portal/financeiro                             8.02 kB         114 kB
├ ƒ /portal/financeiro/[id]                        4.54 kB         117 kB
├ ƒ /portal/financeiro/indices                     1.95 kB         115 kB
├ ƒ /portal/financeiro/novo                           5 kB         118 kB
├ ƒ /portal/gestao                                   127 B         112 kB
├ ƒ /portal/simulador                              10.7 kB         126 kB
├ ƒ /portal/tarefas                                11.1 kB         114 kB
└ ○ /robots.txt                                      229 B         103 kB
+ First Load JS shared by all                       103 kB
  ├ chunks/1255-b84741b894bb9354.js                46.6 kB
  ├ chunks/4bd1b696-f785427dddbba9fb.js            54.2 kB
  └ other shared chunks (total)                     2.1 kB


○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

```
